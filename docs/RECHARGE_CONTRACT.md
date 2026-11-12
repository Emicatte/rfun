# Recharge integration contract (proposal)

Status: **proposal from the portal side**, to be confirmed or changed by the payments team. The
portal side is implemented and tested against a local sandbox; **no real payment provider is
connected and no money has moved**. The guarantees in §5 are not negotiable; names and paths are.

## 1. Roles

- **Recharge service** (external, separate team): authoritative for payments, refunds, disputes,
  merchant accounts, KYC/AML and anything regulated. Operates the payment page.
- **Portal** (this repo): shows packages, starts a recharge for a signed-in user, records the
  outcome only from signed events, keeps entitlements per product, exposes reconciliation.
- **Products** (Rfun, games): own their balances. They receive entitlements from the portal
  (not implemented yet, §6).

## 2. Start a recharge: portal → service

`POST {RECHARGE_API_URL}/v1/recharge-sessions`
Headers: `Authorization: Bearer {RECHARGE_API_KEY}`, `Idempotency-Key: {reference}`

```json
{
  "reference": "6f1c…-uuid",          // portal transaction id, echoed in every event
  "customerRef": "portal-user-uuid",  // opaque; no e-mail or name unless you require it
  "productSlug": "rfun",
  "packageId": "credits-500",
  "description": "Rfun · 500 credits",
  "amountMinor": 799,
  "currency": "EUR",
  "returnUrl": "https://portal/recharge/return?reference=…",
  "cancelUrl": "https://portal/games/rfun"
}
```

Response `201`: `{ "redirectUrl": "https://pay.example/…", "providerSessionId": "…" }`.
The portal only follows redirects to origins in `RECHARGE_REDIRECT_ORIGINS`.

The amount comes from the catalog row at that moment (snapshot stored with the transaction),
never from the browser. Seller of record per product is in the catalog (`operator.merchantOfRecord`).

## 3. Events: service → portal

`POST https://{portal}/api/recharge/webhook`
Header `RW-Signature: t={unix seconds},v1={hex HMAC-SHA256(secret, "{t}.{raw body}")}`
(several `v1=` values are accepted during secret rotation).

```json
{
  "id": "evt_…",                        // unique per event; retries reuse it
  "type": "recharge.succeeded",         // .succeeded | .failed | .refunded | .reversed
  "created": 1762981200,
  "data": {
    "reference": "6f1c…-uuid",
    "providerTransactionId": "txn_…",
    "amountMinor": 799,
    "currency": "EUR",
    "reason": "optional, for failed/refunded/reversed"
  }
}
```

Responses: `200 {"received":true,"result":…}` = recorded, do not retry (also for duplicates and
ignored transitions). `401` bad/stale signature, `413` too large, `422` signed but not matching
this schema (do not retry the same bytes), `5xx` = retry with backoff.

`result` values: `applied`, `duplicate`, `ignored_transition`, `unknown_reference`, `amount_mismatch`.

## 4. State machine

```text
pending ──succeeded──▶ succeeded ──refunded──▶ refunded
   │                        └──────reversed──▶ reversed   (chargeback / dispute lost)
   └──────failed────▶ failed
```

Any other transition is recorded and ignored. On `succeeded` one entitlement is created; on
`refunded`/`reversed` it is revoked.

## 5. Guarantees (implemented and tested)

| Guarantee | How |
|---|---|
| Never trust the client | Status changes only from verified webhooks; the return page reads the database |
| Authenticity | HMAC-SHA256, timing-safe comparison |
| Replay protection | Timestamp within ±300 s; event ids stored |
| Idempotency | Unique `(provider, event_id)` inserted in the same DB transaction as the change |
| Amount integrity | Event amount and currency must equal the stored snapshot, else `amount_mismatch` (audited, nothing granted) |
| Provider isolation | An event can only touch transactions created for the same provider |
| Audit | Every start and transition in `audit_log` |
| No sandbox in production | The test provider and its pages refuse to run with `NODE_ENV=production` |

## 6. Reconciliation and delivery

- `GET /api/recharge/reconciliation?from=ISO&to=ISO` with `Authorization: Bearer {RECHARGE_RECON_TOKEN}`:
  every portal transaction created in the window (≤ 31 days) with status and both references.
- **Not implemented**: delivery of entitlements to products. Proposed: each product exposes
  `POST /internal/entitlements` (service-to-service, signed like the webhook) and the portal moves
  `delivery` from `pending` to `delivered`. Rfun would credit its own ledger with an idempotency
  key equal to the portal reference.

## 7. Open questions for the payments team

1. Exact API paths, auth scheme (bearer vs mTLS vs signed requests) and event names.
2. Which entity is seller of record for each product, and in which countries recharges are offered.
3. Refund and dispute flow: who initiates, notification timing, partial refunds (not modelled yet).
4. Whether the service needs customer data beyond an opaque id (KYC thresholds).
5. Currency list and minor-unit handling for zero-decimal currencies.
6. Delivery retries: who retries delivery to products if a product is down.
