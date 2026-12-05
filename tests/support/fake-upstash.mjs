// Local stand-in for the Upstash Redis REST API (only what src/server/rate-limit.ts sends:
// POST /pipeline with INCR, EXPIRE … NX, TTL). Lets tests run several portal instances against one
// shared store and count the commands each request costs. Never used outside tests.
//   node tests/support/fake-upstash.mjs [port]      GET /stats → commands by rate-limit bucket
import http from "node:http";

const port = Number(process.argv[2] ?? 8079);
const TOKEN = process.env.FAKE_UPSTASH_TOKEN ?? "local-test-token";
const counters = new Map(); // key → { n, expiresAt }
const stats = { requests: 0, commands: 0, byBucket: {} };

const bucket = (key) => key.replace(/^rworld:rl:/, "").split(":").slice(0, 2).join(":");

http
  .createServer((req, res) => {
    if (req.method === "GET" && req.url === "/stats") return res.end(JSON.stringify(stats));
    if (req.method === "POST" && req.url === "/reset") {
      counters.clear();
      Object.assign(stats, { requests: 0, commands: 0, byBucket: {} });
      return res.end("{}");
    }
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      res.statusCode = 401;
      return res.end(JSON.stringify({ error: "Unauthorized" }));
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const now = Date.now();
      const cmds = JSON.parse(body);
      stats.requests++;
      const out = cmds.map(([cmd, key, ...args]) => {
        stats.commands++;
        const b = bucket(key);
        stats.byBucket[b] = (stats.byBucket[b] ?? 0) + 1;
        let e = counters.get(key);
        if (e && e.expiresAt && e.expiresAt <= now) counters.delete(key), (e = undefined);
        if (cmd === "INCR") {
          e ??= { n: 0, expiresAt: 0 };
          e.n++;
          counters.set(key, e);
          return { result: e.n };
        }
        if (cmd === "EXPIRE") {
          if (!e || (args[1] === "NX" && e.expiresAt)) return { result: 0 };
          e.expiresAt = now + Number(args[0]) * 1000;
          return { result: 1 };
        }
        if (cmd === "TTL") return { result: e?.expiresAt ? Math.ceil((e.expiresAt - now) / 1000) : -1 };
        return { error: `unsupported ${cmd}` };
      });
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(out));
    });
  })
  .listen(port, () => console.log(`fake upstash on :${port}`));
