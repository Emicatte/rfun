#!/usr/bin/env node
// Writes games-host/vercel.json from headers.mjs, so production serves the same headers
// as the local server. Set PORTAL_ORIGINS to the portal's production origin(s) first:
//   PORTAL_ORIGINS="https://rworld.example" node games-host/write-vercel-json.mjs
// STAGING_HOSTS="<games-host staging host>=<portal staging origin>,…" adds, for requests to that
// games-host host only, the staging portal as an allowed frame ancestor. Every other host (the
// production domains, deployment URLs) keeps exactly the production policy.
import { writeFileSync } from "node:fs";
import { commonHeaders, portalOrigins, TYPES } from "./headers.mjs";

const list = (obj) => Object.entries(obj).map(([key, value]) => ({ key, value }));
const origins = portalOrigins();
const staging = (process.env.STAGING_HOSTS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((pair) => {
    const [host, origin] = pair.split("=");
    if (!/^[a-z0-9.-]+$/.test(host ?? "") || !/^https:\/\/[a-z0-9.-]+$/.test(origin ?? "")) throw new Error(`STAGING_HOSTS: bad entry ${pair}`);
    return { host, origin };
  });
const base = { source: "/(.*)", headers: list(commonHeaders(origins)) };
if (staging.length) base.missing = staging.map(({ host }) => ({ type: "host", value: host }));
const rules = [base];
for (const { host, origin } of staging) {
  rules.push({ source: "/(.*)", has: [{ type: "host", value: host }], headers: list(commonHeaders([...origins, origin])) });
}
for (const ext of [".wasm", ".js", ".data"]) {
  rules.push({ source: `/(.*)\\${ext}\\.br`, headers: list({ "Content-Encoding": "br", "Content-Type": TYPES[ext] }) });
  rules.push({ source: `/(.*)\\${ext}\\.gz`, headers: list({ "Content-Encoding": "gzip", "Content-Type": TYPES[ext] }) });
}
rules.push({ source: "/(.*)\\.wasm", headers: list({ "Content-Type": TYPES[".wasm"] }) });

const config = {
  $schema: "https://openapi.vercel.sh/vercel.json",
  framework: null,
  buildCommand: "",
  outputDirectory: "public",
  cleanUrls: false,
  headers: rules,
};
const file = new URL("./vercel.json", import.meta.url);
writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
console.log(`wrote ${file.pathname} (frame-ancestors: ${origins.join(" ")}${staging.map((x) => `; ${x.host}: + ${x.origin}`).join("")})`);
