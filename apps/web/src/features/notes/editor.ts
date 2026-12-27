import { UndoManager } from "loro-crdt/base64";
import { Fragment, type Node, Slice } from "prosemirror-model";
import {
  type Command,
  EditorState,
  Plugin,
  TextSelection,
} from "prosemirror-state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  type NodeView,
} from "prosemirror-view";
import type { OpenNote } from "@/features/files/storage";
import { keys, shortcuts } from "./commands";
import { fromLoro, movesSince, toLoro, toOffset, toPosition } from "./flat";
import { type Layout, pages } from "./pages";
import { line, lineAttributes, maxIndent, schema } from "./schema";

export type Texts = { label: string; placeholder: string; done: string };

type Options = {
  note: OpenNote;
  mount: HTMLElement;
  article: HTMLElement;
  texts: Texts;
  /** After an edit made here, which is in the note's document but not stored yet. */
  onEdit: () => void;
  onUpdate: (view: EditorView) => void;
  onLayout: (layout: Layout) => void;
};

/** Numbers of numbered lines, and what an empty note says. */
function decorations({ doc }: EditorState, placeholder: string) {
  const all: Decoration[] = [];
  const counts = Array<number>(maxIndent + 1).fill(0);
  doc.forEach((node, offset) => {
    const { kind, indent } = node.attrs;
    // Lines further in don't end a list, but start over the ones below them.
    counts.fill(0, kind === "number" ? indent + 1 : indent);
    if (kind !== "number") return;
    const label = ++counts[indent] + ".";
    all.push(
      Decoration.node(offset, offset + node.nodeSize, { "data-number": label }),
    );
  });
  const only = doc.childCount === 1 && doc.child(0);
  if (only && !only.content.size && only.attrs.kind === "text")
    all.push(
      Decoration.node(0, only.nodeSize, { "data-placeholder": placeholder }),
    );
  return DecorationSet.create(doc, all);
}

/** A line with a checkbox. Other lines are plain elements. */
function lineView(texts: Texts) {
  return (node: Node, view: EditorView, position: () => number | undefined) => {
    if (node.attrs.kind !== "task") return null as unknown as NodeView;
    const dom = document.createElement("div");
    const box = document.createElement("input");
    const contentDOM = document.createElement("p");
    box.type = "checkbox";
    box.contentEditable = "false";
    box.setAttribute("aria-label", texts.done);
    dom.append(box, contentDOM);
    let shown = node;
    function show({ attrs }: Node) {
      delete dom.dataset.checked;
      delete dom.dataset.indent;
      for (const [name, value] of Object.entries(lineAttributes(attrs)))
        dom.setAttribute(name, value);
      box.checked = attrs.checked;
    }
    show(node);
    // Ticking it leaves the caret where it is.
    box.addEventListener("mousedown", (event) => event.preventDefault());
    box.addEventListener("change", () => {
      const at = position();
      if (at === undefined || !view.editable) return show(shown);
      const attrs = { ...shown.attrs, checked: box.checked };
      view.dispatch(view.state.tr.setNodeMarkup(at, null, attrs));
    });
    return {
      dom,
      contentDOM,
      update(next) {
        if (next.attrs.kind !== "task") return false;
        show((shown = next));
        return true;
      },
      stopEvent: (event) => event.target === box,
      ignoreMutation: (mutation) =>
        mutation.type !== "selection" && !contentDOM.contains(mutation.target),
    } satisfies NodeView;
  };
}

/** Changes only the part that differs. `moved` says where characters went, so the caret goes along. */
export function rendered(state: EditorState, next: Node, moved: (offset: number) => number) {
  const now = state.doc.content;
  const start = now.findDiffStart(next.content);
  if (start === null) return;
  let { a, b } = now.findDiffEnd(next.content)!;
  const overlap = start - Math.min(a, b);
  if (overlap > 0) {
    a += overlap;
    b += overlap;
  }
  const tr = state.tr.replace(start, a, next.slice(start, b));
  const { selection, doc } = state;
  if (!(selection instanceof TextSelection)) return tr;
  const [anchor, head] = [selection.anchor, selection.head].map((position) =>
    toPosition(tr.doc, moved(toOffset(doc, position))),
  );
  return tr.setSelection(TextSelection.create(tr.doc, anchor, head));
}

export function createEditor(options: Options) {
  const { note, texts, onEdit } = options;
  const { doc } = note;
  const text = doc.getText("body");
  const history = new UndoManager(doc, { mergeInterval: 500 });

  let shown = doc.frontiers();

  /** Shows what's in the document after an undo or somebody else's edit. */
  function render(isUndo = false) {
    const moved = movesSince(text, doc, shown, isUndo);
    const tr = rendered(view.state, fromLoro(text), moved);
    shown = doc.frontiers();
    if (tr) view.dispatch(tr.setMeta("stored", true));
  }
  function travel(step: "undo" | "redo") {
    if (!view.editable || !history[step]()) return;
    render(true);
    onEdit();
  }

  const view: EditorView = new EditorView(
    { mount: options.mount },
    {
      state: EditorState.create({
        doc: fromLoro(text),
        plugins: [
          shortcuts,
          ...keys(
            () => travel("undo"),
            () => travel("redo"),
          ),
          new Plugin({
            props: {
              decorations: (state) => decorations(state, texts.placeholder),
            },
          }),
          pages(options.article, options.onLayout),
        ],
      }),
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": texts.label,
        class: "note-text",
      },
      nodeViews: { line: lineView(texts) },
      dispatchTransaction(tr) {
        view.updateState(view.state.apply(tr));
        if (tr.docChanged && !tr.getMeta("stored")) {
          toLoro(text, tr);
          doc.commit();
          shown = doc.frontiers();
          // Pasted code can have line breaks inside a line, which are stored as lines.
          if (view.state.doc.textContent.includes("\n")) render();
          onEdit();
        }
        options.onUpdate(view);
      },
      handleDOMEvents: {
        // From the browser's own menu, or shaking a phone.
        beforeinput(_, event) {
          const step = { historyUndo: "undo", historyRedo: "redo" } as const;
          const name = step[event.inputType as keyof typeof step];
          if (!name) return false;
          event.preventDefault();
          travel(name);
          return true;
        },
      },
      /** A heading or list item pasted over an empty or selected line stays one. */
      transformPasted(slice, { state }) {
        const { $from, to } = state.selection;
        const over = !$from.parentOffset && to >= $from.end();
        const kind = slice.content.firstChild?.attrs.kind;
        return over && slice.openStart && kind !== "text"
          ? new Slice(slice.content, 0, slice.openEnd)
          : slice;
      },
      clipboardTextParser(pasted) {
        const lines = pasted
          .split(/\r\n?|\n/)
          .map((part) => line(null, part ? [schema.text(part)] : []));
        return new Slice(Fragment.from(lines), 1, 1);
      },
      clipboardTextSerializer: ({ content }) =>
        content.textBetween(0, content.size, "\n"),
    },
  );
  options.onUpdate(view);

  return {
    view,
    render: () => render(),
    run(command: Command) {
      command(view.state, view.dispatch, view);
      view.focus();
    },
    destroy() {
      view.destroy();
      history.free();
      text.free();
    },
  };
}

export type Editor = ReturnType<typeof createEditor>;
