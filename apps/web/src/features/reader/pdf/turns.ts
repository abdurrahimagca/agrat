type Waiting = {
  /** Read it even while it's far from the page someone is at. */
  anywhere: boolean;
  signal: AbortSignal;
};

type Pending<Value> = {
  promise: Promise<Value>;
  resolve: (value: Value) => void;
  reject: (reason: unknown) => void;
};
function pending<Value>() {
  const result = {} as Pending<Value>;
  result.promise = new Promise((resolve, reject) => Object.assign(result, { resolve, reject }));
  return result;
}

/**
 * Decides which scanned page is read next. Only one at a time, the closest first, and none while
 * someone is still moving through the file. Pages that were scrolled past wait until they're close
 * again, or are forgotten when nothing shows them.
 */
export class Turns<Text> {
  #current = 1;
  #reading?: number;
  #timer?: ReturnType<typeof setTimeout>;
  #busy = false;
  #stopped = false;
  readonly #waiting = new Map<number, Set<Waiting>>();
  readonly #done = new Map<number, Pending<Text>>();

  /**
   * `read` reads one page. `onReading` hears which one, and gets undefined when there's nothing
   * left to do for now. `rest` is how long a page has to stay in view.
   */
  constructor(
    private readonly read: (page: number) => Promise<Text>,
    private readonly onReading: (page?: number) => void,
    private readonly rest = 600,
  ) {}

  /** Someone moved, maybe within the page. */
  at(page: number) {
    this.#current = page;
    this.#later();
  }

  /** The text of a page, once it's its turn. Never settles after `signal` is aborted. */
  want(page: number, signal: AbortSignal, anywhere = false): Promise<Text> {
    if (signal.aborted) return new Promise(() => {});
    const done = this.#done.get(page) ?? pending<Text>();
    if (this.#done.has(page) && !this.#waiting.has(page) && this.#reading !== page)
      return done.promise;
    this.#done.set(page, done);
    if (this.#reading === page) return done.promise;
    const waiting = this.#waiting.get(page) ?? new Set();
    const mine = { anywhere, signal };
    this.#waiting.set(page, waiting.add(mine));
    signal.addEventListener("abort", () => {
      waiting.delete(mine);
      if (waiting.size || this.#waiting.get(page) !== waiting) return;
      this.#waiting.delete(page);
      this.#done.delete(page);
    });
    this.#later();
    return done.promise;
  }

  stop() {
    this.#stopped = true;
    clearTimeout(this.#timer);
    this.#waiting.clear();
  }

  #later() {
    if (this.#busy || this.#stopped) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#next(), this.rest);
  }

  async #next() {
    this.#busy = true;
    while (!this.#stopped) {
      const distance = (page: number) => Math.abs(page - this.#current);
      const [page] = [...this.#waiting]
        .filter(
          ([page, waiting]) =>
            distance(page) <= 1 || [...waiting].some((one) => one.anywhere),
        )
        .map(([page]) => page)
        .sort((a, b) => distance(a) - distance(b));
      if (page === undefined) break;
      this.#waiting.delete(page);
      this.#reading = page;
      this.onReading(page);
      const done = this.#done.get(page)!;
      try {
        const text = await this.read(page);
        this.#reading = undefined;
        done.resolve(text);
      } catch (error) {
        // Another try when it's shown again.
        this.#reading = undefined;
        this.#done.delete(page);
        done.reject(error);
      }
    }
    this.#busy = false;
    this.onReading(undefined);
  }
}
