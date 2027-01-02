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
  surfaceSubtle: string;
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
  accentBorder: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerHover: string;
  dangerSoft: string;
  dangerBorder: string;
  warning: string;
  warningSoft: string;
}

export const THEME_CSS_VAR_MAP: Record<keyof ThemePalette, `--${string}`> = {
  canvas: "--canvas",
  surface: "--surface",
  surfaceElevated: "--surface-elevated",
  surfaceSubtle: "--surface-subtle",
  surfaceHover: "--surface-hover",
  surfaceActive: "--surface-active",
  border: "--border",
  borderStrong: "--border-strong",
  text: "--text",
  textSecondary: "--text-secondary",
  textMuted: "--text-muted",
  accent: "--accent",
  accentHover: "--accent-hover",
  accentSoft: "--accent-soft",
  accentText: "--accent-text",
  accentBorder: "--accent-border",
  success: "--success",
  successSoft: "--success-soft",
  danger: "--danger",
  dangerHover: "--danger-hover",
  dangerSoft: "--danger-soft",
  dangerBorder: "--danger-border",
  warning: "--warning",
  warningSoft: "--warning-soft"
};

export const lightTheme: ThemePalette = {
  canvas: "#ecece8",
  surface: "#f7f7f4",
  surfaceElevated: "#fcfcfa",
  surfaceSubtle: "#f1f1ed",
  surfaceHover: "#eaeae5",
  surfaceActive: "#e2e2dc",
  border: "#dcdcd6",
  borderStrong: "#c6c6be",
  text: "#181816",
  textSecondary: "#484843",
  textMuted: "#676760",
  accent: "#FF9000",
  accentHover: "#E68100",
  accentSoft: "rgba(255, 144, 0, 0.13)",
  accentText: "#B86200",
  accentBorder: "rgba(230, 129, 0, 0.38)",
  success: "#24724c",
  successSoft: "rgba(36, 114, 76, 0.12)",
  danger: "#b9382c",
  dangerHover: "#9e2d22",
  dangerSoft: "rgba(185, 56, 44, 0.11)",
  dangerBorder: "rgba(185, 56, 44, 0.34)",
  warning: "#9a5d07",
  warningSoft: "rgba(154, 93, 7, 0.12)"
};

export const darkTheme: ThemePalette = {
  canvas: "#141413",
  surface: "#1c1c1a",
  surfaceElevated: "#242421",
  surfaceSubtle: "#1f1f1d",
  surfaceHover: "#2a2a26",
  surfaceActive: "#32322d",
  border: "#2e2e2a",
  borderStrong: "#3f3f39",
  text: "#ededeb",
  textSecondary: "#c2c2ba",
  textMuted: "#919189",
  accent: "#FF9000",
  accentHover: "#FFA32B",
  accentSoft: "rgba(255, 144, 0, 0.16)",
  accentText: "#FFAD42",
  accentBorder: "rgba(255, 144, 0, 0.42)",
  success: "#4fb481",
  successSoft: "rgba(79, 180, 129, 0.16)",
  danger: "#e06458",
  dangerHover: "#c95246",
  dangerSoft: "rgba(224, 100, 88, 0.16)",
  dangerBorder: "rgba(224, 100, 88, 0.42)",
  warning: "#d8a43b",
  warningSoft: "rgba(216, 164, 59, 0.16)"
};

export const themes: Record<ThemeMode, ThemePalette> = {
  light: lightTheme,
  dark: darkTheme
};

export function getThemeCssVars(mode: ThemeMode): Record<string, string> {
  const palette = themes[mode];
  const vars: Record<string, string> = {};
  for (const key of Object.keys(THEME_CSS_VAR_MAP) as Array<keyof ThemePalette>) {
    vars[THEME_CSS_VAR_MAP[key]] = palette[key];
  }
  return vars;
}

export function applyThemeCssVars(
  mode: ThemeMode,
  target: { style: { setProperty(name: string, value: string): void } }
): void {
  const palette = themes[mode];
  for (const key of Object.keys(THEME_CSS_VAR_MAP) as Array<keyof ThemePalette>) {
    target.style.setProperty(THEME_CSS_VAR_MAP[key], palette[key]);
  }
  target.style.setProperty("color-scheme", mode);
}

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999
} as const;
