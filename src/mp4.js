// Browsers film MP4 in fragments, without saying how long the film is. Some apps and players refuse such files or cannot jump inside them.
// This writes the same pictures and sound as an ordinary MP4, with the table of contents first. Nothing is encoded again, so nothing gets worse.
// Pure functions, tested in tests/clip.test.mjs.
const kind = (view, at) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));

function boxes(view, from, to) {
  const found = [];
  for (let at = from; at + 8 <= to;) {
    let size = view.getUint32(at);
    let head = 8;
    if (size === 1) { size = Number(view.getBigUint64(at + 8)); head = 16; }
    if (size === 0) size = to - at;
    if (size < head || at + size > to) throw new Error("This MP4 is cut off");
    found.push({ type: kind(view, at + 4), at, body: at + head, end: at + size });
    at += size;
  }
  return found;
}

const inside = (view, box, type) => boxes(view, box.body, box.end).filter((child) => child.type === type);
const first = (view, box, ...path) => path.reduce((from, type) => from && inside(view, from, type)[0], box);
const long = (view, at, wide) => (wide ? Number(view.getBigUint64(at)) : view.getUint32(at));

function readSamples(view, moof, defaults, tracks) {
  let next = moof.at;
  for (const traf of inside(view, moof, "traf")) {
    const tfhd = first(view, traf, "tfhd");
    const flags = view.getUint32(tfhd.body) & 0xffffff;
    const track = tracks.get(view.getUint32(tfhd.body + 4));
    const usual = { ...defaults.get(track.id) };
    let at = tfhd.body + 8;
    let base = moof.at;
    if (flags & 0x1) { base = Number(view.getBigUint64(at)); at += 8; }
    if (flags & 0x2) at += 4;
    if (flags & 0x8) { usual.duration = view.getUint32(at); at += 4; }
    if (flags & 0x10) { usual.size = view.getUint32(at); at += 4; }
    if (flags & 0x20) usual.flags = view.getUint32(at);
    const tfdt = first(view, traf, "tfdt");
    let time = tfdt ? long(view, tfdt.body + 4, view.getUint8(tfdt.body)) : track.end;
    for (const trun of inside(view, traf, "trun")) {
      const has = view.getUint32(trun.body) & 0xffffff;
      const count = view.getUint32(trun.body + 4);
      at = trun.body + 8;
      let offset = next;
      if (has & 0x1) { offset = base + view.getInt32(at); at += 4; }
      let firstFlags = null;
      if (has & 0x4) { firstFlags = view.getUint32(at); at += 4; }
      const chunk = { offset, count, size: 0 };
      for (let index = 0; index < count; index += 1) {
        const sample = { ...usual, time, shift: 0 };
        if (has & 0x100) { sample.duration = view.getUint32(at); at += 4; }
        if (has & 0x200) { sample.size = view.getUint32(at); at += 4; }
        if (has & 0x400) { sample.flags = view.getUint32(at); at += 4; }
        if (has & 0x800) { sample.shift = view.getInt32(at); at += 4; }
        if (index === 0 && firstFlags !== null) sample.flags = firstFlags;
        track.samples.push(sample);
        chunk.size += sample.size;
        time += sample.duration;
      }
      track.end = time;
      next = offset + chunk.size;
      if (next > view.byteLength) throw new Error("This MP4 is cut off");
      if (count) track.chunks.push(chunk);
    }
  }
}

function join(parts) {
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { whole.set(part, at); at += part.length; }
  return whole;
}
function numbers(values) {
  const bytes = new Uint8Array(values.length * 4);
  const view = new DataView(bytes.buffer);
  values.forEach((value, index) => view.setUint32(index * 4, value));
  return bytes;
}
function box(type, ...parts) {
  const body = join(parts);
  return join([numbers([body.length + 8]), Uint8Array.from(type, (letter) => letter.charCodeAt(0)), body]);
}

// Neighbors with the same value are written once, with their number.
function runs(values) {
  const list = [];
  for (const value of values) {
    if (list.length && list.at(-1)[1] === value) list.at(-1)[0] += 1;
    else list.push([1, value]);
  }
  return numbers([list.length, ...list.flat()]);
}

