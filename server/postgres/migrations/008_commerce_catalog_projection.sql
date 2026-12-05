CREATE SCHEMA ams_commerce_catalog;

CREATE TABLE ams_commerce_catalog.projection_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  source_version bigint NOT NULL CHECK (source_version >= 0),
  source_snapshot jsonb NOT NULL,
  projected_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ams_commerce_catalog.products (
  id text PRIMARY KEY CHECK (length(btrim(id)) > 0),
  position bigint NOT NULL CHECK (position > 0),
  name text NOT NULL,
  category text NOT NULL,
  source_record jsonb NOT NULL CHECK (jsonb_typeof(source_record) = 'object')
);

CREATE INDEX commerce_catalog_products_category ON ams_commerce_catalog.products (category);

CREATE TABLE ams_commerce_catalog.variants (
  product_id text NOT NULL REFERENCES ams_commerce_catalog.products(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (length(btrim(id)) > 0),
  sku text NOT NULL,
  source_record jsonb NOT NULL CHECK (jsonb_typeof(source_record) = 'object'),
  PRIMARY KEY (product_id, id)
);

CREATE INDEX commerce_catalog_variants_sku ON ams_commerce_catalog.variants (sku);

CREATE FUNCTION ams_commerce_catalog.project_snapshot(snapshot jsonb, source_version bigint)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  previous_version bigint;
  previous_snapshot jsonb;
  products jsonb;
  projected_count integer;
BEGIN
  IF source_version IS NULL OR source_version < 0
    OR jsonb_typeof(snapshot) IS DISTINCT FROM 'object'
    OR jsonb_typeof(snapshot -> 'isPublished') IS DISTINCT FROM 'boolean'
    OR jsonb_typeof(snapshot -> 'produk') IS DISTINCT FROM 'object'
    OR jsonb_typeof(snapshot -> 'produk' -> 'isActive') IS DISTINCT FROM 'boolean'
    OR jsonb_typeof(snapshot -> 'produk' -> 'item') IS DISTINCT FROM 'array'
  THEN
    RAISE EXCEPTION 'Invalid published catalog snapshot';
  END IF;

  products := CASE WHEN snapshot -> 'isPublished' = 'true'::jsonb
    AND snapshot -> 'produk' -> 'isActive' = 'true'::jsonb
    THEN snapshot -> 'produk' -> 'item' ELSE '[]'::jsonb END;
  IF jsonb_array_length(products) > 10000 THEN
    RAISE EXCEPTION 'Catalog snapshot exceeds 10000 products';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(products) AS item(record)
    WHERE jsonb_typeof(record) IS DISTINCT FROM 'object'
      OR jsonb_typeof(record -> 'isActive') IS DISTINCT FROM 'boolean'
      OR jsonb_typeof(record -> 'id') IS DISTINCT FROM 'string'
      OR length(btrim(record ->> 'id')) = 0
      OR jsonb_typeof(record -> 'nama') IS DISTINCT FROM 'string'
      OR jsonb_typeof(record -> 'kategori') IS DISTINCT FROM 'string'
      OR (record ? 'varianSku' AND record -> 'varianSku' <> 'null'::jsonb
        AND jsonb_typeof(record -> 'varianSku') IS DISTINCT FROM 'array')
  ) OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(products) AS item(record)
    GROUP BY record ->> 'id' HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Invalid or duplicate catalog product';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(products) AS item(record)
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(record -> 'varianSku') = 'array'
        THEN record -> 'varianSku' ELSE '[]'::jsonb END
    ) AS variant(value)
    WHERE jsonb_typeof(value) IS DISTINCT FROM 'object'
      OR jsonb_typeof(value -> 'id') IS DISTINCT FROM 'string'
      OR length(btrim(value ->> 'id')) = 0
      OR (value ? 'kodeSKU' AND value -> 'kodeSKU' <> 'null'::jsonb
        AND jsonb_typeof(value -> 'kodeSKU') IS DISTINCT FROM 'string')
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(products) AS item(record)
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(record -> 'varianSku') = 'array'
        THEN record -> 'varianSku' ELSE '[]'::jsonb END
    ) AS variant(value)
    GROUP BY record ->> 'id', value ->> 'id' HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Invalid or duplicate catalog variant';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('ams_commerce_catalog.projection', 0));
  SELECT s.source_version, s.source_snapshot INTO previous_version, previous_snapshot
    FROM ams_commerce_catalog.projection_state AS s WHERE singleton FOR UPDATE;
  IF previous_version IS NOT NULL AND source_version < previous_version THEN
    RAISE EXCEPTION 'Catalog snapshot version is older than the projection';
  END IF;
  IF previous_version = source_version THEN
    IF previous_snapshot IS DISTINCT FROM snapshot THEN
      RAISE EXCEPTION 'Catalog snapshot differs at the same version';
    END IF;
    SELECT count(*) INTO projected_count FROM ams_commerce_catalog.products;
    RETURN projected_count;
  END IF;

  DELETE FROM ams_commerce_catalog.products;
  INSERT INTO ams_commerce_catalog.products (id, position, name, category, source_record)
    SELECT record ->> 'id', position, record ->> 'nama', record ->> 'kategori', record
    FROM jsonb_array_elements(products) WITH ORDINALITY AS item(record, position)
    WHERE record -> 'isActive' = 'true'::jsonb;
  GET DIAGNOSTICS projected_count = ROW_COUNT;
  INSERT INTO ams_commerce_catalog.variants (product_id, id, sku, source_record)
    SELECT product.id, variant.value ->> 'id', COALESCE(variant.value ->> 'kodeSKU', ''), variant.value
    FROM ams_commerce_catalog.products AS product
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(product.source_record -> 'varianSku') = 'array'
        THEN product.source_record -> 'varianSku' ELSE '[]'::jsonb END
    ) AS variant(value);
  INSERT INTO ams_commerce_catalog.projection_state (singleton, source_version, source_snapshot, projected_at)
    VALUES (true, source_version, snapshot, now())
    ON CONFLICT (singleton) DO UPDATE SET
      source_version = EXCLUDED.source_version,
      source_snapshot = EXCLUDED.source_snapshot,
      projected_at = EXCLUDED.projected_at;
  RETURN projected_count;
END;
$$;
