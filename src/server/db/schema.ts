import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ----------------------------------------------------------------- catalog */

export type MediaRef = { src: string; alt: string; caption?: string; width?: number; height?: number };
export type VideoRef = { src: string; poster: string; caption?: string };
export type ControlRow = { input: string; action: string };
export type OperatorInfo = {
  /** Who owns the product (IP owner). null = not yet specified. */
  productOwner: string | null;
  /** Who actually runs the service for users. */
  serviceOperator: string | null;
  /** Seller of record for any paid recharge of this product. */
  merchantOfRecord: string | null;
};
export type RechargePackage = {
  id: string;
  label: string;
  entitlement: { kind: "credits"; amount: number } | { kind: "time_pass"; days: number } | { kind: "game_time"; seconds: number };
  price: { amountMinor: number; currency: string };
  /** Test packages exist only with the sandbox provider and are labelled as such everywhere. */
  test?: boolean;
};

export const categories = pgTable("categories", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(100),
  createdAt: created(),
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    type: text("type", { enum: ["game", "ai-tool"] }).notNull(),
    categories: text("categories").array().notNull().default(sql`'{}'::text[]`),
    tagline: text("tagline").notNull().default(""),
    description: text("description").notNull().default(""),
    highlights: jsonb("highlights").$type<string[]>().notNull().default([]),
    thumbnail: jsonb("thumbnail").$type<MediaRef>().notNull(),
    cover: jsonb("cover").$type<MediaRef | null>(),
    screenshots: jsonb("screenshots").$type<MediaRef[]>().notNull().default([]),
    previewVideo: jsonb("preview_video").$type<VideoRef | null>(),
    mediaNote: text("media_note"),
    controls: jsonb("controls").$type<ControlRow[]>().notNull().default([]),
    players: text("players"),
    supportedDevices: text("supported_devices").array().notNull().default(sql`'{}'::text[]`),
    status: text("status", { enum: ["active", "coming_soon", "disabled"] }).notNull().default("disabled"),
    publication: text("publication", { enum: ["draft", "published"] }).notNull().default("draft"),
    launchUrl: text("launch_url").notNull(),
    launchMode: text("launch_mode", { enum: ["redirect", "embed", "frame"] }).notNull().default("redirect"),
    authenticationRequired: boolean("authentication_required").notNull().default(false),
    accountNote: text("account_note"),
    ageRating: text("age_rating"),
    contentNotes: text("content_notes"),
    developer: text("developer"),
    operator: jsonb("operator").$type<OperatorInfo>().notNull().default({
      productOwner: null,
      serviceOperator: null,
      merchantOfRecord: null,
    }),
    /** ISO country codes. null = no restriction configured yet (not "available everywhere"). */
    supportedCountries: text("supported_countries").array(),
    commercialTermsUrl: text("commercial_terms_url"),
    healthUrl: text("health_url"),
    featured: boolean("featured").notNull().default(false),
    featuredRank: integer("featured_rank").notNull().default(100),
    featuredHeadline: text("featured_headline"),
    featuredBlurb: text("featured_blurb"),
    rechargePackages: jsonb("recharge_packages").$type<RechargePackage[]>().notNull().default([]),
    releasedAt: date("released_at"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("products_slug_key").on(t.slug), index("products_status_idx").on(t.status, t.publication)],
);

