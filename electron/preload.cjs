// Excalidraw 桌面壳的 preload 脚本。
//
// 应用本身是纯前端，不需要 Node 能力（contextIsolation + sandbox 已开启）。
// 这里只做一件必要的事：接管原生文件拖放，阻止 Electron 把拖入的文件
// 当成导航（默认会跳到 file:// 导致白屏），从而让 Excalidraw 自身的 drop
// 处理（handleAppOnDrop）读取 dataTransfer.files，把 .excalidraw / 图片 /
// 库文件加载进画布。
window.addEventListener("dragover", (event) => {
  // 必须在 dragover 阶段就阻止默认行为，否则 Chromium 仍会触发文件导航
  event.preventDefault();
});
window.addEventListener("drop", (event) => {
  event.preventDefault();
  // 注意：不要 stopPropagation —— 事件需继续冒泡到 Excalidraw 容器，
  // 由 React 的 onDrop (handleAppOnDrop) 处理文件加载。
});

// 暴露截屏能力给渲染层（excalidraw-app）：window.desktop.screenshot(mode)
//   mode: "region"（拖框选区）| "fullscreen"（全屏）
//   返回 { ok, dataURL?, error? }（PNG dataURL）
// sandbox 下 require("electron") 仅返回安全子集（含 contextBridge / ipcRenderer）。
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  screenshot: (mode, displayIndex) =>
    ipcRenderer.invoke("screenshot:start", { mode, displayIndex }),
  listDisplays: () => ipcRenderer.invoke("screen:listDisplays"),
  // 主进程 globalShortcut 触发时回调（mode 来自快捷键，如 "region"）。返回取消订阅函数。
  onScreenshotShortcut: (cb) => {
    const handler = (_event, data) => cb(data?.mode);
    ipcRenderer.on("screenshot:shortcut", handler);
    return () => ipcRenderer.removeListener("screenshot:shortcut", handler);
  },
  // “我的笔记”：选目录 / 列笔记文件 / 读笔记文本
  pickDirectory: () => ipcRenderer.invoke("dialog:pickDirectory"),
  listNotes: (dirPath) => ipcRenderer.invoke("fs:listNotes", { dirPath }),
  readNote: (filePath) => ipcRenderer.invoke("fs:readNote", { filePath }),
  renameNote: (filePath, newName) =>
    ipcRenderer.invoke("fs:renameNote", { filePath, newName }),
  deleteNote: (filePath) =>
    ipcRenderer.invoke("fs:deleteNote", { filePath }),
  listBoxes: (dirPath) =>
    ipcRenderer.invoke("notes:listBoxes", { dirPath }),
  saveBoxes: (dirPath, boxes) =>
    ipcRenderer.invoke("notes:saveBoxes", { dirPath, boxes }),
  writeNote: (filePath, content) =>
    ipcRenderer.invoke("fs:writeNote", { filePath, content }),
});

// 未来若要打通主进程↔渲染进程（原生文件对话框、系统菜单交互），
// 通过 contextBridge 在此安全暴露 API，例如：
//   const { contextBridge, ipcRenderer } = require("electron");
//   contextBridge.exposeInMainWorld("desktop", {
//     openFile: () => ipcRenderer.invoke("dialog:openFile"),
//   });
