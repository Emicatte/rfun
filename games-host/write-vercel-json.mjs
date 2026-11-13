#!/usr/bin/env node
// Writes games-host/vercel.json from headers.mjs, so production serves the same headers
// as the local server. Set PORTAL_ORIGINS to the portal's production origin(s) first:
//   PORTAL_ORIGINS="https://rworld.example" node games-host/write-vercel-json.mjs
import { writeFileSync } from "node:fs";
import { commonHeaders, portalOrigins, TYPES } from "./headers.mjs";

const list = (obj) => Object.entries(obj).map(([key, value]) => ({ key, value }));
const origins = portalOrigins();
const rules = [{ source: "/(.*)", headers: list(commonHeaders(origins)) }];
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
console.log(`wrote ${file.pathname} (frame-ancestors: ${origins.join(" ")})`);
