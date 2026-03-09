-- Enforce strict tenant isolation using PostgreSQL Row-Level Security.
--
-- The application sets a session-local variable before every query:
--   SELECT set_config('app.current_tenant_id', '<uuid>', true);
-- (true = LOCAL scope, resets at transaction end)

-- ────────────────────────────────────────────────────────────────
-- Helper: safely read the current tenant context as UUID
-- ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('app.current_tenant_id', true), '')::uuid;
  $$;


ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "campaigns" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "campaigns"
  USING ("tenantId" = current_tenant_id());


ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "events" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "events"
  USING ("tenantId" = current_tenant_id());

ALTER TABLE "event_aggregates_daily" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "event_aggregates_daily" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "event_aggregates_daily"
  USING ("tenantId" = current_tenant_id());