/* ---------------------------------------------------------------- identity */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    issuer: text("issuer").notNull(),
    subject: text("subject").notNull(),
    email: text("email"),
    emailVerified: boolean("email_verified").notNull().default(false),
    displayName: text("display_name"),
    role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
    createdAt: created(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("users_issuer_subject_key").on(t.issuer, t.subject)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: created(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("sessions_token_hash_key").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

/** One in-flight OIDC authorization request (state, nonce, PKCE verifier). Single use, 10 minutes. */
export const authTransactions = pgTable("auth_transactions", {
  id: text("id").primaryKey(),
  state: text("state").notNull(),
  nonce: text("nonce").notNull(),
  codeVerifier: text("code_verifier").notNull(),
  returnTo: text("return_to").notNull().default("/"),
  createdAt: created(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/**
 * Link between a portal identity and an account inside one product. Rows are only created by a
 * verified flow run by the product itself (never by matching e-mail addresses).
 */
export const linkedAccounts = pgTable(
  "linked_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productSlug: text("product_slug").notNull(),
    externalAccountId: text("external_account_id").notNull(),
    verifiedVia: text("verified_via").notNull(),
    linkedAt: created(),
  },
  (t) => [
    uniqueIndex("linked_accounts_user_product_key").on(t.userId, t.productSlug),
    uniqueIndex("linked_accounts_product_external_key").on(t.productSlug, t.externalAccountId),
  ],
);

/* ---------------------------------------------------------------- recharge */

export const rechargeTransactions = pgTable(
  "recharge_transactions",
  {
    /** Our reference, sent to the provider and echoed back in every event. */
    reference: uuid("reference").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    productSlug: text("product_slug").notNull(),
    packageId: text("package_id").notNull(),
    packageSnapshot: jsonb("package_snapshot").$type<RechargePackage>().notNull(),
    provider: text("provider").notNull(),
    providerSessionId: text("provider_session_id"),
    providerTransactionId: text("provider_transaction_id"),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    status: text("status", {
      enum: ["pending", "succeeded", "failed", "refunded", "reversed"],
    })
      .notNull()
      .default("pending"),
    statusReason: text("status_reason"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("recharge_provider_txn_key").on(t.provider, t.providerTransactionId),
    index("recharge_user_idx").on(t.userId),
    index("recharge_created_idx").on(t.createdAt),
  ],
);

/** Every verified webhook event, keyed by the provider's event id: the idempotency record. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    reference: text("reference"),
    payloadSha256: text("payload_sha256").notNull(),
    result: text("result").notNull(),
    receivedAt: created(),
  },
  (t) => [uniqueIndex("webhook_events_provider_event_key").on(t.provider, t.eventId)],
);

export const entitlements = pgTable(
  "entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    productSlug: text("product_slug").notNull(),
    kind: text("kind", { enum: ["credits", "time_pass", "game_time"] }).notNull(),
    quantity: integer("quantity"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    sourceReference: uuid("source_reference")
      .notNull()
      .references(() => rechargeTransactions.reference),
    status: text("status", { enum: ["active", "revoked"] }).notNull().default("active"),
    /** Whether the product has been told about it. Products own their own balances. */
    delivery: text("delivery", { enum: ["pending", "delivered", "not_required"] })
      .notNull()
      .default("pending"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("entitlements_source_key").on(t.sourceReference)],
);

/* --------------------------------------------------------------- game time */

/**
 * Game time: one balance per portal user, in whole seconds, changed only through the ledger
 * (src/server/game-time). Not money: it cannot be withdrawn, transferred or exchanged.
 */
export const LEDGER_TYPES = [
  "PARTNER_CREDIT",
  "DIRECT_PURCHASE",
  "PROMOTIONAL_CREDIT",
  "LOYALTY_REWARD",
  "GAME_TIME_CONSUMPTION",
  "REFUND",
  "REVERSAL",
  "ADMIN_ADJUSTMENT",
] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

const seconds = (name: string) => bigint(name, { mode: "number" }).notNull().default(0);

export const gameTimeAccounts = pgTable(
  "game_time_accounts",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Playable now. */
    availableSeconds: seconds("available_seconds"),
    /** Held by the open game session (authorized but not yet settled). */
    reservedSeconds: seconds("reserved_seconds"),
    /** Gross credits by source; consumed = time actually played (settled sessions only). */
    purchasedSeconds: seconds("purchased_seconds"),
    partnerSeconds: seconds("partner_seconds"),
    promotionalSeconds: seconds("promotional_seconds"),
    loyaltySeconds: seconds("loyalty_seconds"),
    consumedSeconds: seconds("consumed_seconds"),
    /** Removed by refunds and reversals (positive number). */
    revokedSeconds: seconds("revoked_seconds"),
    /** Net of admin adjustments (may be negative). */
    adjustedSeconds: bigint("adjusted_seconds", { mode: "number" }).notNull().default(0),
    /**
     * Part of a second already played and not yet charged when the last session closed (0–999 ms).
     * The next session starts its clock this much earlier, so repeated short sessions never play
     * for free: at most 999 ms per account is ever left uncharged.
     */
    carryMs: integer("carry_ms").notNull().default(0),
    updatedAt: updated(),
  },
  () => [
    check("game_time_accounts_non_negative", sql`available_seconds >= 0 AND reserved_seconds >= 0`),
    check("game_time_accounts_carry_range", sql`carry_ms >= 0 AND carry_ms < 1000`),
  ],
);

/** Append-only (a trigger refuses UPDATE and DELETE, except detaching a deleted user). */
export const gameTimeLedger = pgTable(
  "game_time_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    type: text("type", { enum: LEDGER_TYPES }).notNull(),
    amountSeconds: bigint("amount_seconds", { mode: "number" }).notNull(),
    /** available_seconds right after this entry. */
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    source: text("source").notNull(),
    externalRef: text("external_ref"),
    idempotencyKey: text("idempotency_key").notNull(),
    sessionId: uuid("session_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("game_time_ledger_idempotency_key").on(t.idempotencyKey),
    index("game_time_ledger_user_idx").on(t.userId, t.createdAt),
    check("game_time_ledger_amount_not_zero", sql`amount_seconds <> 0`),
  ],
);

export const GAME_SESSION_STATUSES = ["pending", "active", "paused", "completed", "expired", "insufficient_credits", "terminated"] as const;
export type GameSessionStatus = (typeof GAME_SESSION_STATUSES)[number];

export const gameSessions = pgTable(
  "game_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productSlug: text("product_slug").notNull(),
    status: text("status", { enum: GAME_SESSION_STATUSES }).notNull().default("pending"),
    createdAt: created(),
    /** When the game reported ready: charging starts here, never during loading. */
    startedAt: timestamp("started_at", { withTimezone: true }),
    /** Time is charged from here (server clock); sub-second remainders carry forward. */
    checkpointAt: timestamp("checkpoint_at", { withTimezone: true, precision: 3 }),
    /** The game may run until this instant without another heartbeat. */
    leaseUntil: timestamp("lease_until", { withTimezone: true, precision: 3 }),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** Seconds moved from the balance into the reserve for this session and not yet settled. */
    heldSeconds: seconds("held_seconds"),
    consumedSeconds: seconds("consumed_seconds"),
    /** While paused: the part of a second already played and not yet charged (0–999 ms). */
    carryMs: integer("carry_ms").notNull().default(0),
    endReason: text("end_reason"),
    updatedAt: updated(),
  },
  (t) => [
    // One open session per user, enforced by the database (all tabs, devices and instances).
    uniqueIndex("game_sessions_one_open_per_user").on(t.userId).where(sql`status in ('pending', 'active', 'paused')`),
    index("game_sessions_user_idx").on(t.userId, t.createdAt),
    check("game_sessions_held_covers_consumed", sql`held_seconds >= consumed_seconds AND consumed_seconds >= 0`),
  ],
);

/** Every authenticated partner event, keyed by (partner, external transaction, kind): idempotency and audit. */
export const partnerCreditEvents = pgTable(
  "partner_credit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partnerId: text("partner_id").notNull(),
    externalTransactionId: text("external_transaction_id").notNull(),
    kind: text("kind", { enum: ["credit", "reversal"] }).notNull(),
    externalUserId: text("external_user_id").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    payloadSha256: text("payload_sha256").notNull(),
    /** credited | reversed | unmapped | rejected | ignored */
    result: text("result").notNull(),
    reason: text("reason"),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    seconds: bigint("seconds", { mode: "number" }),
    ledgerEntryId: uuid("ledger_entry_id"),
    receivedAt: created(),
  },
  (t) => [uniqueIndex("partner_credit_events_key").on(t.partnerId, t.externalTransactionId, t.kind)],
);

/* ------------------------------------------------------------------- audit */

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    data: jsonb("data").$type<Record<string, unknown>>(),
    at: created(),
  },
  (t) => [index("audit_at_idx").on(t.at)],
);
