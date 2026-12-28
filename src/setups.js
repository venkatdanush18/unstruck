// Saved performance setups (browser storage).
import { setupSelect } from "./dom.js";
import { savePreference } from "./preferences.js";
import { setTempo } from "./looper.js";
import { createPreset, exportPresets, mergeImportedPresets, parsePresets } from "./setup-format.js";
import { scaleModes, state, tone } from "./state.js";
import { loadSounds, setEasyPlay, setSensitivity, showHint, updateScaleUI, updateToneUI } from "./ui.js";

export function readPerformancePresets() {
  try { return parsePresets(window.localStorage.getItem("resonance-performance-presets")); }
  catch { return []; }
}

export function refreshPresetSelect(selectedId = "") {
  const presets = readPerformancePresets();
  setupSelect.replaceChildren(new Option("LOAD SETUP", ""));
  presets.forEach((preset) => setupSelect.add(new Option(preset.name, preset.id)));
  if (selectedId && presets.some((preset) => preset.id === selectedId)) setupSelect.value = selectedId;
}

function storePresets(presets) {
  if (savePreference("resonance-performance-presets", JSON.stringify(presets))) return true;
  showHint("BROWSER STORAGE IS FULL OR BLOCKED · SETUP NOT SAVED", "!", 2600);
  return false;
}

export function exportSetups() {
  const presets = readPerformancePresets();
  if (!presets.length) {
    showHint("SAVE A SETUP FIRST", "⌁", 1500);
    return;
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([exportPresets(presets)], { type: "application/json" })), download: "unstruck-setups.json" });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showHint(`${presets.length} ${presets.length === 1 ? "SETUP" : "SETUPS"} EXPORTED TO YOUR DOWNLOADS`, "✓", 2000);
}

export async function importSetups(file) {
  if (!file) return;
  const { presets, added, skipped } = mergeImportedPresets(readPerformancePresets(), await file.text());
  if (!added) {
    showHint(skipped ? "THOSE SETUPS ARE ALREADY HERE" : "NO SETUPS FOUND IN THAT FILE", "!", 2200);
    return;
  }
  if (!storePresets(presets)) return;
  refreshPresetSelect();
  showHint(`${added} ${added === 1 ? "SETUP" : "SETUPS"} IMPORTED`, "✓", 1800);
}

export function savePerformanceSetup() {
  const name = window.prompt("Name this Unstruck setup:", "My setup");
  if (!name?.trim()) return;
  const presets = readPerformancePresets();
  const id = globalThis.crypto?.randomUUID?.() || `setup-${Date.now()}`;
  const preset = createPreset({
    id, name, tone, sensitivity: state.sensitivity, scale: state.activeScaleIndex, guitarTone: state.sounds.guitar, tempo: state.tempo, sounds: state.sounds, easyPlay: state.assist,
  });
  presets.push(preset);
  if (!storePresets(presets)) return;
  refreshPresetSelect(id);
  showHint(`SETUP SAVED · ${preset.name.toUpperCase()}`, "✓", 1500);
}

export function loadPerformanceSetup(id) {
  const preset = readPerformancePresets().find((item) => item.id === id);
  if (!preset) return;
  Object.assign(tone, preset.tone || {});
  setSensitivity(preset.sensitivity ?? state.sensitivity, false);
  state.activeScaleIndex = Math.max(0, Math.min(scaleModes.length - 1, Number(preset.scale) || 0));
  updateScaleUI();
  loadSounds({ guitar: preset.guitarTone, ...preset.sounds });
  if (typeof preset.easyPlay === "boolean" && preset.easyPlay !== state.assist) setEasyPlay(preset.easyPlay, false);
  setTempo(preset.tempo || 92);
  updateToneUI();
  showHint(`SETUP LOADED · ${preset.name.toUpperCase()}`, "✓", 1500);
}
