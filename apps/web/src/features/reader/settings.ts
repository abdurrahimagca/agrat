import { useMemo, useSyncExternalStore } from "react";
import type { FontId } from "./fonts";
import { Store, useStore } from "./store";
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
const key = "reader";

function saved(): Partial<Settings> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}");
  } catch {
    return {};
  }
}

/** How files look while reading, the same for all of them. Kept in this browser. */
const settings = new Store<Settings>({ ...defaults, ...saved() });

export function change(change: Partial<Settings>) {
  settings.set(change);
  localStorage.setItem(key, JSON.stringify(settings.now));
}

const dark = matchMedia("(prefers-color-scheme: dark)");
function onScheme(listener: () => void) {
  dark.addEventListener("change", listener);
  return () => dark.removeEventListener("change", listener);
}

export function useSettings(): Settings & { colors: Theme } {
  const now = useStore(settings);
  const prefersDark = useSyncExternalStore(onScheme, () => dark.matches);
  // The same object until something changes, because a book is styled again for a new one.
  return useMemo(
    () => ({ ...now, colors: themeOf(now.theme, now.own, prefersDark) }),
    [now, prefersDark],
  );
}
