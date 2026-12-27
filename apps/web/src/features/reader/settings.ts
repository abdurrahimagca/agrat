import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { FontId } from "./fonts";
import { type Theme, themeOf, type ThemeId } from "./themes";

export type Layout = "scroll" | "one" | "two";
export type Settings = {
  theme: ThemeId;
  /** The background of the theme "own". */
  own: string;
  layout: Layout;
  /** Lines the reading ruler shows, or 0 without one. */
  ruler: number;
  /** The rest is only for books, whose text can change. */
  font: FontId;
  size: number;
  leading: number;
  align: "original" | "left" | "justify";
};

const defaults: Settings = {
  theme: "auto",
  own: "#222220",
  layout: "one",
  ruler: 0,
  font: "literata",
  size: 18,
  leading: 1.6,
  align: "original",
};
const dark = matchMedia("(prefers-color-scheme: dark)");

type State = Settings & { prefersDark: boolean };

/** How files look while reading, the same for all of them. Kept in this browser. */
export const useReaderSettings = create<State>()(
  persist(() => ({ ...defaults, prefersDark: dark.matches }), {
    name: "agrat-reader",
    partialize: ({ prefersDark: _, ...settings }) => settings,
  }),
);
dark.addEventListener("change", ({ matches: prefersDark }) =>
  useReaderSettings.setState({ prefersDark }),
);
// Changed in another tab.
window.addEventListener("storage", ({ key }) => {
  if (key === "agrat-reader") void useReaderSettings.persist.rehydrate();
});

export const change = (change: Partial<Settings>) => useReaderSettings.setState(change);

export const colorsOf = ({ theme, own, prefersDark }: State): Theme =>
  themeOf(theme, own, prefersDark);

export function useSettings(): Settings & { colors: Theme } {
  const settings = useReaderSettings();
  return useMemo(() => ({ ...settings, colors: colorsOf(settings) }), [settings]);
}
