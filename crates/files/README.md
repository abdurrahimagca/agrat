# File encryption

Native clients use `agrat-files` directly from Rust. The browser uses the same
record code through WebAssembly. Its [adapter](../../apps/web/src/features/keys/file.ts)
uses Web Crypto to wrap and unwrap the file key, keeping the signed-in account
key non-exportable. Swift and Kotlin bindings are still pending.

Create a fresh file UUID and random 32-byte key for each file. Store the wrapped
key and its account key version alongside the encrypted records. Each device
unlocks the same account key independently. In the browser use
`using file = await openFileKey(id, account, locked)` to release the Wasm key
when done. Never persist the open key.

## Format 1

Integers are big-endian. IDs are the 16 bytes of the UUID in display order.
Context strings are ASCII with no trailing zero. Both formats append a 16-byte
authentication tag to the ciphertext and generate a fresh random nonce per seal.

| Value | Algorithm | Stored bytes | Authenticated context in order |
| --- | --- | --- | --- |
| Wrapped file key | AES-256-GCM | 0x01, 12-byte IV, encrypted key and tag | `agrat/file-key/`, 0x01, file ID, positive i32 account key version |
| Record | XChaCha20-Poly1305 | 0x01, 24-byte nonce, encrypted bytes and tag | `agrat/file-record/`, 0x01, file ID, kind byte, u32 index |

Use kind 1 for metadata such as the name and kind 2 for content. Supply the
expected ID, kind and index when reading. Use index zero for a single record.
The fixtures in `tests` contain the wrapped key and content record on separate
hex lines. Each platform reads the other platform's fixture.

Password changes and kit recovery preserve the account key version. Replacing
the account key requires a new version and rewrapping the file keys. The device
must keep the version it unlocked. Snapshot writes check that version against the account in the same transaction as the write.

Records authenticate independently. The [sync protocol](../../README.md#encrypted-sync) binds a note snapshot to its revision. The encrypted attachment size determines the expected number and lengths of chunks. Chunk indices start at 2 and each index is authenticated under the immutable file key. File IDs,
lengths and record counts are visible to whoever stores them.
