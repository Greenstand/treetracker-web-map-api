-- The seed of the end-to-end tests (e2e/run.sh, e2e/routes.e2e.js). It has
-- the tables and the columns that the statements of the API read, with the
-- column types of production, and a few trees for each map mode. The tests
-- know these rows: a change here needs the same change there.
--
-- The 4 places (each far from the others):
--   1 (40, 10): the organization "orga" (entity 100, with the child
--     organization 101): trees 1 to 3 by its planters; tree 4 only by its
--     planting organization; tree 5 is not active; tree 6 is in no
--     organization.
--   2 (100, 30): the organization "freetown" (its own path at zoom 12 to 15).
--   3 (10, 50): the planter 9 (trees 31 to 33) and the wallet "walleta"
--     (trees 31 and 32); tree 34 is of another planter. The flavor
--     "flavora" (trees 31 and 33) and the certificate token "certa" (trees 32
--     and 33).
--   4 (140, -30): the planter 50 and the wallet "walletbig" (2001 trees each,
--     more than the 2000 of src/models/Map.js).
-- The trees of a place are 0.001 degrees apart.

-- The PostGIS image already has the extension: no notice about it.
SET client_min_messages = warning;
CREATE EXTENSION IF NOT EXISTS postgis;

-- Each table has the columns that the API reads, and some columns that no
-- answer may have (for example entity.password and planter.email).
CREATE TABLE entity (
  id integer PRIMARY KEY,
  type varchar,
  name varchar,
  email varchar,
  website varchar,
  wallet varchar,
  password varchar,
  logo_url varchar,
  map_name varchar
);

CREATE TABLE entity_relationship (
  parent_id integer,
  child_id integer,
  type text,
  role text
);

-- A copy of the function of production.
CREATE FUNCTION getentityrelationshipchildren(integer)
RETURNS TABLE (
  entity_id integer, parent_id integer, depth integer, type text, relationship_role text
)
LANGUAGE sql
AS $function$
WITH RECURSIVE children AS (
  SELECT entity.id, entity_relationship.parent_id, 1 AS depth, entity_relationship.type, entity_relationship.role
  FROM entity
  LEFT JOIN entity_relationship ON entity_relationship.child_id = entity.id
  WHERE entity.id = $1
  UNION
  SELECT next_child.id, entity_relationship.parent_id, depth + 1, entity_relationship.type, entity_relationship.role
  FROM entity next_child
  JOIN entity_relationship ON entity_relationship.child_id = next_child.id
  JOIN children c ON entity_relationship.parent_id = c.id
)
SELECT *
FROM children
$function$;

CREATE TABLE planter (
  id integer PRIMARY KEY,
  first_name varchar,
  last_name varchar,
  email varchar,
  phone text,
  image_url varchar,
  organization_id integer
);

CREATE TABLE tree_species (
  id integer PRIMARY KEY,
  name varchar(45)
);

CREATE TABLE certificates (
  id integer PRIMARY KEY,
  donor_id integer,
  token varchar
);

CREATE TABLE trees (
  id integer PRIMARY KEY,
  time_created timestamp,
  time_updated timestamp,
  planter_id integer,
  image_url varchar,
  certificate_id integer,
  estimated_geometric_location geometry (point, 4326),
  lat numeric,
  lon numeric,
  active boolean,
  planter_identifier varchar,
  note varchar,
  verified boolean,
  uuid varchar,
  approved boolean,
  status varchar,
  species_id integer,
  planting_organization_id integer,
  morphology text,
  age text,
  token_id uuid,
  name varchar
);

CREATE TABLE tree_attributes (
  id integer PRIMARY KEY,
  tree_id integer,
  key varchar,
  value varchar
);

CREATE TABLE region (
  id integer PRIMARY KEY,
  type_id integer,
  name varchar,
  geom geometry (multipolygon, 4326),
  centroid geometry (point, 4326)
);

CREATE TABLE tree_region (
  id serial PRIMARY KEY,
  tree_id integer NOT NULL,
  region_id integer NOT NULL,
  zoom_level integer NOT NULL
);

-- The definition of production: only the active trees.
CREATE MATERIALIZED VIEW active_tree_region AS
SELECT
  tree_region.id,
  tree_region.tree_id,
  region.id AS region_id,
  region.centroid,
  region.type_id,
  tree_region.zoom_level
FROM tree_region
INNER JOIN trees ON tree_region.tree_id = trees.id
INNER JOIN region ON tree_region.region_id = region.id
WHERE trees.active = true
WITH NO DATA;

