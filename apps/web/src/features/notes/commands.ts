import { baseKeymap, toggleMark } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import {
  type Command,
  type EditorState,
  Plugin,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import {
  isList,
  type Kind,
  type Line,
  line,
  type MarkName,
  maxIndent,
  plain,
  schema,
} from "./schema";

const labels = (state: EditorState) =>
  state.selection.$from.node(1)?.attrs as Line | undefined;

/** Relabels every selected line. */
function relabel(change: (now: Line) => Partial<Line>): Command {
  return (state, dispatch) => {
    const { tr, doc, selection } = state;
    doc.nodesBetween(selection.from, selection.to, (node, position) => {
      if (node.type.name !== "line") return true;
      const now = node.attrs as Line;
      tr.setNodeMarkup(position, null, { ...now, ...change(now) });
      return false;
    });
    dispatch?.(tr);
    return true;
  };
}

const become = (kind: Kind) =>
  relabel((now) => ({
    kind,
    indent: isList(kind) ? now.indent : 0,
    checked: kind === "task" && now.checked,
  }));

export function kindsIn({ doc, selection }: EditorState) {
  const kinds = new Set<Kind>();
  doc.nodesBetween(selection.from, selection.to, (node) => {
    if (node.type.name === "line") kinds.add(node.attrs.kind);
  });
  return kinds;
}

/** Makes the selected lines this kind, or text again if they already are. */
export const toggleKind =
  (kind: Kind): Command =>
  (state, dispatch) => {
    const kinds = kindsIn(state);
    return become(kinds.size === 1 && kinds.has(kind) ? "text" : kind)(
      state,
      dispatch,
    );
  };

export const toggle = (name: MarkName) => toggleMark(schema.marks[name]);

/** Turns the line with the caret into a divider, and moves the caret below it. */
function divide(tr: Transaction) {
  const { $from } = tr.selection;
  const after = $from.after(1);
  tr.setNodeMarkup($from.before(1), null, { ...plain, kind: "divider" });
  if (after === tr.doc.content.size) tr.insert(after, line());
  return tr
    .setSelection(TextSelection.create(tr.doc, after + 1))
    .scrollIntoView();
}

export const insertDivider: Command = (state, dispatch) => {
  if (!state.selection.$from.depth) return false;
  dispatch?.(divide(state.tr));
  return true;
};

export const enter: Command = (state, dispatch) => {
  const { tr } = state;
  if (!state.selection.empty) tr.deleteSelection();
  const { $from } = tr.selection;
  if (!$from.depth) return false;
  const now = $from.parent.attrs as Line;
  const list = isList(now.kind);
  // A new item isn't ticked. After a heading comes text.
  const next = list ? { ...now, checked: false } : plain;
  if (list && !$from.parent.content.size)
    // Enter on an empty item leaves the list, one level at a time.
    tr.setNodeMarkup(
      $from.before(),
      null,
      now.indent ? { ...next, indent: now.indent - 1 } : plain,
    );
  else if ($from.parentOffset === 0 && $from.parent.content.size)
    // At the start, the line keeps its label and moves down.
    tr.insert($from.before(), line(next));
  else tr.split($from.pos, 1, [{ type: schema.nodes.line, attrs: next }]);
  dispatch?.(tr.scrollIntoView());
  return true;
};

export const backspace: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || !$from.depth || $from.parentOffset) return false;
  if ($from.parent.attrs.kind !== "text") return become("text")(state, dispatch);
  const above = $from.index(0) && state.doc.child($from.index(0) - 1);
  if (!above) return true;
  const { tr } = state;
  const start = $from.before();
  // Joined lines take the label of the first, so an empty one goes away instead.
  if (above.content.size) tr.join(start);
  else tr.delete(start - above.nodeSize, start);
  dispatch?.(tr.scrollIntoView());
  return true;
};

const deleteForward: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || !$from.depth || $from.parentOffset < $from.parent.content.size)
    return false;
  const after = $from.after();
  if (after === state.doc.content.size) return true;
  const { tr } = state;
  if ($from.parent.content.size) tr.join(after);
  else tr.delete($from.before(), after);
  dispatch?.(tr.scrollIntoView());
  return true;
};

/** Only takes Tab inside a list, so it still leaves the editor elsewhere. */
const indent =
  (step: 1 | -1): Command =>
  (state, dispatch) => {
    const now = labels(state);
    if (!now || !isList(now.kind)) return false;
    return relabel(({ kind, indent }) =>
      isList(kind)
        ? { indent: Math.min(Math.max(indent + step, 0), maxIndent) }
        : {},
    )(state, dispatch);
  };

export const keys = (undo: () => void, redo: () => void) => {
  const run = (action: () => void) => () => {
    action();
    return true;
  };
  return [
    keymap({
      Enter: enter,
      "Shift-Enter": enter,
      Backspace: backspace,
      "Mod-Backspace": backspace,
      Delete: deleteForward,
      Tab: indent(1),
      "Shift-Tab": indent(-1),
      "Mod-b": toggle("bold"),
      "Mod-i": toggle("italic"),
      "Mod-z": run(undo),
      "Shift-Mod-z": run(redo),
      "Mod-y": run(redo),
    }),
    keymap(baseKeymap),
  ];
};

const typed: Record<string, Kind> = {
  "#": "heading",
  "##": "subheading",
  "-": "bullet",
  "*": "bullet",
  "1.": "number",
  "[]": "task",
  "[ ]": "task",
};

/** Typing "# " or "- " at the start of a line makes a heading or list. */
export function shortcut(state: EditorState, text: string) {
  const { $from, empty } = state.selection;
  if (!empty || !$from.depth) return;
  const now = $from.parent.attrs as Line;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const { tr } = state;
  if (text === "-" && before === "--" && now.kind === "text")
    return $from.parent.content.size === 2
      ? divide(tr.delete($from.start(), $from.pos))
      : undefined;
  const kind = text === " " && Object.hasOwn(typed, before) && typed[before];
  if (!kind || !(now.kind === "text" || (now.kind === "bullet" && kind === "task")))
    return;
  tr.delete($from.start(), $from.pos);
  return tr.setNodeMarkup($from.before(), null, { ...now, kind });
}

export const shortcuts = new Plugin({
  props: {
    handleTextInput(view, _from, _to, text) {
      const tr = !view.composing && shortcut(view.state, text);
      if (tr) view.dispatch(tr);
      return !!tr;
    },
  },
});
