import { expect, test } from "bun:test";
import { UndoManager } from "loro-crdt/base64";
import {
  type Command,
  EditorState,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import { documentFrom, snapshot } from "@/features/files/document";
import {
  backspace,
  enter,
  insertDivider,
  shortcut,
  toggle,
  toggleKind,
} from "./commands";
import { rendered } from "./editor";
import { fromLoro, movesSince, toLoro } from "./flat";
import { type Line, line, plain, schema } from "./schema";

/** An editor without a screen. */
class Device {
  doc;
  text;
  history;
  state: EditorState;
  shown;
  constructor(saved?: Uint8Array | string) {
    this.doc =
      typeof saved === "string"
        ? documentFrom(new TextEncoder().encode(saved), false)
        : documentFrom(saved ?? new Uint8Array(), !!saved);
    this.text = this.doc.getText("body");
    this.history = new UndoManager(this.doc, { mergeInterval: 0 });
    this.state = EditorState.create({ doc: fromLoro(this.text) });
    this.shown = this.doc.frontiers();
  }
  apply = (tr: Transaction) => {
    this.state = this.state.apply(tr);
    if (!tr.docChanged) return;
    toLoro(this.text, tr);
    this.doc.commit();
    this.shown = this.doc.frontiers();
  };
  render(isUndo = false) {
    const moved = movesSince(this.text, this.doc, this.shown, isUndo);
    const tr = rendered(this.state, fromLoro(this.text), moved);
    this.shown = this.doc.frontiers();
    if (tr) this.state = this.state.apply(tr);
  }
  receive(other: Device) {
    this.doc.import(
      other.doc.export({ mode: "update", from: this.doc.version() }),
    );
    this.render();
  }
  undo() {
    this.history.undo();
    this.render(true);
  }
  run(command: Command) {
    command(this.state, this.apply);
  }
  select(from: number, to = from) {
    const { doc, tr } = this.state;
    this.apply(
      tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))),
    );
  }
  type(text: string) {
    for (const character of text)
      this.apply(
        shortcut(this.state, character) ?? this.state.tr.insertText(character),
      );
  }
  label(change: Partial<Line>) {
    const { $from } = this.state.selection;
    const attrs = { ...$from.parent.attrs, ...change };
    this.apply(this.state.tr.setNodeMarkup($from.before(1), null, attrs));
  }
  get words() {
    const { content } = this.state.doc;
    return content.textBetween(0, content.size, "|");
  }
  get kinds() {
    return this.state.doc.children.map(({ attrs }) => attrs.kind).join(" ");
  }
}

function sync(...all: Device[]) {
  for (const a of all) for (const b of all) if (a !== b) b.receive(a);
}

function pair(...lines: (string | (Partial<Line> & { text: string }))[]) {
  const a = new Device();
  a.apply(
    a.state.tr.replaceWith(
      0,
      a.state.doc.content.size,
      lines.map((item) => {
        const { text, ...attrs } = typeof item === "string" ? { text: item } : item;
        return line({ ...plain, ...attrs }, text ? [schema.text(text)] : []);
      }),
    ),
  );
  return [a, new Device(snapshot(a.doc))];
}

function agree(a: Device, b: Device) {
  expect(a.state.doc.toJSON()).toEqual(b.state.doc.toJSON());
  const reopened = new Device(snapshot(a.doc));
  expect(reopened.state.doc.toJSON()).toEqual(a.state.doc.toJSON());
}

test("typing on both sides of one line", () => {
  const [a, b] = pair("Buy milk");
  a.select(9);
  a.type(" and eggs");
  b.select(5);
  b.type("oat ");
  sync(a, b);
  agree(a, b);
  expect(a.words).toBe("Buy oat milk and eggs");
});

for (const kind of ["heading", "bullet", "task"] as const)
  test(`one makes a ${kind} while the other types`, () => {
    const [a, b] = pair("title");
    a.select(2);
    a.run(toggleKind(kind));
    b.select(6);
    b.type(" more");
    sync(a, b);
    agree(a, b);
    expect([a.words, a.kinds]).toEqual(["title more", kind]);
  });

