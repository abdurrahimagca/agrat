import { argon2id } from "@noble/hashes/argon2.js";

export type Stretch = {
  secret: Uint8Array;
  salt: Uint8Array;
  options: { m: number; t: number; p: number; dkLen: number };
};

self.onmessage = ({ data: { secret, salt, options } }: MessageEvent<Stretch>) => {
  self.postMessage(argon2id(secret, salt, options));
};
