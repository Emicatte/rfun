import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Db, schema } from "@/server/db";
import { isBusy, isUnavailable } from "@/server/game-time/ledger";
import { GameTimeError, startSession } from "@/server/game-time/sessions";

// request.ts is server-only and reads the request's cookies and user: stand-ins for both.
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const user = { current: vi.fn() };
vi.mock("@/server/auth/current", () => ({ currentUser: () => user.current() }));
// The games-host preflight (preflight.ts, tested in game-time-preflight.test.ts) passes unless a test says otherwise.
const preflight = { result: { ok: true } as { ok: boolean; reason?: string; status?: number } };
vi.mock("@/server/game-time/preflight", () => ({ gamesHostPreflight: async () => preflight.result }));

const { gameTimeProblem, gameTimeStatus, guard } = await import("@/server/game-time/request");

const READY = {
  NODE_ENV: "production",
  GAME_TIME: "on",
  DATABASE_URL: "postgres://staging.invalid/gt",
  OIDC_ISSUER: "https://id.invalid",
  OIDC_CLIENT_ID: "rfun",
  OIDC_CLIENT_SECRET: "x",
  GAME_GRANT_SECRET: "g".repeat(32),
};

function env(vars: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v as string);
}

/** A database nobody listens on: every query fails to connect. */
function unreachableDb() {
  const pool = new pg.Pool({ connectionString: "postgres://nobody@127.0.0.1:1/none", connectionTimeoutMillis: 1000 });
  return { db: drizzle(pool, { schema }) as unknown as Db, pool };
}

const post = () => new Request("http://localhost:3000/api/game-time/sessions", { method: "POST", headers: { origin: "http://localhost:3000" } });

afterEach(() => {
  vi.unstubAllEnvs();
  user.current.mockReset();
  preflight.result = { ok: true };
});

describe("GAME_TIME: off, on, or switched on but unable to run", () => {
  it("explicitly off: today's behaviour, the API does not exist", async () => {
    env({ GAME_TIME: "off", NODE_ENV: "production" });
    expect(await gameTimeStatus()).toBe("off");
    const g = await guard(post(), "start", 30);
    expect(g.error?.status).toBe(404);
  });

  it("on and configured: metered, and a signed-in user reaches the API", async () => {
    env(READY);
    user.current.mockResolvedValue({ id: "u1" });
    expect(await gameTimeStatus()).toBe("on");
    const g = await guard(post(), "start", 30);
    expect(g.user?.id).toBe("u1");
  });

  it("on and configured, but the games host does not enforce grants: unavailable (503), nobody charged", async () => {
    env(READY);
    user.current.mockResolvedValue({ id: "u1" });
    for (const reason of ["unprotected", "secret_mismatch", "misconfigured", "unreachable", "deployment_protection"]) {
      preflight.result = { ok: false, reason };
      expect(await gameTimeStatus()).toBe("unavailable");
      const g = await guard(post(), "start", 30);
      expect(g.error?.status).toBe(503);
    }
    expect(user.current).not.toHaveBeenCalled();
  });

  it("on but configured wrongly: unavailable (503), never off, and nobody is identified or charged", async () => {
    for (const bad of [{ GAME_TIME: "true" }, { DATABASE_URL: undefined }, { OIDC_ISSUER: undefined }, { GAME_GRANT_SECRET: "too-short" }]) {
      env({ ...READY, ...bad });
      expect(await gameTimeStatus()).toBe("unavailable");
      const g = await guard(post(), "start", 30);
      expect(g.error?.status).toBe(503);
      expect((await g.error?.json()).error.code).toBe("unavailable");
      vi.unstubAllEnvs();
    }
    expect(user.current).not.toHaveBeenCalled();
  });

  it("on, but the database is down while identifying the user: 503 unavailable, not 500", async () => {
    env(READY);
    const { db, pool } = unreachableDb();
    const failure = await db.select().from(schema.users).catch((e: unknown) => e);
    await pool.end();
    user.current.mockRejectedValue(failure);
    const g = await guard(post(), "start", 30);
    expect(g.error?.status).toBe(503);
    expect(g.error?.headers.get("Retry-After")).toBe("30");
  });

  it("on, signed out (or sign-in provider down for a new sign-in): 401, never a free game", async () => {
    env(READY);
    user.current.mockResolvedValue(null);
    const g = await guard(post(), "start", 30);
    expect(g.error?.status).toBe(401);
  });

  it("a database socket that does not exist (Unix socket gone, as when the server stops) is unavailable too", async () => {
    const pool = new pg.Pool({ connectionString: "postgres://nobody@localhost:5999/none?host=/nonexistent-dir", connectionTimeoutMillis: 1000 });
    const err = await pool.query("select 1").catch((e: unknown) => e);
    await pool.end();
    expect((err as { syscall?: string }).syscall).toBe("connect");
    expect(isUnavailable(err)).toBe(true);
  });

  it("a session cannot start on an unreachable database: classified unavailable, so 503 and nothing charged", async () => {
    const { db, pool } = unreachableDb();
    const err = await startSession(db, { userId: "00000000-0000-4000-8000-000000000001", game: "tile-match" }).catch((e: unknown) => e);
    await pool.end();
    expect(err).toBeInstanceOf(Error);
    expect(isUnavailable(err)).toBe(true);
    expect(isBusy(err)).toBe(false);
    const res = gameTimeProblem(err);
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("unavailable");
    // "No time" stays a different answer.
    expect(gameTimeProblem(new GameTimeError("no_time")).status).toBe(402);
  });
});
