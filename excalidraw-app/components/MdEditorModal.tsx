import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { marked } from "marked";

/**
 * Markdown 编辑器悬浮窗口：左侧编辑（textarea）+ 右侧预览（marked 渲染）+ 保存。
 * 用 createPortal 渲染到 body，脱离 Excalidraw CSS。
 */
export const MdEditorModal: React.FC<{
  open: boolean;
  path: string | null;
  initialContent: string;
  onClose: () => void;
}> = ({ open, path, initialContent, onClose }) => {
  const [content, setContent] = useState(initialContent);

  // 打开不同文件时刷新内容
  useEffect(() => {
    setContent(initialContent);
  }, [path, initialContent]);

  if (!open || !path) {
    return null;
  }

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
      return;
    }
    onClose();
  };

  return createPortal(
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.32)",
          zIndex: 1000,
        }}
      />
      <div
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(1000px, 94vw)",
          height: "min(700px, 88vh)",
          background: "#fff",
          color: "#1b1b1f",
          borderRadius: 14,
          boxShadow: "0 24px 70px rgba(0,0,0,0.35)",
          border: "1px solid rgba(0,0,0,0.08)",
          zIndex: 1001,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 18px",
            borderBottom: "1px solid #eee",
            flexShrink: 0,
          }}
        >
          <strong style={{ fontSize: 15 }}>📄 {name}</strong>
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
                padding: "4px 10px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                fontSize: 16,
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          </div>
        </header>
        {/* 编辑 + 预览 */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            overflow: "hidden",
          }}
        >
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            spellCheck={false}
            placeholder="在此编辑 Markdown…"
            style={{
              flex: 1,
              minWidth: 0,
              resize: "none",
              border: "none",
              borderRight: "1px solid #eee",
              padding: 14,
              font: "13px/1.6 'Consolas', 'Monaco', 'Courier New', monospace",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
          <div
            className="md-preview"
            dangerouslySetInnerHTML={{ __html: html }}
            style={{
              flex: 1,
              minWidth: 0,
              overflowY: "auto",
              padding: 14,
              font: "14px/1.7 system-ui, sans-serif",
            }}
          />
        </div>
      </div>
    </>,
    document.body,
  );
};
