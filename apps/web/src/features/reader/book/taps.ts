/** A finger that moves fewer pixels than this is tapping. */
const still = 10;

/**
 * In pages, foliate-js settles on the nearest page after every touch. After a tap that can undo
 * the page turn, so it only hears of touches that move.
 */
export function hideTaps(target: Document | HTMLElement, inPages: () => boolean) {
  const on = target.addEventListener.bind(target) as Document["addEventListener"];
  let start: Touch | undefined;
  let isTap = false;
  on(
    "touchstart",
    (event) => {
      start = event.touches[0];
      isTap = inPages() && event.touches.length === 1;
    },
    { capture: true, passive: true },
  );
  on(
    "touchmove",
    (event) => {
      const now = event.touches[0];
      if (!isTap || !start || !now) return;
      isTap = Math.hypot(now.screenX - start.screenX, now.screenY - start.screenY) < still;
      if (!isTap) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, passive: false },
  );
  on("touchend", (event) => void (isTap && event.stopPropagation()), { capture: true });
}
