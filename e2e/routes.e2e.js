/*
 * The end-to-end tests of the routes: each test requests a route of the app
 * and checks the answer that the seed e2e/seed.sql gives. The statements run
 * against a real PostGIS (e2e/run.sh starts it and sets DATABASE_URL).
 *
 * Run: bash e2e/run.sh <image> (see CONTRIBUTING.md). `npm run test:ci` does
 * not run this file.
 */
const util = require("util");

// The app writes many log lines for each request. Keep them, and show the
// warning and error lines of a request only when its answer is not the
// expected one. This must come before the app is loaded: loglevel binds the
// console methods when it loads.
/** @type {string[]} */
const logLines = [];
/**
 * A console method that keeps each line in logLines.
 * @param {string} name
 * @returns {(...args: unknown[]) => void}
 */
const keep = (name) => (...args) => {
  logLines.push(`${name}: ${util.format(...args)}`);
};
console.log = keep("log");
console.info = keep("info");
console.debug = keep("debug");
console.warn = keep("warn");
console.error = keep("error");

// The app makes a new database pool for each request, and a pool closes its
// idle connections only after 10 seconds, after the end of the tests. Keep
// each pool, and end them all after the tests, so that Jest can exit.
/** @type {{ end: () => Promise<void> }[]} */
const mockPools = [];
jest.mock("pg", () => {
  const pg = jest.requireActual("pg");
  // "new Pool(...)" in the app returns the real pool that this function makes.
  /** @param {...unknown} args */
  function Pool(...args) {
    const pool = new pg.Pool(...args);
    mockPools.push(pool);
    return pool;
  }
  // Not a copy of pg: a copy would read its getter "native", which loads the
  // native module.
  return Object.create(pg, { Pool: { value: Pool } });
});

afterAll(() => Promise.all(mockPools.map((pool) => pool.end())));

const request = require("supertest");
const app = require("../src/app");

// The bounds of the client: east, north, west, south.
const BOUNDS_PLACE_1 = "40.01,10.01,39.99,9.99";
const BOUNDS_PLACE_2 = "100.01,30.01,99.99,29.99";
const BOUNDS_PLACE_3 = "10.01,50.01,9.99,49.99";

/**
 * Requests url and checks the status. On another status, the error message
 * has the warning and error lines that the app wrote for the request.
 * @param {string} url
 * @param {number} [status]
 */
async function get(url, status = 200) {
  const first = logLines.length;
  const res = await request(app).get(url);
  if (res.status !== status) {
    const errors = logLines.slice(first).filter((line) => /^(warn|error):/.test(line));
    throw new Error(`${url}: HTTP ${res.status}, expected ${status}\n${errors.join("\n").slice(0, 4000)}`);
  }
  return res;
}

/** @param {string} geojson a GeoJSON point */
function coordinates(geojson) {
  const point = JSON.parse(geojson);
  expect(point.type).toBe("Point");
  return point.coordinates;
}

/**
 * A row of the answer of /trees, and a row of its zoom targets.
 * @typedef {{ type: string, centroid: string, count: string | number, id?: number }} ClusterRow
 * @typedef {{ type: string, id: number, lat: string, lon: string }} PointRow
 * @typedef {{ region_id: number, most_populated_subregion_id: number, zoom_level: number, total: string, centroid: string }} ZoomTargetRow
 */

/**
 * The clusters of an answer of /trees, sorted by longitude: the longitude,
 * the latitude and the number of trees (and the region id, if the row has
 * one).
 * @param {ClusterRow[]} rows
 */
function clusters(rows) {
  return rows
    .map((row) => {
      expect(row.type).toBe("cluster");
      const [lon, lat] = coordinates(row.centroid);
      /** @type {{ lon: number, lat: number, count: number, id?: number }} */
      const cluster = { lon: Number(lon.toFixed(6)), lat: Number(lat.toFixed(6)), count: Number(row.count) };
      if (row.id !== undefined) {
        cluster.id = row.id;
      }
      return cluster;
    })
    .sort((a, b) => a.lon - b.lon);
}

/**
 * The ids of the trees of an answer of /trees, sorted.
 * @param {PointRow[]} rows
 */
function treeIds(rows) {
  rows.forEach((row) => {
    expect(row.type).toBe("point");
  });
  return rows.map((row) => row.id).sort((a, b) => a - b);
}

/**
 * The zoom targets of an answer of /trees, sorted by region id.
 * @param {ZoomTargetRow[]} rows
 */
function zoomTargets(rows) {
  return rows
    .map((row) => {
      const [lon, lat] = coordinates(row.centroid);
      return {
        region: row.region_id,
        subregion: row.most_populated_subregion_id,
        zoom: row.zoom_level,
        total: Number(row.total),
        lon: Number(lon.toFixed(6)),
        lat: Number(lat.toFixed(6)),
      };
    })
    .sort((a, b) => a.region - b.region);
}

