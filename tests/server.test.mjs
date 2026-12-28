import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, copyFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const port = 4391;
let folder;
let server;

function start(cwd) {
  return spawn(process.execPath, [join(cwd, "server.mjs")], { env: { ...process.env, PORT: String(port) } });
}

function get(path, options = {}) {
  return new Promise((resolve, reject) => {
    request({ host: "127.0.0.1", port, path, ...options }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString() }));
    }).on("error", reject).end();
  });
}

before(async () => {
  folder = mkdtempSync(join(tmpdir(), "resonance-server-"));
  copyFileSync(fileURLToPath(new URL("../server.mjs", import.meta.url)), join(folder, "server.mjs"));
  mkdirSync(join(folder, "vendor"));
  writeFileSync(join(folder, "index.html"), "<title>Unstruck</title>");
  writeFileSync(join(folder, "vendor", "a.wasm"), "wasm");
  writeFileSync(join(folder, "vendor", "b.task"), "task");
  server = start(folder);
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(new Error("server did not start")));
  });
});

after(() => {
  server?.kill();
  rmSync(folder, { recursive: true, force: true });
});

test("serves the page and revalidates it with an ETag", async () => {
  const first = await get("/");
  assert.equal(first.status, 200);
  assert.match(first.headers["content-type"], /text\/html/);
  assert.equal(first.headers["cache-control"], "no-cache");
  const second = await get("/", { headers: { "if-none-match": first.headers.etag } });
  assert.equal(second.status, 304);
  assert.equal(second.body, "");
});

test("serves WebAssembly and model files with the right types and a long cache", async () => {
  const wasm = await get("/vendor/a.wasm");
  assert.equal(wasm.headers["content-type"], "application/wasm");
  assert.match(wasm.headers["cache-control"], /max-age=604800/);
  assert.equal((await get("/vendor/b.task")).headers["content-type"], "application/octet-stream");
});

test("refuses missing files, other methods and paths outside the folder", async () => {
  assert.equal((await get("/missing.js")).status, 404);
  assert.equal((await get("/", { method: "POST" })).status, 405);
  assert.equal((await get("/..%2f..%2fetc%2fpasswd")).status, 403);
});

test("explains when the port is already in use", async () => {
  const second = start(folder);
  let message = "";
  second.stderr.on("data", (chunk) => { message += chunk; });
  const code = await new Promise((resolve) => second.once("close", resolve));
  assert.equal(code, 1);
  assert.match(message, /already in use/);
});
