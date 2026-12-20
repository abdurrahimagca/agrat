# Product doc: aint gonna read all that

_Draft v0. Last updated 2026-12-20._

## One-liner

One editor for every file. Open a PDF, an EPUB, a Markdown note or a CSV and work on it the same way: highlight, draw, comment, link. The original file stays untouched.

## Problem

Reading and thinking happen in different apps. The PDF is in a viewer, the notes are in Markdown, the sketch is on paper, and the links between them sit in your head. Annotations are locked inside the app that made them, and links break when a file moves.

## Principles

1. **The file is sacred.** Originals are never rewritten. Annotations, ink and comments go in a separate layer that you can hide in one click.
2. **Everything is linkable.** You can link a file, a section, a passage, a table cell or a diagram node, and the link keeps working.
3. **One set of tools.** Highlight, ink, comment and link work the same on every format. Format-specific tools add to that set and never replace it.
4. **Quiet UI.** The document matters more than the chrome. Type does most of the work.
5. **Your files stay yours.** Originals are never rewritten, and you can always export them. In v1 the app needs a connection and caches files locally.

## Core concepts

| Concept | What it is |
|---|---|
| **Space** | A top-level context such as Personal, Work or Study. Each has its own Inbox and Library. |
| **Inbox** | Fast capture: quick captures, meeting notes, reminders. **Disposable notes** are capped at 200 characters and expire after 30 days unless you keep them. |
| **Library** | Your real files. Shown as a tree, but it's a view (see Collections). |
| **Collection** | Folders, shelves and database views over the *same* files. One file can sit in many collections. |
| **Annotation layer** | Highlights, ink, pasted images and comments for a file, stored next to it and never inside it. |
| **Canvas** | Every file sits on an infinite canvas, so you can sketch in the margin and draw arrows to the text. |
| **Anchor** | A stable address for a selection: file, page or section, line, passage or region. Links and comments attach to anchors. |
| **Permanent link** | A link to an anchor. It can render as text, a hover preview, a card or an embed. |
| **Backlinks** | Everything that cites a file or passage. |

## Formats (v1 target)

- **Read and annotate:** PDF, EPUB, HTML, DOCX
- **Read, write and annotate:** Markdown, plain text, CSV
- **Draw:** sketches, images, shapes
- **Diagrams as source:** Mermaid, PlantUML (edit source, inspect render, comment on nodes)

Direct editing of imported formats (DOCX, HTML) is out of scope for v1.

## Key flows

### 1. Read and annotate
Open `Acoustics.pdf` and select a line. Highlight it, comment on it, or sketch in the margin. Toggle **Annotations on/off** to see the original. The status bar shows the current anchor (`Page 5, line 24 selected`).

### 2. Link a selection
Select a passage and choose **Copy link**. Paste it into `Thesis.md`, where it shows as a quote card with its source (`Acoustics.pdf · p. 5 · line 24`). You can paste it as Preview, Markdown or HTML.

### 3. Follow and trace
Hover a link to preview the source, or click it to open the source at that passage. From any passage, see which files cite it (backlinks).

### 4. Capture and file
Jot a disposable note in the Inbox. Insert it into a file later, or let it expire.

### 5. Share
Create a `/share/` link to a file, collection or passage. Make it public or password-protected, and choose whether visitors can comment. Guest comments appear in your copy, marked as guest.

### 6. Export
Export a **clean** copy (the original) or an **annotated** copy. Before exporting, preview page edges, margin sketches and comment visibility.

## Anchoring and resilience

This is the hardest technical problem and the product's main advantage.

- Anchors store several selectors: position, text quote with prefix and suffix, and a structural path. This is the same idea as the W3C Web Annotation selectors.
- When text reflows (EPUB font size, an edited Markdown file), highlights follow the words, not the coordinates.
- If a file moves, links follow it through a content hash plus a stable file ID.
- If a target disappears, the annotation is **kept as an orphan** so you can reassign it. It is never silently deleted.

## Non-goals (v1)

- Real-time multiplayer collaboration and shared Spaces. People see each other's work only through share links
- Offline editing (v1 is online with a local cache)
- Full WYSIWYG editing of DOCX or HTML
- AI summaries, despite the name. Maybe later, as an ironic feature.

## Open questions

- [x] **Platform:** web on a Cloudflare Worker, Tauri apps for Linux, macOS and Android, a CLI and an MCP server. See [ARCHITECTURE.md](ARCHITECTURE.md)
- [x] **Storage:** originals in R2, everything else in D1. Google Drive may come later as an adapter
- [x] **Sync:** the server is the source of truth, and clients keep a cache
- [x] **Selection URLs** use `/#/cite/{itemId}/{versionId or current}/{encodeURIComponent(JSON.stringify(anchor))}`. Item IDs survive moves and renames. A selection anchor includes its format, quoted text, UTF-16 offsets and optional page or CFI. Backlinks address a line in the current Markdown source. The fragment carries quoted text, so treat the URL as private. Opening it requires owner access and grants no permissions. Pasting into a note stores an ordinary Markdown link. Each saved occurrence creates one links row.
- [ ] **Ink engine:** pressure and Apple Pencil support on day one?
- [ ] **MVP cut:** which 2–3 formats ship first? Suggested: PDF + Markdown + canvas ink.

## Suggested MVP

1. A Space with Library tree and Inbox
2. A PDF viewer with highlight, comment, ink and an annotations toggle
3. A Markdown editor
4. Copy a link from a PDF selection, paste it into Markdown, and see it render as a quote card
5. Backlinks panel
