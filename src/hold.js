// Counts how long a finger rests on a button. Pure, tested in tests/hold.test.mjs.

export const holdFor = 1000;
// A finger trembles, and the camera loses it for a picture now and then.
const forgive = 220;

// Feed it, for every picture, the id of the button under a finger (or null). Returns { id, share, pressed }.
// A finger that already rests on a button when the buttons appear does not count. It has to come to the button.
export function createHold(duration = holdFor) {
  let on = null;
  let since = 0;
  let seen = 0;
  let blocked = null;
  let fresh = true;
  return {
    // The buttons on screen have changed.
    reset() { on = null; blocked = null; fresh = true; },
    step(id, now) {
      if (fresh) { fresh = false; blocked = id; }
      if (id !== null && id === blocked) { seen = now; return { id: null, share: 0, pressed: false }; }
      if (id === null && now - seen < forgive) return { id: on, share: on === null ? 0 : Math.min(1, (seen - since) / duration), pressed: false };
      if (id === null) { on = null; blocked = null; return { id: null, share: 0, pressed: false }; }
      blocked = null;
      seen = now;
      if (id !== on) { on = id; since = now; }
      const share = Math.min(1, (now - since) / duration);
      if (share < 1) return { id, share, pressed: false };
      // One press for each visit.
      blocked = id;
      on = null;
      return { id, share: 1, pressed: true };
    },
  };
}