CREATE TABLE clusters (
  id integer PRIMARY KEY,
  count integer,
  zoom_level integer,
  location geometry (point, 4326)
);

CREATE SCHEMA wallet;

CREATE TABLE wallet.wallet (
  id uuid PRIMARY KEY,
  name varchar,
  password varchar
);

CREATE TABLE wallet.token (
  id uuid PRIMARY KEY,
  capture_id uuid,
  wallet_id uuid
);

INSERT INTO entity (id, type, name, email, website, wallet, password, logo_url, map_name) VALUES
(100, 'o', 'Organization A', 'a@example.org', 'https://a.example.org', 'orgawallet', 'not-public', 'https://a.example.org/logo.png', 'orga'),
(101, 'o', 'Organization A child', NULL, NULL, NULL, NULL, NULL, NULL),
(300, 'o', 'Freetown', NULL, NULL, NULL, NULL, NULL, 'freetown');

INSERT INTO entity_relationship (parent_id, child_id, type, role) VALUES
(100, 101, 'manage', 'organization');

-- The planter 8 is in no organization.
INSERT INTO planter (id, first_name, last_name, email, phone, image_url, organization_id) VALUES
(1, 'Ada', 'Lovelace', 'ada@example.org', '555-0001', 'https://example.org/p1.jpg', 100),
(2, 'Cy', 'Young', 'cy@example.org', '555-0002', NULL, 101),
(8, 'Di', 'Ng', 'di@example.org', '555-0008', NULL, NULL),
(9, 'Bo', 'Kim', 'bo@example.org', '555-0009', 'https://example.org/p9.jpg', NULL),
(30, 'Ed', 'Cole', 'ed@example.org', '555-0030', NULL, 300),
(50, 'Fa', 'Ray', 'fa@example.org', '555-0050', NULL, NULL);

-- No planter has the id of the species, so a join by a wrong column finds
-- no species.
INSERT INTO tree_species (id, name) VALUES
(7, 'Mango');

INSERT INTO certificates (id, donor_id, token) VALUES
(1, NULL, 'certa'),
(2, NULL, 'certb');

INSERT INTO trees (
  id, time_created, time_updated, planter_id, planting_organization_id, lon, lat, active,
  approved, verified, status, species_id, uuid, name, certificate_id, image_url, note,
  planter_identifier
) VALUES
(1, '2015-06-01', '2015-06-02', 1, NULL, 40.000, 10.000, true, true, true, 'planted', 7,
  '00000000-0000-4000-8000-000000000001', 'tree-one', NULL, 'https://example.org/t1.jpg', 'not public', '555-0001'),
