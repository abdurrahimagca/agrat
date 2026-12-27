import { type RefObject, useState } from "react";
import { setFocus, useFocus } from "@/features/files/layout";

export type Panel = "appearance" | "search" | "contents";
/** From the bottom edge, where the pointer brings up the bar. */
const barArea = 120;

/** What's on screen besides the page, which is in `area`. */
export function useControls(id: string, area: RefObject<HTMLElement | null>) {
  const focus = useFocus(id);
  const [panel, setPanel] = useState<Panel>();
  const [bar, setBar] = useState(false);
  const [pointer, setPointer] = useState(0);
  function hidePanel() {
    setPanel(undefined);
    // What had the focus is gone with it. Without this the arrow keys do nothing.
    area.current?.focus({ preventScroll: true });
  }
  return {
    panel,
    show: setPanel,
    toggleAppearance: () => setPanel(panel === "appearance" ? undefined : "appearance"),
    bar: bar && !panel,
    pointer,
    /** The pointer is this far down an area this high. */
    point(y: number, byTouch: boolean, height: number) {
      setPointer(y);
      if (byTouch) return;
      setBar(height - y < barArea);
      if (focus !== "off") setFocus(id, y < (focus === "shown" ? 64 : 16) ? "shown" : "hidden");
    },
    leave: () => setBar(false),
    /** Returns whether it was meant for a panel. */
    closePanel() {
      if (!panel) return false;
      hidePanel();
      return true;
    },
    /** A tap in the middle, on a screen without a pointer. */
    toggle() {
      setBar(!bar);
      if (focus !== "off") setFocus(id, bar ? "hidden" : "shown");
    },
    back() {
      if (panel) hidePanel();
      else if (focus !== "off") setFocus(id, "off");
    },
  };
}

export type Controls = ReturnType<typeof useControls>;
