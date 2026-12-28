import { tokens } from "@ifind/shared";

/** React Native theme consuming framework-agnostic @ifind/shared tokens directly. */
export const mobileTheme = {
  colors: tokens.colors,
  spacing: tokens.spacing,
  radii: tokens.radii,
} as const;
