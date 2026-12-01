// Color themes. The colors themselves live in app/globals.css
// ([data-theme=...] blocks); this list drives the Theme menu.
//
// public/theme-init.js keeps its own copy of the ids (a static file can't
// import this module). Add or rename a theme in all three places.

export const THEME_STORAGE_KEY = "theme";
export const DEFAULT_THEME = "tempered";

export const THEMES = [
  {
    id: "tempered",
    name: "Tempered",
    description: "Dark purple with a heated-metal sheen",
    dark: true,
    swatch: { background: "#0d0b12", card: "#16131d", accent: "#7c4ddb" },
  },
  {
    id: "paper",
    name: "Paper",
    description: "Clean black on white",
    dark: false,
    swatch: { background: "#ffffff", card: "#f5f5f5", accent: "#111111" },
  },
  {
    id: "ink",
    name: "Ink",
    description: "Pure black, high contrast",
    dark: true,
    swatch: { background: "#000000", card: "#111111", accent: "#ffffff" },
  },
  {
    id: "crimson",
    name: "Crimson",
    description: "Near-black with red accents",
    dark: true,
    swatch: { background: "#0a0808", card: "#151010", accent: "#dc2626" },
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}