test("one splits a line while the other types at its end", () => {
  const [a, b] = pair("one two");
  a.select(4);
  a.run(enter);
  b.select(8);
  b.type(" three");
  sync(a, b);
  agree(a, b);
  expect(a.words).toBe("one| two three");
});

test("one ticks a box while the other edits its text", () => {
  const [a, b] = pair({ text: "oku", kind: "task" });
  a.select(2);
  a.label({ checked: true });
  b.select(4);
  b.type(" ve yaz");
  sync(a, b);
  agree(a, b);
  expect(a.words).toBe("oku ve yaz");
  expect(a.state.doc.child(0).attrs.checked).toBe(true);
});

test("one bolds a word while the other types in it", () => {
  const [a, b] = pair("one two");
  a.select(1, 4);
  a.run(toggle("bold"));
  b.select(2);
  b.type("x");
  sync(a, b);
  agree(a, b);
  expect(a.state.doc.child(0).child(0).toString()).toBe('bold("oxne")');
});

test("undo takes back only your own edit", () => {
  const [a, b] = pair("base");
  a.select(5);
  a.apply(a.state.tr.insertText(" mine"));
  b.select(1);
  b.type("theirs ");
  sync(a, b);
  a.undo();
  expect(a.words).toBe("theirs base");
  sync(a, b);
  agree(a, b);
});

test("the caret stays on its word when an edit arrives before it", () => {
  const [a, b] = pair("one two");
  a.select(8);
  b.select(1);
  b.type("zero ");
  sync(a, b);
  expect(a.state.selection.from).toBe(13);
});

test("the first edits of a plain text note on two devices merge", () => {
  const [a, b] = [new Device("Buy milk"), new Device("Buy milk")];
  a.select(1);
  a.type("A");
  b.select(9);
  b.type("B");
  sync(a, b);
  agree(a, b);
  expect(a.words).toBe("ABuy milkB");
});

test("deleting one of two equal lines keeps edits to the other", () => {
  const [a, b] = pair("Buy milk", "Buy milk", "Buy milk");
  a.apply(a.state.tr.delete(0, 10));
  b.select(15);
  b.type("oat ");
  sync(a, b);
  agree(a, b);
  expect(a.words).toBe("Buy oat milk|Buy milk");
});

test("the caret stays put when somebody formats or edits around it", () => {
  for (const [command, caret] of [
    [toggle("bold"), 5],
    [toggleKind("heading"), 5],
    [enter, 5],
  ] as const) {
    const [a, b] = pair("🌺y milk", "end");
    a.select(5);
    b.select(command === enter ? 9 : 1, 9);
    b.run(command);
    // Something else changes in the same sync.
    b.select(b.state.doc.content.size - 1);
    b.type("!");
    sync(a, b);
    agree(a, b);
    expect(a.state.selection.from).toBe(caret);
  }
  const [a, b] = pair("one two three");
  a.select(5, 8);
  b.select(1);
  b.type("🌺 ");
  b.select(b.state.doc.content.size - 1);
  b.type("!");
  sync(a, b);
  expect(a.state.doc.textBetween(a.state.selection.from, a.state.selection.to)).toBe("two");
});

test("notes written as plain text open with their lines", () => {
  const doc = documentFrom(new TextEncoder().encode("one\n\ntwo 🌊"), false);
  const note = fromLoro(doc.getText("body"));
  expect(note.children.map((row) => row.textContent)).toEqual(["one", "", "two 🌊"]);
});

test("typed shortcuts make headings, lists and dividers", () => {
  const a = new Device();
  a.type("# Title");
  a.run(enter);
  a.type("- one");
  a.run(enter);
  a.type("two");
  a.run(enter);
  a.run(enter);
  a.type("[] task");
  a.run(enter);
  a.run(enter);
  a.type("---end");
  expect(a.words).toBe("Title|one|two|task||end");
  expect(a.kinds).toBe("heading bullet bullet task divider text");
  agree(a, new Device(snapshot(a.doc)));
  // Only at the start of a line of text.
  const [b] = pair("a", { text: "", kind: "heading" });
  b.select(2);
  b.type("# ");
  b.select(b.state.doc.content.size - 1);
  b.type("- ");
  expect([b.words, b.kinds]).toEqual(["a# |- ", "text heading"]);
});

