ALTER FUNCTION ams_sync_shadow.import_snapshot(jsonb, text) RENAME TO import_snapshot_unchecked;

CREATE FUNCTION ams_sync_shadow.import_snapshot(snapshot jsonb, actor text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  result jsonb;
  versions jsonb;
  expected_count bigint;
BEGIN
  IF jsonb_typeof(snapshot) IS DISTINCT FROM 'object'
    OR EXISTS (
      SELECT 1 FROM jsonb_object_keys(snapshot) AS extra(key)
      WHERE key NOT IN ('version', 'revision', 'entries', 'keyVersions')
    )
    OR (snapshot ? 'version' AND (
      jsonb_typeof(snapshot -> 'version') IS DISTINCT FROM 'number'
      OR (snapshot ->> 'version') !~ '^(0|[1-9][0-9]{0,15})$'
      OR (snapshot ->> 'version')::numeric > 9007199254740991
    )) THEN
    RAISE EXCEPTION 'Invalid or unsupported snapshot metadata';
  END IF;

  result := ams_sync_shadow.import_snapshot_unchecked(snapshot, actor);
  versions := COALESCE(snapshot -> 'keyVersions', '{}'::jsonb);
  SELECT count(*) INTO expected_count FROM (
    SELECT key FROM jsonb_object_keys(snapshot -> 'entries') AS entry(key)
    UNION
    SELECT key FROM jsonb_object_keys(versions) AS version(key)
  ) AS source_keys;

  IF (SELECT count(*) FROM ams_sync_shadow.entries) <> expected_count
    OR EXISTS (
      SELECT 1
      FROM jsonb_each(snapshot -> 'entries') AS source(key, entry)
      LEFT JOIN ams_sync_shadow.entries AS target ON target.key = source.key
      WHERE target.key IS NULL OR target.deleted
        OR target.value IS DISTINCT FROM source.entry -> 'value'
        OR target.version <> (source.entry ->> 'version')::bigint
        OR target.updated_at IS DISTINCT FROM (source.entry ->> 'updatedAt')::timestamptz
        OR target.updated_by IS DISTINCT FROM source.entry ->> 'updatedBy'
    )
    OR EXISTS (
      SELECT 1
      FROM jsonb_each(versions) AS source(key, version)
      LEFT JOIN ams_sync_shadow.entries AS target ON target.key = source.key
      WHERE target.key IS NULL
        OR target.version <> source.version::text::bigint
        OR (NOT (snapshot -> 'entries' ? source.key) AND NOT target.deleted)
    ) THEN
    RAISE EXCEPTION 'Snapshot reconciliation failed';
  END IF;

  RETURN result;
END;
$$;
