// What can go wrong with the picture, in words a beginner knows, each with its fix: "What is wrong. What to do."
// Pure, tested in tests/problems.test.mjs. alerts.js shows the two parts side by side.

// light: the average brightness of the picture, 0 to 255, or null without a picture.
export const pictureIsBlack = (light) => light === null || light < 4;
export function lightSays(light) {
  if (light === null) return { how: "now", text: "Looking at your light." };
  if (light < 45) return { how: "bad", text: "Too dark. Turn on a lamp in front of you." };
  if (light < 80) return { how: "fair", text: "A little dark. A lamp or window in front of you helps." };
  return { how: "good", text: "Your light is good." };
}

const outside = ({ x, y }) => x < -0.01 || x > 1.01 || y < -0.01 || y > 1.01;
// How wide a palm is in the picture. An arm's length away it is about a tenth of it.
const tooSmall = 0.036;
const tooBig = 0.2;
const messages = {
  far: "Too far away. Come a little closer.",
  close: "Too close. Move back a little.",
  edge: "Your hand is outside the picture. Bring it back to the middle.",
};
// hands: { landmarks, palmSpanNorm }. Returns { what, text } or null.
export function placeSays(hands) {
  const what = hands.some(({ palmSpanNorm }) => palmSpanNorm > tooBig) ? "close"
    : hands.some(({ palmSpanNorm }) => palmSpanNorm < tooSmall) ? "far"
      : hands.some(({ landmarks }) => [4, 8, 12, 16, 20].filter((tip) => outside(landmarks[tip])).length >= 2) ? "edge" : null;
  return what && { what, text: messages[what] };
}

// "Too dark. Turn on a lamp." → ["Too dark", "Turn on a lamp."]. A single sentence has no second part.
export function splitProblem(text) {
  const [, what, fix] = /^(.+?)[.!?]\s+(.+)$/s.exec(text) ?? [null, text, ""];
  return [what, fix];
}
