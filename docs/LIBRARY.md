# Library

Apply migration 0015 with the usual D1 migration command. Cmd/Ctrl+K searches
names, comments and the FTS5 index. Opening search also requests up to 50
pending files, newest first, and indexes them sequentially in the browser
using the authenticated content route. Files above 32 MiB, archives with more
than 16 MiB of selected XML, and documents over 1,000 sections or 1.5 million
characters are outside this pass. Images use their names only. Unreadable
files retry on the next search. The browser fetches original files over the
network, so indexing a new library can be bandwidth intensive.

Search results include an excerpt and target the matching page and text when
the reader exposes them in the DOM. The agrat:match event carries id, locator,
snippet and query for reader-specific navigation. Text across DOM nodes, EPUB
frames and canvas-only content may only show the excerpt.

Create a collection with the plus button. Select an item, then expand the
collection and add the selection. Removing it leaves its original location
untouched. Cmd/Ctrl+Shift+Space opens quick capture, as does the desktop
shell's agrat:capture event. Notes expire from the Inbox after 30 days unless
kept. Clear soft deletes an item. Physical cleanup is separate. File capture
requires the upload API. The native shell and reader branches need integration
with this branch before testing their shortcuts and navigation together.