function trackBox(bytes, view, track, start, scale) {
  const copy = (part) => bytes.slice(part.at, part.end);
  const { samples, chunks, trak } = track;
  const tkhd = copy(first(view, trak, "tkhd"));
  const wide = tkhd[8] === 1;
  const mdhd = first(view, trak, "mdia", "mdhd");
  const language = view.getUint16(mdhd.body + (view.getUint8(mdhd.body) ? 32 : 20));
  // How long each picture stays is the distance to the next one. That also closes gaps between fragments.
  const lengths = samples.map((sample, index) => Math.max(1, (samples[index + 1]?.time ?? sample.time + sample.duration) - sample.time));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const wait = Math.round((samples[0].time / track.scale - start) * scale);
  const shown = Math.round(total / track.scale * scale);
  const patch = new DataView(tkhd.buffer);
  if (wide) patch.setBigUint64(36, BigInt(wait + shown)); else patch.setUint32(28, wait + shown);
  const media = first(view, trak, "mdia", "minf");
  const shifted = samples.some(({ shift }) => shift);
  const keys = samples.flatMap(({ flags }, index) => (flags & 0x10000 ? [] : [index + 1]));
  const perChunk = [];
  chunks.forEach(({ count }, index) => { if (perChunk.at(-1)?.[1] !== count) perChunk.push([index + 1, count, 1]); });
  const table = box("stbl",
    copy(first(view, media, "stbl", "stsd")),
    box("stts", numbers([0]), runs(lengths)),
    ...(shifted ? [box("ctts", numbers([0x1000000]), runs(samples.map(({ shift }) => shift)))] : []),
    ...(keys.length < samples.length ? [box("stss", numbers([0, keys.length, ...keys]))] : []),
    box("stsc", numbers([0, perChunk.length, ...perChunk.flat()])),
    box("stsz", numbers([0, 0, samples.length, ...samples.map(({ size }) => size)])),
    box("co64", numbers([0, chunks.length, ...chunks.flatMap(({ place }) => [Math.floor(place / 2 ** 32), place % 2 ** 32])])),
  );
  return {
    seconds: (wait + shown) / scale,
    bytes: box("trak", tkhd,
      // Sound and picture never begin at exactly the same moment. The later one waits, so they stay together.
      ...(wait > 0 ? [box("edts", box("elst", numbers([0, 2, wait, 0xffffffff, 0x10000, shown, 0, 0x10000])))] : []),
      box("mdia",
        box("mdhd", numbers([0, 0, 0, track.scale, total]), Uint8Array.of(language >> 8, language & 255, 0, 0)),
        copy(first(view, trak, "mdia", "hdlr")),
        box("minf", ...["vmhd", "smhd", "dinf"].flatMap((type) => inside(view, media, type).map(copy)), table))),
  };
}

// Returns the parts of an ordinary MP4, ready for a Blob, or null when the file already is one.
export function plainMp4(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const top = boxes(view, 0, bytes.byteLength);
  const moov = top.find(({ type }) => type === "moov");
  const fragments = top.filter(({ type }) => type === "moof");
  if (!moov || !fragments.length) return null;
  const defaults = new Map(inside(view, first(view, moov, "mvex"), "trex").map(({ body }) => [view.getUint32(body + 4), { duration: view.getUint32(body + 12), size: view.getUint32(body + 16), flags: view.getUint32(body + 20) }]));
  const all = new Map(inside(view, moov, "trak").map((trak) => {
    const tkhd = first(view, trak, "tkhd");
    const mdhd = first(view, trak, "mdia", "mdhd");
    const id = view.getUint32(tkhd.body + (view.getUint8(tkhd.body) ? 20 : 12));
    return [id, { id, trak, scale: view.getUint32(mdhd.body + (view.getUint8(mdhd.body) ? 20 : 12)), samples: [], chunks: [], end: 0 }];
  }));
  for (const moof of fragments) readSamples(view, moof, defaults, all);
  const tracks = [...all.values()].filter(({ samples }) => samples.length);
  const pieces = tracks.flatMap(({ chunks }) => chunks).sort((a, b) => a.offset - b.offset);
  const weight = pieces.reduce((sum, { size }) => sum + size, 0);
  const start = Math.min(...tracks.map(({ samples, scale }) => samples[0].time / scale));
  const scale = 1000;
  const ftyp = box("ftyp", Uint8Array.from("isom\0\0\x02\0isomiso2avc1mp41", (letter) => letter.charCodeAt(0)));
  // The places in the file depend on how long the table of contents is, and its length does not depend on the places.
  const contents = (from) => {
    let place = from;
    for (const piece of pieces) { piece.place = place; place += piece.size; }
    const made = tracks.map((track) => trackBox(bytes, view, track, start, scale));
    const mvhd = numbers([0, 0, 0, scale, Math.round(Math.max(...made.map(({ seconds }) => seconds)) * scale), 0x10000, 0x1000000, 0, 0, 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000, 0, 0, 0, 0, 0, 0, Math.max(...all.keys()) + 1]);
    return box("moov", box("mvhd", mvhd), ...made.map((track) => track.bytes));
  };
  const head = ftyp.length + contents(0).length + 16;
  const mdat = join([numbers([1]), Uint8Array.from("mdat", (letter) => letter.charCodeAt(0)), numbers([Math.floor((weight + 16) / 2 ** 32), (weight + 16) % 2 ** 32])]);
  return [ftyp, contents(head), mdat, ...pieces.map(({ offset, size }) => bytes.subarray(offset, offset + size))];
}

// A film that cannot be rewritten is handed over as it is.
export async function ordinary(file) {
  if (!file.type.includes("mp4") || file.size > 1.5e9) return file;
  try {
    const parts = plainMp4(new Uint8Array(await file.arrayBuffer()));
    return parts ? new Blob(parts, { type: "video/mp4" }) : file;
  } catch (error) {
    console.warn("The film stays as the browser made it", error);
    return file;
  }
}
