// Names, lengths, waveforms and WAV files for recordings. Pure functions, tested in tests/recordings.test.mjs.
export const clock = (seconds) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;

export const cleanName = (name, fallback) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || fallback;

// Safe on Windows and macOS.
export const fileName = (name) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "") || "Unstruck";

// The loudest moment in each of `count` equal parts, 0 to 1.
export function peaksOf(channels, count = 72) {
  const length = channels[0]?.length ?? 0;
  const peaks = Array.from({ length: count }, (_, part) => {
    let peak = 0;
    const step = Math.max(1, Math.floor(length / count / 400));
    for (let index = Math.floor(length * part / count); index < Math.floor(length * (part + 1) / count); index += step) {
      for (const channel of channels) peak = Math.max(peak, Math.abs(channel[index]));
    }
    return peak;
  });
  const highest = Math.max(...peaks, 0.001);
  return peaks.map((peak) => Math.round(peak / highest * 100) / 100);
}

// 16-bit WAV: every music program opens it. The end fades for a moment, so a take that stops while a note rings has no click.
export function wavBytes(channels, rate, fade = 0.12) {
  const length = channels[0].length;
  const count = channels.length;
  const bytes = new DataView(new ArrayBuffer(44 + length * count * 2));
  const text = (at, letters) => [...letters].forEach((letter, index) => bytes.setUint8(at + index, letter.charCodeAt(0)));
  text(0, "RIFF");
  bytes.setUint32(4, 36 + length * count * 2, true);
  text(8, "WAVEfmt ");
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, count, true);
  bytes.setUint32(24, rate, true);
  bytes.setUint32(28, rate * count * 2, true);
  bytes.setUint16(32, count * 2, true);
  bytes.setUint16(34, 16, true);
  text(36, "data");
  bytes.setUint32(40, length * count * 2, true);
  const fadeFrom = length - Math.round(rate * fade);
  for (let index = 0, at = 44; index < length; index += 1) {
    const level = index > fadeFrom ? (length - index) / (length - fadeFrom) : 1;
    for (let side = 0; side < count; side += 1, at += 2) bytes.setInt16(at, Math.max(-1, Math.min(1, channels[side][index] * level)) * 32767, true);
  }
  return bytes.buffer;
}