// The centroid of a region is the center of its place, 0.0001 degrees * zoom
// level to the north (e2e/seed.sql).

describe("/trees: the map with no filter", () => {
  it("zoom 2: the regions and the zoom targets", async () => {
    const res = await get("/trees?clusterRadius=8&zoom_level=2");
    expect(clusters(res.body.data)).toEqual([
      { id: 203, lon: 10.0015, lat: 50.0002, count: 4 },
      { id: 201, lon: 40.0025, lat: 10.0002, count: 5 },
      { id: 202, lon: 100.0005, lat: 30.0002, count: 2 },
      { id: 204, lon: 140.022, lat: -30.0218, count: 2001 },
    ]);
    expect(zoomTargets(res.body.zoomTargets)).toEqual([
      { region: 201, subregion: 401, zoom: 4, total: 5, lon: 40.0025, lat: 10.0004 },
      { region: 202, subregion: 402, zoom: 4, total: 2, lon: 100.0005, lat: 30.0004 },
      { region: 203, subregion: 403, zoom: 4, total: 4, lon: 10.0015, lat: 50.0004 },
      { region: 204, subregion: 404, zoom: 4, total: 2001, lon: 140.022, lat: -30.0216 },
    ]);
  });

  it("zoom 5 with bounds: only the regions and the zoom targets in the bounds", async () => {
    const res = await get("/trees?clusterRadius=8&zoom_level=5&bounds=41,11,39,9");
    expect(clusters(res.body.data)).toEqual([{ id: 501, lon: 40.0025, lat: 10.0005, count: 5 }]);
    expect(zoomTargets(res.body.zoomTargets)).toEqual([
      { region: 501, subregion: 701, zoom: 7, total: 5, lon: 40.0025, lat: 10.0007 },
    ]);
  });

  it("zoom 12: the clusters of zoom level 14", async () => {
    const res = await get("/trees?clusterRadius=0.02&zoom_level=12");
    expect(clusters(res.body.data)).toEqual([
      { lon: 10.0015, lat: 50, count: 4 },
      { lon: 40.0025, lat: 10, count: 5 },
      { lon: 100.0005, lat: 30, count: 2 },
      { lon: 140.022, lat: -30.022, count: 2001 },
    ]);
    expect(res.body.zoomTargets).toBeUndefined();
  });

  it("zoom 13 with bounds: only the clusters in the bounds", async () => {
    const res = await get("/trees?clusterRadius=0.02&zoom_level=13&bounds=41,11,39,9");
    expect(clusters(res.body.data)).toEqual([{ lon: 40.0025, lat: 10, count: 5 }]);
  });

  it("zoom 16: the active trees in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.003&zoom_level=16&bounds=${BOUNDS_PLACE_1}`);
    expect(treeIds(res.body.data)).toEqual([1, 2, 3, 4, 6]);
    expect(res.body.data.find((/** @type {PointRow} */ row) => row.id === 2)).toEqual({ type: "point", id: 2, lat: "10.000", lon: "40.001" });
  });
});

describe("/trees: an organization map", () => {
  it("zoom 2: the trees of its planters and of its planting organization", async () => {
    const res = await get("/trees?clusterRadius=8&zoom_level=2&map_name=orga");
    expect(clusters(res.body.data)).toEqual([{ id: 201, lon: 40.0025, lat: 10.0002, count: 4 }]);
    // The zoom targets count only the trees of its planters.
    expect(zoomTargets(res.body.zoomTargets)).toEqual([
      { region: 201, subregion: 401, zoom: 4, total: 3, lon: 40.0025, lat: 10.0004 },
    ]);
  });

  it("zoom 12: the clusters of the trees of its planters", async () => {
    const res = await get("/trees?clusterRadius=0.002&zoom_level=12&map_name=orga");
    expect(clusters(res.body.data)).toEqual([{ lon: 40.001, lat: 10, count: 3 }]);
  });

  it("zoom 16: the trees of its planters in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.003&zoom_level=16&bounds=${BOUNDS_PLACE_1}&map_name=orga`);
    expect(treeIds(res.body.data)).toEqual([1, 2, 3]);
  });
});

