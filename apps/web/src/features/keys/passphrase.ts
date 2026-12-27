import { Problem } from "@/i18n/problem";

// Big word lists, so load them only when someone makes a password.
const load = async () => {
  const [{ ZxcvbnFactory }, { adjacencyGraphs, dictionary }] =
    await Promise.all([
      import("@zxcvbn-ts/core"),
      import("@zxcvbn-ts/language-common"),
    ]);
  return {
    checker: new ZxcvbnFactory({ graphs: adjacencyGraphs, dictionary }),
    words: dictionary["diceware-common"],
  };
};
let loading: ReturnType<typeof load> | undefined;
const lists = () =>
  (loading ??= load().catch((error) => {
    // Offline, for example. Try again next time.
    loading = undefined;
    throw error;
  }));

// Someone who gets hold of the server's data can guess as fast as they like, so
// ask for more than a sign-in form needs. `related` is what they'd try first, with the name
// of the app.
export async function checkGuessable(secret: string, related: string[]) {
  const { checker } = await lists();
  if (checker.check(secret, ["agrat", ...related]).score < 4)
    throw new Problem("keys:guessable");
}

// Six words out of 7776 are 77 bits.
export async function suggestPassphrase() {
  const { words } = await lists();
  const limit = 2 ** 32 - (2 ** 32 % words.length);
  const picked: string[] = [];
  while (picked.length < 6) {
    const [random] = crypto.getRandomValues(new Uint32Array(1));
    // Skip the uneven end of the range, or the first words come up more often.
    if (random < limit) picked.push(String(words[random % words.length]));
  }
  return picked.join(" ");
}
