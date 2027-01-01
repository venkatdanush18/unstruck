// Follows a player through a song and judges what they play. Pure logic without sound or pictures, tested in tests/practice.test.mjs.
// "wait": the song stands still until the right note comes. "time": the song runs, and every note is early, on time, late or missed.
// Times are seconds.

export const onTime = 0.1;
export const reach = 0.24;

export function createPractice({ steps, bar, length, mode = "wait", secondsPerBeat = 0.7, from = 0, to = length }) {
  // Notes on the same beat belong together, such as kick and hi-hat. Their order does not matter.
  const notes = steps.filter(({ beat }) => beat >= from && beat < to).map((step) => ({ ...step, verdict: null, tries: 0, offset: 0 }));
  let startedAt = null;
  let next = 0;
  let extra = 0;

  const waiting = () => notes.filter((note) => !note.verdict && note.beat === notes[next]?.beat);
  const advance = () => { while (notes[next]?.verdict) next += 1; };
  const timeOf = (note) => startedAt + (note.beat - from) * secondsPerBeat;

  return {
    notes, mode, from, to, bar,
    // at: when the first beat sounds.
    start(at) { startedAt = at; },
    // A part without notes is free playing. It ends with the clock.
    get done() { return notes.length > 0 && next >= notes.length; },
    get next() { return notes[next] ?? null; },
    get expected() { return waiting(); },
    // The beat that is playing now. While waiting it stays on the next note.
    beatAt(now) { return mode === "wait" ? notes[next]?.beat ?? to : startedAt === null ? from - bar : from + (now - startedAt) / secondsPerBeat; },
    timeOf,

    // Returns what this note was: { verdict, note, offset } or null when it does not matter.
    // Without an id the tap has no pitch of its own: it plays whatever the song has there ("Just tap").
    play(id, now) {
      if (next >= notes.length) return null;
      if (id === null) {
        const free = notes.filter((note) => !note.verdict);
        const note = mode === "wait" ? free[0] : startedAt === null ? null : free.reduce((best, other) => Math.abs(now - timeOf(other)) < Math.abs(now - timeOf(best)) ? other : best, free[0]);
        if (!note || (mode === "time" && Math.abs(now - timeOf(note)) > reach)) return null;
        const offset = mode === "wait" ? 0 : now - timeOf(note);
        const verdict = Math.abs(offset) <= onTime ? "good" : offset < 0 ? "early" : "late";
        const group = free.filter(({ beat }) => beat === note.beat);
        group.forEach((other) => Object.assign(other, { verdict, offset }));
        advance();
        return { verdict, note, group, offset };
      }
      if (mode === "wait") {
        const group = waiting();
        const hit = group.find((note) => note.id === id);
        if (!hit) {
          group.forEach((note) => { note.tries += 1; });
          extra += 1;
          return { verdict: "wrong", note: group[0], offset: 0 };
        }
        hit.verdict = "good";
        advance();
        return { verdict: "good", note: hit, offset: 0 };
      }
      if (startedAt === null) return null;
      const near = notes.filter((note) => !note.verdict && Math.abs(now - timeOf(note)) <= reach).sort((a, b) => Math.abs(now - timeOf(a)) - Math.abs(now - timeOf(b)));
      const hit = near.find((note) => note.id === id);
      if (!hit) {
        // Playing between the notes is fine. Playing something else where a note belongs is not.
        if (!near.length) return null;
        near[0].tries += 1;
        extra += 1;
        return { verdict: "wrong", note: near[0], offset: 0 };
      }
      hit.offset = now - timeOf(hit);
      hit.verdict = Math.abs(hit.offset) <= onTime ? "good" : hit.offset < 0 ? "early" : "late";
      advance();
      return { verdict: hit.verdict, note: hit, offset: hit.offset };
    },

    // What sounds for a tap between the notes: the ones closest to it.
    around(now) {
      if (startedAt === null || !notes.length) return [];
      const close = notes.reduce((best, note) => Math.abs(now - timeOf(note)) < Math.abs(now - timeOf(best)) ? note : best);
      return notes.filter(({ beat }) => beat === close.beat);
    },

    // Marks notes that nobody played. Returns them.
    tick(now) {
      if (mode === "wait" || startedAt === null) return [];
      const missed = notes.filter((note) => !note.verdict && now - timeOf(note) > reach);
      missed.forEach((note) => { note.verdict = "missed"; });
      if (missed.length) advance();
      return missed;
    },

    result() {
      const count = (verdict) => notes.filter((note) => note.verdict === verdict).length;
      const tally = { good: count("good"), early: count("early"), late: count("late"), missed: count("missed"), wrong: extra };
      const total = Math.max(1, notes.length);
      const clean = notes.filter((note) => note.verdict === "good" && !note.tries).length;
      // Slightly early or late still counts for most of a note. A wrong note next to it costs a little.
      const score = mode === "wait" ? clean / total : Math.max(0, tally.good + (tally.early + tally.late) * 0.7 - notes.filter((note) => note.tries).length * 0.25) / total;
      return { tally, score, stars: starsFor(mode, score), hard: hardPart(notes, bar, from, to) };
    },
  };
}

