import { useState } from "react";
import type { ReaderProps } from "./Reader";

export type Panel = "appearance" | "search" | "contents";
/** From the bottom edge, where the pointer brings up the bar. */
const barArea = 120;

/** What's on screen besides the page. */
export function useControls({ focus, setFocus }: Pick<ReaderProps, "focus" | "setFocus">) {
  const [panel, setPanel] = useState<Panel>();
  const [bar, setBar] = useState(false);
  const [pointer, setPointer] = useState(0);
  return {
    panel,
    setPanel,
    bar: bar && !panel,
    pointer,
    /** The pointer is this far down an area this high. */
    point(y: number, byTouch: boolean, height: number) {
      setPointer(y);
      if (byTouch) return;
      setBar(height - y < barArea);
      if (focus !== "off") setFocus(y < (focus === "shown" ? 64 : 16) ? "shown" : "hidden");
    },
    leave: () => setBar(false),
    /** Returns whether it was meant for a panel. */
    closePanel() {
      if (!panel) return false;
      setPanel(undefined);
      return true;
    },
    /** A tap in the middle, on a screen without a pointer. */
    toggle() {
      setBar(!bar);
      if (focus !== "off") setFocus(bar ? "hidden" : "shown");
    },
    back() {
      if (panel) setPanel(undefined);
      else if (focus !== "off") setFocus("off");
    },
  };
}

export type Controls = ReturnType<typeof useControls>;
