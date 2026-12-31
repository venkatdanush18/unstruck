// Makes the strings of the sitar and the tanpura away from the page, one after another.
import { jawari } from "./jawari.js";

self.onmessage = ({ data: { sampleRate, wanted } }) => {
  for (const { kind, root, frequency, seconds, ...settings } of wanted) {
    const samples = jawari(frequency, seconds, sampleRate, settings);
    self.postMessage({ kind, root, samples }, [samples.buffer]);
  }
};
