import { afterEach, expect, setSystemTime, test } from "bun:test";
import { beforeCode } from "./beforeCode";

afterEach(() => {
  setSystemTime();
});

function slow(seconds: number) {
  let runs = 0;
  const derive = async () => {
    setSystemTime(Date.now() + seconds * 1000);
    return ++runs;
  };
  return { derive, runs: () => runs };
}

test("a code that is still good is sent", async () => {
  const { derive } = slow(29);
  expect(await beforeCode<number>()(["owl", "password"], derive)).toBe(1);
});

test("an expired code isn't sent, and the next one doesn't wait again", async () => {
  const { derive, runs } = slow(90);
  const keysFor = beforeCode<number>();
  await expect(keysFor(["owl", "password"], derive)).rejects.toThrow("keys:codeExpired");
  expect(await keysFor(["owl", "password"], derive)).toBe(1);
  expect(runs()).toBe(1);
});

test("other input never gets the kept keys", async () => {
  const { derive } = slow(1);
  const keysFor = beforeCode<number>();
  expect(await keysFor(["owl", "password"], derive)).toBe(1);
  expect(await keysFor(["owlp", "assword"], derive)).toBe(2);
  expect(await keysFor(["owl", "password"], derive)).toBe(3);
});

test("a failure isn't kept", async () => {
  const keysFor = beforeCode<number>();
  await expect(keysFor(["owl"], () => Promise.reject(new Error("no")))).rejects.toThrow("no");
  expect(await keysFor(["owl"], async () => 1)).toBe(1);
});