describe("/trees: the freetown map", () => {
  it("zoom 2: its regions and zoom targets", async () => {
    const res = await get("/trees?clusterRadius=8&zoom_level=2&map_name=freetown");
    expect(clusters(res.body.data)).toEqual([{ id: 202, lon: 100.0005, lat: 30.0002, count: 2 }]);
    expect(zoomTargets(res.body.zoomTargets)).toEqual([
      { region: 202, subregion: 402, zoom: 4, total: 2, lon: 100.0005, lat: 30.0004 },
    ]);
  });

  it("zoom 12: its regions, not clusters of the trees", async () => {
    const res = await get("/trees?clusterRadius=0.02&zoom_level=12&bounds=101,31,99,29&map_name=freetown");
    expect(clusters(res.body.data)).toEqual([{ id: 1202, lon: 100.0005, lat: 30.0012, count: 2 }]);
    expect(res.body.zoomTargets).toBeUndefined();
  });

  it("zoom 16: its trees in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.003&zoom_level=16&bounds=${BOUNDS_PLACE_2}&map_name=freetown`);
    expect(treeIds(res.body.data)).toEqual([21, 22]);
  });
});

describe("/trees: a planter map", () => {
  it("zoom 10, a planter with 2000 trees or less: the clusters of the trees", async () => {
    const res = await get("/trees?clusterRadius=0.05&zoom_level=10&userid=9");
    expect(clusters(res.body.data)).toEqual([{ lon: 10.001, lat: 50, count: 3 }]);
    expect(res.body.zoomTargets).toBeUndefined();
  });

  it("zoom 10, a planter with more than 2000 trees: the regions", async () => {
    const res = await get("/trees?clusterRadius=0.05&zoom_level=10&userid=50");
    expect(clusters(res.body.data)).toEqual([{ id: 1004, lon: 140.022, lat: -30.021, count: 2001 }]);
  });

  it("zoom 16: the trees of the planter in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.003&zoom_level=16&bounds=${BOUNDS_PLACE_3}&userid=9`);
    expect(treeIds(res.body.data)).toEqual([31, 32, 33]);
  });
});

describe("/trees: a wallet map", () => {
  it("zoom 12, a wallet with 2000 trees or less: the clusters of the trees", async () => {
    const res = await get("/trees?clusterRadius=0.02&zoom_level=12&wallet=walleta");
    expect(clusters(res.body.data)).toEqual([{ lon: 10.0005, lat: 50, count: 2 }]);
  });

  it("zoom 10, a wallet with more than 2000 trees: the regions", async () => {
    const res = await get("/trees?clusterRadius=0.05&zoom_level=10&wallet=walletbig");
    expect(clusters(res.body.data)).toEqual([{ id: 1004, lon: 140.022, lat: -30.021, count: 2001 }]);
  });

  it("zoom 16: the trees of the wallet in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.02&zoom_level=16&bounds=${BOUNDS_PLACE_3}&wallet=walleta`);
    expect(treeIds(res.body.data)).toEqual([31, 32]);
  });
});

describe("/trees: a flavor map", () => {
  it("zoom 12: the clusters of the trees with the flavor", async () => {
    const res = await get("/trees?clusterRadius=0.003&zoom_level=12&flavor=flavora");
    expect(clusters(res.body.data)).toEqual([{ lon: 10.001, lat: 50, count: 2 }]);
  });

  it("zoom 16: the trees with the flavor in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.003&zoom_level=16&bounds=${BOUNDS_PLACE_3}&flavor=flavora`);
    expect(treeIds(res.body.data)).toEqual([31, 33]);
  });
});

// Not tested: a token map at zoom 16 and more. Its statement (SQLCase2) puts
// the join of the certificates after WHERE, so the database rejects it: a
// known defect, for a fix of its own.
describe("/trees: a certificate token map", () => {
  it("zoom 12: the clusters of the trees of the certificate", async () => {
    const res = await get("/trees?clusterRadius=0.003&zoom_level=12&token=certa");
    expect(clusters(res.body.data)).toEqual([{ lon: 10.0015, lat: 50, count: 2 }]);
  });
});

describe("/trees: a map of one tree", () => {
  it("by tree id", async () => {
    const res = await get("/trees?zoom_level=16&treeid=2");
    expect(treeIds(res.body.data)).toEqual([2]);
  });

  it("by tree name", async () => {
    const res = await get("/trees?zoom_level=16&tree_name=tree-one");
    expect(treeIds(res.body.data)).toEqual([1]);
  });

  it("by the name of a tree that is not active: no tree", async () => {
    const res = await get("/trees?zoom_level=16&tree_name=tree-five");
    expect(res.body.data).toEqual([]);
  });
});

