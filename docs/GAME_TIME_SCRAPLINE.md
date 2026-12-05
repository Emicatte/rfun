# SCRAPLINE and game time: integration specification

Status (2026-12-05): **not metered**, by an explicit entry in the content policy
(`src/server/game-time/config.ts`, `CONTENT_POLICY.scrapline = "FREE"`). This document is what a
change to METERED requires. Source read: `Emicatte/2dgame` at commit f866302 (public repository).

## What SCRAPLINE runs today

| Mode | Where the match runs | Trusted server | Deployed |
|---|---|---|---|
| Host mode (WebRTC) | In the browser tab of the player who created the arena; guests connect peer to peer; a Vercel Function only exchanges connection offers | **None** | Yes: https://2dgame-8ds5.vercel.app |
| Dedicated server (Colyseus, `apps/server`) | Node server, 20 Hz authoritative simulation, PostgreSQL, guest identity tokens (HMAC) checked in `ArenaRoom.onAuth` | Yes | **No** (Render blueprint ready, not applied) |

**Host mode cannot be metered reliably.** Every party is a browser the player controls; the host
could simply not enforce anything. Metering there would be the same honest-client model as the
Unity games, with no asset to gate (the whole client is public). Decision proposed: meter
SCRAPLINE only once the dedicated server is deployed, and only matches on that server.

## Integration with the dedicated server

Identity: SCRAPLINE players are guests (`sub` in a SCRAPLINE token), Rfun users are OIDC accounts.
They are linked once through `linked_accounts` (`product_slug = 'scrapline'`), created by a
verified flow run from the portal (the player is signed in on Rfun and presents a SCRAPLINE token
the server signs for that purpose). E-mail matching is never used.

```text
Player (signed in on Rfun) ─► Rfun: POST /api/game-time/sessions {game:"scrapline"}
                                 └─ returns session id + play grant (HMAC, 5 min, game, session, user link)
Player ─► SCRAPLINE client ─► server: join options { token, rfunGrant }
SCRAPLINE server onAuth: verify rfunGrant (shared key, per product), check the linked player
SCRAPLINE server ─► Rfun (server to server, signed): ready / heartbeat every 10 s / pause / end
Rfun answer "insufficient_credits" or "expired" ─► server removes the player
```

| Question | Specification |
|---|---|
| Entry authorization | `ArenaRoom.onAuth` requires a valid `rfunGrant` (signature, expiry, game = scrapline) besides the guest token; refused with 402 when the portal says there is no time |
| Session link | The grant carries the Rfun session id; the server keeps `sessionId → client.sessionId` for the seat |
| Periodic check | The server (not the browser) calls the portal heartbeat for each seated player every 10 s, in one batched signed request per room tick window |
| Revocation | A heartbeat answer that is not `active` removes the player within one tick: `onLeave` path, input ignored, results recorded as incomplete (existing `completed: false` path) |
| Reconnection | `onDrop` already holds the seat for `NET.reconnectSeconds`; during that window the server sends `pause` (no charge), `resume` on `onReconnect`, `end` when the seat expires |
| Concurrency | Rfun allows one open session per user; the server already refuses the same identity twice in a room (`already in this room`) |
| Running out mid-match | The player is removed, the match continues for the others; team balance and scoring use the existing leave rules |
| Match state | No refund for partial matches; time is charged only while seated and connected |
| Server restart | Drain (`SHUTDOWN_DRAIN_SEC`) ends sessions with `end`; a crash leaves them to expire at their lease end (≤ 15 s charged) |

Portal work needed (not done): a server-to-server endpoint authenticated per product (HMAC key,
timestamp, replay window, like partner events) that performs ready / heartbeat / pause / end on a
session the grant names, and the linking flow. SCRAPLINE work needed (not done, and not in this
repository's scope): grant check in `onAuth`, the server-side heartbeat loop, revocation.
