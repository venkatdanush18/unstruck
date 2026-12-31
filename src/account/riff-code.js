// A riff is four strings, 0 to 5. Only a salted fingerprint of it is kept, never the notes.
// It opens the account on this computer, as a PIN does. It is not a password: it never goes online, and four notes would be too few for that.
export const riffLength = 4;
export const riffTries = 3;
const rounds = 120000;
const toText = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const toBytes = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

export const isRiff = (notes) => Array.isArray(notes) && notes.length === riffLength && notes.every((note) => Number.isInteger(note) && note >= 0 && note < 6);

async function fingerprint(notes, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(notes.join("-")), "PBKDF2", false, ["deriveBits"]);
  return toText(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, key, 256));
}
export async function keepRiff(notes) {
  if (!isRiff(notes)) throw new Error("A riff has four notes");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toText(salt), print: await fingerprint(notes, salt) };
}
export async function sameRiff(notes, kept) {
  if (!isRiff(notes) || !kept?.salt || !kept?.print) return false;
  return await fingerprint(notes, toBytes(kept.salt)) === kept.print;
}
