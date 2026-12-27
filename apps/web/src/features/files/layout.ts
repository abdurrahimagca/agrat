import { create } from "zustand";
import { persist } from "zustand/middleware";

const compact = window.matchMedia("(max-width: 899px)");

/** Reading with nothing else on screen. The header can still show up for a moment. */
export type Focus = "off" | "hidden" | "shown";

type Layout = {
  /** Whether the sidebar only slides in over the page. */
  mobile: boolean;
  drawer: boolean;
  /** On a large screen, where it stays beside the page. */
  collapsed: boolean;
  /** Only counts while this file is open. */
  focused?: { id: string; focus: Focus };
};

/** What's on screen around the open file. */
export const useLayout = create<Layout>()(
  persist(
    (): Layout => ({ mobile: compact.matches, drawer: false, collapsed: false }),
    { name: "agrat-layout", partialize: ({ collapsed }) => ({ collapsed }) },
  ),
);
compact.addEventListener("change", ({ matches: mobile }) =>
  useLayout.setState({ mobile, drawer: false }),
);

export const closeDrawer = () => useLayout.setState({ drawer: false });
export const showSidebar = (shown: boolean) =>
  useLayout.setState(({ mobile }) => (mobile ? { drawer: shown } : { collapsed: !shown }));

export const useFocus = (id?: string): Focus =>
  useLayout(({ focused }) => (id && focused?.id === id ? focused.focus : "off"));
export const setFocus = (id: string, focus: Focus) =>
  useLayout.setState({ focused: { id, focus } });
