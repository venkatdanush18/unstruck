// Stars earned in Learn, kept in this browser.
import { readPreference, savePreference } from "./preferences.js";

const key = "unstruck-progress";
const read = () => { try { return JSON.parse(readPreference(key, "{}")) || {}; } catch { return {}; } };

export const starsOf = (voice, id) => Math.max(0, Math.min(3, Number(read()[`${voice}:${id}`]) || 0));
// Keeps the best result. Returns whether this was a new best.
export function saveStars(voice, id, stars) {
  if (stars <= starsOf(voice, id)) return false;
  savePreference(key, JSON.stringify({ ...read(), [`${voice}:${id}`]: stars }));
  document.dispatchEvent(new CustomEvent("progress-saved"));
  return true;
}
