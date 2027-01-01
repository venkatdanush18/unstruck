// Decides when the picture must get simpler. No page needed, so it can be tested.
const day = 24 * 3600 * 1000;
export const highest = 3;

// Counts late pictures and slow hand tracking, one second at a time. Says true when the drawing should get simpler.
export function createPacer() {
  let last = 0;
  let window = { from: 0, pictures: 0, late: 0 };
  let bad = 0;
  let slow = 0;
  let quietUntil = 0;
  const rest = (now, time) => { quietUntil = now + time; bad = 0; slow = 0; window = { from: 0, pictures: 0, late: 0 }; };
  return {
    // Opening an instrument is always uneven. That says nothing about the computer.
    rest,
    picture(now, trackingTime = 0) {
      const took = now - last;
      last = now;
      // A single long stop is loading or a hidden page, not a slow computer.
      if (took > 700 || took <= 0) { window = { from: 0, pictures: 0, late: 0 }; return false; }
      if (now < quietUntil) return false;
      window.from ||= now;
      window.pictures += 1;
      if (took > 25) window.late += 1;
      if (now - window.from < 1000) return false;
      const share = window.late / window.pictures;
      window = { from: 0, pictures: 0, late: 0 };
      bad = share > 0.12 ? bad + (share > 0.35 ? 2 : 1) : Math.max(0, bad - 0.5);
      slow = trackingTime > 45 ? slow + 1 : 0;
      if (bad < 2 && slow < 4) return false;
      rest(now, 1500);
      return true;
    },
  };
}

// The level of last time. After a day one step better is tried, in case only another program was busy.
export function rememberedLevel(saved, now) {
  try {
    const { level, at } = JSON.parse(saved);
    if (!Number.isInteger(level)) return 0;
    return Math.max(0, Math.min(highest, now - at > day ? level - 1 : level));
  } catch { return 0; }
}
