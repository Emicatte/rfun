// Checks that a games host (local or staging) enforces play grants. A handful of GET requests, no
// load. Signs its own grants with the shared secret, so run it only where you hold that secret:
//   GAMES_URL=http://localhost:3400 GAME_GRANT_SECRET=… npx tsx scripts/game-time-grant-check.ts
// Optional: GAME=tile-match (default), PORTAL_URL=… to also check Ring Shift's game.js on the portal.
import { signGrant } from "../src/server/game-time/grant";

const games = (process.env.GAMES_URL ?? "").replace(/\/+$/, "");
const portal = (process.env.PORTAL_URL ?? "").replace(/\/+$/, "");
const secret = process.env.GAME_GRANT_SECRET ?? "";
const game = process.env.GAME ?? "tile-match";
if (!games || secret.length < 32) {
  console.error("GAMES_URL and GAME_GRANT_SECRET (32+ characters) are required");
  process.exit(2);
}

const headers: Record<string, string> = process.env.VERCEL_BYPASS ? { "x-vercel-protection-bypass": process.env.VERCEL_BYPASS } : {};
let failures = 0;
async function expectStatus(label: string, url: string, want: number) {
  const res = await fetch(url, { headers, redirect: "manual" });
  const ok = res.status === want;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${res.status} (want ${want})  cache-control=${res.headers.get("cache-control")}`);
  await res.arrayBuffer().catch(() => {});
  return res;
}

// The engine file's real name comes from the player's game table, via the loader's directory listing
// being unavailable: read it from player.js.
const playerJs = await (await fetch(`${games}/player.js`, { headers })).text();
const entry = new RegExp(`["']${game}["']\\s*:\\s*\\{[^}]*?frameworkUrl:\\s*["']([^"']+)["']`).exec(playerJs);
const dir = new RegExp(`["']${game}["']\\s*:\\s*\\{[^}]*?dir:\\s*["']([^"']+)["']`).exec(playerJs);
if (!entry) {
  console.error(`could not find ${game} in player.js`);
  process.exit(2);
}
const framework = `${games}/${(dir?.[1] ?? `${game}/`).replace(/^\/+/, "")}${entry[1]}`.replace(/ /g, "%20");
const grant = (g: string, s = "check", at = new Date(), sec = secret) => encodeURIComponent(signGrant({ sessionId: s, game: g }, sec, at));

await expectStatus("engine file without grant", framework, 403);
await expectStatus("forged grant", `${framework}?grant=forged.value`, 403);
await expectStatus("grant signed with another secret", `${framework}?grant=${grant(game, "x", new Date(), "z".repeat(40))}`, 403);
await expectStatus("grant for another game", `${framework}?grant=${grant("another-game")}`, 403);
await expectStatus("expired grant (10 minutes old)", `${framework}?grant=${grant(game, "x", new Date(Date.now() - 600_000))}`, 403);
await expectStatus("valid grant", `${framework}?grant=${grant(game)}`, 200);
const replay = grant(game, "replayed");
const parallel = await Promise.all(Array.from({ length: 10 }, () => fetch(`${framework}?grant=${replay}`, { headers }).then((r) => r.status)));
console.log(`INFO  the same valid grant used 10 times at once: ${parallel.join(",")} (a grant is a bearer token until it expires)`);
await expectStatus("player page (not gated)", `${games}/player.html?game=${game}`, 200);

if (portal) {
  await expectStatus("Ring Shift game.js without grant", `${portal}/embed/ring-shift/game.js`, 403);
  await expectStatus("Ring Shift game.js with grant", `${portal}/embed/ring-shift/game.js?grant=${grant("ring-shift")}`, 200);
}
console.log(failures ? `${failures} check(s) failed` : "all checks passed");
process.exit(failures ? 1 : 0);
