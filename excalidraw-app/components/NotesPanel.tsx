import React, { useCallback, useEffect, useRef, useState } from "react";
import { exportToCanvas } from "@excalidraw/excalidraw";
import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import { noteColors } from "./noteTheme";

type NoteItem = {
  name: string;
  path: string;
  ext: "excalidraw" | "md";
  mtime: number;
};
type Boxes = Record<string, string[]>;

const NOTES_DIR_KEY = "excalidraw-notes-dir";

function formatTime(ms: number) {
  if (!ms) return "";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const NotesPanel: React.FC<{
  isDark: boolean;
  onOpenNote: (path: string, ext: "excalidraw" | "md") => void;
}> = ({ isDark, onOpenNote }) => {
  const c = noteColors(isDark);
  const [dir, setDir] = useState<string | null>(() =>
    localStorage.getItem(NOTES_DIR_KEY),
  );
  const [items, setItems] = useState<NoteItem[]>([]);
  const [boxes, setBoxes] = useState<Boxes>({});
  const [selectedBox, setSelectedBox] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [addingBox, setAddingBox] = useState(false);
  const [newBoxName, setNewBoxName] = useState("");
  const [loading, setLoading] = useState(false);
  const [renaming, setRenaming] = useState<NoteItem | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const reloadNotes = useCallback((d: string | null) => {
    if (!d) {
      setItems([]);
      return;
    }
    setLoading(true);
    window.desktop?.listNotes?.(d).then((list) => {
      setItems(
        (list || []).slice().sort((a, b) => (b.mtime || 0) - (a.mtime || 0)),
      );
      setLoading(false);
    });
  }, []);

  const reloadBoxes = useCallback(async (d: string | null) => {
    if (!d) {
      setBoxes({});
      return;
    }
    const b = await window.desktop?.listBoxes?.(d);
    setBoxes(b || {});
  }, []);

  const persistBoxes = useCallback(
    async (next: Boxes) => {
      setBoxes(next);
      if (dir) {
        await window.desktop?.saveBoxes?.(dir, next);
      }
    },
    [dir],
  );

  useEffect(() => {
    reloadNotes(dir);
    reloadBoxes(dir);
  }, [dir, reloadNotes, reloadBoxes]);

  useEffect(() => {
    if (!dir || items.length === 0) return;
    const validPaths = new Set(items.map((it) => it.path));
    let changed = false;
    const next: Boxes = {};
    for (const [name, paths] of Object.entries(boxes)) {
      const filtered = paths.filter((p) => validPaths.has(p));
      if (filtered.length !== paths.length) changed = true;
      if (filtered.length > 0) next[name] = filtered;
    }
    if (changed) {
      setBoxes(next);
      window.desktop?.saveBoxes?.(dir, next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, dir]);

  const pickDir = async () => {
    const d = await window.desktop?.pickDirectory?.();
    if (d) {
      setDir(d);
      localStorage.setItem(NOTES_DIR_KEY, d);
      setSelectedBox(null);
    }
  };

  const createBox = () => {
    const n = newBoxName.trim();
    if (!n || boxes[n]) {
      setAddingBox(false);
      setNewBoxName("");
      return;
    }
    persistBoxes({ ...boxes, [n]: [] });
    setAddingBox(false);
    setNewBoxName("");
  };

  const toggleNoteInBox = (boxName: string, notePath: string) => {
    const list = boxes[boxName] || [];
    const next = list.includes(notePath)
      ? list.filter((p) => p !== notePath)
      : [...list, notePath];
    persistBoxes({ ...boxes, [boxName]: next });
  };

  const deleteBox = (name: string) => {
    if (!window.confirm(`删除盒子“${name}”？（笔记文件不受影响）`)) return;
    const next = { ...boxes };
    delete next[name];
    persistBoxes(next);
    if (selectedBox === name) setSelectedBox(null);
  };

  const startRename = (item: NoteItem) => {
    setRenaming(item);
    setRenameValue(item.name);
  };
  const cancelRename = () => setRenaming(null);
  const confirmRename = async () => {
    const item = renaming;
    const newName = renameValue.trim();
    setRenaming(null);
    if (!item || !newName || newName === item.name) return;
    const res = await window.desktop?.renameNote?.(item.path, newName);
    if (!res?.ok) {
      window.alert("重命名失败：" + (res?.error || ""));
      return;
    }
    const idx = item.path.lastIndexOf(item.name);
    if (idx >= 0) {
      const newPath = item.path.substring(0, idx) + newName;
      const next: Boxes = {};
      for (const [boxName, paths] of Object.entries(boxes)) {
        next[boxName] = paths.map((p) => (p === item.path ? newPath : p));
      }
      persistBoxes(next);
    }
    reloadNotes(dir);
  };

  const remove = async (item: NoteItem) => {
    if (!window.confirm(`确定把“${item.name}”移到回收站？`)) return;
    const res = await window.desktop?.deleteNote?.(item.path);
    if (!res?.ok) {
      window.alert("删除失败：" + (res?.error || ""));
      return;
    }
    reloadNotes(dir);
  };

  const q = searchQuery.trim().toLowerCase();
  const visibleItems = (
    selectedBox
      ? items.filter((it) => (boxes[selectedBox] || []).includes(it.path))
      : items
  ).filter((it) => !q || it.name.toLowerCase().includes(q));

  const btnStyle: React.CSSProperties = {
    padding: "6px 12px",
    border: `1px solid ${c.border}`,
    borderRadius: 6,
    background: c.bg,
    color: c.text,
    cursor: "pointer",
    font: "12px system-ui, sans-serif",
  };
  const miniBtn: React.CSSProperties = {
    border: "none",
    background: c.hover,
    cursor: "pointer",
    padding: "4px 7px",
    fontSize: 13,
    lineHeight: 1,
    borderRadius: 5,
    flexShrink: 0,
  };
  const tagStyle = (active: boolean): React.CSSProperties => ({
    padding: "4px 10px",
    border: `1px solid ${active ? c.accent : c.border}`,
    borderRadius: 14,
    background: active ? c.accent : c.bg,
    color: active ? c.accentText : c.text,
    cursor: "pointer",
    font: "12px system-ui, sans-serif",
    whiteSpace: "nowrap",
  });

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: 14,
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <style>{`
        .notes-scroll { scrollbar-width: auto !important; }
        .notes-scroll::-webkit-scrollbar { width: 10px; -webkit-appearance: none; display: block !important; }
        .notes-scroll::-webkit-scrollbar-thumb { background: ${isDark ? "#444" : "rgba(125,125,125,0.45)"}; border-radius: 5px; }
        .notes-scroll::-webkit-scrollbar-track { background: transparent; }
      `}</style>

      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <button type="button" onClick={pickDir} style={btnStyle}>
          选择目录
        </button>
        {dir && (
          <span
            style={{
              fontSize: 11,
              opacity: 0.7,
              wordBreak: "break-all",
              flex: 1,
            }}
          >
            {dir}
          </span>
        )}
      </div>

      {dir && (
        <input
          type="text"
          placeholder="🔍 搜索笔记名称…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            padding: "6px 10px",
            border: `1px solid ${c.border}`,
            borderRadius: 6,
            fontSize: 12,
            outline: "none",
            flexShrink: 0,
            boxSizing: "border-box",
            background: c.inputBg,
            color: c.text,
          }}
        />
      )}

      {dir && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            flexShrink: 0,
            alignItems: "center",
          }}
        >
          <button
            type="button"
            style={tagStyle(selectedBox === null)}
            onClick={() => setSelectedBox(null)}
          >
            全部({items.length})
          </button>
          {Object.keys(boxes).map((name) => (
            <span
              key={name}
              style={{ display: "inline-flex", alignItems: "center" }}
            >
              <button
                type="button"
                style={tagStyle(selectedBox === name)}
                onClick={() => setSelectedBox(name)}
              >
                {name}({(boxes[name] || []).length})
              </button>
              <button
                type="button"
                title="删除盒子"
                onClick={() => deleteBox(name)}
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  color: "#d33",
                  fontSize: 12,
                  padding: "0 2px",
                }}
              >
                ×
              </button>
            </span>
          ))}
          {addingBox ? (
            <input
              value={newBoxName}
              autoFocus
              placeholder="盒子名"
              onChange={(e) => setNewBoxName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  createBox();
                } else if (e.key === "Escape") {
                  setAddingBox(false);
                  setNewBoxName("");
                }
              }}
              onBlur={createBox}
              style={{
                padding: "4px 8px",
                fontSize: 12,
                border: `1px solid ${c.accent}`,
                borderRadius: 14,
                outline: "none",
                width: 90,
                background: c.inputBg,
                color: c.text,
              }}
            />
          ) : (
            <button
              type="button"
              style={tagStyle(false)}
              onClick={() => setAddingBox(true)}
            >
              ➕ 新建盒子
            </button>
          )}
        </div>
      )}

      {!dir && (
        <div style={{ opacity: 0.6, fontSize: 12 }}>
          请选择存放笔记的目录（支持 .excalidraw 和 .md）
        </div>
      )}
      {loading && <div style={{ opacity: 0.6, fontSize: 12 }}>加载中…</div>}
      {!loading && dir && visibleItems.length === 0 && (
        <div style={{ opacity: 0.6, fontSize: 12 }}>
          {selectedBox ? "该盒子里没有笔记" : "该目录下没有 .excalidraw / .md 文件"}
        </div>
      )}

      <div
        className="notes-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
          gap: 12,
          alignContent: "start",
        }}
      >
        {visibleItems.map((it) => (
          <NoteCard
            key={it.path}
            item={it}
            boxes={boxes}
            renaming={renaming}
            renameValue={renameValue}
            onRenameChange={setRenameValue}
            onStartRename={startRename}
            onConfirmRename={confirmRename}
            onCancelRename={cancelRename}
            onOpenNote={onOpenNote}
            onDelete={() => remove(it)}
            onToggleBox={(boxName) => toggleNoteInBox(boxName, it.path)}
            isDark={isDark}
          />
        ))}
      </div>
    </div>
  );
};

