# Document sharing

Run the D1 migration 0018_share_limits before serving links. Configure a Cloudflare Access bypass specifically for /share/* and keep /api/* protected. Set SHARE_SECRET to a random 32-byte secret with Wrangler. Rotating it invalidates password and guest cookies. Guest comments also require TURNSTILE_SITE_KEY and TURNSTILE_SECRET for this hostname. Store secrets in Worker secrets or local .dev.vars.

Select a file or note and choose Share. Public links work without cookies. Password links require the signed cookie, scoped to that link for 24 hours. The link follows the document's current version. Turning off downloads hides the explicit download option. As with any in-browser viewer, someone who can read the document can retain the bytes used by the viewer. Use Account → Shares to revoke a link.

The public page renders independently of the authenticated shell. It serves a read-only Vite entry through the share's path, so no Access exception for application assets is needed. The build discovers the Readers and Formats components from #3, #4 and #6. Until those components are available the page uses native PDF/image previews, escaped text, or indexed text. Documents without a suitable preview show an unavailable state. Annotations appear as a list below the document. Guest comments are document-level annotations tied to this share. The owner margin and deletion controls use #9. Token management in Account → Settings uses #22.

To test locally, build the web app first and open the Worker at localhost:8787. Use the same origin for both the form and its destination. The Vite proxy is intended for the authenticated shell.
