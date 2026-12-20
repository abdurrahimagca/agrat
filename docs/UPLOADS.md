# File transport

Send raw file bytes to `POST /api/uploads?space_id=ID&area=inbox&name=file.pdf` with the file Content-Type. Set `area=library` and optionally `parent_id` for folders. Use `POST /api/items/:id/versions` to replace a file. Both respond with `{id, version_id}`. File extensions determine viewer format. Arbitrary types are stored as attachments, never served as executable pages.

For files larger than 8 MiB, set `multipart=1` on the same URL and POST without a body. The response contains an `upload` token. PUT consecutive 8 MiB chunks (last may be smaller) to `/api/uploads/:upload/:part`, starting at part 1. Up to 128 parts (1 GiB) are accepted. POST the JSON array of ordered part responses to `/api/uploads/:upload/complete` or DELETE `/api/uploads/:upload` to cancel. Tokens expire after 24 hours. Configure R2 lifecycle cleanup of incomplete multipart uploads after at least one day. Expired D1 pending_uploads rows can be deleted by expires_at.

GET `/api/items/:id/content` for the current version or append `?version=ID` to retrieve a particular version. Supports single byte ranges, If-Range and If-None-Match.
