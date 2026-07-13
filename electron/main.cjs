// Electron 主进程：启动一个仅监听本机的 http 服务器托管前端构建产物，
// 然后在一个独立窗口里加载它 —— 让 Excalidraw 脱离浏览器以桌面应用运行。
//
// 为什么必须用 http（而不是自定义协议 app:// 或 file://）：
//   本地数据（素材库、画板、设置）存在 IndexedDB / localStorage，按 origin 隔离并
//   持久化到磁盘。实测 app:// 自定义协议下 IndexedDB **不落盘**（数据重启即丢），
//   file:// 则 origin 不稳定。只有 http://127.0.0.1:<固定端口> 既稳定又持久。
//   这个 http 服务器只监听本机、内存占用极小（几 MB），是“本地运行”的合理代价。
const path = require("path");
const fs = require("fs");
const http = require("http");
const {
  app,
  BrowserWindow,
  shell,
  dialog,
  desktopCapturer,
  screen,
  ipcMain,
  nativeImage,
  globalShortcut,
} = require("electron");

// 前端构建产物目录（由 `yarn build:app` 生成）
const BUILD_DIR = path.join(__dirname, "..", "excalidraw-app", "build");

// 应用图标：优先用脚本生成的多尺寸 .ico，缺失时回退到构建产物里的 png。
const ICON = fs.existsSync(path.join(__dirname, "build", "icon.ico"))
  ? path.join(__dirname, "build", "icon.ico")
  : path.join(BUILD_DIR, "android-chrome-512x512.png");

// 固定端口：本地数据按 origin（含端口）隔离，固定端口 → 固定 origin → 数据跨重启持久化。
const PORT = 53217;

// ─── 截屏（区域拖框 / 全屏）──────────────────────────────────────────────
// 主进程用 desktopCapturer 截屏（Electron 43 起仅主进程可用）。
// thumbnailSize 用物理像素（size × scaleFactor）保证清晰；区域裁剪矩形也 ×scaleFactor。

/** 截取指定显示器（默认主屏）整屏，返回 NativeImage。 */
async function captureDisplay(displayId) {
  const display = displayId
    ? screen.getAllDisplays().find((d) => String(d.id) === String(displayId)) ||
      screen.getPrimaryDisplay()
    : screen.getPrimaryDisplay();
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: {
      width: Math.round(display.size.width * display.scaleFactor),
      height: Math.round(display.size.height * display.scaleFactor),
    },
    fetchWindowIcons: false,
  });
  const source =
    sources.find((s) => String(s.display_id) === String(display.id)) ||
    sources[0];
  if (!source) {
    throw new Error("未找到可截屏的显示器");
  }
  return source.thumbnail;
}

/** 打开透明全屏选区窗口（覆盖指定显示器），返回该窗口。 */
function createSelectionWindow(display) {
  const win = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    hasShadow: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "selection-preload.cjs"),
    },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  win.loadFile(path.join(__dirname, "selection", "selection.html"));
  win.once("ready-to-show", () => win.show());
  return win;
}

/** 区域截屏：在每个显示器开选区窗口，用户在任一屏拖框 → 截该屏区域；取消返回 null。 */
async function captureRegion() {
  const displays = screen.getAllDisplays();
  // webContents.id → display，用于从 ipc event.sender 识别选区来自哪个屏
  const winDisplayMap = new Map();
  const selWins = displays.map((d) => {
    const w = createSelectionWindow(d);
    winDisplayMap.set(w.webContents.id, d);
    return w;
  });

  let result = null; // { display, rect } 或 null（取消）
  await new Promise((resolve) => {
    let settled = false;
    const onRegion = (event, r) => {
      if (settled) return;
      if (!r) {
        finish(null); // 取消（Esc/右键/面积过小）
        return;
      }
      const d = winDisplayMap.get(event.sender.id);
      if (d) {
        finish({ display: d, rect: r });
      }
    };
    const onClosed = () => finish(null);
    const finish = (value) => {
      if (settled) return;
      settled = true;
      ipcMain.removeListener("screenshot:region-select", onRegion);
      selWins.forEach((w) => w.removeListener("closed", onClosed));
      result = value;
      resolve();
    };
    ipcMain.on("screenshot:region-select", onRegion);
    selWins.forEach((w) => w.on("closed", onClosed));
  });

  // 关闭所有选区窗口（无论结果如何）
  selWins.forEach((w) => {
    if (!w.isDestroyed()) {
      w.close();
    }
  });

  if (!result) {
    return null;
  }
  const { display, rect } = result;
  // 选区窗口已关闭后再截屏，避免遮罩入镜
  const thumb = await captureDisplay(display.id);
  const s = display.scaleFactor;
  const cropped = thumb.crop({
    x: Math.round(rect.x * s),
    y: Math.round(rect.y * s),
    width: Math.round(rect.width * s),
    height: Math.round(rect.height * s),
  });
  return cropped.toDataURL();
}

