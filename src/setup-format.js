// The saved format of performance setups, kept separate from the page so it can be tested.
// Setups already stored in browsers use this shape, so any change here must stay backward compatible.
export function parsePresets(text) {
  try {
    const saved = JSON.parse(text || "[]");
    return Array.isArray(saved) ? saved.filter((preset) => preset && typeof preset.name === "string") : [];
  } catch { return []; }
}

export function createPreset({ id, name, tone, sensitivity, scale, guitarTone, tempo, sounds, easyPlay }) {
  return { id, name: name.trim().slice(0, 28), tone: { ...tone }, sensitivity, scale, guitarTone, tempo, ...(sounds && { sounds: { ...sounds } }), ...(easyPlay !== undefined && { easyPlay }) };
}

export function exportPresets(presets) {
  return JSON.stringify({ app: "resonance", kind: "setups", version: 1, setups: presets }, null, 2);
}

// Adds setups from an exported file (or a raw copy of the stored list). Existing setups are never replaced.
export function mergeImportedPresets(existing, text) {
  let imported = [];
  try {
    const parsed = JSON.parse(text);
    imported = parsePresets(JSON.stringify(Array.isArray(parsed) ? parsed : parsed?.setups));
  } catch {}
  const known = new Set(existing.map((preset) => preset.id));
  const added = imported.filter((preset) => {
    if (typeof preset.id !== "string" || known.has(preset.id)) return false;
    known.add(preset.id);
    return true;
  });
  return { presets: [...existing, ...added], added: added.length, skipped: imported.length - added.length };
}
