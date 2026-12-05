# Game time under load (isolated, local)

Where the latency between 800 and 1,600 players came from, measured on 2026-12-05. Everything ran on
one 2-CPU machine: a production build (`next start`), PostgreSQL 16.15 with a database used only for
this (`gtload`), and the load generator (`scripts/game-time-load.ts`, refuses non-local targets).
No shared or external infrastructure was touched.

## Method

- Processes pinned with `taskset`: server alone on CPU 1; PostgreSQL and the generator on CPU 0 (two
  CPUs do not allow a third separate core). A control run swapped them.
- `scripts/perf-probe.cjs`, preloaded into the server and the generator, logs every 5 s: CPU and
  memory of the process, event-loop delay, PostgreSQL pool connections and waiters, time waiting for a
  connection, transaction durations (BEGIN to COMMIT/ROLLBACK).
- A sampler read CPU of the server, PostgreSQL and generator processes from `/proc` every second, and
  connections, active queries and lock waits from `pg_stat_activity`.
- `LOAD_SAMPLES_FILE` saves every request (time, kind, latency, status), so latency can be split by
  kind and by 10-second window. Each player starts at a random moment in the first 10 s, then sends a
  heartbeat every 10 s and ends.

## Results (1,600 players, 90 s, pool of 5 connections)

| Phase | Latency | Server CPU (one core) | Pool | Lock waits |
| --- | --- | --- | --- | --- |
| Start burst (0–20 s: 1,600 starts and readies in about 10 s) | start p50 1.26 s, p95 2.19 s; ready p50 0.92 s | 90–96 % | up to 368 requests waiting, wait p99 0.4–0.9 s | 0 |
| Steady heartbeats (20–80 s, about 136 a second) | heartbeat p50 18–26 ms, p95 92–396 ms per 10 s window | 30–52 % | 0–56 waiting, wait p99 11–240 ms | 0 |
| Ends (80–90 s) | heartbeat and end p95 about 575 ms | up to 91 % | up to 61 waiting | 0 |

Event-loop delay stayed low (p99 at most 26 ms): the server was busy, not blocked. Transactions took
p50 4–9 ms. Memory: up to 410 MB resident. No errors in any run; books reconciled for every user.

| Variant | Effect |
| --- | --- |
| Pool of 15 instead of 5 | Worse during the burst (start p50 2.64 s): transactions took 3–10 times longer, the database CPU became the queue. Same steady state |
| Server sharing its core with the generator, PostgreSQL alone | Much worse (start p50 5.7 s, steady heartbeat p95 up to 0.9 s): the server's CPU is the main limit |

## Cause

The V2 figure (heartbeat p95 1.19 s at 1,600 players) mixed two regimes. It was driven by the start
burst: 160 session starts and 160 readies a second for ten seconds saturate one Node process (each
start reads the session cookie, the catalog, locks the account and signs a grant). Requests then
queue for the 5 database connections. In the steady state of the same 1,600 players the server uses
a third to a half of a core and heartbeats answer in about 20 ms at the median. The database has no
lock contention between players, and more connections do not help.

## What follows

- No Redis, queue or larger pool is justified by these results.
- The pool stays at 5 per instance (`DATABASE_POOL_MAX`).
- On Vercel each function instance has its own CPU and a burst spreads over instances; the shared
  limit becomes the database and its pooler. That is a projection, to be measured on staging with
  the provider's limits, not inferred from this machine.
- A start burst of this size (1,600 starts within ten seconds) is a test artefact, not an expected
  pattern.

Reproduce: start the server with `NODE_OPTIONS="--require ./scripts/perf-probe.cjs" PERF_PROBE_FILE=…`
and run `LOAD_SAMPLES_FILE=… npx tsx scripts/game-time-load.ts 1600 90` against it (see the script
header for the database it accepts).
