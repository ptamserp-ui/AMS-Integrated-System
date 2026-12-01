DO $test$
DECLARE
  snapshot jsonb := '{
    "version": 1,
    "revision": 7,
    "entries": {
      "sample": {"value": [{"id": "synthetic"}], "version": 2, "updatedAt": "2026-01-01T00:00:00.000Z", "updatedBy": "test"}
    },
    "keyVersions": {"sample": 2, "removed": 4}
  }'::jsonb;
  outcome jsonb;
  before_state jsonb;
  rejected boolean := false;
BEGIN
  outcome := ams_sync_shadow.import_snapshot(snapshot, 'test');
  IF outcome ->> 'replayed' IS DISTINCT FROM 'false' OR outcome -> 'revision' IS DISTINCT FROM '7'::jsonb THEN
    RAISE EXCEPTION 'Initial snapshot import failed';
  END IF;
  outcome := ams_sync_shadow.import_snapshot(snapshot, 'test');
  IF outcome ->> 'replayed' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Snapshot replay failed';
  END IF;

  BEGIN
    UPDATE ams_sync_shadow.entries SET value = '[{"id":"changed"}]'::jsonb WHERE key = 'sample';
    PERFORM ams_sync_shadow.import_snapshot(snapshot, 'test');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Snapshot reconciliation failed' THEN RAISE; END IF;
    rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'Changed snapshot was accepted'; END IF;

  outcome := ams_sync_shadow.apply_batch_with_result(
    '{"new":null}'::jsonb, '["sample","removed"]'::jsonb,
    '{"new":0,"sample":2,"removed":4}'::jsonb, 'test'
  );
  IF outcome -> 'revision' IS DISTINCT FROM '8'::jsonb
    OR outcome -> 'updated' -> 'new' -> 'value' IS DISTINCT FROM 'null'::jsonb
    OR outcome -> 'deleted' IS DISTINCT FROM '["sample"]'::jsonb
    OR outcome -> 'deletedVersions' IS DISTINCT FROM '{"sample":3}'::jsonb THEN
    RAISE EXCEPTION 'Batch result mismatch';
  END IF;
  before_state := ams_sync_shadow.read_state();
  IF before_state -> 'keyVersions' IS DISTINCT FROM '{"sample":3,"removed":4,"new":1}'::jsonb
    OR before_state -> 'entries' ? 'sample'
    OR before_state -> 'entries' -> 'new' -> 'value' IS DISTINCT FROM 'null'::jsonb THEN
    RAISE EXCEPTION 'State reconciliation failed';
  END IF;

  rejected := false;
  BEGIN
    PERFORM ams_sync_shadow.apply_batch_with_result(
      '{"new":[1]}'::jsonb, '[]'::jsonb, '{"new":0}'::jsonb, 'test'
    );
  EXCEPTION WHEN serialization_failure THEN
    rejected := true;
  END;
  IF NOT rejected OR ams_sync_shadow.read_state() <> before_state THEN
    RAISE EXCEPTION 'Stale update changed state or was accepted';
  END IF;
END;
$test$;
