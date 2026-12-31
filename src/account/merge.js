// Brings what is on this computer together with what is in the account. Pure functions, tested in tests/account.test.mjs.
import { cleanName } from "../recording-format.js";
import { cleanSong } from "../setlist-format.js";
import { instrumentModes } from "../state.js";

export function cleanStars(stars) {
  const clean = {};
  if (stars && typeof stars === "object" && !Array.isArray(stars)) for (const [key, value] of Object.entries(stars).slice(0, 400)) {
    if (/^[a-z-]{2,20}:[a-z0-9-]{1,40}$/.test(key) && Number.isFinite(value) && value > 0) clean[key] = Math.min(3, Math.round(value));
  }
  return clean;
}
// The best result of both.
export function mergeStars(here, there) {
  const all = { ...cleanStars(here) };
  for (const [key, value] of Object.entries(cleanStars(there))) all[key] = Math.max(all[key] ?? 0, value);
  return all;
}
const songs = (list) => (Array.isArray(list) ? list.map(cleanSong).filter(Boolean).slice(0, 100) : []);
// changed: the list on this computer was edited since the two were last the same. If not, the account's list is the newer one.
export function mergeSongs(here, there, changed) {
  const [mine, saved] = [songs(here), songs(there)];
  if (!changed) return saved;
  if (!saved.length) return mine;
  const seen = new Set(mine.map((song) => JSON.stringify(song)));
  return [...mine, ...saved.filter((song) => !seen.has(JSON.stringify(song)))].slice(0, 100);
}
// A recording's description, as it comes back from the account.
export function cleanEntry(entry) {
  if (!entry || typeof entry.id !== "string" || !/^[a-z0-9-]{4,40}$/.test(entry.id)) return null;
  const number = (value, most) => (Number.isFinite(value) ? Math.max(0, Math.min(most, value)) : 0);
  return {
    id: entry.id, kind: "audio", name: cleanName(String(entry.name ?? ""), "Recording"),
    voice: instrumentModes.has(entry.voice) ? entry.voice : "air-strings", at: number(entry.at, 8.64e15), seconds: number(entry.seconds, 36000), size: number(entry.size, 1e9),
    peaks: Array.isArray(entry.peaks) ? entry.peaks.slice(0, 400).map((peak) => number(peak, 1)) : [],
    notes: Array.isArray(entry.notes) ? entry.notes.slice(0, 4000).filter((note) => note && Number.isFinite(note.at)) : [],
  };
}
