CREATE SCHEMA ams_runtime;

CREATE TABLE ams_runtime.sync_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision bigint NOT NULL CHECK (revision BETWEEN 0 AND 9007199254740991),
  snapshot jsonb NOT NULL CHECK (
    jsonb_typeof(snapshot) = 'object'
    AND snapshot ?& ARRAY['version', 'revision', 'entries', 'keyVersions']
    AND snapshot -> 'revision' = to_jsonb(revision)
    AND jsonb_typeof(snapshot -> 'entries') = 'object'
    AND jsonb_typeof(snapshot -> 'keyVersions') = 'object'
  )
);

CREATE TABLE ams_runtime.sync_journal (
  revision bigint PRIMARY KEY CHECK (revision BETWEEN 0 AND 9007199254740991),
  snapshot jsonb NOT NULL,
  operation text NOT NULL CHECK (operation IN ('import', 'set', 'batch', 'delete', 'reset', 'hydrate')),
  actor text NOT NULL CHECK (actor ~ '[^[:space:]]'),
  committed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

REVOKE ALL ON SCHEMA ams_runtime FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA ams_runtime FROM PUBLIC;
