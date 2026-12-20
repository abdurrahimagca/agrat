# Native shell

The shell opens https://agrat.space/ so Access cookies and API calls share an origin.
It needs a network connection and the deployed web app. The desktop shortcut
Cmd/Ctrl+Shift+Space focuses the window and sends the agrat:capture event.
Web UI changes must be deployed separately before they appear in the shell.

Install Tauri 2 platform prerequisites and Bun. From apps/web run
`bun install`, `bun run build` and `bun run tauri build --bundles appimage`
(or `--bundles app` on macOS). For Android follow the initialization, Kotlin
copy and build steps in .github/workflows/native.yml. The Android bridge exposes
window.renderAndroidPdf(blob, page, width) to the reader for failed renders.
It supports files up to 18 MiB and one-based pages, using Android's PdfRenderer.

The manual workflow uploads unsigned build artifacts only. Sign, notarize where
required, and test on devices before distributing. Test sign-in and the tree
at 390px wide, opening a file, returning to the same space, and capture.
