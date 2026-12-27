/** Clicks, keys, the wheel and the pointer, on the page and inside the frames that hold a book. */
export type ReaderInput = {
  /** A click or a tap on the left or right edge, or anywhere between them. */
  tap: (side: "left" | "middle" | "right", byTouch: boolean) => void;
  key: (event: KeyboardEvent) => void;
  wheel: (event: WheelEvent) => void;
  /** How far down the reading area the pointer is. */
  point: (y: number, byTouch: boolean) => void;
};

const edge = 0.2;
const interactive = "a, button, input, select, textarea, audio, video";

/** Where an event is in the area: x as a fraction of the width, y in pixels. */
function placeOf(event: MouseEvent, area: HTMLElement) {
  const box = area.getBoundingClientRect();
  const frame = event.view?.frameElement as HTMLElement | null | undefined;
  const outer = frame?.getBoundingClientRect();
  const scale = frame && outer ? outer.width / frame.clientWidth : 1;
  const x = (outer?.left ?? 0) + event.clientX * scale;
  const y = (outer?.top ?? 0) + event.clientY * scale;
  return { x: (x - box.left) / box.width, y: y - box.top };
}

/**
 * Events in a frame don't reach the page around it, so each chapter is listened to as well.
 * `input` is asked for every time, because it changes with what's on screen.
 */
export function listen(
  target: Document | HTMLElement,
  area: HTMLElement,
  input: () => ReaderInput,
  signal?: AbortSignal,
) {
  const options = { passive: true, signal };
  const on = target.addEventListener.bind(target) as Document["addEventListener"];
  // Not every browser says it in the click.
  let byTouch = false;
  on("pointerdown", (e) => void (byTouch = e.pointerType === "touch"), options);
  on(
    "click",
    (e) => {
      const document = target.ownerDocument ?? (target as Document);
      if (
        e.detail > 1 ||
        (e.target as Element).closest?.(interactive) ||
        document.getSelection()?.type === "Range"
      )
        return;
      const { x } = placeOf(e, area);
      const side = x < edge ? "left" : x > 1 - edge ? "right" : "middle";
      input().tap(side, byTouch);
    },
    options,
  );
  on(
    "pointermove",
    (e) => input().point(placeOf(e, area).y, e.pointerType === "touch"),
    options,
  );
  on("wheel", (e) => input().wheel(e), options);
  on("keydown", (e) => input().key(e), { signal });
}

/** Only the keys that scroll and turn pages everywhere. They keep their meaning in fields and menus. */
export function press(
  event: KeyboardEvent,
  turn: (by: 1 | -1, sideways: boolean) => void,
) {
  const { key, target } = event;
  if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented)
    return;
  if ((target as Element).closest?.("input, select, textarea, [role=menu]"))
    return;
  if (key === " " && (target as Element).closest?.("button, a")) return;
  const by = {
    ArrowRight: 1,
    ArrowLeft: -1,
    PageDown: 1,
    PageUp: -1,
    " ": event.shiftKey ? -1 : 1,
  }[key] as 1 | -1 | undefined;
  if (!by) return;
  event.preventDefault();
  turn(by, key.startsWith("Arrow"));
}

/** A quick stroke sideways with one finger. Books come with their own. */
export function listenToSwipes(target: HTMLElement, turn: (by: 1 | -1) => void, signal: AbortSignal) {
  const options = { passive: true, signal };
  let start: { x: number; y: number; time: number } | undefined;
  target.addEventListener("touchstart", ({ touches: [touch, second], timeStamp: time }) => {
    start = second ? undefined : { x: touch.clientX, y: touch.clientY, time };
  }, options);
  target.addEventListener("touchend", ({ changedTouches: [touch], timeStamp }) => {
    if (!start || document.getSelection()?.type === "Range") return;
    const x = touch.clientX - start.x;
    const y = touch.clientY - start.y;
    if (timeStamp - start.time < 600 && Math.abs(x) > 40 && Math.abs(x) > 2 * Math.abs(y))
      turn(x < 0 ? 1 : -1);
    start = undefined;
  }, options);
}

/** One page for each turn of the wheel, however long a trackpad keeps gliding. */
export function wheelTurns(turn: (by: 1 | -1) => void) {
  let turned = -Infinity;
  return ({ ctrlKey, metaKey, deltaY }: WheelEvent) => {
    // Not the event's own time: each chapter's frame has another clock.
    const now = performance.now();
    if (ctrlKey || metaKey || Math.abs(deltaY) < 10 || now - turned < 400) return;
    turned = now;
    turn(deltaY > 0 ? 1 : -1);
  };
}
