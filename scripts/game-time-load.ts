// Load test for game time, for an ISOLATED environment only (a local production build on a
// dedicated database). It creates test users directly in DATABASE_URL, signs them in with server
// sessions, credits them, then simulates players: start → ready → a heartbeat every 10 s → end.
//
//   DATABASE_URL=… BASE_URL=http://localhost:3200 npx tsx scripts/game-time-load.ts 50,100,300 60
//   (stages = concurrent players; 60 = seconds per stage)
//
// It refuses to run unless BASE_URL is localhost/127.0.0.1 and the database name contains "test",
// "load" or "staging", so it cannot be pointed at production by accident.
import { appendFileSync } from "node:fs";
import pg from "pg";
import { createSession } from "../src/server/auth/session";
import { getDb, schema } from "../src/server/db";
import { postEntry, reconcile } from "../src/server/game-time/ledger";

const base = process.env.BASE_URL ?? "";
const dbUrl = process.env.DATABASE_URL ?? "";
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base) || !/(test|load|staging|gt)/.test(new URL(dbUrl.replace(/^postgres(ql)?:/, "http:")).pathname)) {
  console.error("refusing: BASE_URL must be a local server and DATABASE_URL a test/load/staging database");
  process.exit(2);
}
const stages = (process.argv[2] ?? "50,100").split(",").map(Number);
const stageSeconds = Number(process.argv[3] ?? 60);
const cookieName = process.env.SESSION_COOKIE ?? "__Host-rw_session";
const game = process.env.GAME ?? "ring-shift";

const db = await getDb();
const pool = new pg.Pool({ connectionString: dbUrl, max: 2 });
const stats = async () => (await pool.query("select xact_commit::bigint as x, tup_inserted::bigint as i, tup_updated::bigint as u from pg_stat_database where datname = current_database()")).rows[0];

type Sample = { kind: string; ms: number; status: number; at: number };
const samples: Sample[] = [];
async function call(kind: string, cookie: string, path: string, body?: unknown) {
  const t = performance.now();
  let status = 0;
  let data = null as { session?: { id: string; status: string } } | null;
  try {
    const res = await fetch(base + path, {
      method: "POST",
      headers: { cookie, origin: base, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    status = res.status;
    data = (await res.json().catch(() => null)) as typeof data;
  } catch {
    status = -1;
  }
  samples.push({ kind, ms: performance.now() - t, status, at: Date.now() });
  return { status, data };
}

async function player(i: number, cookie: string, until: number) {
  await new Promise((r) => setTimeout(r, Math.random() * 10_000)); // spread the start
  const s = await call("start", cookie, "/api/game-time/sessions", { game });
  const id = s.data?.session?.id;
  if (!id) return;
  await call("ready", cookie, `/api/game-time/sessions/${id}/ready`);
  while (Date.now() + 10_000 < until) {
    await new Promise((r) => setTimeout(r, 10_000));
    await call("heartbeat", cookie, `/api/game-time/sessions/${id}/heartbeat`);
  }
  await call("end", cookie, `/api/game-time/sessions/${id}/end`);
}

const pct = (xs: number[], p: number) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))]! : 0);
const report: unknown[] = [];
let made = 0;
const users: { id: string; cookie: string }[] = [];
for (const n of stages) {
  while (users.length < n) {
    const [u] = await db.insert(schema.users).values({ issuer: "https://load.test", subject: `load-${Date.now()}-${made++}` }).returning();
    const { token } = await createSession(db, u!.id);
    await postEntry(db, { userId: u!.id, type: "ADMIN_ADJUSTMENT", seconds: 36_000, source: "load-test", idempotencyKey: `load-${u!.id}` });
    users.push({ id: u!.id, cookie: `${cookieName}=${token}` });
  }
  samples.length = 0;
  const s0 = await stats();
  const t0 = Date.now();
  const until = t0 + stageSeconds * 1000;
  await Promise.all(users.slice(0, n).map((u, i) => player(i, u.cookie, until)));
  const s1 = await stats();
  const secs = (Date.now() - t0) / 1000;
  const hb = samples.filter((s) => s.kind === "heartbeat").map((s) => s.ms).sort((a, b) => a - b);
  const all = samples.map((s) => s.ms).sort((a, b) => a - b);
  const errors = samples.filter((s) => s.status !== 200 && s.status !== 201).length;
  const row = {
    players: n,
    seconds: Math.round(secs),
    requests: samples.length,
    rps: +(samples.length / secs).toFixed(1),
    heartbeatRps: +(hb.length / secs).toFixed(1),
    heartbeatMs: { p50: +pct(hb, 50).toFixed(1), p95: +pct(hb, 95).toFixed(1), p99: +pct(hb, 99).toFixed(1), max: +(hb.at(-1) ?? 0).toFixed(1) },
    allMs: { p50: +pct(all, 50).toFixed(1), p95: +pct(all, 95).toFixed(1), p99: +pct(all, 99).toFixed(1) },
    errors,
    errorRate: +(errors / Math.max(1, samples.length)).toFixed(4),
    statusCounts: samples.reduce<Record<number, number>>((m, s) => ((m[s.status] = (m[s.status] ?? 0) + 1), m), {}),
    dbTransactionsPerRequest: +((Number(s1.x) - Number(s0.x)) / Math.max(1, samples.length)).toFixed(2),
    rowsInsertedPerRequest: +((Number(s1.i) - Number(s0.i)) / Math.max(1, samples.length)).toFixed(2),
    rowsUpdatedPerRequest: +((Number(s1.u) - Number(s0.u)) / Math.max(1, samples.length)).toFixed(2),
  };
  report.push(row);
  console.log(JSON.stringify(row));
  // LOAD_SAMPLES_FILE: every request of the stage (time, kind, ms, status) for later analysis.
  if (process.env.LOAD_SAMPLES_FILE) appendFileSync(process.env.LOAD_SAMPLES_FILE, samples.map((x) => JSON.stringify({ players: n, ...x })).join("\n") + "\n");
}
let bad = 0;
for (const u of users) if (!(await reconcile(db, u.id)).ok) bad++;
const ledger = (await pool.query("select count(*)::int as n, pg_total_relation_size('game_time_ledger')::bigint as bytes from game_time_ledger")).rows[0];
console.log(JSON.stringify({ usersReconciled: users.length, problems: bad, ledgerRows: ledger.n, ledgerBytes: Number(ledger.bytes) }));
await pool.end();
process.exit(bad ? 1 : 0);
