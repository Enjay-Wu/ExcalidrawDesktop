import React, { useEffect, useRef, useState } from "react";
import { marked } from "marked";

/**
 * Markdown 编辑器层：覆盖白板区域（不弹窗口），类似 VSCode 编辑 md。
 * 左侧编辑（textarea）+ 右侧实时预览（marked 渲染）+ 保存。
 * 用 Excalidraw CSS 变量，自动跟随 light/dark 主题。
 */
export const MdEditorLayer: React.FC<{
  path: string;
  initialContent: string;
  onClose: () => void;
}> = ({ path, initialContent, onClose }) => {
  const [content, setContent] = useState(initialContent);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setContent(initialContent);
  }, [path, initialContent]);

  // 拦截 textarea 滚轮：手动滚动 scrollTop，阻止事件传播到 Excalidraw（白板）
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) {
      return;
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      ta.scrollTop += e.deltaY;
    };
    ta.addEventListener("wheel", onWheel, { passive: false });
    return () => ta.removeEventListener("wheel", onWheel);
  }, []);

  const name =
    path
      .split(/[\\/]/)
      .pop()
      ?.replace(/\.(md|markdown)$/i, "") || "Markdown";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const html = marked.parse(content, { async: false }) as string;

  const save = async () => {
    const res = await window.desktop?.writeNote?.(path, content);
    if (!res?.ok) {
      window.alert("保存失败：" + (res?.error || ""));
    }
  };

  return (
    <div
      onWheel={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        top: 56,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 50,
        background: "var(--island-bg-color, #fff)",
        color: "var(--text-primary-color, #1b1b1f)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 16px",
          borderBottom: "1px solid var(--default-border-color, #eee)",
          flexShrink: 0,
          background: "rgba(125,125,125,0.06)",
        }}
      >
        <strong style={{ fontSize: 14 }}>📄 {name}</strong>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            onClick={save}
            style={{
              padding: "6px 16px",
              border: "none",
              borderRadius: 6,
              background: "#6965db",
              color: "#fff",
              cursor: "pointer",
              font: "12px system-ui, sans-serif",
            }}
          >
            💾 保存
          </button>
          <button
            type="button"
            onClick={onClose}
            title="关闭"
            style={{
              padding: "6px 10px",
              border: "none",
              background: "transparent",
              color: "var(--text-primary-color, #1b1b1f)",
              cursor: "pointer",
              fontSize: 16,
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>
      </header>
      <div style={{ flex: 1, minHeight: 0, display: "flex", overflow: "hidden" }}>
        <textarea
          ref={taRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          spellCheck={false}
          placeholder="在此编辑 Markdown…"
          style={{
            flex: 1,
            minWidth: 0,
            resize: "none",
            border: "none",
            borderRight: "1px solid var(--default-border-color, #eee)",
            padding: 16,
            font: "14px/1.6 'Consolas', 'Monaco', 'Courier New', monospace",
            outline: "none",
            boxSizing: "border-box",
            background: "transparent",
            color: "var(--text-primary-color, #1b1b1f)",
          }}
        />
        <div
          className="md-preview"
          dangerouslySetInnerHTML={{ __html: html }}
          style={{
            flex: 1,
            minWidth: 0,
            overflowY: "auto",
            padding: 16,
            font: "15px/1.7 system-ui, sans-serif",
            color: "var(--text-primary-color, #1b1b1f)",
          }}
        />
      </div>
    </div>
  );
};
