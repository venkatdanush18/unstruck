import assert from "node:assert/strict";
import test from "node:test";
import { channels, customColor, findColor, hologramColors, isHex, onColor, showColor, shown } from "../src/colors.js";
import { palette } from "../theme.js";

test("the first color is the original blue", () => {
  assert.deepEqual([hologramColors[0].body, hologramColors[0].glow, hologramColors[0].white], [palette.blue, palette.glow, palette.white]);
});

test("any chosen color becomes light: bright enough, with a brighter glow and a nearly white touch color", () => {
  for (const chosen of ["#000000", "#200000", "#00FF00", "#123456", "#FFFFFF"]) {
    const { body, glow, white } = customColor(chosen);
    const sum = (hex) => channels(hex).reduce((total, value) => total + value, 0);
    assert.ok([body, glow, white].every(isHex));
    assert.ok(Math.max(...channels(body)) >= 160);
    assert.ok(sum(glow) >= sum(body) && sum(white) >= sum(glow) && Math.min(...channels(white)) > 225);
  }
});

test("unknown colors fall back to blue, and listeners hear every change", () => {
  assert.equal(findColor("nonsense").id, "ice");
  assert.equal(findColor("#ff0000").body, "#FF0000");
  const heard = [];
  const stop = onColor(({ id }) => heard.push(id));
  showColor("rose", 9);
  assert.equal(shown.glowLevel, 2);
  stop();
  showColor("ice", 1);
  assert.deepEqual(heard, ["ice", "rose"]);
});
