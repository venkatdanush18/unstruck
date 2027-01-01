import assert from "node:assert/strict";
import test from "node:test";
import { clipLayout, lengthsFor, livelyStart, longest } from "../src/clip-format.js";
import { plainMp4 } from "../src/mp4.js";

test("only lengths that fit the film are offered, and never more than three minutes", () => {
  assert.deepEqual(lengthsFor(9), [9]);
  assert.deepEqual(lengthsFor(40), [15, 30, 40]);
  assert.deepEqual(lengthsFor(600), [15, 30, 60, longest]);
});

test("the liveliest part is found and stays inside the film", () => {
  const peaks = Array.from({ length: 100 }, (_, index) => (index >= 60 && index < 80 ? 1 : 0.1));
  const start = livelyStart(peaks, 100, 20);
  assert.ok(start > 59 && start <= 60);
  assert.equal(livelyStart(Array(50).fill(0.4), 100, 30), 0);
  assert.equal(livelyStart(peaks, 100, 100), 0);
  assert.ok(livelyStart(peaks.map((_, index) => (index > 95 ? 1 : 0)), 100, 30) <= 70);
});

test("picture and title stay clear of the buttons of the apps in a tall video", () => {
  const film = { width: 1600, height: 900 };
  {
    const { width, height, from, to, title } = clipLayout("tall", film);
    assert.deepEqual([width, height], [1080, 1920]);
    assert.ok(title.y - title.size * 0.75 > height * 0.13 && title.y + title.size < to.y);
    assert.ok(from.x > 0 && from.x + from.width < film.width);
    assert.ok(Math.abs(from.width / from.height - to.width / to.height) < 0.01, "nothing is stretched");
  }
  assert.ok(clipLayout("tall", film, { band: true }).corner);
  const old = clipLayout("wide", { width: 1600, height: 1200 });
  assert.deepEqual([old.to.width, old.to.height, old.to.x], [1440, 1080, 240]);
});

// A tiny film as Chrome writes it: one track, two fragments, a gap between them.
const words = (...list) => list.flatMap((value) => [value >>> 24, value >>> 16 & 255, value >>> 8 & 255, value & 255]);
const box = (type, ...parts) => { const body = parts.flat(); return [...words(body.length + 8), ...type].map((part) => (typeof part === "string" ? part.charCodeAt(0) : part)).concat(body); };
function fragment(time, sizes, fill) {
  const make = (offset) => box("moof", box("mfhd", words(0, 1)), box("traf", box("tfhd", words(0x20000, 1)), box("tfdt", words(0, time)), box("trun", words(0x205, sizes.length, offset, 0x2000000), words(...sizes))));
  return [...make(make(0).length + 8), ...box("mdat", sizes.flatMap((size, index) => Array(size).fill(fill + index)))];
}
const film = Uint8Array.from([
  ...box("ftyp", words(0, 0)),
  ...box("moov", box("mvhd", words(...Array(25).fill(0))),
    box("trak", box("tkhd", words(0, 0, 0, 1, ...Array(17).fill(0))), box("mdia", box("mdhd", words(0, 0, 0, 1000, 0, 0)), box("hdlr", words(0)), box("minf", box("vmhd", words(0)), box("dinf", words(0)), box("stbl", box("stsd", words(0, 7)))))),
    box("mvex", box("trex", words(0, 1, 1, 100, 0, 0x1010000)))),
  ...fragment(0, [3, 2], 10), ...fragment(250, [4], 20),
]);

test("a film in fragments becomes an ordinary MP4 with the same pictures", async () => {
  const bytes = new Uint8Array(await new Blob(plainMp4(film)).arrayBuffer());
  const text = String.fromCharCode(...bytes);
  assert.ok(text.indexOf("moov") < text.indexOf("mdat") && !text.includes("moof"));
  assert.deepEqual([...bytes.slice(-9)], [10, 10, 10, 11, 11, 20, 20, 20, 20]);
  const view = new DataView(bytes.buffer);
  const at = (type) => text.indexOf(type) + 4;
  assert.equal(view.getUint32(at("mvhd") + 16), 350);
  assert.deepEqual([0, 1, 2, 3, 4].map((index) => view.getUint32(at("stts") + 4 + index * 4)), [3, 1, 100, 1, 150], "the gap is closed by the picture before it");
  assert.deepEqual([1, 2, 3].map((index) => view.getUint32(at("stss") + index * 4)), [2, 1, 3]);
  const places = [0, 1].map((index) => view.getUint32(at("co64") + 12 + index * 8));
  assert.deepEqual(places.map((place) => bytes[place]), [10, 20]);
  assert.equal(plainMp4(bytes), null);
  assert.throws(() => plainMp4(film.slice(0, -2)));
});
