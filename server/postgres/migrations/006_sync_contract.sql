CREATE FUNCTION ams_sync_shadow.read_state()
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  result jsonb;
  invalid_counters boolean;
BEGIN
  SELECT
    jsonb_build_object(
      'revision', state.revision,
      'entries', COALESCE((
        SELECT jsonb_object_agg(entry.key, jsonb_build_object(
          'value', entry.value,
          'version', entry.version,
          'updatedAt', to_char(entry.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'updatedBy', entry.updated_by
        ))
        FROM ams_sync_shadow.entries AS entry WHERE NOT entry.deleted
      ), '{}'::jsonb),
      'keyVersions', COALESCE((
        SELECT jsonb_object_agg(entry.key, entry.version)
        FROM ams_sync_shadow.entries AS entry
      ), '{}'::jsonb)
    ),
    state.revision > 9007199254740991 OR EXISTS (
      SELECT 1 FROM ams_sync_shadow.entries WHERE version > 9007199254740991
    )
  INTO result, invalid_counters
  FROM ams_sync_shadow.state AS state WHERE state.singleton;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sync state is missing';
  END IF;
  IF invalid_counters THEN
    RAISE EXCEPTION 'Sync version or revision exceeds safe integer range';
  END IF;
  RETURN result;
END;
$$;

CREATE FUNCTION ams_sync_shadow.apply_batch_with_result(
  updates jsonb, deletes jsonb, expected_versions jsonb, actor text
) RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  ignored_revision bigint;
  batch_result jsonb;
  deleted_keys jsonb;
  updated_entries jsonb;
  deleted_versions jsonb;
BEGIN
  SELECT revision INTO ignored_revision FROM ams_sync_shadow.state WHERE singleton FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sync state is missing';
  END IF;
  IF jsonb_typeof(deletes) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid sync batch';
  END IF;

  SELECT COALESCE(jsonb_agg(item.key ORDER BY item.position), '[]'::jsonb)
  INTO deleted_keys
  FROM jsonb_array_elements_text(deletes) WITH ORDINALITY AS item(key, position)
  JOIN ams_sync_shadow.entries AS entry ON entry.key = item.key AND NOT entry.deleted;

  batch_result := ams_sync_shadow.apply_batch(updates, deletes, expected_versions, actor);

  SELECT COALESCE(jsonb_object_agg(entry.key, jsonb_build_object(
    'value', entry.value,
    'version', entry.version,
    'updatedAt', to_char(entry.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'updatedBy', entry.updated_by
  )), '{}'::jsonb)
  INTO updated_entries
  FROM ams_sync_shadow.entries AS entry
  WHERE updates ? entry.key;

  SELECT COALESCE(jsonb_object_agg(entry.key, entry.version), '{}'::jsonb)
  INTO deleted_versions
  FROM ams_sync_shadow.entries AS entry
  WHERE deleted_keys ? entry.key;

  RETURN jsonb_build_object(
    'revision', batch_result -> 'revision',
    'updated', updated_entries,
    'deleted', deleted_keys,
    'deletedVersions', deleted_versions
  );
END;
$$;
