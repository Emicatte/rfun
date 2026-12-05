-- Runtime database role for the portal (docs/GAME_TIME_CONFIG.md, "Database roles").
--
-- Run ONCE per database, AFTER `npm run db:migrate -- --apply` has created the tables, connected as
-- the role that owns them (on Neon: neondb_owner, in the SQL Editor of the right branch/database).
-- Replace the password placeholder with a value generated on your own computer, for example
-- `openssl rand -hex 24` (hex needs no URL escaping). Never paste it into chats or commits.
--
-- The portal then connects as rfun_app through the pooled URL (DATABASE_URL); migrations keep using
-- the owner role through the direct URL (MIGRATION_DATABASE_URL). rfun_app can read and write rows
-- but cannot create, alter or drop anything, and cannot edit or delete ledger entries.

CREATE ROLE rfun_app WITH LOGIN PASSWORD 'REPLACE_WITH_GENERATED_PASSWORD';

GRANT USAGE ON SCHEMA public TO rfun_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO rfun_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rfun_app;
-- Tables added by later migrations (run by the owner) get the same rights automatically.
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO rfun_app;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO rfun_app;

-- The ledger is append-only: the runtime role may only add entries. (Detaching the entries of a
-- deleted user is done by the foreign key, which runs with the owner's rights.)
REVOKE UPDATE, DELETE ON game_time_ledger FROM rfun_app;

-- Timeouts as role settings: transaction poolers refuse them as connection startup parameters.
ALTER ROLE rfun_app SET statement_timeout = '15s';
ALTER ROLE rfun_app SET idle_in_transaction_session_timeout = '15s';
