// “拆分文本框”工具：把当前选中的单个自由文本框，按行拆成多个独立文本框，
// 继承原样式并垂直堆叠在原位置。
//
// 背景：Excalidraw 的文本样式是元素级的（一个文本框只能一种颜色/字号/字体，
// 不支持选区级富文本）。拆分后每行成为独立元素，可单独修改样式，从而拼出
// “一段文字里有不同样式”的效果。
import { newTextElement, measureText } from "@excalidraw/element";
import { getFontString } from "@excalidraw/common";
import type { ExcalidrawTextElement, NonDeleted } from "@excalidraw/element/types";
import type { useExcalidrawAPI } from "@excalidraw/excalidraw";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";

// ExcalidrawImperativeAPI 没从 @excalidraw/excalidraw 公共导出，
// 用已导出的 useExcalidrawAPI 的返回类型推导（= ExcalidrawImperativeAPI | null）。
type ExcalidrawAPI = NonNullable<ReturnType<typeof useExcalidrawAPI>>;

/**
 * 取得当前选中的“恰好一个自由文本框”（type === "text" 且未绑定到形状）。
 * 不满足则返回 null。
 */
const getSingleFreeTextElement = (
  api: ExcalidrawAPI,
): NonDeleted<ExcalidrawTextElement> | null => {
  const elements = api.getSceneElements();
  const { selectedElementIds } = api.getAppState();
  const selected = elements.filter(
    (e) => !!selectedElementIds[e.id] && e.type === "text",
  ) as NonDeleted<ExcalidrawTextElement>[];
  if (selected.length !== 1) {
    return null;
  }
  const el = selected[0];
  // 排除绑定到形状的文本（解绑涉及容器联动，复杂，第一版不处理）
  if (el.containerId) {
    return null;
  }
  return el;
};

/**
 * 把选中的自由文本框按行拆成多个独立文本框。单行/空文本/未选中/多选时静默 noop。
 */
export const splitSelectedTextElement = (api: ExcalidrawAPI) => {
  const el = getSingleFreeTextElement(api);
  if (!el) {
    return;
  }

  const lines = el.originalText.split("\n").filter((line) => line.length > 0);
  // 只有一行（或全空）没有拆分意义
  if (lines.length < 2) {
    return;
  }

  const lineHeightPx = el.fontSize * el.lineHeight;
  const newElements = lines.map((line, i) =>
    newTextElement({
      text: line,
      x: el.x,
      y: el.y + i * lineHeightPx,
      // 继承原样式
      fontSize: el.fontSize,
      fontFamily: el.fontFamily,
      lineHeight: el.lineHeight,
      strokeColor: el.strokeColor,
      backgroundColor: el.backgroundColor,
      fillStyle: el.fillStyle,
      strokeWidth: el.strokeWidth,
      strokeStyle: el.strokeStyle,
      roughness: el.roughness,
      opacity: el.opacity,
      angle: el.angle,
      groupIds: el.groupIds,
      frameId: el.frameId,
      // 用 left/top 避免 newTextElement 内部的 position offset 叠加导致位移
      textAlign: "left",
      verticalAlign: "top",
    }),
  );

  // newTextElement 不设 fractional index（null），运行时由 Scene.replaceAllElements
  // 的 syncInvalidIndices 自动补齐；这里用断言满足 updateScene 的 Ordered 类型。
  const nextElements = [
    ...api.getSceneElements().filter((e) => e.id !== el.id),
    ...newElements,
  ] as unknown as ReturnType<ExcalidrawAPI["getSceneElements"]>;

  const nextSelectedIds: { [id: string]: true } = {};
  for (const e of newElements) {
    nextSelectedIds[e.id] = true;
  }

  api.updateScene({
    elements: nextElements,
    appState: { selectedElementIds: nextSelectedIds },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

/** predicate：是否处于“恰好选中一个可拆分的自由多行文本框”状态。 */
export const canSplitSelectedTextElement = (api: ExcalidrawAPI): boolean => {
  const el = getSingleFreeTextElement(api);
  if (!el) {
    return false;
  }
  return el.originalText.split("\n").filter((line) => line.length > 0).length >= 2;
};

/**
 * 把“当前正在编辑的文本框里被框选的一段文字”提取成一个独立文本框（继承样式，放在右侧）。
 *
 * 调用约定：调用方需先用 `textarea.value = remaining` + `dispatchEvent(new Event("input"))`
 * 让编辑器同步刷新 scene（删掉选中段），然后再调本函数 —— 这样拿到的 live 元素尺寸
 * 才是删除选中段之后的。全程同步，无竞态。
 */
export const splitSelectionFromEditingText = (
  api: ExcalidrawAPI,
  selectedText: string,
  selectionStart: number,
  originalText: string,
) => {
  const text = selectedText.trim();
  if (!text) {
    return;
  }
  const editing = api.getAppState().editingTextElement;
  if (!editing) {
    return;
  }
  // 编辑期间每次 onChange 都 newElementWith 出新对象，editingTextElement 引用已过期；
  // 按 id 从 scene 取 live 元素，拿最新的 x/y/width。
  const live = api.getSceneElements().find((e) => e.id === editing.id) as
    | NonDeleted<ExcalidrawTextElement>
    | undefined;
  if (!live) {
    return;
  }

  // 把新文本框放到“选中文字在原（完整）文本里的位置”，让选中文字原地变成独立文本框。
  // 选中起始前的文本：行号 = 其间换行数；本行前缀 = 最后一个换行后的字符。
  const before = originalText.slice(0, selectionStart);
  const lineIdx = (before.match(/\n/g) || []).length;
  const colPrefix = before.slice(before.lastIndexOf("\n") + 1);
  const prefixWidth = measureText(
    colPrefix,
    getFontString({ fontFamily: live.fontFamily, fontSize: live.fontSize }),
    live.lineHeight,
  ).width;
  const lineHeightPx = live.fontSize * live.lineHeight;

  const newEl = newTextElement({
    text,
    x: live.x + prefixWidth,
    y: live.y + lineIdx * lineHeightPx,
    fontSize: live.fontSize,
    fontFamily: live.fontFamily,
    lineHeight: live.lineHeight,
    strokeColor: live.strokeColor,
    backgroundColor: live.backgroundColor,
    fillStyle: live.fillStyle,
    strokeWidth: live.strokeWidth,
    strokeStyle: live.strokeStyle,
    roughness: live.roughness,
    opacity: live.opacity,
    angle: live.angle,
    groupIds: live.groupIds,
    frameId: live.frameId,
    textAlign: "left",
    verticalAlign: "top",
  });

  api.updateScene({
    elements: [...api.getSceneElements(), newEl],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
};

/**
 * 计算用于“占位”的空格串：宽度约等于选中文字。用它替换选中段（而非直接删除），
 * 可让原文本框里后面的文字保持原位、不前移，避免遮住新拆出的文本框。
 */
export const buildReplacementPlaceholder = (
  api: ExcalidrawAPI,
  selected: string,
): string => {
  const editing = api.getAppState().editingTextElement;
  if (!editing) {
    return "";
  }
  const live = api.getSceneElements().find((e) => e.id === editing.id) as
    | NonDeleted<ExcalidrawTextElement>
    | undefined;
  if (!live) {
    return "";
  }
  const font = getFontString({
    fontFamily: live.fontFamily,
    fontSize: live.fontSize,
  });
  const selWidth = measureText(selected, font, live.lineHeight).width;
  const spaceWidth = measureText(" ", font, live.lineHeight).width || 1;
  return " ".repeat(Math.max(0, Math.round(selWidth / spaceWidth)));
};