ipcMain.handle("screenshot:start", async (_event, { mode, displayIndex } = {}) => {
  try {
    if (mode === "fullscreen") {
      // 截指定显示器（displayIndex），单屏 dataURL（不拼接）
      const displays = screen.getAllDisplays();
      const display =
        displays[typeof displayIndex === "number" ? displayIndex : 0] ||
        screen.getPrimaryDisplay();
      const thumb = await captureDisplay(display.id);
      return { ok: true, dataURL: thumb.toDataURL() };
    }
    if (mode === "region") {
      const dataURL = await captureRegion();
      if (!dataURL) {
        return { ok: false, error: "cancelled" };
      }
      return { ok: true, dataURL };
    }
    return { ok: false, error: "unknown mode" };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});

// ─── 笔记文件系统 IPC（“我的笔记”：选目录 / 列笔记 / 读笔记）──────────────
ipcMain.handle("dialog:pickDirectory", async () => {
  const res = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  return res.canceled ? null : res.filePaths[0];
});

ipcMain.handle("fs:listNotes", async (_e, { dirPath } = {}) => {
  if (!dirPath) {
    return [];
  }
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const d of entries) {
    if (!d.isFile()) {
      continue;
    }
    const lower = d.name.toLowerCase();
    let ext = null;
    if (lower.endsWith(".excalidraw")) {
      ext = "excalidraw";
    } else if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
      ext = "md";
    }
    if (ext) {
      const fullPath = path.join(dirPath, d.name);
      let mtime = 0;
      try {
        mtime = fs.statSync(fullPath).mtimeMs;
      } catch {
        mtime = 0;
      }
      out.push({ name: d.name, path: fullPath, ext, mtime });
    }
  }
  return out;
});

ipcMain.handle("fs:readNote", async (_e, { filePath } = {}) => {
  if (!filePath) {
    return "";
  }
  return fs.promises.readFile(filePath, "utf8");
});

