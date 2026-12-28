// Small browser-storage helpers. Storage can be blocked, so every call has a fallback.
export function readPreference(key, fallback = "") {
  try { return window.localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

export function savePreference(key, value) {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}
