import type { OpenAccount } from "@/features/auth/device";
import { openAttachment } from "@/features/files/attachment";
import { getReading, getRow, putReading } from "@/features/files/storage";
import { FileRecord, openFileKey } from "@/features/keys/file";

export type Opened = Awaited<ReturnType<typeof openToRead>>;

/** Opens a file with what earlier reading left on this device, all encrypted with the file's key. */
export async function openToRead(account: OpenAccount, id: string) {
  const { owner } = account;
  const row = await getRow(owner, id);
  const key = await openFileKey(id, account, row.locked);
  let closed = false;

  async function read(kind: FileRecord, index?: number) {
    const sealed = await getReading(owner, id, index);
    if (!sealed || closed) return;
    try {
      return new TextDecoder().decode(key.open(kind, index ?? 0, sealed));
    } catch {
      // It can be made again, so a damaged one is as good as none.
    }
  }
  async function write(kind: FileRecord, text: string, index?: number) {
    if (closed) return;
    const sealed = key.seal(kind, index ?? 0, new TextEncoder().encode(text));
    await putReading(owner, id, sealed, index);
  }

  try {
    const [blob, place] = await Promise.all([
      openAttachment(account, id),
      read(FileRecord.Place),
    ]);
    return {
      blob,
      place,
      keepPlace: (place: string) => write(FileRecord.Place, place),
      pageText: (page: number) => read(FileRecord.PageText, page),
      keepPageText: (page: number, text: string) =>
        write(FileRecord.PageText, text, page),
      close() {
        if (closed) return;
        closed = true;
        key[Symbol.dispose]();
      },
    };
  } catch (error) {
    key[Symbol.dispose]();
    throw error;
  }
}
