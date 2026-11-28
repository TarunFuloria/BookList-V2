export const ACCENTS = {
  green:     { name: "Forest",     l: "#1E6B57", d: "#4FB394", lInk: "#FFFFFF", dInk: "#08120F" },
  teal:      { name: "Teal",       l: "#0F7A86", d: "#4CC3CF", lInk: "#FFFFFF", dInk: "#08120F" },
  blue:      { name: "Ocean",      l: "#2160C4", d: "#6EA6F0", lInk: "#FFFFFF", dInk: "#08120F" },
  indigo:    { name: "Indigo",     l: "#4B48C6", d: "#9592F4", lInk: "#FFFFFF", dInk: "#08120F" },
  plum:      { name: "Plum",       l: "#8A3FA0", d: "#CB8EDC", lInk: "#FFFFFF", dInk: "#08120F" },
  rose:      { name: "Rose",       l: "#C2385A", d: "#F2819B", lInk: "#FFFFFF", dInk: "#08120F" },
  terracotta:{ name: "Terracotta", l: "#B4532A", d: "#EB9367", lInk: "#FFFFFF", dInk: "#08120F" },
  amber:     { name: "Amber",      l: "#9A6200", d: "#F0B23C", lInk: "#FFFFFF", dInk: "#08120F" },
  graphite:  { name: "Graphite",   l: "#3D4A55", d: "#AAB7C3", lInk: "#FFFFFF", dInk: "#08120F" }
};

export const BASE_COLORS = {
  light: {
    bg: "#F5F6F4",
    panel: "#FFFFFF",
    ink: "#16191A",
    muted: "#6B7270",
    line: "#E2E5E2",
    soft: "#ECEFEC",
    star: "#E2A21A",
    danger: "#B4412F",
    card: "#FFFFFF",
    shadow: "rgba(0, 0, 0, 0.06)",
    activeTabBg: "#FFFFFF"
  },
  dark: {
    bg: "#0F1211",
    panel: "#171B1A",
    ink: "#EEF1EF",
    muted: "#97A09C",
    line: "#2A302E",
    soft: "#222826",
    star: "#F2BC45",
    danger: "#E5735F",
    card: "#1E2321",
    shadow: "rgba(0, 0, 0, 0.4)",
    activeTabBg: "#222826"
  }
};

export function getThemeColors(themeMode = 'light', accentKey = 'green', systemDark = false) {
  const isDark = themeMode === 'dark' || (themeMode === 'auto' && systemDark);
  const base = isDark ? BASE_COLORS.dark : BASE_COLORS.light;
  const acc = ACCENTS[accentKey] || ACCENTS.green;
  
  return {
    isDark,
    ...base,
    accent: isDark ? acc.d : acc.l,
    accentInk: isDark ? acc.dInk : acc.lInk,
    accentName: acc.name
  };
}
