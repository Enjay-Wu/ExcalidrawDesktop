/** 笔记相关 portal 模块的主题色（portal 到 body，脱离 Excalidraw CSS 变量，需手动跟主题） */
export const noteColors = (isDark: boolean) => ({
  bg: isDark ? "#1e1e1e" : "#ffffff",
  text: isDark ? "#ececec" : "#1b1b1f",
  subText: isDark ? "#9a9a9a" : "#666666",
  border: isDark ? "#333333" : "#e0e0e0",
  cardBg: isDark ? "#2a2a2a" : "#ffffff",
  hover: isDark ? "#383838" : "#f0f0f0",
  thumbBg: isDark ? "rgba(255,255,255,0.05)" : "rgba(125,125,125,0.06)",
  inputBg: isDark ? "#2a2a2a" : "#ffffff",
  shadow: isDark
    ? "0 24px 70px rgba(0,0,0,0.55)"
    : "0 24px 70px rgba(0,0,0,0.35)",
  overlay: "rgba(0,0,0,0.32)",
  accent: "#6965db",
  accentText: "#ffffff",
  accentSoft: isDark ? "rgba(105,101,219,0.2)" : "rgba(105,101,219,0.12)",
});