describe("/trees: a timeline map (2015 and 2016)", () => {
  const timeline = "timeline=2015-01-01_2016-12-31";

  it("zoom 2: the regions of the trees of the timeline", async () => {
    const res = await get(`/trees?clusterRadius=8&zoom_level=2&${timeline}`);
    expect(clusters(res.body.data)).toEqual([
      { id: 203, lon: 10.0015, lat: 50.0002, count: 1 },
      { id: 201, lon: 40.0025, lat: 10.0002, count: 2 },
    ]);
    expect(res.body.zoomTargets).toBeUndefined();
  });

  it("zoom 12: the clusters of the trees of the timeline in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.02&zoom_level=12&bounds=${BOUNDS_PLACE_1}&${timeline}`);
    expect(clusters(res.body.data)).toEqual([{ lon: 40.0005, lat: 10, count: 2 }]);
  });

  it("zoom 16: the trees of the timeline in the bounds", async () => {
    const res = await get(`/trees?clusterRadius=0.003&zoom_level=16&bounds=${BOUNDS_PLACE_1}&${timeline}`);
    expect(treeIds(res.body.data)).toEqual([1, 2]);
  });
});

const TREE_1 = {
  id: 1,
  uuid: "00000000-0000-4000-8000-000000000001",
  time_created: "2015-06-01T00:00:00.000Z",
  time_updated: "2015-06-02T00:00:00.000Z",
  image_url: "https://example.org/t1.jpg",
  lat: "10.000",
  lon: "40.000",
  active: true,
  approved: true,
  verified: true,
  status: "planted",
  morphology: null,
  age: null,
  species_id: 7,
  planter_id: 1,
  planting_organization_id: null,
  token_id: null,
  species_name: "Mango",
  first_name: "Ada",
  last_name: "L",
  user_image_url: "https://example.org/p1.jpg",
  token_uuid: null,
  wallet: null,
};

const TREE_31 = {
  id: 31,
  uuid: "00000000-0000-4000-8000-000000000031",
  time_created: "2015-06-01T00:00:00.000Z",
  time_updated: "2015-06-02T00:00:00.000Z",
  image_url: null,
  lat: "50.000",
  lon: "10.000",
  active: true,
  approved: true,
  verified: true,
  status: "planted",
  morphology: null,
  age: null,
  species_id: null,
  planter_id: 9,
  planting_organization_id: null,
  token_id: "20000000-0000-4000-8000-000000000031",
  species_name: null,
  first_name: "Bo",
  last_name: "K",
  user_image_url: "https://example.org/p9.jpg",
  token_uuid: "20000000-0000-4000-8000-000000000031",
  wallet: "walleta",
};

describe("/tree", () => {
  it("by tree id: the public fields, the species and the planter", async () => {
    const res = await get("/tree?tree_id=1");
    expect(res.body).toEqual(TREE_1);
  });

  it("by tree id: the token and the wallet", async () => {
    const res = await get("/tree?tree_id=31");
    expect(res.body).toEqual(TREE_31);
  });

  it("by uuid", async () => {
    const res = await get("/tree?uuid=00000000-0000-4000-8000-000000000031");
    expect(res.body).toEqual(TREE_31);
  });

  it("by tree name", async () => {
    const res = await get("/tree?tree_name=tree-one");
    expect(res.body).toEqual(TREE_1);
  });

  it("by token", async () => {
    const res = await get("/tree?token=20000000-0000-4000-8000-000000000031");
    expect(res.body).toEqual(TREE_31);
  });

  it("a tree that is not active: 404", async () => {
    const res = await get("/tree?tree_id=5", 404);
    expect(res.body).toEqual({ message: "tree not found" });
  });
});

const ENTITY_100 = {
  id: 100,
  type: "o",
  name: "Organization A",
  map_name: "orga",
  logo_url: "https://a.example.org/logo.png",
  website: "https://a.example.org",
};

describe("/entities", () => {
  it("by id: the public fields", async () => {
    const res = await get("/entities/100");
    expect(res.body).toEqual(ENTITY_100);
  });

  it("by map name", async () => {
    const res = await get("/entities?map_name=orga");
    expect(res.body).toEqual([ENTITY_100]);
  });

  it("by wallet", async () => {
    const res = await get("/entities?wallet=orgawallet");
    expect(res.body).toEqual([ENTITY_100]);
  });
});

describe("/nearest", () => {
  it("zoom 5: the nearest region with trees", async () => {
    const res = await get("/nearest?zoom_level=5&lng=41&lat=11");
    expect(res.body).toEqual({ nearest: { type: "Point", coordinates: [40.0025, 10.0005] } });
  });

  it("zoom 13: the nearest cluster", async () => {
    const res = await get("/nearest?zoom_level=13&lng=10.1&lat=50.1");
    expect(res.body).toEqual({ nearest: { type: "Point", coordinates: [10.0015, 50] } });
  });

  it("zoom 16: the nearest active tree", async () => {
    // Tree 5 (40.004) is nearer, but not active.
    const res = await get("/nearest?zoom_level=16&lng=40.0042&lat=10");
    expect(res.body).toEqual({ nearest: { type: "Point", coordinates: [40.005, 10] } });
  });
});
