/**
 * Unified Design System tokens shared across Web, Desktop (Electron), and Mobile (Capacitor).
 * Intentionally avoids generic neon/AI-blue palettes in favor of warm architectural stone
 * and restrained aviation amber accents.
 */

export type ThemeMode = "light" | "dark";

export interface ThemePalette {
  canvas: string;
  surface: string;
  surfaceElevated: string;
  surfaceHover: string;
  surfaceActive: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentText: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerHover: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
}

export const lightTheme: ThemePalette = {
  canvas: "#e9e9e6",
  surface: "#f6f6f4",
  surfaceElevated: "#ffffff",
  surfaceHover: "#eeeeea",
  surfaceActive: "#e5e5e0",
  border: "#dcdcd7",
  borderStrong: "#c8c8c1",
  text: "#181816",
  textSecondary: "#4a4a45",
  textMuted: "#73736c",
  accent: "#FF9000",
  accentHover: "#E68100",
  accentSoft: "rgba(255, 144, 0, 0.14)",
  accentText: "#C76E00",
  success: "#2f7d57",
  successSoft: "#e4f2eb",
  danger: "#b9382c",
  dangerHover: "#9e2d22",
  dangerSoft: "#fae8e6",
  warning: "#a16207",
  warningSoft: "#f7f0d4"
};

export const darkTheme: ThemePalette = {
  canvas: "#141413",
  surface: "#1c1c1a",
  surfaceElevated: "#242421",
  surfaceHover: "#2a2a26",
  surfaceActive: "#32322d",
  border: "#2e2e2a",
  borderStrong: "#3f3f39",
  text: "#ededeb",
  textSecondary: "#c2c2ba",
  textMuted: "#8c8c84",
  accent: "#FF9000",
  accentHover: "#FFA32B",
  accentSoft: "rgba(255, 144, 0, 0.16)",
  accentText: "#FFAD42",
  success: "#4fb481",
  successSoft: "rgba(79, 180, 129, 0.16)",
  danger: "#e06458",
  dangerHover: "#c95246",
  dangerSoft: "rgba(224, 100, 88, 0.16)",
  warning: "#d8a43b",
  warningSoft: "rgba(216, 164, 59, 0.16)"
};

export const themes: Record<ThemeMode, ThemePalette> = {
  light: lightTheme,
  dark: darkTheme
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999
} as const;
