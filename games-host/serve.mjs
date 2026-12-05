#!/usr/bin/env node
// Local static server for the games host. Zero dependencies.
//   node games-host/serve.mjs            -> http://localhost:3400
//   GAMES_PORT=3500 PORTAL_ORIGINS="http://localhost:3000" node games-host/serve.mjs
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRequest } from "./grant.mjs";
import { commonHeaders, portalOrigins, typeFor } from "./headers.mjs";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const port = Number(process.env.GAMES_PORT ?? 3400);
const host = process.env.GAMES_HOST ?? "127.0.0.1";
const common = commonHeaders(portalOrigins());

function resolvePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const file = normalize(join(root, decoded));
  return file.startsWith(root) || file + sep === root ? file : null;
}

const server = createServer(async (req, res) => {
  const send = (status, body, extra = {}) => {
    res.writeHead(status, { ...common, "Content-Type": "text/plain; charset=utf-8", ...extra });
    res.end(req.method === "HEAD" ? undefined : body);
  };
  if (req.method !== "GET" && req.method !== "HEAD") return send(405, "Method not allowed", { Allow: "GET, HEAD" });

  const url = new URL(req.url ?? "/", "http://local");
  const { pathname } = url;
  if (pathname === "/") return send(200, "RWorld games host\n");
  // Play grants (games-host/grant.mjs): checked when GAME_GRANT_SECRET is set; GAME_GRANT_REQUIRED=1
  // without a usable secret refuses engine files (fails closed).
  const refused = await checkRequest(url, process.env);
  if (refused) return send(refused.status, `Play grant ${refused.reason}\n`, { "Cache-Control": "no-store" });
  const file = resolvePath(pathname);
  if (!file) return send(400, "Bad path");

  let info;
  try {
    info = await stat(file);
  } catch {
    return send(404, "Not found");
  }
  if (!info.isFile()) return send(404, "Not found");

  const etag = `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const { type, encoding } = typeFor(file);
  const headers = {
    ...common,
    "Content-Type": type,
    "Content-Length": String(info.size),
    ETag: etag,
    "Last-Modified": info.mtime.toUTCString(),
    ...(encoding ? { "Content-Encoding": encoding, Vary: "Accept-Encoding" } : {}),
  };
  if (req.headers["if-none-match"] === etag) {
    delete headers["Content-Length"];
    res.writeHead(304, headers);
    return res.end();
  }
  res.writeHead(200, headers);
  if (req.method === "HEAD") return res.end();
  createReadStream(file).on("error", () => res.destroy()).pipe(res);
});

server.listen(port, host, () => {
  console.log(`games host on http://${host === "127.0.0.1" ? "localhost" : host}:${port} (embeddable by ${portalOrigins().join(", ")})`);
});
