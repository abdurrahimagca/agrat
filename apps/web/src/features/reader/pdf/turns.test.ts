import { expect, test } from "bun:test";
import { Turns } from "./turns";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const rest = 20;

function setup() {
  const read: number[] = [];
  let busy = 0;
  let most = 0;
  const turns = new Turns(
    async (page: number) => {
      most = Math.max(most, ++busy);
      read.push(page);
      await pause(5);
      busy--;
      return `text ${page}`;
    },
    () => {},
    rest,
  );
  const show = (page: number, anywhere = false) => {
    const stop = new AbortController();
    const text = turns.want(page, stop.signal, anywhere);
    return { text, hide: () => stop.abort() };
  };
  return { turns, read, show, most: () => most };
}

test("reads nothing while someone is moving, then the closest page first", async () => {
  const { turns, read, show, most } = setup();
  for (const page of [1, 2, 3, 4, 5]) {
    turns.at(page);
    show(page);
    await pause(rest / 4);
    expect(read).toEqual([]);
  }
  await pause(rest * 4);
  // Pages 1 to 3 were scrolled past.
  expect(read).toEqual([5, 4]);
  expect(most()).toBe(1);
  turns.at(2);
  await pause(rest * 4);
  expect(read).toEqual([5, 4, 2, 1, 3]);
});

test("forgets pages that aren't shown anymore", async () => {
  const { turns, read, show } = setup();
  turns.at(1);
  show(1).hide();
  const again = show(2);
  expect(await again.text).toBe("text 2");
  expect(read).toEqual([2]);
});

test("a search reads far pages too, and every page only once", async () => {
  const { turns, read, show } = setup();
  turns.at(1);
  const shown = show(1);
  const searched = [show(1, true), show(9, true), show(5, true)];
  expect(await Promise.all(searched.map(({ text }) => text))).toEqual(["text 1", "text 9", "text 5"]);
  expect(await shown.text).toBe("text 1");
  expect(read).toEqual([1, 5, 9]);
  expect(await show(5).text).toBe("text 5");
  expect(read).toHaveLength(3);
});

test("a page that failed can be tried again", async () => {
  let tries = 0;
  const turns = new Turns(
    async () => {
      if (!tries++) throw new Error("No memory");
      return "text";
    },
    () => {},
    1,
  );
  const { signal } = new AbortController();
  await expect(turns.want(1, signal)).rejects.toThrow("No memory");
  expect(await turns.want(1, signal)).toBe("text");

  // Also right away.
  tries = 0;
  expect(await turns.want(2, signal).catch(() => turns.want(2, signal))).toBe("text");
});

test("a page nobody wants anymore isn't read", async () => {
  const { read, show, turns } = setup();
  const stop = new AbortController();
  stop.abort();
  void turns.want(1, stop.signal);
  await show(2).text;
  expect(read).toEqual([2]);
});

test("stops with the file", async () => {
  const { turns, read, show } = setup();
  show(1);
  turns.stop();
  await pause(rest * 3);
  expect(read).toEqual([]);
});
