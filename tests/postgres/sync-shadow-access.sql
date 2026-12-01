CREATE ROLE ams_sync_shadow_access_probe NOLOGIN;

SET LOCAL ROLE ams_sync_shadow_access_probe;
DO $test$
DECLARE
  rejected boolean := false;
BEGIN
  BEGIN
    PERFORM ams_sync_shadow.read_state();
  EXCEPTION WHEN insufficient_privilege THEN
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Unprivileged read was accepted'; END IF;
END;
$test$;
RESET ROLE;

GRANT USAGE ON SCHEMA ams_sync_shadow TO ams_sync_shadow_access_probe;
GRANT SELECT ON ams_sync_shadow.state, ams_sync_shadow.entries TO ams_sync_shadow_access_probe;

SET LOCAL ROLE ams_sync_shadow_access_probe;
DO $test$
DECLARE
  before_state jsonb;
  rejected boolean := false;
BEGIN
  before_state := ams_sync_shadow.read_state();
  IF before_state -> 'revision' IS DISTINCT FROM '8'::jsonb THEN
    RAISE EXCEPTION 'Read-only role did not read expected state';
  END IF;
  BEGIN
    PERFORM ams_sync_shadow.apply_batch_with_result(
      '{"new":[1]}'::jsonb, '[]'::jsonb, '{"new":1}'::jsonb, 'test'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    rejected := true;
  END;
  IF NOT rejected OR ams_sync_shadow.read_state() IS DISTINCT FROM before_state THEN
    RAISE EXCEPTION 'Read-only write was accepted or changed state';
  END IF;
END;
$test$;
RESET ROLE;
