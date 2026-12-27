import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { stretch, usernamePattern } from "./stretch";

// For signup and recovery. The server never sees the password, so only the client
// can check it.
export function checkNewPassword(password: string) {
  if (Array.from(password.normalize("NFC")).length < 12)
    throw new Error("Use at least 12 characters");
}

// Only send passwordKey to the API. The salt comes from the username, so a new
// device can sign in without asking the server for one, which would reveal whether
// the account exists. Usernames are unique and can't change.
export async function derivePassword(username: string, password: string) {
  const name = username.trim().toLowerCase();
  if (!usernamePattern.test(name)) throw new Error("Invalid username");
  const context = "agrat password v1/" + name;
  const { loginKey, wrappingKey } = await stretch(
    password.normalize("NFC"),
    sha256(utf8ToBytes(context)),
    context,
    "login",
  );
  return { passwordKey: loginKey, wrappingKey };
}
