// Load-test probe, preloaded into the portal server (never in production):
//   NODE_OPTIONS="--require ./scripts/perf-probe.cjs" PERF_PROBE_FILE=/tmp/probe.jsonl npx next start
// Every 5 s it appends one JSON line: event-loop delay, CPU and memory of this process, and for the
// PostgreSQL pool (pg is loaded from node_modules, not bundled): connections, waiting requests,
// time spent waiting for a connection and transaction durations (BEGIN to COMMIT/ROLLBACK).
const { monitorEventLoopDelay } = require("node:perf_hooks");
const fs = require("node:fs");

const file = process.env.PERF_PROBE_FILE;
if (file) {
  const lag = monitorEventLoopDelay({ resolution: 10 });
  lag.enable();
  const pools = new Set();
  let waits = [];
  let txs = [];
  let lastCpu = process.cpuUsage();
  let lastAt = process.hrtime.bigint();

  const pg = require("pg");
  const connect = pg.Pool.prototype.connect;
  pg.Pool.prototype.connect = function (cb) {
    pools.add(this);
    const t0 = process.hrtime.bigint();
    const done = () => waits.push(Number(process.hrtime.bigint() - t0) / 1e6);
    if (typeof cb === "function") return connect.call(this, (err, client, release) => (done(), cb(err, client, release)));
    return connect.call(this).then((c) => (done(), c));
  };
  const query = pg.Client.prototype.query;
  pg.Client.prototype.query = function (q, ...rest) {
    const text = (typeof q === "string" ? q : q && q.text) || "";
    const head = text.trimStart().slice(0, 8).toLowerCase();
    if (head.startsWith("begin")) this.__txStart = process.hrtime.bigint();
    else if ((head.startsWith("commit") || head.startsWith("rollback")) && this.__txStart) {
      txs.push(Number(process.hrtime.bigint() - this.__txStart) / 1e6);
      this.__txStart = undefined;
    }
    return query.call(this, q, ...rest);
  };

  const pct = (xs, p) => (xs.length ? xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] : 0);
  setInterval(() => {
    const now = process.hrtime.bigint();
    const cpu = process.cpuUsage(lastCpu);
    const wallMs = Number(now - lastAt) / 1e6;
    lastCpu = process.cpuUsage();
    lastAt = now;
    let total = 0, idle = 0, waiting = 0;
    for (const p of pools) {
      total += p.totalCount;
      idle += p.idleCount;
      waiting += p.waitingCount;
    }
    const line = {
      t: new Date().toISOString(),
      cpuPct: Math.round(((cpu.user + cpu.system) / 1000 / wallMs) * 100),
      rssMB: Math.round(process.memoryUsage().rss / 1e6),
      heapMB: Math.round(process.memoryUsage().heapUsed / 1e6),
      lagMs: { p50: +(lag.percentile(50) / 1e6).toFixed(1), p99: +(lag.percentile(99) / 1e6).toFixed(1), max: +(lag.max / 1e6).toFixed(1) },
      pool: { total, idle, waiting },
      poolWaitMs: { n: waits.length, p50: +pct(waits, 50).toFixed(2), p99: +pct(waits, 99).toFixed(2), max: +Math.max(0, ...waits).toFixed(2) },
      txMs: { n: txs.length, p50: +pct(txs, 50).toFixed(2), p99: +pct(txs, 99).toFixed(2), max: +Math.max(0, ...txs).toFixed(2) },
    };
    lag.reset();
    waits = [];
    txs = [];
    fs.appendFileSync(file, JSON.stringify(line) + "\n");
  }, 5000).unref();
}
