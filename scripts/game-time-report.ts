// Read-only game time health report (monitoring and the 12 s / 15 s lease comparison in staging).
//   DATABASE_URL=<…> npx tsx scripts/game-time-report.ts [--since 2026-12-05T00:00Z] [--until …]
// Changes nothing. Prints JSON; exits 1 when something needs a person (books that do not balance,
// reserve that open sessions do not explain, abandoned sessions left long after their end).
import { sql } from "drizzle-orm";
import { getDb } from "../src/server/db";
import { LOAD_TIMEOUT_SECONDS, PAUSE_TIMEOUT_SECONDS } from "../src/server/game-time/config";
import { reconcile } from "../src/server/game-time/ledger";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ""), process.argv[i + 1] ?? "");
const until = args.get("until") ? new Date(args.get("until")!) : new Date();
const since = args.get("since") ? new Date(args.get("since")!) : new Date(until.getTime() - 24 * 3600_000);
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set (refusing to report on an in-memory database)");
  process.exit(2);
}
const db = await getDb();
const rows = async <T>(q: ReturnType<typeof sql>) => ((await db.execute(q)) as unknown as { rows: T[] }).rows;

// Sessions the sweep should already have closed (past their end by more than 10 minutes).
const [stale] = await rows<{ n: number; oldest_s: number | null }>(sql`
  select count(*)::int as n, max(extract(epoch from (clock_timestamp() - due)))::int as oldest_s from (
    select case status
      when 'active' then lease_until
      when 'pending' then created_at + make_interval(secs => ${LOAD_TIMEOUT_SECONDS})
      when 'paused' then updated_at + make_interval(secs => ${PAUSE_TIMEOUT_SECONDS}) end as due
    from game_sessions where status in ('pending','active','paused')) d
  where due < clock_timestamp() - interval '10 minutes'`);

// Reserve that open sessions do not explain (should always be zero).
const unexplained = await rows<{ user_id: string; reserved: number; held: number }>(sql`
  select a.user_id, a.reserved_seconds::int as reserved, coalesce(sum(s.held_seconds - s.consumed_seconds), 0)::int as held
  from game_time_accounts a left join game_sessions s on s.user_id = a.user_id and s.status in ('pending','active','paused')
  group by a.user_id, a.reserved_seconds having a.reserved_seconds <> coalesce(sum(s.held_seconds - s.consumed_seconds), 0)`);

// How sessions ended in the window, and what abnormal closes cost (lease end minus last heartbeat).
const endings = await rows<{ status: string; end_reason: string; n: number }>(sql`
  select status, coalesce(end_reason, '') as end_reason, count(*)::int as n from game_sessions
  where ended_at >= ${since} and ended_at < ${until} group by 1, 2 order by 3 desc`);
const [abnormal] = await rows<{ n: number; avg_ms: number | null; max_ms: number | null }>(sql`
  select count(*)::int as n, avg(extract(epoch from (ended_at - last_heartbeat_at)) * 1000)::int as avg_ms,
         max(extract(epoch from (ended_at - last_heartbeat_at)) * 1000)::int as max_ms
  from game_sessions where status = 'expired' and end_reason = 'heartbeat_timeout' and ended_at >= ${since} and ended_at < ${until}`);
const [played] = await rows<{ sessions: number; seconds: number; players: number }>(sql`
  select count(*)::int as sessions, coalesce(sum(consumed_seconds), 0)::int as seconds, count(distinct user_id)::int as players
  from game_sessions where ended_at >= ${since} and ended_at < ${until}`);

// Books of every account active in the window.
const active = await rows<{ user_id: string }>(sql`select distinct user_id from game_time_ledger where created_at >= ${since} and created_at < ${until} and user_id is not null`);
const problems: { user: string; problems: unknown }[] = [];
for (const { user_id } of active) {
  const r = await reconcile(db, user_id);
  if (!r.ok) problems.push({ user: user_id, problems: r.problems });
}

const report = {
  window: { since: since.toISOString(), until: until.toISOString() },
  played,
  endings,
  abnormalCloses: { ...abnormal, note: "lease end minus last heartbeat: what an abnormal close charged beyond the last signal" },
  staleOpenSessions: stale,
  unexplainedReserve: unexplained,
  booksChecked: active.length,
  booksProblems: problems,
};
console.log(JSON.stringify(report, null, 1));
const needsAPerson = problems.length > 0 || unexplained.length > 0 || (stale?.n ?? 0) > 0;
if (needsAPerson) console.error(JSON.stringify({ level: "error", msg: "game_time_report_attention", stale: stale?.n, unexplained: unexplained.length, books: problems.length }));
process.exit(needsAPerson ? 1 : 0);
