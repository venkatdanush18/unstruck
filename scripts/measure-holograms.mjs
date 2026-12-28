// Checks the 60% blue / 40% white rule: renders every hologram on black in a real browser and counts lit pixels.
//   npm run measure            prints the table and fails if a model is out of range
//   npm run measure -- folder  also saves a picture of each model there
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findBrowser } from "../launch.mjs";
import { handleRequest } from "../server.mjs";
import { hologramRatio } from "../theme.js";

const browser = findBrowser();
if (!browser) { console.error("This check needs Chrome or Edge."); process.exit(1); }
const pictures = process.argv[2];
const profile = mkdtempSync(join(tmpdir(), "resonance-measure-"));

const results = await new Promise((resolve, reject) => {
  const server = createServer((request, response) => {
    if (request.method !== "POST") { handleRequest(request, response); return; }
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => { response.end(); finish(null, JSON.parse(Buffer.concat(chunks).toString())); });
  });
  let child;
  const timer = setTimeout(() => finish(new Error("The browser did not answer within 90 seconds.")), 90000);
  function finish(error, value) {
    clearTimeout(timer);
    child?.kill();
    server.close();
    server.closeAllConnections?.();
    if (error) reject(error); else resolve(value);
  }
  server.listen(0, "127.0.0.1", () => {
    child = spawn(browser, ["--headless=new", "--no-first-run", `--user-data-dir=${profile}`, "--force-device-scale-factor=1", "--window-size=1280,860", "--enable-unsafe-swiftshader",
      ...(process.env.RESONANCE_BROWSER_FLAGS || "").split(" ").filter(Boolean), `http://127.0.0.1:${server.address().port}/scripts/measure-holograms.html`], { stdio: "ignore" });
    child.once("error", finish);
  });
});
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
if (results.error) { console.error(results.error); process.exit(1); }

let failures = 0;
if (pictures) mkdirSync(pictures, { recursive: true });
for (const [name, { blue, white, other, image }] of Object.entries(results)) {
  const lit = [blue, white, other].map((share) => `${(share * 100).toFixed(1)}%`.padStart(6));
  const passed = Math.abs(blue - hologramRatio.blue) <= hologramRatio.tolerance && Math.abs(white - hologramRatio.white) <= hologramRatio.tolerance;
  if (!passed) failures += 1;
  console.log(`${passed ? "ok  " : "FAIL"} ${name.padEnd(18)} blue ${lit[0]}  white ${lit[1]}  other ${lit[2]}`);
  if (pictures) writeFileSync(join(pictures, `${name.replace(/[^a-z]+/g, "-").replace(/-$/, "")}.png`), Buffer.from(image.split(",")[1], "base64"));
}
console.log(failures ? `${failures} models are outside 60/40 (within 5 points)` : "Every model is within 5 points of 60% blue / 40% white");
process.exit(failures ? 1 : 0);
