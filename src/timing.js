// Pure loop timing, tested in tests/timing.test.mjs. Note times and lengths are milliseconds; clock times are seconds.

// Free takes keep room for the last note to ring. Takes made with the metronome are fitted to whole bars.
export function takeLength(elapsed, lastNoteAt, barLength = 0) {
  if (!barLength) return Math.max(1200, elapsed, lastNoteAt + 1450);
  const bars = Math.max(1, Math.round(elapsed / barLength));
  return Math.max(bars, Math.floor(lastNoteAt / barLength) + 1) * barLength;
}

// Adds a note to a loop that is playing. at: milliseconds since the start of this round; negative when the next round is already planned.
// The note sounded just now, so it is not played again before the next round.
export function addToLoop(notes, length, position, note, at) {
  note.at = (at % length + length) % length;
  let place = notes.findIndex((other) => other.at > note.at);
  if (place < 0) place = notes.length;
  notes.splice(place, 0, note);
  return { ...position, index: position.index + (at >= 0 && place <= position.index ? 1 : 0) };
}

// The notes that start before `until`, and where to continue next time. Notes missed while the tab slept are skipped.
export function nextLoopNotes(notes, length, position, now, until) {
  const due = [];
  let { cycleStart, index } = position;
  if (now - cycleStart > length / 1000) {
    cycleStart += Math.floor((now - cycleStart) / (length / 1000)) * (length / 1000);
    index = 0;
  }
  for (;;) {
    if (index >= notes.length) {
      cycleStart += length / 1000;
      index = 0;
    }
    const at = cycleStart + notes[index].at / 1000;
    if (at >= until) break;
    if (at >= now - 0.05) due.push({ note: notes[index], at });
    index += 1;
  }
  return { due, position: { cycleStart, index } };
}
