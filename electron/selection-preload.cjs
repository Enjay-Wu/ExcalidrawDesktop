// 截屏选区窗口的 preload：把用户拖出的矩形回传主进程。
//   submit(rect) —— rect = { x, y, width, height }（CSS 像素），或 null 表示取消（Esc/右键/面积过小）
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("selection", {
  submit: (rect) => ipcRenderer.send("screenshot:region-select", rect ?? null),
});
