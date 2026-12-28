import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { classifyPixel, hologramRatio, palette } from "../theme.js";

test("styles.css uses the same colors as theme.js", async () => {
  const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  for (const [name, value] of Object.entries(palette)) {
    const declared = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css)?.[1];
    assert.equal(declared?.toUpperCase(), value.toUpperCase(), `--${name}`);
  }
});

test("the hologram target is 60% blue and 40% white", () => {
  assert.equal(hologramRatio.blue, 0.6);
  assert.equal(hologramRatio.white, 0.4);
});

test("pixels are sorted into blue, white, unlit and other", () => {
  assert.equal(classifyPixel(0x1e, 0x6b, 0xff), "blue");
  assert.equal(classifyPixel(0x5c, 0xb8, 0xff), "blue");
  assert.equal(classifyPixel(0xf5, 0xfa, 0xff), "white");
  assert.equal(classifyPixel(0, 0, 0), "unlit");
  assert.equal(classifyPixel(20, 30, 39), "unlit");
  assert.equal(classifyPixel(255, 60, 60), "other");
  assert.equal(classifyPixel(190, 60, 255), "other");
});

test("app is locked to dark mode with relative paths and a valid PWA manifest", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const looks = await readFile(new URL("../looks.css", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  assert.match(html, /<html[^>]+data-look="dark"/);
  assert.ok(!html.includes("look-picker"), "light/dark picker should be removed");
  assert.ok(!html.includes("Light or dark"), "light/dark help row should be removed");
  assert.ok(!/href="\//.test(html) && !/src="\//.test(html), "index.html asset paths must be relative");
  assert.ok(!looks.includes('[data-look="light"]'), "looks.css should keep dark mode only");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
});
