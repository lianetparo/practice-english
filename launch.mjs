import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const bin = join(
  root,
  "target",
  "release",
  "practice-english" + (process.platform === "win32" ? ".exe" : ""),
);
const dir = join(homedir(), ".practice-english");
const token = "pe-" + randomUUID();
const types = new Map([
  ["/", "text/html"],
  ["/app.js", "text/javascript"],
  ["/style.css", "text/css"],
]);
let host;
const server = createServer(async (req, res) => {
  const reply = (status, message) => {
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(message);
  };
  if (req.headers.host !== host) return reply(403, "Host");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; media-src blob: 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  );
  if (req.method === "GET" && types.has(req.url)) {
    res.setHeader("Content-Type", types.get(req.url) + "; charset=utf-8");
    return res.end(
      readFileSync(
        join(root, "web", req.url === "/" ? "index.html" : req.url.slice(1)),
      ),
    );
  }
  if (
    req.method !== "POST" ||
    req.url !== "/operate" ||
    req.headers["x-token"] !== token ||
    req.headers.origin !== "http://" + host
  )
    return reply(403, "Access denied");
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 160 * 1024 * 1024) return reply(413, "Too large");
      chunks.push(chunk);
    }
    const p = spawn(
      bin,
      [dir, req.headers["x-op"] || "", req.headers["x-key"] || ""],
      { windowsHide: true },
    );
    let out = [],
      err = [];
    p.stdout.on("data", (b) => out.push(b));
    p.stderr.on("data", (b) => err.push(b));
    p.stdin.on("error", () => {});
    p.on("error", (e) => reply(500, e.message));
    p.on("close", (code) => {
      if (res.writableEnded) return;
      if (code) return reply(422, Buffer.concat(err));
      res.setHeader("Content-Type", "application/octet-stream");
      res.end(Buffer.concat(out));
    });
    p.stdin.end(Buffer.concat(chunks));
  } catch (e) {
    reply(500, e.message);
  }
});
server.listen(0, "127.0.0.1", () => {
  host = "127.0.0.1:" + server.address().port;
  const url = "http://" + host + "/#" + token;
  console.log("Practice English", url, "\nCtrl+C to stop");
  const cmd =
    process.platform === "darwin"
      ? "open"
      : process.platform === "win32"
        ? "rundll32"
        : "xdg-open";
  spawn(
    cmd,
    process.platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url],
  ).on("error", () => {});
});
