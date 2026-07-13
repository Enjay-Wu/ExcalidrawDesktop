# Excalidraw 桌面版

基于 [Excalidraw](https://excalidraw.com) 白板工具，封装为 **Windows 桌面应用**（Electron），脱离浏览器，双击即用。

## ✨ 功能

### 核心白板
- 手绘风格画板：形状 / 箭头 / 线条 / 文字 / 图片 / 自由绘制
- 导出 PNG / SVG / `.excalidraw`
- 本地自动保存（IndexedDB，重启不丢）
- 手绘字体（断网自动 fallback 到本地字体）
- 命令面板、搜索、偏好设置、主题切换、多语言
- 笔记管理、模糊查询

![主页](assets/主页面.png)

### 桌面化定制
- **Electron 桌面应用**：双击 exe 运行，无需浏览器
- **拖拽打开**：把 `.excalidraw` 文件拖到窗口直接加载
- **单实例**：重复打开聚焦已有窗口


### 📒 我的笔记（笔记管理）
右上角 📒 → 悬浮窗口：
- 选目录扫描 `.excalidraw` + `.md` 文件
- **方形卡片网格**，缩略图预览（滚动可见时懒加载），按修改时间倒序
- **模糊搜索**笔记名称（实时过滤）
- **盒子**（虚拟分组）：新建盒子，把笔记放入盒子，按盒子筛选；一个笔记可属多个盒子；删除盒子不影响笔记文件
- **重命名** / **删除**（移到系统回收站，可恢复）
- **双击卡片打开**：`.excalidraw` 加载到画布 / `.md` 作为文本元素打开
- 盒子配置存在笔记目录的 `.notes-boxes.json`，笔记文件不移动
![笔记盒子](assets/盒子方式管理笔记.png)

### 📷 截屏
右上角 📷 按钮或全局快捷键 **Alt+X**（最小化也能触发）：
- **区域截屏**：拖框选区 → 微信风格二次调整（拖手柄缩放 / 拖选框移动 / 重画）→ ✓ 确认 / ✗ 丢弃（Esc）
- **全屏截屏**：截取整个屏幕
- **多显示器**支持：任意屏拖框 / 全屏拼接所有屏
- 截图直接**插入画布**，可继续标注、移动、缩放
![截屏](assets/快速全局截屏插入.png)

### 文本操作
- **新建**（汉堡菜单 ☰ → 新建）：清空画布开始新绘制
- **拆分文本框**（`Alt+Shift+D`）：编辑文本框时选中一段文字 → 拆成独立文本框（原地 + 空格占位避免后面文字前移遮挡），用于给文字不同部分单独设置颜色 / 字号 / 字体

## 🚀 快速开始

### 1.源码构建

#### 环境要求
- Node.js ≥ 18
- Yarn 1.22

#### 开发运行
```bash
yarn install
yarn dev:desktop   # 构建前端 + 生成图标 + 启动桌面应用
```

#### 打包成 exe
```bash
yarn build:desktop   # 输出到 desktop-release/
```
产物：
- `Excalidraw Setup 1.0.0.exe` — 安装版（**可选择安装位置**）
- `Excalidraw 1.0.0.exe` — 免安装版（双击即用）

### 2.直接安装
在release里有打包好的exe安装包
- `Excalidraw Setup 1.0.0.exe` — 安装版（**可选择安装位置**）
- `Excalidraw 1.0.0.exe` — 免安装版（双击即用）

## 🏗️ 技术栈
- **Electron 43** + **electron-builder**（桌面壳 + 打包）
- **Excalidraw**（React 白板库）
- **Vite**（前端构建）
- **Yarn workspaces**（monorepo）

## 📁 项目结构
```
electron/                  Electron 主进程
  main.cjs                 主进程：本地 http 服务器 / 截屏 / 笔记 IPC / 单实例 / 全局快捷键
  preload.cjs              渲染层 IPC 桥（contextBridge）
  selection/selection.html 区域截屏选区窗口（拖框 / 调整 / 确认）
  selection-preload.cjs    选区窗口 IPC
excalidraw-app/            Excalidraw 应用层（React）
  App.tsx                  主组件（截屏 / 笔记 / 拆分等定制入口）
  components/
    NotesPanel.tsx         笔记面板（卡片 / 搜索 / 盒子 / 重命名 / 删除）
    NotesModal.tsx         笔记悬浮窗口（createPortal）
    AppMainMenu.tsx        汉堡菜单（精简定制）
  splitTextElement.ts      拆分文本框逻辑
scripts/
  build-desktop-icon.mjs   从矢量 logo 生成多尺寸 .ico
packages/                  Excalidraw 核心库（@excalidraw/*，未改动）
```

## ⚠️ 注意
- **数据持久化**依赖固定端口（53217）的本地 http 服务器 —— 不要改成动态端口或 `file://`（实测会导致 IndexedDB 数据丢失）。
- **打包前**先关闭运行中的 Excalidraw，否则 exe 文件被锁导致打包卡住。
- **中国大陆网络**：下载 Electron / electron-builder 工具链需用镜像：
  ```bash
  ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
  ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
  yarn build:desktop
  ```

## 📄 许可证
继承自 Excalidraw（MIT）。
