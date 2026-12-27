export function base64(bytes: Uint8Array) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 16384)
    raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(raw);
}
export const bytes = (value: string) =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
