import React from "react";
import { createPortal } from "react-dom";

import { NotesPanel } from "./NotesPanel";
import { noteColors } from "./noteTheme";

export const NotesModal: React.FC<{
  open: boolean;
  isDark: boolean;
  onClose: () => void;
  onOpenNote: (path: string, ext: "excalidraw" | "md") => void;
}> = ({ open, isDark, onClose, onOpenNote }) => {
  if (!open) {
    return null;
  }
  const c = noteColors(isDark);
  return createPortal(
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: c.overlay,
          zIndex: 1000,
        }}
      />
      <div
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(960px, 92vw)",
          height: "min(660px, 86vh)",
          background: c.bg,
          color: c.text,
          borderRadius: 14,
          boxShadow: c.shadow,
          border: `1px solid ${c.border}`,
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
            borderBottom: `1px solid ${c.border}`,
            flexShrink: 0,
          }}
        >
          <strong style={{ fontSize: 15 }}>我的笔记</strong>
          <button
            type="button"
            onClick={onClose}
            title="关闭"
            style={{
              border: "none",
              background: "transparent",
              cursor: "pointer",
              fontSize: 18,
              lineHeight: 1,
              color: c.text,
              padding: "4px 10px",
              borderRadius: 6,
            }}
          >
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
            isDark={isDark}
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
