// Which part of a film becomes the short video, and where everything goes in its picture. Pure functions, tested in tests/clip.test.mjs.
// The longest video: YouTube counts square and tall videos up to three minutes as Shorts, and Instagram shows Reels up to three minutes to new people.
export const longest = 180;
export const lengths = [15, 30, 60];

export const lengthsFor = (seconds) => [...lengths.filter((length) => length < seconds - 1), Math.min(longest, seconds)];

// The most played part: the window with the most sound in it. Among equal ones the earliest wins.
export function livelyStart(peaks, seconds, length) {
  if (!peaks.length || length >= seconds) return 0;
  const step = seconds / peaks.length;
  const wide = Math.max(1, Math.round(length / step));
  let sum = peaks.slice(0, wide).reduce((total, peak) => total + peak, 0);
  let [best, at] = [sum, 0];
  for (let index = 1; index + wide <= peaks.length; index += 1) {
    sum += peaks[index + wide - 1] - peaks[index - 1];
    if (sum > best + 0.01) [best, at] = [sum, index];
  }
  // A moment before it, so that the first note is not cut.
  return Math.max(0, Math.min(seconds - length, at * step - 0.4));
}

// Tall: apps cover the top seventh and the bottom third with their own buttons and words, so picture and title stay between them.
export function clipLayout(shape, film, { band = false } = {}) {
  const ratio = film.width / film.height;
  if (shape === "wide") {
    const [width, height] = [1920, 1080];
    const tall = Math.min(height, width / ratio);
    return { width, height, from: { x: 0, y: 0, width: film.width, height: film.height }, to: { x: (width - tall * ratio) / 2, y: (height - tall) / 2, width: tall * ratio, height: tall }, corner: null, title: { x: 96, y: 150, size: 76, align: "left" }, fade: 0 };
  }
  const [width, height] = [1080, 1920];
  // Wide enough for a whole guitar or piano.
  const shown = Math.min(ratio, 1.24);
  const across = film.height * shown;
  const tall = width / shown;
  const to = { x: 0, y: Math.max(410, 850 - tall / 2), width, height: tall };
  return {
    width, height,
    from: { x: (film.width - across) / 2, y: 0, width: across, height: film.height }, to,
    // In the band the player is small in a corner of the film. The cut would lose that corner, so it is put back at the edge, over what is left of it.
    corner: band ? { from: { x: film.width * 0.02, y: film.height * 0.83 - film.width * 0.02, width: film.width * 0.17, height: film.height * 0.17 }, to: { x: -30, y: to.y + tall - 24 - 330 / ratio, width: 330, height: 330 / ratio } } : null,
    title: { x: width / 2, y: 316, size: 84, align: "center" }, fade: 90,
  };
}

// Instagram asks for H.264 pictures and AAC sound in an MP4. Computers without AAC get the next best thing.
export const clipTypes = [
  { type: "video/mp4;codecs=avc1.640028,mp4a.40.2", anywhere: true },
  { type: "video/mp4;codecs=avc1.42001f,mp4a.40.2", anywhere: true },
  { type: "video/mp4;codecs=avc1.640028,opus" },
  { type: "video/webm;codecs=vp9,opus" },
  { type: "video/webm" },
];
