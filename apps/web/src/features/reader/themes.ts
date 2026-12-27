export type Theme = { background: string; text: string; link: string };

/** The app's own colors, so a page looks like a note. */
const light: Theme = { background: "#ffffff", text: "#1c1c1a", link: "#2f5b94" };
const night: Theme = { background: "#1a1a19", text: "#bdbdb5", link: "#8fb0dc" };

export const themes = {
  paper: light,
  cream: { background: "#f7f1e1", text: "#3a3226", link: "#7a4f1d" },
  sepia: { background: "#e8dac0", text: "#47382a", link: "#7d3f16" },
  sage: { background: "#d8e3d2", text: "#26311f", link: "#28603c" },
  stone: { background: "#d6d6d1", text: "#2a2a28", link: "#2f5b94" },
  dusk: { background: "#3b3b38", text: "#d4d4cc", link: "#a3c0e6" },
  night,
  black: { background: "#000000", text: "#a3a39c", link: "#7f9fca" },
} satisfies Record<string, Theme>;

/** "auto" follows the device, and "own" has a background of the reader's choice. */
export type ThemeId = "auto" | "own" | keyof typeof themes;
export const themeIds = ["auto", ...Object.keys(themes)] as Exclude<
  ThemeId,
  "own"
>[];

export function isDark({ background }: Pick<Theme, "background">) {
  const [r, g, b] = [1, 3, 5].map((i) =>
    parseInt(background.slice(i, i + 2), 16),
  );
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

export function themeOf(id: ThemeId, own: string, prefersDark: boolean): Theme {
  if (id === "own")
    return isDark({ background: own })
      ? { ...themes.dusk, background: own }
      : { ...light, background: own };
  return id === "auto" ? (prefersDark ? night : light) : themes[id];
}