// 重命名笔记（同目录下改名）
ipcMain.handle("fs:renameNote", async (_e, { filePath, newName } = {}) => {
  if (!filePath || !newName) {
    return { ok: false, error: "missing arguments" };
  }
  const newPath = path.join(path.dirname(filePath), newName);
  try {
    await fs.promises.rename(filePath, newPath);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});

// 删除笔记（移到系统回收站，可恢复）
ipcMain.handle("fs:deleteNote", async (_e, { filePath } = {}) => {
  if (!filePath) {
    return { ok: false, error: "missing path" };
  }
  try {
    await shell.trashItem(filePath);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});
// 盒子（虚拟分组）：读写目录下 .notes-boxes.json，格式 { 盒子名: [笔记绝对路径,...] }
ipcMain.handle("notes:listBoxes", async (_e, { dirPath } = {}) => {
  if (!dirPath) {
    return {};
  }
  try {
    const text = await fs.promises.readFile(
      path.join(dirPath, ".notes-boxes.json"),
      "utf8",
    );
    return JSON.parse(text);
  } catch {
    return {};
  }
});

ipcMain.handle("notes:saveBoxes", async (_e, { dirPath, boxes } = {}) => {
  if (!dirPath) {
    return { ok: false, error: "missing dir" };
  }
  try {
    await fs.promises.writeFile(
      path.join(dirPath, ".notes-boxes.json"),
      JSON.stringify(boxes ?? {}, null, 2),
      "utf8",
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});
// 写笔记文件（保存 .md 编辑结果）
ipcMain.handle("fs:writeNote", async (_e, { filePath, content } = {}) => {
  if (!filePath) {
    return { ok: false, error: "missing path" };
  }
  try {
    await fs.promises.writeFile(filePath, content ?? "", "utf8");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
});
// ─── 笔记 IPC END ─────────────────────────────────────────────────────────
// 列出所有显示器（供渲染层动态生成"全屏 - 显示器N"选项）
ipcMain.handle("screen:listDisplays", () => {
  return screen.getAllDisplays().map((d, i) => ({
    index: i,
    name: d.label || `显示器 ${i + 1}`,
    width: d.size.width,
    height: d.size.height,
  }));
});

// ─── 截屏 END ────────────────────────────────────────────────────────────

// 覆盖 Excalidraw 用到的资源类型；其余一律按二进制流返回。
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
};

/**
 * 以 BUILD_DIR 为根提供静态服务，并做 SPA fallback：
 *   - 已存在的文件：按 MIME 流式返回
 *   - 不存在的、带扩展名的资源：404（避免把 .js 请求误回成 HTML）
 *   - 不存在的、无扩展名路由：回退到 index.html（前端路由 / 深链刷新）
 */
function createServer(rootDir) {
  return http.createServer((req, res) => {
    const pathname = decodeURIComponent(
      new URL(req.url, "http://127.0.0.1").pathname,
    );
    const filePath = path.join(rootDir, pathname);

    // 防路径穿越
    if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    const hasExtension = path.extname(pathname) !== "";

    fs.stat(filePath, (err, stats) => {
      if (!err && stats.isFile()) {
        res.setHeader(
          "Content-Type",
          MIME[path.extname(filePath).toLowerCase()] ||
            "application/octet-stream",
        );
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      if (hasExtension) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }

      // SPA fallback
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      fs.createReadStream(path.join(rootDir, "index.html")).pipe(res);
    });
  });
}

let mainWindow = null;
let serverUrl = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: "Excalidraw",
    icon: ICON,
    backgroundColor: "#ffffff",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  mainWindow.loadURL(serverUrl);

  // 应用内的外部链接用系统浏览器打开，而不是在窗口里跳走
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // 阻止主框架意外导航到非本地地址
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url !== serverUrl && !url.startsWith(`${serverUrl}/`)) {
      event.preventDefault();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// 单实例锁：固定端口下，第二个实例会与第一个抢端口。改为只允许一个实例，
// 第二个实例启动时聚焦已有窗口，而不是报端口占用错误。
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    startApp();
    registerShortcuts();
  });
}

function startApp() {
  const server = createServer(BUILD_DIR);
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      dialog.showErrorBox(
        "Excalidraw 无法启动",
        `本地服务端口 ${PORT} 已被其他程序占用，Excalidraw 无法启动。\n请释放该端口后重试。`,
      );
    } else {
      console.error("[excalidraw-desktop] server error:", err);
    }
    app.quit();
  });
  // 固定端口 → 固定 origin → 本地数据持久化；仅监听 127.0.0.1，不对外暴露
  server.listen(PORT, "127.0.0.1", () => {
    serverUrl = `http://127.0.0.1:${PORT}`;
    console.log(`[excalidraw-desktop] serving on ${serverUrl}`);
    createWindow();
  });
}

// 系统级全局快捷键（最小化/失焦也能触发）→ 通知渲染层执行对应动作
function registerShortcuts() {
  const ok = globalShortcut.register("Alt+X", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("screenshot:shortcut", { mode: "region" });
    }
  });
  if (!ok) {
    console.warn(
      "[excalidraw-desktop] Alt+X 注册失败（可能被其他程序占用）",
    );
  }
}

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  // macOS 上应用通常随 dock 存活；其余平台直接退出
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0 && serverUrl) {
    createWindow();
  }
});
