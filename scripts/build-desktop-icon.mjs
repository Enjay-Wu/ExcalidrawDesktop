// 从 Excalidraw 矢量 logo（favicon.svg，矢量源最清晰）渲染多尺寸 PNG，
// 合成为 Windows 多尺寸 .ico，供 electron-builder 打包和 Electron 窗口使用。
//
// 用法：node scripts/build-desktop-icon.mjs
// 产物：electron/build/icon.ico
import sharp from "sharp";
import pngToIco from "png-to-ico";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

// 候选源：优先矢量 svg（任意尺寸清晰），回退到 512 光栅 png。
const SOURCES = [
  path.join(root, "excalidraw-app", "build", "favicon.svg"),
  path.join(root, "public", "favicon.svg"),
  path.join(root, "excalidraw-app", "build", "android-chrome-512x512.png"),
  path.join(root, "public", "android-chrome-512x512.png"),
];
const OUT = path.join(root, "electron", "build", "icon.ico");
// Windows 标准 + 常用任务栏/资源管理器尺寸
const SIZES = [16, 24, 32, 48, 64, 128, 256];

async function pickSource() {
  for (const s of SOURCES) {
    try {
      await sharp(s).metadata();
      return s;
    } catch {
      // 当前源不可用，尝试下一个
    }
  }
  throw new Error("No usable icon source found (need favicon.svg or a 512px png).");
}

const source = await pickSource();
console.log(`[icon] source: ${path.relative(root, source)}`);

const pngs = await Promise.all(
  SIZES.map((size) =>
    sharp(source)
      .resize(size, size, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer(),
  ),
);

const ico = await pngToIco(pngs);
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, ico);
console.log(
  `[icon] wrote ${path.relative(root, OUT)} ` +
    `(${SIZES.join(", ")}px, ${(ico.length / 1024).toFixed(1)}KB)`,
);
