// Messages are written in capitals throughout the code. On screen they read better as normal sentences.
const proper = { MIDI: "MIDI", BPM: "BPM", FPS: "FPS", CHROME: "Chrome", EDGE: "Edge" };

export function sentence(text) {
  if (text !== text.toUpperCase()) return text;
  const words = text.split(" ").map((word, index, all) => {
    if (proper[word]) return proper[word];
    // Note names and key names stay as they are: C4–G4, A minor, "press P".
    if (/\d/.test(word) || (/^[B-Z]$/.test(word)) || (word === "A" && /^(MINOR|PENTA|BLUES)$/.test(all[index + 1] ?? ""))) return word;
    return word.toLowerCase();
  }).join(" ");
  return words.replace(/^[^\p{L}]*\p{L}/u, (start) => start.toUpperCase());
}