(2, '2016-06-01', '2016-06-02', 1, NULL, 40.001, 10.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000002', NULL, NULL, NULL, NULL, NULL),
(3, '2017-06-01', '2017-06-02', 2, NULL, 40.002, 10.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000003', NULL, NULL, NULL, NULL, NULL),
(4, '2018-06-01', '2018-06-02', 8, 100, 40.003, 10.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000004', NULL, NULL, NULL, NULL, NULL),
(5, '2015-06-01', '2015-06-02', 1, NULL, 40.004, 10.000, false, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000005', 'tree-five', NULL, NULL, NULL, NULL),
(6, '2019-06-01', '2019-06-02', 8, NULL, 40.005, 10.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000006', NULL, NULL, NULL, NULL, NULL),
(21, '2019-06-01', '2019-06-02', 30, NULL, 100.000, 30.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000021', NULL, NULL, NULL, NULL, NULL),
(22, '2019-06-01', '2019-06-02', 30, NULL, 100.001, 30.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000022', NULL, NULL, NULL, NULL, NULL),
(31, '2015-06-01', '2015-06-02', 9, NULL, 10.000, 50.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000031', NULL, NULL, NULL, NULL, NULL),
(32, '2020-06-01', '2020-06-02', 9, NULL, 10.001, 50.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000032', NULL, 1, NULL, NULL, NULL),
(33, '2022-06-01', '2022-06-02', 9, NULL, 10.002, 50.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000033', NULL, 1, NULL, NULL, NULL),
(34, '2021-06-01', '2021-06-02', 8, NULL, 10.003, 50.000, true, true, true, 'planted', NULL,
  '00000000-0000-4000-8000-000000000034', NULL, 2, NULL, NULL, NULL);

-- The 2001 trees of the planter 50: 45 columns, from (140, -30) to the east
-- and to the south.
INSERT INTO trees (
  id, time_created, time_updated, planter_id, lon, lat, active, approved, verified, status, uuid
)
SELECT
  1000 + g AS id,
  '2019-06-01'::timestamp AS time_created,
  '2019-06-02'::timestamp AS time_updated,
  50 AS planter_id,
  140 + ((g - 1) % 45) * 0.001 AS lon,
  -30 - ((g - 1) / 45) * 0.001 AS lat,
  true AS active,
  true AS approved,
  true AS verified,
  'planted' AS status,
  '00000000-0000-4000-9000-' || lpad(g::text, 12, '0') AS uuid
FROM generate_series(1, 2001) AS g;

UPDATE trees SET estimated_geometric_location = st_setsrid(st_makepoint(lon, lat), 4326);

-- The key must be "app_flavor": tree 32 has the value with another key.
INSERT INTO tree_attributes (id, tree_id, key, value) VALUES
(1, 31, 'app_flavor', 'flavora'),
(2, 32, 'app_version', 'flavora'),
(3, 33, 'app_flavor', 'flavora'),
(4, 34, 'app_flavor', 'flavorb');

INSERT INTO wallet.wallet (id, name, password) VALUES
('10000000-0000-4000-8000-000000000001', 'walleta', 'not-public'),
('10000000-0000-4000-8000-000000000002', 'walletbig', 'not-public');

INSERT INTO wallet.token (id, capture_id, wallet_id) VALUES
('20000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000031', '10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000032', '00000000-0000-4000-8000-000000000032', '10000000-0000-4000-8000-000000000001');

INSERT INTO wallet.token (id, capture_id, wallet_id)
SELECT
  gen_random_uuid() AS id,
  trees.uuid::uuid AS capture_id,
  '10000000-0000-4000-8000-000000000002'::uuid AS wallet_id
FROM trees WHERE trees.planter_id = 50;

UPDATE trees SET token_id = '20000000-0000-4000-8000-000000000031' WHERE id = 31;

-- One region for each place and zoom level. The region id is 100 * zoom
-- level + the number of the place. Its centroid is the center of the place,
-- 0.0001 degrees * zoom level to the north, so that a region of a wrong zoom
-- level has another centroid.
CREATE TEMP TABLE place (n integer, x float8, y float8);
INSERT INTO place (n, x, y) VALUES
(1, 40.0025, 10),
(2, 100.0005, 30),
(3, 10.0015, 50),
(4, 140.022, -30.022);

INSERT INTO region (id, type_id, name, geom, centroid)
SELECT
  100 * z + place.n AS id,
  1 AS type_id,
  'place ' || place.n AS name,
  st_multi(st_makeenvelope(place.x - 1, place.y - 1, place.x + 1, place.y + 1, 4326)) AS geom,
  st_setsrid(st_makepoint(place.x, place.y + z * 0.0001), 4326) AS centroid
FROM place CROSS JOIN generate_series(1, 17) AS z;

-- Each tree (also the tree that is not active) is in the region of its place
-- at each zoom level. The view active_tree_region keeps the active ones.
INSERT INTO tree_region (tree_id, region_id, zoom_level)
SELECT
  trees.id AS tree_id,
  region.id AS region_id,
  z AS zoom_level
FROM trees
CROSS JOIN generate_series(1, 17) AS z
INNER JOIN region
  ON
    region.id / 100 = z
    AND st_contains(region.geom, trees.estimated_geometric_location);

REFRESH MATERIALIZED VIEW active_tree_region;

-- The clusters of the map with no filter at zoom 12 to 15 (zoom level 14 in
-- production), and one cluster of another zoom level that no answer of
-- /trees may have.
INSERT INTO clusters (id, count, zoom_level, location)
SELECT
  900 + place.n AS id,
  (
    SELECT count(*) FROM trees
    WHERE
      trees.active
      AND st_dwithin(trees.estimated_geometric_location, st_setsrid(st_makepoint(place.x, place.y), 4326), 1)
  ) AS count,
  14 AS zoom_level,
  st_setsrid(st_makepoint(place.x, place.y), 4326) AS location
FROM place;

INSERT INTO clusters (id, count, zoom_level, location) VALUES
(911, 99, 13, st_setsrid(st_makepoint(40.0025, 10.5), 4326));

CREATE INDEX ON trees USING gist (estimated_geometric_location);
CREATE INDEX ON trees (planter_id);
CREATE INDEX ON active_tree_region (zoom_level);
CREATE INDEX ON region USING gist (geom);

ANALYZE;