test("Enter and Backspace at the start of lines", () => {
  const [a] = pair({ text: "Title", kind: "heading" }, { text: "item", kind: "bullet" });
  a.select(1);
  a.run(enter);
  expect([a.words, a.kinds]).toEqual(["|Title|item", "text heading bullet"]);
  a.select(3);
  // First the label goes, then the empty line above.
  a.run(backspace);
  a.run(backspace);
  expect([a.words, a.kinds]).toEqual(["Title|item", "text bullet"]);
  a.select(8);
  a.run(backspace);
  a.run(backspace);
  expect([a.words, a.kinds]).toEqual(["Titleitem", "text"]);
  a.run(insertDivider);
  expect([a.words, a.kinds]).toEqual(["Titleitem|", "divider text"]);
  a.run(backspace);
  expect(a.words).toBe("Titleitem");
});

test("random editing on three devices", () => {
  for (let seed = 1; seed <= 200; seed++) {
    let random = (seed * 2654435761) % 2147483647;
    const below = (n: number) =>
      (random = (random * 48271) % 2147483647) % Math.max(1, n);
    const [a, b] = pair("one two three", { text: "four 🌺 five", kind: "task" }, "six");
    const all = [a, b, new Device(snapshot(a.doc))];
    // Odd seeds never delete, so nothing typed may be missing.
    const keeps = seed % 2 === 1;
    const typed: string[] = [];
    for (let step = 0; step < 50; step++) {
      const device = all[below(3)];
      const { doc } = device.state;
      const whole = (position: number) => {
        const { depth, parent, parentOffset } = doc.resolve(position);
        const unit = parent.textContent.charCodeAt(parentOffset);
        return depth && unit >= 0xdc00 && unit <= 0xdfff ? position + 1 : position;
      };
      const at = below(doc.content.size);
      device.select(whole(at), whole(Math.min(doc.content.size, at + below(6))));
      const collapse = () => device.select(device.state.selection.to);
      const actions = [
        () => {
          collapse();
          const character = String.fromCharCode(0x4e00 + step);
          typed.push(character);
          device.type(character);
        },
        () => {
          if (keeps) collapse();
          device.type("🌺");
        },
        () => {
          if (keeps) collapse();
          device.run(enter);
        },
        () => device.run(toggle("bold")),
        () => device.run(toggle("highlight")),
        () => device.run(toggleKind("heading")),
        () => device.label({ kind: "bullet", indent: below(3) }),
        () => device.label({ kind: "task", checked: !!below(2) }),
        () => sync(device, all[below(3)]),
        () => device.undo(),
        () => device.run(backspace),
        () => device.apply(device.state.tr.deleteSelection()),
      ];
      actions[below(keeps ? 9 : 12)]();
      // What the editor shows must be exactly what was stored.
      device.state.doc.check();
      const kept = fromLoro(device.text);
      if (!kept.eq(device.state.doc))
        throw new Error(`Seed ${seed}, step ${step}: ${kept} isn't ${device.state.doc}`);
    }
    sync(...all);
    sync(...all);
    agree(all[0], all[1]);
    agree(all[1], all[2]);
    if (keeps)
      for (const character of typed)
        expect(a.words.split(character).length).toBe(2);
  }
}, 30_000);

test("typing stays quick in a long note", () => {
  const [a] = pair(
    ...Array.from({ length: 600 }, (_, i) => `${i} Şiir dört dizelik birimlerle ilerliyor ve okur bir sonraki dönüşü bekliyor.`),
  );
  const times = Array.from({ length: 30 }, (_, i) => {
    a.select(20_000 + i);
    const start = performance.now();
    a.type("x");
    return performance.now() - start;
  }).sort((x, y) => x - y);
  // Usually around 10 ms. Only fails if it becomes far slower.
  expect(times[15]).toBeLessThan(100);
  console.log(`One letter in ${a.words.length}: ${times[15].toFixed(1)} ms`);
});
