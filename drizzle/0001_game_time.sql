CREATE TABLE "game_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"product_slug" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"checkpoint_at" timestamp (3) with time zone,
	"lease_until" timestamp (3) with time zone,
	"last_heartbeat_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"held_seconds" bigint DEFAULT 0 NOT NULL,
	"consumed_seconds" bigint DEFAULT 0 NOT NULL,
	"end_reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_sessions_held_covers_consumed" CHECK (held_seconds >= consumed_seconds AND consumed_seconds >= 0)
);
--> statement-breakpoint
CREATE TABLE "game_time_accounts" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"available_seconds" bigint DEFAULT 0 NOT NULL,
	"reserved_seconds" bigint DEFAULT 0 NOT NULL,
	"purchased_seconds" bigint DEFAULT 0 NOT NULL,
	"partner_seconds" bigint DEFAULT 0 NOT NULL,
	"promotional_seconds" bigint DEFAULT 0 NOT NULL,
	"loyalty_seconds" bigint DEFAULT 0 NOT NULL,
	"consumed_seconds" bigint DEFAULT 0 NOT NULL,
	"revoked_seconds" bigint DEFAULT 0 NOT NULL,
	"adjusted_seconds" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_time_accounts_non_negative" CHECK (available_seconds >= 0 AND reserved_seconds >= 0)
);
--> statement-breakpoint
CREATE TABLE "game_time_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"type" text NOT NULL,
	"amount_seconds" bigint NOT NULL,
	"balance_after" bigint NOT NULL,
	"source" text NOT NULL,
	"external_ref" text,
	"idempotency_key" text NOT NULL,
	"session_id" uuid,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_time_ledger_amount_not_zero" CHECK (amount_seconds <> 0)
);
--> statement-breakpoint
CREATE TABLE "partner_credit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"partner_id" text NOT NULL,
	"external_transaction_id" text NOT NULL,
	"kind" text NOT NULL,
	"external_user_id" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"payload_sha256" text NOT NULL,
	"result" text NOT NULL,
	"reason" text,
	"user_id" uuid,
	"seconds" bigint,
	"ledger_entry_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_time_accounts" ADD CONSTRAINT "game_time_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_time_ledger" ADD CONSTRAINT "game_time_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_credit_events" ADD CONSTRAINT "partner_credit_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "game_sessions_one_open_per_user" ON "game_sessions" USING btree ("user_id") WHERE status in ('pending', 'active', 'paused');--> statement-breakpoint
CREATE INDEX "game_sessions_user_idx" ON "game_sessions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "game_time_ledger_idempotency_key" ON "game_time_ledger" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "game_time_ledger_user_idx" ON "game_time_ledger" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "partner_credit_events_key" ON "partner_credit_events" USING btree ("partner_id","external_transaction_id","kind");--> statement-breakpoint
-- The ledger is append-only. Corrections are new, compensating entries. The only change allowed is
-- the one ON DELETE SET NULL makes when a user deletes their account (the entry stays, unlinked).
CREATE FUNCTION "game_time_ledger_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP = 'UPDATE' AND NEW.user_id IS NULL AND OLD.user_id IS NOT NULL
		AND (to_jsonb(NEW) - 'user_id') = (to_jsonb(OLD) - 'user_id') THEN
		RETURN NEW;
	END IF;
	RAISE EXCEPTION 'game_time_ledger is append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "game_time_ledger_append_only" BEFORE UPDATE OR DELETE ON "game_time_ledger"
	FOR EACH ROW EXECUTE FUNCTION "game_time_ledger_append_only"();
