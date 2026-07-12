import React from "react";
import { createPortal } from "react-dom";

import { NotesPanel } from "./NotesPanel";

const closeBtn: React.CSSProperties = {
  border: "none",
  background: "transparent",
  cursor: "pointer",
  fontSize: 18,
  lineHeight: 1,
  color: "#1b1b1f",
  padding: "4px 10px",
  borderRadius: 6,
};

/**
 * “我的笔记”悬浮窗口：用 createPortal 渲染到 document.body，
 * 脱离 Excalidraw 容器的全局 CSS（它会把滚动条隐藏、并干扰自定义按钮）。
 */
export const NotesModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onOpenNote: (path: string, ext: "excalidraw" | "md") => void;
}> = ({ open, onClose, onOpenNote }) => {
  if (!open) {
    return null;
  }
  return createPortal(
    <>
      {/* 遮罩 */}
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.32)",
          zIndex: 1000,
        }}
      />
      {/* 悬浮窗口 */}
      <div
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(960px, 92vw)",
          height: "min(660px, 86vh)",
          background: "#ffffff",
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
            padding: "14px 18px",
            borderBottom: "1px solid #eee",
            flexShrink: 0,
          }}
        >
          <strong style={{ fontSize: 15 }}>我的笔记</strong>
          <button type="button" onClick={onClose} style={closeBtn} title="关闭">
            ✕
          </button>
        </header>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <NotesPanel
            onOpenNote={(p, e) => {
              onOpenNote(p, e);
              onClose();
            }}
          />
        </div>
      </div>
    </>,
    document.body,
  );
};
