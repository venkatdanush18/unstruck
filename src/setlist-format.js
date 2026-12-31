// The songs of a show, in order. Pure functions, tested in tests/setlist.test.mjs. The list is stored in the browser, so changes have to stay backward compatible.
import { instrumentModes, instrumentSounds, scaleModes } from "./state.js";

const between = (value, low, high, fallback) => (Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback);

export function cleanSong(song) {
  if (!song || typeof song.name !== "string" || !(instrumentModes.has(song.voice) || song.voice === "air-strings")) return null;
  const sounds = instrumentSounds[song.voice] ?? [];
  return {
    name: song.name.trim().slice(0, 40) || "Song",
    voice: song.voice,
    sound: sounds.some(([id]) => id === song.sound) ? song.sound : sounds[0]?.[0] ?? null,
    scale: scaleModes.some(({ id }) => id === song.scale) ? song.scale : scaleModes[0].id,
    tempo: between(song.tempo, 40, 220, 92),
    easyPlay: song.easyPlay !== false,
    color: typeof song.color === "string" ? song.color : "ice",
    tone: { amp: between(song.tone?.amp, 0.24, 0.92, 0.68), sustain: between(song.tone?.sustain, 0.5, 1.8, 1), room: between(song.tone?.room, 0, 0.48, 0.18), vibrato: between(song.tone?.vibrato, 0, 0.9, 0.42) },
  };
}

export function parseSetList(text) {
  try {
    const list = JSON.parse(text || "[]");
    return Array.isArray(list) ? list.map(cleanSong).filter(Boolean) : [];
  } catch { return []; }
}

// Moves one song up or down. at: which song is open now; it stays the open one. Returns { list, at }.
export function moveSong(list, index, by, at = -1) {
  const to = index + by;
  if (!list[index] || !list[to]) return { list, at };
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return { list: next, at: at === index ? to : at === to ? index : at };
}

export function removeSong(list, index, at = -1) {
  if (!list[index]) return { list, at };
  return { list: list.filter((_, other) => other !== index), at: at === index ? -1 : at > index ? at - 1 : at };
}
