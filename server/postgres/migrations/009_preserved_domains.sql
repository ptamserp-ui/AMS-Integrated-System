CREATE SCHEMA ams_accounts;
CREATE SCHEMA ams_catalog;
CREATE SCHEMA ams_cms;

CREATE TABLE ams_accounts.imported_state (
  source text PRIMARY KEY CHECK (source IN ('rbac', 'customer_portal')),
  state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object')
);

CREATE TABLE ams_catalog.imported_entries (
  key text PRIMARY KEY CHECK (key IN ('product_catalog', 'catalog_settings_v1')),
  entry jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object')
);

CREATE TABLE ams_catalog.imported_versions (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  source_revision bigint NOT NULL CHECK (source_revision BETWEEN 0 AND 9007199254740991),
  key_versions jsonb NOT NULL CHECK (jsonb_typeof(key_versions) = 'object')
);

CREATE TABLE ams_cms.imported_entries (
  key text PRIMARY KEY CHECK (key ~ '^website_[a-zA-Z0-9_-]+$'),
  entry jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object')
);

CREATE TABLE ams_cms.imported_media (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata) = 'object'),
  contents bytea NOT NULL CHECK (octet_length(contents) > 0)
);

CREATE TABLE ams_cms.imported_snapshots (
  source text PRIMARY KEY CHECK (source IN ('data', 'public', 'media_index')),
  contents bytea NOT NULL CHECK (octet_length(contents) > 0)
);

REVOKE ALL ON SCHEMA ams_accounts, ams_catalog, ams_cms FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA ams_accounts, ams_catalog, ams_cms FROM PUBLIC;
