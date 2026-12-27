import { expect, spyOn, test } from "bun:test";
import { wheelTurns } from "./input";

/** Turns made by a wheel that moves this much every `every` milliseconds. */
function setup(atEnd = () => true) {
  const turns: number[] = [];
  let now = 0;
  const wheel = wheelTurns((by) => turns.push(by), atEnd);
  const roll = (deltas: number[], every: number) => {
    const clock = spyOn(performance, "now");
    for (const deltaY of deltas) {
      now += every;
      clock.mockReturnValue(now);
      wheel({ deltaY, ctrlKey: false, metaKey: false });
    }
    clock.mockRestore();
  };
  return { turns, roll, pause: () => (now += 1000) };
}
const glide = [2, 12, 40, 90, ...Array.from({ length: 80 }, (_, i) => 120 * 0.95 ** i)];

test("one page for each push of a trackpad, however long it glides", () => {
  const { turns, roll, pause } = setup();
  roll(glide, 16);
  expect(turns).toEqual([1]);
  // Again while it's still gliding.
  roll(glide, 16);
  expect(turns).toEqual([1, 1]);
  pause();
  roll(glide.map((delta) => -delta), 16);
  expect(turns).toEqual([1, 1, -1]);
});

test("a mouse wheel turns a page for each step, and goes on while it's rolled", () => {
  const { turns, roll } = setup();
  roll([120, 120, 120], 500);
  expect(turns).toHaveLength(3);
  roll(Array(20).fill(120), 100);
  expect(turns.length).toBeGreaterThan(5);
});

test("arriving at the end of a zoomed page doesn't turn it yet", () => {
  let end = false;
  const { turns, roll, pause } = setup(() => end);
  roll(glide.slice(0, 20), 16);
  end = true;
  roll(glide.slice(20), 16);
  expect(turns).toEqual([]);
  pause();
  roll(glide, 16);
  expect(turns).toEqual([1]);
});
