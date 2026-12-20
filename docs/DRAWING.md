# Drawing and view modes

Mount Drawing keyed by item ID. Its child snippet holds the page viewer and optional margin UI. The current shell supplies an empty page until viewers are connected.

```svelte
{#key selected.id}
  <Drawing itemId={selected.id}>
    <!-- Document and margin go here. -->
  </Drawing>
{/key}
```

The Pen and Erase buttons toggle drawing input. Toggle off to restore touch scrolling and text selection. Canvas shows a separate sketch surface. Original hides both ink surfaces and any child layer with the data-annotations attribute. Each browser remembers the last view mode per document.

The API dependency is the annotations branch. GET and POST use `/api/items/:id/annotations` and DELETE appends the annotation ID. Each stroke is an ink annotation with a one-based page anchor, normalized vector points and pressure samples. Undo removes a created stroke or recreates an erased one. History lasts until the document is closed.

PDF pages expose data-page and keep empty elements for virtual pages. Drawing only allocates bitmaps for mounted pages. Other formats use one continuous surface. The sketch column follows the same page geometry as the document.