const NoteCard: React.FC<{
  item: NoteItem;
  boxes: Boxes;
  renaming: NoteItem | null;
  renameValue: string;
  onRenameChange: (v: string) => void;
  onStartRename: (item: NoteItem) => void;
  onConfirmRename: () => void;
  onCancelRename: () => void;
  onOpenNote: (path: string, ext: "excalidraw" | "md") => void;
  onDelete: () => void;
  onToggleBox: (boxName: string) => void;
  isDark: boolean;
}> = ({
  item,
  boxes,
  renaming,
  renameValue,
  onRenameChange,
  onStartRename,
  onConfirmRename,
  onCancelRename,
  onOpenNote,
  onDelete,
  onToggleBox,
  isDark,
}) => {
  const c = noteColors(isDark);
  const [thumb, setThumb] = useState<string | null>(null);
  const [boxMenuOpen, setBoxMenuOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isRenaming = renaming?.path === item.path;
  const itemBoxes = Object.keys(boxes).filter((b) =>
    (boxes[b] || []).includes(item.path),
  );

  useEffect(() => {
    if (item.ext !== "excalidraw" || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      async (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        try {
          const text = await window.desktop?.readNote?.(item.path);
          if (!text) return;
          const blob = new Blob([text], { type: "application/json" });
          const data = await loadFromBlob(blob, null, null);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const canvas = await exportToCanvas({
            elements: data.elements,
            appState: data.appState,
            files: data.files as any,
            maxWidthOrHeight: 400,
          } as any);
          setThumb(canvas.toDataURL("image/png"));
        } catch {
          setThumb(null);
        }
      },
      { root: null, threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [item]);

  useEffect(() => {
    if (isRenaming && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isRenaming]);

  const boxNames = Object.keys(boxes);

  return (
    <div
      style={{
        border: `1px solid ${c.border}`,
        borderRadius: 10,
        overflow: "hidden",
        background: c.cardBg,
        display: "flex",
        flexDirection: "column",
        height: 220,
        position: "relative",
      }}
    >
      {itemBoxes.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: 6,
            left: 6,
            display: "flex",
            gap: 4,
            zIndex: 2,
          }}
        >
          {itemBoxes.map((b) => (
            <span
              key={b}
              style={{
                background: c.accent,
                color: c.accentText,
                fontSize: 10,
                padding: "1px 6px",
                borderRadius: 8,
              }}
            >
              {b}
            </span>
          ))}
        </div>
      )}

      <div
        ref={ref}
        onDoubleClick={() => !isRenaming && onOpenNote(item.path, item.ext)}
        title="双击打开"
        style={{
          width: "100%",
          flex: 1,
          minHeight: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: c.thumbBg,
          color: c.subText,
          fontSize: 12,
          cursor: "pointer",
        }}
      >
        {item.ext === "excalidraw" ? (
          thumb ? (
            <img
              src={thumb}
              style={{
                maxWidth: "100%",
                maxHeight: "100%",
                objectFit: "contain",
              }}
            />
          ) : (
            "加载中…"
          )
        ) : (
          "📄 Markdown"
        )}
      </div>

      <div
        style={{
          padding: "6px 8px",
          borderTop: `1px solid ${c.border}`,
          background: c.cardBg,
          flexShrink: 0,
        }}
      >
        {isRenaming ? (
          <input
            ref={inputRef}
            value={renameValue}
            onChange={(e) => onRenameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onConfirmRename();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onCancelRename();
              }
            }}
            onBlur={onCancelRename}
            style={{
              width: "100%",
              fontSize: 11,
              padding: "3px 5px",
              border: `1px solid ${c.accent}`,
              borderRadius: 4,
              boxSizing: "border-box",
              outline: "none",
              background: c.inputBg,
              color: c.text,
            }}
          />
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span
              style={{
                fontSize: 11,
                flex: 1,
                minWidth: 0,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
              title={item.name}
            >
              {item.name}
            </span>
            <button
              type="button"
              onClick={() => setBoxMenuOpen((v) => !v)}
              title="放入盒子"
              style={{
                border: "none",
                background: c.hover,
                cursor: "pointer",
                padding: "4px 7px",
                fontSize: 13,
                lineHeight: 1,
                borderRadius: 5,
                flexShrink: 0,
              }}
            >
              📦
            </button>
            <button
              type="button"
              onClick={() => onStartRename(item)}
              title="重命名"
              style={{
                border: "none",
                background: c.hover,
                cursor: "pointer",
                padding: "4px 7px",
                fontSize: 13,
                lineHeight: 1,
                borderRadius: 5,
                flexShrink: 0,
              }}
            >
              ✏️
            </button>
            <button
              type="button"
              onClick={onDelete}
              title="删除（移到回收站）"
              style={{
                border: "none",
                background: c.hover,
                cursor: "pointer",
                padding: "4px 7px",
                fontSize: 13,
                lineHeight: 1,
                borderRadius: 5,
                flexShrink: 0,
              }}
            >
              🗑
            </button>
          </div>
        )}
        <div style={{ fontSize: 10, opacity: 0.55, marginTop: 4 }}>
          {formatTime(item.mtime)}
        </div>
      </div>

      {boxMenuOpen && (
        <div
          style={{
            position: "absolute",
            bottom: 52,
            right: 8,
            background: c.cardBg,
            border: `1px solid ${c.border}`,
            borderRadius: 8,
            boxShadow: c.shadow,
            zIndex: 5,
            minWidth: 120,
            padding: 4,
          }}
        >
          {boxNames.length === 0 && (
            <div
              style={{
                fontSize: 11,
                opacity: 0.6,
                padding: "6px 8px",
                color: c.subText,
              }}
            >
              先在顶部新建盒子
            </div>
          )}
          {boxNames.map((b) => {
            const inBox = (boxes[b] || []).includes(item.path);
            return (
              <button
                key={b}
                type="button"
                onClick={() => onToggleBox(b)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "6px 8px",
                  border: "none",
                  background: inBox ? c.accentSoft : "transparent",
                  color: c.text,
                  font: "12px system-ui, sans-serif",
                  cursor: "pointer",
                  borderRadius: 4,
                }}
              >
                {inBox ? "✓ " : ""}
                {b}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setBoxMenuOpen(false)}
            style={{
              display: "block",
              width: "100%",
              textAlign: "center",
              padding: "4px",
              border: "none",
              background: "transparent",
              color: c.subText,
              font: "11px system-ui, sans-serif",
              cursor: "pointer",
              marginTop: 2,
            }}
          >
            关闭
          </button>
        </div>
      )}
    </div>
  );
};
