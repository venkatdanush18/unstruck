// Who plays here, and what is saved for them. Everything is on this computer first; the online account gets a copy when there is one.
import { readPreference, savePreference } from "../preferences.js";
import { listRecordings, recordingFile, saveRecording } from "../recordings-store.js";
import { cleanEntry, mergeSongs, mergeStars } from "./merge.js";
import { keepRiff, sameRiff } from "./riff-code.js";
import * as service from "./service.js";

const [profileKey, starsKey, songsKey, changedKey, ownerKey] = ["unstruck-profile", "unstruck-progress", "unstruck-setlist", "unstruck-setlist-changed", "unstruck-saved-for"];
const read = (key, fallback) => { try { return JSON.parse(readPreference(key, "")) ?? fallback; } catch { return fallback; } };

// { name, riff, open, userId, email }. open: logged in now. userId and email are there only with an online account.
let profile = read(profileKey, null);
export const account = {
  // idle, saving, saved, offline
  status: "idle", cloud: [],
  get profile() { return profile; },
  get open() { return Boolean(profile?.open); },
  get online() { return Boolean(profile?.open && profile.userId && service.sessionUser()?.id === profile.userId); },
};
const changed = () => document.dispatchEvent(new CustomEvent("account-changed"));
function keep(next) {
  profile = next;
  savePreference(profileKey, JSON.stringify(profile));
  changed();
}
const setStatus = (status) => { account.status = status; changed(); };

export const cleanPlayer = (name) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 24);
export async function createProfile({ name, notes, user }) {
  keep({ name: cleanPlayer(name) || "Player", riff: await keepRiff(notes), open: true, userId: user?.id ?? null, email: user?.email ?? null });
  if (user) await takeOver(user);
}
export const isMine = (notes) => sameRiff(notes, profile?.riff);
export function enter() { keep({ ...profile, open: true }); if (profile.userId) sync(); }
export async function changeRiff(notes) { keep({ ...profile, riff: await keepRiff(notes) }); }
// Locks the account on this computer. The riff opens it again.
export function logOut() { account.cloud = []; keep({ ...profile, open: false }); }
export async function forget() {
  if (service.sessionUser()) await service.endSession();
  account.cloud = [];
  keep(null);
}
export async function removeAccount() {
  await service.deleteAccount();
  await forget();
}

// Logged in by email.
export async function useAccount(user) {
  if (profile) keep({ ...profile, open: true, userId: user.id, email: user.email, name: user.name || profile.name });
  await takeOver(user);
}
// Stars and set lists of two people on one computer are never mixed.
async function takeOver(user) {
  const owner = readPreference(ownerKey);
  if (owner && owner !== user.id) {
    savePreference(`unstruck-kept-${owner}`, JSON.stringify({ stars: read(starsKey, {}), songs: read(songsKey, []) }));
    const mine = read(`unstruck-kept-${user.id}`, { stars: {}, songs: [] });
    savePreference(starsKey, JSON.stringify(mine.stars));
    savePreference(songsKey, JSON.stringify(mine.songs));
    savePreference(changedKey, "");
  } else if (!owner && read(songsKey, []).length) savePreference(changedKey, "1");
  savePreference(ownerKey, user.id);
  document.dispatchEvent(new CustomEvent("saves-loaded"));
  await sync();
}

let running = null;
let again = false;
// Never throws: an account that cannot be reached must not get in the way of playing.
export function sync() {
  if (!account.online) return Promise.resolve();
  if (running) { again = true; return running; }
  setStatus("saving");
  running = (async () => {
    do {
      again = false;
      const saved = await service.readSaves();
      const stars = mergeStars(read(starsKey, {}), saved?.stars);
      const before = readPreference(songsKey, "[]");
      const songs = mergeSongs(read(songsKey, []), saved?.songs, Boolean(readPreference(changedKey)) || !saved);
      if (JSON.stringify(stars) !== JSON.stringify(saved?.stars ?? null) || JSON.stringify(songs) !== JSON.stringify(saved?.songs ?? null)) await service.writeSaves(stars, songs);
      savePreference(starsKey, JSON.stringify(mergeStars(stars, read(starsKey, {}))));
      if (readPreference(songsKey, "[]") === before) { savePreference(songsKey, JSON.stringify(songs)); savePreference(changedKey, ""); }
      else again = true;
      document.dispatchEvent(new CustomEvent("saves-loaded"));
      account.cloud = (await service.readRecordings()).map(({ entry }) => cleanEntry(entry)).filter(Boolean);
    } while (again);
    setStatus("saved");
  })().catch((error) => {
    console.warn("The account could not be reached. Everything is still saved on this computer.", error);
    setStatus("offline");
  }).finally(() => { running = null; });
  return running;
}

let timer = 0;
export function saveSoon() { clearTimeout(timer); timer = setTimeout(sync, 1500); }
document.addEventListener("progress-saved", saveSoon);
document.addEventListener("setlist-saved", () => { savePreference(changedKey, "1"); saveSoon(); });
window.addEventListener("online", () => sync());

export const inAccount = (id) => account.cloud.some((entry) => entry.id === id);
export async function keepRecording(entry) {
  const file = await recordingFile(entry.id);
  if (!file) throw new Error("The file of this recording is missing");
  if (file.size > service.largestRecording) throw Object.assign(new Error("too long"), { reason: "long" });
  if (!inAccount(entry.id) && account.cloud.length >= service.recordingLimit) throw Object.assign(new Error("full"), { reason: "full" });
  try { await service.sendRecording(entry, file); }
  catch (error) { if (/recordings_full/.test(error.message)) error.reason = "full"; throw error; }
  account.cloud = [cleanEntry(entry), ...account.cloud.filter(({ id }) => id !== entry.id)];
  changed();
}
export async function renameInAccount(entry) { if (account.online && inAccount(entry.id)) await service.sendRecording(entry, null); }
export async function dropFromAccount(id) {
  if (!account.online || !inAccount(id)) return;
  await service.dropRecordings([id]);
  account.cloud = account.cloud.filter((entry) => entry.id !== id);
  changed();
}
// A recording made on another computer comes here the first time it is needed.
export async function bringHere(entry) {
  const file = await service.fetchRecording(entry.id);
  await saveRecording({ ...entry, size: file.size }, file);
}
export async function onlyInAccount() {
  if (!account.online) return [];
  const here = new Set((await listRecordings()).map(({ id }) => id));
  return account.cloud.filter(({ id }) => !here.has(id));
}
if (account.online) sync();
