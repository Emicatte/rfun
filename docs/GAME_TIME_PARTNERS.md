# Partner credit contract (internal draft)

Not active. No partner is connected; nothing here was agreed with a partner. Partner credits stay
off (`GAME_TIME_PARTNER_CREDITS` unset) until the legal, contractual, territorial, age, eligibility
and self-exclusion checks are done. No reward is tied to gambling deposits, and no wheel exists.

| Topic | Rule |
|---|---|
| Transport | `POST /api/game-time/partners/<partnerId>/events`, HTTPS, JSON body ≤ 16 KB |
| Authentication | Header `rw-signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`; one secret per partner (`GAME_TIME_PARTNER_<ID>_SECRET`, ≥ 32 chars, comma-separated during rotation) |
| Timestamp | Refused outside ±300 s of the server clock (`stale`) |
| Replay | Within the window, the same event is a duplicate (below); outside it, refused |
| Event schema | `{ partnerId, kind: "credit"\|"reversal", externalTransactionId (≤200), externalUserId (≤200), amountMinor: "<integer string>", currency: "<ISO 4217>", occurredAt: "<ISO 8601>" }` |
| Transaction id | Unique per partner; a reversal reuses the id of the credit it undoes |
| Idempotency | Key = partner + transaction + kind. A resend answers `duplicate` and changes nothing |
| User mapping | `linked_accounts(product_slug = 'partner:<id>', external_account_id)`, created only by a verified linking flow (to be designed with the partner). Unknown user → `unmapped`, kept, credited if resent after linking |
| Currency | Only currencies listed in the policy. Today: USD, 1 USD = 60 s. EUR and others are refused (`unsupported_currency`), never assumed equal to USD |
| Conversion | Integer minor units, BigInt; fractions of a second dropped; ≤ 6,000,000 s per event (`amount_too_large`), ≥ 1 s (`amount_too_small`) |
| Reversal | Removes exactly the seconds the credit gave, never below zero; the shortfall is recorded on the entry. Amount or currency different from the credit → `rejected` (`amount_mismatch`) for review. A reversal before its credit → `orphan_reversal`; the late credit is then `ignored` |
| Answers | 200 `{received, result, reason?, seconds?}` for every processed event (including duplicates and rejections); 401 bad signature; 404 partner unknown or disabled; 413 too large; 422 bad schema; 429 rate limit; 503 busy (`Retry-After`) |
| Retry policy (partner side) | Retry on network errors, 429 and 5xx with backoff (e.g. 5 s, 30 s, 5 min, 1 h), same body and transaction id; never retry 401/404/413/422 without fixing the request |
| Reconciliation | Every event is stored (`partner_credit_events`, with payload hash and result). To add before go-live: a daily export per partner (credited, reversed, unmapped, rejected, seconds) to compare with the partner's records |
| Enable / disable | Per partner by listing it in `GAME_TIME_PARTNERS`; globally with `GAME_TIME_PARTNER_CREDITS` |
| Test adapter | Partner `mock` (`GAME_TIME_MOCK_PARTNER=1`): development and tests only, refused when `NODE_ENV=production` |

## Reversals: what the engine does today and what the contract still has to decide (V4)

Seconds are one pool per account: the ledger does not tag a second with the credit it came from. A
reversal removes what is available, never below zero, and records the rest as a shortfall on the
entry (no debt, no recovery from later credits).

During a running game the lease (up to 15 s) is held by the session, outside the reversal's reach:

| Case (`tests/unit/game-time.test.ts`, "reversals and shortfalls") | Consumed | Reserved at the reversal | Returned at the end | Kept from the reversed credit |
| --- | --- | --- | --- | --- |
| Only the reversed credit, ended 5 s after the reversal | 5 s | 15 s | 10 s | 10 s (the shortfall entry says 15 s) |
| Another credit also on the account | 5 s | 15 s | 10 s | 0 s: the reversal took the full amount from the other time |
| Only the reversed credit, played to the end of the lease | 15 s | 15 s | 0 s | 0 s |

So a reversal during a game can leave the player at most the unplayed part of one lease (≤ 15 s),
only when nothing else covers it, and only once per reversal (reversals come from the partner, not
the player). It is small next to the shortfall a reversal already records for time played before it
(the 80 of 100 minutes in the owner's example). Applying returned reserve to an open shortfall would
be a recovery rule: not done without a contractual decision.

Rules still needed before a real partner (none implemented):

- Partial reversals: today any amount different from the credit is `rejected` for review.
- Corrections: a rejected reversal blocks a corrected one with the same transaction id; today the
  fix is an `ADMIN_ADJUSTMENT` (`scripts/game-time-adjust.ts`).
- Duplicate or reused transaction ids across different amounts or users: refused today; the contract
  must say whether ids are unique per partner forever.
- What to do with a recorded shortfall (absorb, net against future credits, report to the partner).
