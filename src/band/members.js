// Who is in the band. seat: degrees around the horseshoe, 0 is the back of the stage.
// hold: for an instrument on a strap, where its bridge hangs and where the strap is fixed on its body.
export const members = [
  { voice: "piano", name: "Pianist", line: "Plays the tune everyone remembers.", color: "ice", seat: -90, facing: 1.46, ahead: 0.75, seated: true, stool: 0.51, feet: { left: [0.16, 0, 0.3, 0.12], right: [-0.05, 0.02, 0.5, -0.06] } },
  { voice: "bass", name: "Bassist", line: "Low notes that carry the whole song.", color: "emerald", seat: -58, hold: { at: [-0.17, 0.96, 0.19], pins: [[0, -0.17, 0], [-0.1, 0.385, 0]] } },
  { voice: "guitar", name: "Guitarist", line: "Bright chords, one hand picks, one hand strums.", color: "rose", seat: -30, hold: { at: [-0.13, 1.0, 0.19], pins: [[0, -0.17, 0], [-0.1, 0.285, 0]] } },
  { voice: "drums", name: "Drummer", line: "Keeps the band together. Everyone follows you.", color: "gold", seat: 0, seated: true, stool: 0.51, riser: 0.34, feet: { left: [0.4, 0.05, 0.27, 0.25], right: [-0.12, 0.05, 0.33, -0.06] } },
  { voice: "metal", name: "Metal guitarist", line: "Heavy chords for the loud parts.", color: "ember", seat: 32, hold: { at: [-0.12, 0.98, 0.19], pins: [[0.2, -0.28, 0], [-0.05, 0.22, 0]] } },
  { voice: "synth", name: "Synth player", line: "Long, glowing notes over the band.", color: "violet", seat: 61 },
  { voice: "air-strings", name: "Air Strings", line: "The soloist. Stretch strings out of thin air.", color: "pearl", seat: 90 },
];
