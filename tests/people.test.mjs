import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { indianMembers, members } from "../src/band/members.js";

const folder = new URL("../vendor/people/", import.meta.url);

test("every member of the band has a complete figure with its pictures", () => {
  for (const { voice } of [...members, ...indianMembers]) {
    const bytes = readFileSync(new URL(`${voice}.person`, folder));
    const start = 4 + bytes.readUInt32LE(0);
    const { parts, bones, height } = JSON.parse(bytes.subarray(4, start));
    assert.ok(height > 1.5 && height < 2, `${voice} is ${height} m tall`);
    for (const name of ["Hips", "Head", "LeftHand", "RightHand", "LeftHandPinky3", "RightHandThumb3", "LeftFoot"]) assert.ok(bones.some((bone) => bone.name === name), `${voice} ${name}`);
    for (const part of parts) {
      assert.ok(start + part.index + part.faces * 2 <= bytes.length, `${voice} ${part.kind} fits in the file`);
      for (const picture of [part.map, part.bumps]) if (picture) assert.ok(existsSync(new URL(picture.split("/").pop(), folder)), picture);
    }
  }
});

test("the players of the Indian band are lighter than the first seven", () => {
  const faces = (voice) => { const bytes = readFileSync(new URL(`${voice}.person`, folder)); return JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE(0))).parts.reduce((sum, part) => sum + part.faces / 3, 0); };
  const all = (list) => list.reduce((sum, { voice }) => sum + faces(voice), 0);
  assert.ok(all(indianMembers) < 45000 && all(indianMembers) * 2 < all(members));
});
