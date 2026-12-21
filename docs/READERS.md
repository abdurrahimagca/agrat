# PDF and EPUB

Mount `<Readers item={selected} />` for file items. The optional `src` prop overrides the owner content URL, so a share can supply its own authorized URL. The viewer expects #2 to serve bytes at `/api/items/:id/content` with HTTP range support.

## Navigation and selection

After the component mounts, dispatch `agrat:locate` on window with detail `{id, anchor: {page}}` or `{id, anchor: {cfi}}`. The caller can set `item.version` before mounting to open a historical version. PDF pages are one-based and expose `data-page` and `data-anchor-kind="pdf"`. The EPUB host has `data-anchor-kind="epub"` and tracks the visible CFI in `data-cfi`. Its bubbling `agrat:epub-selection` event includes `{ cfi, quote, rect }`. Dispatch `agrat:epub-resolve` on the host with `{ cfi, report }` to get a client rectangle for a loaded section.

Bun patches both Foliate layouts to disable scripts in the same-origin content frame. Keep the patch when upgrading Foliate and retest selection in WebKit, where sandboxed frames can affect event handling. The content filter also sanitizes markup and blocks external resources. Scripts and interactive book content are unsupported.

## PDF performance checks

Open a 500-page PDF. Confirm 206 responses in the network panel. Scroll through several pages and jump to the last page. Check that the number of canvases stays close to the number of visible pages plus two. Inspect the Performance API measures before closing the file.

- `agrat:pdf-first-page` times viewer mount to insertion of the first painted canvas.
- `agrat:pdf-scroll-frame` measures the interval between active scroll frames, clearing every 600 samples and on close.

The bitmap cache holds at most 12 million physical pixels. Each canvas is capped at 4 million pixels. Recheck memory, first paint and frame times on Android with a representative document before release.
