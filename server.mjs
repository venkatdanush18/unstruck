import { createHash } from "node:crypto";
import { createReadStream, realpathSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
// Lets the launcher tell this copy of Unstruck apart from another copy or another program on the same port.
export const copyId = createHash("sha256").update(root).digest("hex").slice(0, 16);
const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".task": "application/octet-stream",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
};

// Samples and vendored libraries rarely change, so the browser may keep them for a week.
// App code is always revalidated, so an update shows up on the next reload.
function cachePolicy(pathname) {
  return /^\/(public\/samples|vendor)\//.test(pathname) ? "public, max-age=604800" : "no-cache";
}

export async function handleRequest(request, response) {
  const fail = (status, message, headers = {}) => {
    response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", ...headers }).end(message);
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    fail(405, "Method not allowed", { Allow: "GET, HEAD" });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    fail(400, "Bad request");
    return;
  }

  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = resolve(root, `.${requestedPath}`);
  if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
    fail(403, "Forbidden");
    return;
  }

  let info;
  try {
    info = await stat(filePath);
    if (!info.isFile()) throw new Error("Not a file");
  } catch {
    fail(404, "Not found");
    return;
  }

  const etag = `"${info.size.toString(16)}-${Math.round(info.mtimeMs).toString(16)}"`;
  const headers = {
    "Content-Type": types[extname(filePath).toLowerCase()] || "application/octet-stream",
    "Cache-Control": cachePolicy(requestedPath),
    ETag: etag,
    "X-Resonance": copyId,
    "X-Content-Type-Options": "nosniff",
  };
  if (request.headers["if-none-match"] === etag) {
    response.writeHead(304, headers).end();
    return;
  }
  response.writeHead(200, { ...headers, "Content-Length": info.size });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  const stream = createReadStream(filePath);
  stream.on("error", (error) => {
    console.error(`Could not read ${requestedPath}: ${error.message}`);
    response.destroy();
  });
  stream.pipe(response);
}

export function startServer(port) {
  return new Promise((resolveStart, rejectStart) => {
    const server = createServer(handleRequest);
    server.once("error", rejectStart);
    server.listen(port, "127.0.0.1", () => resolveStart(server));
  });
}

function runDirectly() {
  try { return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
}

if (runDirectly()) {
  const port = Number(process.env.PORT || 4173);
  startServer(port).then(() => {
    console.log(`Unstruck is ready at http://localhost:${port}`);
  }).catch((error) => {
    if (error.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use. Unstruck may already be running at http://localhost:${port}.`);
      console.error("Close the other program, or choose another port with the PORT environment variable.");
    } else {
      console.error(`Unstruck could not start: ${error.message}`);
    }
    process.exit(1);
  });
}
