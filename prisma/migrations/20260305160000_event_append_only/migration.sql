-- Make the events table append-only at the database level.
-- Any DELETE or UPDATE on event rows will raise an exception,
-- keeping event_aggregates_daily counts consistent at all times.

CREATE OR REPLACE FUNCTION event_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION
    'events table is append-only. DELETE and UPDATE are not permitted. (operation: %)',
    TG_OP;
END;
$$;

CREATE TRIGGER trg_event_append_only
BEFORE DELETE OR UPDATE ON "events"
FOR EACH ROW EXECUTE FUNCTION event_append_only();
