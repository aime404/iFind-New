/**
 * Framework-agnostic Hybrid Premium + Futuristic design tokens for iFind.
 * Consumed by Web (apps/web), Admin (apps/admin), and React Native / Expo (apps/mobile).
 */

export const colors = {
  navy: {
    950: "#06101F",
    900: "#0B192C",
    800: "#0F213A",
  },
  electric: {
    700: "#1D4ED8",
    600: "#2563EB",
    500: "#3B82F6",
  },
  surface: {
    white: "#FFFFFF",
    soft: "#F4F8FF",
    tint: "#EBF2FF",
  },
  border: {
    subtle: "#E2E8F0",
    strong: "#CBD5E1",
  },
  text: {
    primary: "#0F172A",
    muted: "#475569",
    inverse: "#FFFFFF",
  },
  status: {
    emerald: "#059669",
    emeraldBg: "#ECFDF5",
    amber: "#D97706",
    amberBg: "#FFFBEB",
    crimson: "#DC2626",
    crimsonBg: "#FEF2F2",
    indigo: "#4F46E5",
    indigoBg: "#EEF2FF",
    slate: "#475569",
    slateBg: "#F1F5F9",
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 24,
  xl: 32,
  "2xl": 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
} as const;

export const typography = {
  fontFamily: {
    heading: "Plus Jakarta Sans, Inter, system-ui, sans-serif",
    body: "Inter, system-ui, sans-serif",
    mono: "JetBrains Mono, ui-monospace, monospace",
  },
  size: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    "2xl": 24,
    "3xl": 30,
  },
} as const;

export const tokens = {
  colors,
  spacing,
  radii,
  typography,
} as const;
