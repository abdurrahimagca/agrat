import { expect, test } from "bun:test";
import { checkNewPassword } from "../password";
import { checkGuessable, suggestPassphrase } from "../passphrase";

test("common and personal passwords are refused", async () => {
  for (const password of [
    "password1234",
    "qwertyuiop123",
    "aaaaaaaaaaaaaaaa",
    "123456789012",
    "Passw0rd!2026",
    "nightowl_1998",
  ])
    await expect(checkGuessable(password, ["nightowl"])).rejects.toThrow(
      "Too easy to guess",
    );
});

test("suggested passphrases differ and pass the checks", async () => {
  const phrases = await Promise.all(
    Array.from({ length: 20 }, suggestPassphrase),
  );
  expect(new Set(phrases).size).toBe(20);
  for (const phrase of phrases) {
    expect(phrase.split(" ")).toHaveLength(6);
    // Recovery answers need 20 characters.
    expect(phrase.length).toBeGreaterThanOrEqual(20);
    checkNewPassword(phrase);
    await checkGuessable(phrase, []);
  }
});
