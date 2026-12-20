# Annotations

Key the component by item ID so selection state and pending requests stay with the open document.

```svelte
{#key selected.id}
  <Annotations itemId={selected.id}>
    <!-- Render the note editor, reader or table here. -->
  </Annotations>
{/key}
```

The document viewer supplies the child markup. The component is mounted with an empty slot on the pre-viewer shell. For ink, place this component inside Drawing. Original mode hides the `data-annotations` layer and keeps the selection controls available.

## Selectors

- Markdown uses rendered UTF-16 offsets inside `[data-anchor-kind="md"]`. PDF uses the same offsets within a single `[data-anchor-kind="pdf"][data-page]` plus normalized top-left [x, y, width, height] rectangles. Page numbers start at one.
- A quote and up to 48 characters of prefix and suffix let the renderer locate shifted passages. The renderer flags missing or ambiguous text after a debounce. An unmounted virtual page does not imply an orphan. Reattachment is local to the same PDF page or Markdown preview.
- EPUB emits `agrat:epub-selection` with CFI, quote and viewport rectangle. The host answers `agrat:epub-resolve` with a viewport rectangle for the supplied CFI. A section that is unavailable cannot be distinguished from an unloaded section.
- CSV stores inclusive zero-based [row, column] pairs in from and to. The margin resolves rendered cells by data-row and data-col.
- Ink uses page numbers and a JSON body containing surface, width normalized to the page and [x, y, pressure] points. Guest comments may refer to the document as a whole.

## Selection shortcuts

Alt+H highlights, Alt+C opens a comment and Alt+L copies a citation. Escape dismisses the toolbar or editor. Copy uses the displayed version or the latest version returned with the annotation list.