// Finishing at all is worth a star. The other two need the song to run.
export function starsFor(mode, score) {
  if (mode === "wait") return 1;
  return score >= 0.9 ? 3 : score >= 0.65 ? 2 : score >= 0.3 ? 1 : 0;
}

// The two bars with the most trouble, or null when everything went well or there is nothing shorter to practice.
export function hardPart(notes, bar, from, to) {
  if (to - from <= bar * 2) return null;
  const trouble = new Map();
  for (const note of notes) {
    const points = (note.verdict === "missed" ? 2 : ["early", "late"].includes(note.verdict) ? 0.7 : 0) + Math.min(2, note.tries);
    const at = Math.floor(note.beat / bar);
    trouble.set(at, (trouble.get(at) ?? 0) + points);
  }
  let worst = null;
  for (let at = Math.floor(from / bar); at < Math.ceil(to / bar) - 1; at += 1) {
    const points = (trouble.get(at) ?? 0) + (trouble.get(at + 1) ?? 0);
    if (points >= 2 && (!worst || points > worst.points)) worst = { points, from: at * bar, to: (at + 2) * bar };
  }
  return worst && { from: worst.from, to: worst.to };
}

// The one thing that would help most. Never more than one.
export function tipFor(family, { tally, score }, mode) {
  const { early, late, missed, wrong } = tally;
  const total = Object.values(tally).reduce((sum, value) => sum + value, 0) || 1;
  if (mode === "wait") {
    if (wrong > total * 0.15) return { keys: "Look at the lit key first, then come down on it.", chords: "Move your left hand first. Strum once the chord lights up.", drums: "Hold your hand above the ring before you hit.", neck: "Slide your left hand to the lit place first. Then pluck." }[family];
    return "You know the notes. Now play it in time.";
  }
  if (score >= 0.95) return "That was clean. Try a faster speed or the next song.";
  const worst = Math.max(early, late, missed, wrong);
  if (worst < total * 0.05) return "Very close. One more time.";
  if (worst === missed) return { keys: "Lift your finger higher between notes, so each tap is clear.", chords: "Sweep across all the strings, not only a few.", drums: "Lift your hand after each hit, then come straight down.", neck: "Lift your index finger between two plucks, so each one is clear." }[family];
  if (worst === wrong) return { keys: "Slow it down and watch where the next light falls.", chords: "Move to the next chord as soon as you have strummed.", drums: "Keep each hand near its own drum.", neck: "Slide to the next place while the last note still rings." }[family];
  if (worst === late) return "You play a little late. Start each move just before the beat.";
  return "You play a little early. Wait for the light to land.";
}

// What "Play again" does after a song. Every step is a small one: real notes, then in time but slowly, then full speed.
// begin: what changes. note: the same in a few words. done: the song is good enough to go on to the next one.
export function nextStep({ mode, speed, range, score, hard }) {
  if (range) return score >= 0.8 ? { whole: true, note: "You have this part now", begin: { range: null, speed: range.eased ? speed : 1 } } : { note: "The same two bars", begin: {} };
  if (mode === "tap") return { note: "Find the notes yourself", begin: { mode: "wait" } };
  if (hard) return { note: "The hard part first", begin: { range: hard, speed: mode === "time" ? Math.min(speed, 0.75) : speed } };
  if (mode === "wait") return { note: "In time, slowly", begin: { mode: "time", speed: 0.75 } };
  if (speed < 1 && score >= 0.65) return { note: "At full speed", begin: { speed: 1 } };
  return { note: "", begin: {}, done: score >= 0.65 };
}
