/*
 * Each request value of /trees and /tree goes to the database as a bound
 * value ($1, $2, ...), never as a part of the SQL text.
 */
const {Pool} = require("pg");
const Map = require("./Map");
const SQLTree = require("./sqls/SQLTree");
const SQLCase1Timeline = require("./sqls/SQLCase1Timeline");
const SQLCase2Timeline = require("./sqls/SQLCase2Timeline");
const SQLCase3Timeline = require("./sqls/SQLCase3Timeline");

jest.mock("pg");

// A value with a quote. It must never reach an SQL text.
const PROBE = "7'probe";
const BOUNDS = `1,2,3,${PROBE}`;

// Each placeholder of the text has a value, and each value has a placeholder.
const expectBound = (query, probes) => {
  expect(query.text).not.toMatch(/probe/);
  const used = new Set((query.text.match(/\$\d+/g) || []).map((p) => Number(p.slice(1))));
  const expected = new Set(query.values.map((_, index) => index + 1));
  expect([...used].sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b));
  probes.forEach((probe) => expect(query.values).toContain(probe));
};

describe("the SQL of /trees binds each request value", () => {
  let query;

  const mapFor = async (settings, count) => {
    query = jest.fn().mockResolvedValue({rows: [{count}]});
    Pool.prototype.query = query;
    const map = new Map();
    await map.init(settings);
    return map;
  };

  const statements = async (map) => {
    const list = query.mock.calls.map(([statement]) => statement);
    list.push(await map.getQuery());
    const zoomTarget = await map.getZoomTargetQuery();
    if (zoomTarget) {
      list.push(zoomTarget);
    }
    return list;
  };

  it.each([
    ["treeid", {treeid: PROBE, zoom_level: "10"}, "10", [PROBE]],
    ["tree_name", {tree_name: PROBE, zoom_level: "10"}, "10", [PROBE]],
    ["userid at zoom 17", {userid: PROBE, zoom_level: "17", bounds: BOUNDS}, "10", [PROBE, PROBE]],
    ["userid at zoom 10, few trees", {userid: PROBE, zoom_level: "10", clusterRadius: "0.05", bounds: BOUNDS}, "10", [PROBE]],
    ["userid at zoom 10, many trees", {userid: PROBE, zoom_level: "10", bounds: BOUNDS}, "3000", [PROBE]],
    ["userid at zoom 5", {userid: PROBE, zoom_level: "5", clusterRadius: "0.8", bounds: BOUNDS}, "10", [PROBE]],
    ["wallet at zoom 17", {wallet: PROBE, zoom_level: "17", bounds: BOUNDS}, "10", [PROBE]],
    ["wallet at zoom 10, few trees", {wallet: PROBE, zoom_level: "10", clusterRadius: "0.05", bounds: BOUNDS}, "10", [PROBE]],
    ["wallet at zoom 10, many trees", {wallet: PROBE, zoom_level: "10", bounds: BOUNDS}, "3000", [PROBE]],
    ["flavor at zoom 17", {flavor: PROBE, zoom_level: "17", bounds: BOUNDS}, "10", [PROBE]],
    ["flavor at zoom 5", {flavor: PROBE, zoom_level: "5", clusterRadius: "0.8", bounds: BOUNDS}, "10", [PROBE]],
    ["token at zoom 17", {token: PROBE, zoom_level: "17", bounds: BOUNDS}, "10", [PROBE]],
    ["token at zoom 5", {token: PROBE, zoom_level: "5", clusterRadius: "0.8", bounds: BOUNDS}, "10", [PROBE]],
    ["map_name at zoom 17", {map_name: PROBE, zoom_level: "17", bounds: BOUNDS}, "10", [PROBE]],
    ["map_name at zoom 13", {map_name: PROBE, zoom_level: "13", clusterRadius: "0.008", bounds: BOUNDS}, "10", [PROBE]],
    ["map_name at zoom 10", {map_name: PROBE, zoom_level: "10", bounds: BOUNDS}, "10", [PROBE]],
    ["map_name at zoom 5", {map_name: PROBE, zoom_level: "5", bounds: BOUNDS}, "10", [PROBE]],
    ["no filter at zoom 17", {zoom_level: "17", bounds: BOUNDS}, "10", [PROBE]],
    ["no filter at zoom 13", {zoom_level: "13", bounds: BOUNDS}, "10", [PROBE]],
    ["no filter at zoom 5", {zoom_level: "5", bounds: BOUNDS}, "10", [PROBE]],
    ["timeline at zoom 17", {timeline: "2015-01-01_2015-12-31", zoom_level: "17", bounds: BOUNDS}, "10", [PROBE]],
    ["timeline at zoom 13", {timeline: "2015-01-01_2015-12-31", zoom_level: "13", clusterRadius: "0.008", bounds: BOUNDS}, "10", [PROBE]],
    ["timeline at zoom 10", {timeline: "2015-01-01_2015-12-31", zoom_level: "10", bounds: BOUNDS}, "10", [PROBE]],
  ])("%s", async (_, settings, count, probes) => {
    const map = await mapFor(settings, count);
    const list = await statements(map);
    list.forEach((statement) => expectBound(statement, []));
    const values = list.flatMap((statement) => statement.values);
    probes.forEach((probe) => expect(values).toContain(probe));
  });

  it("binds the 2 dates of a timeline", async () => {
    const map = await mapFor({timeline: "2015-01-01_2015-12-31", zoom_level: "17"}, "10");
    const statement = await map.getQuery();
    expect(statement.text).not.toMatch(/2015/);
    expect(statement.values).toEqual(expect.arrayContaining(["2015-01-01", "2015-12-31"]));
  });

  it("uses one placeholder for each use of a map name", async () => {
    const map = await mapFor({map_name: PROBE, zoom_level: "10"}, "10");
    const statement = await map.getQuery();
    expect(statement.values.filter((value) => value === PROBE)).toHaveLength(1);
  });
});

describe("a timeline must be exactly 2 dates", () => {
  it.each([
    [SQLCase1Timeline],
    [SQLCase2Timeline],
    [SQLCase3Timeline],
  ])("%p refuses a timeline with more text", (Builder) => {
    const sql = new Builder();
    expect(() => sql.addTimeline("2015-01-01_2015-12-31'probe")).toThrow();
    expect(() => sql.addTimeline("x2015-01-01_2015-12-31")).toThrow();
  });
});

describe("the SQL of /tree binds each request value", () => {
  it.each([
    ["tree_id", (sql) => sql.setTreeId(PROBE)],
    ["tree_name", (sql) => sql.setTreeName(PROBE)],
    ["token", (sql) => sql.setToken(PROBE)],
  ])("%s", (_, set) => {
    const sql = new SQLTree();
    set(sql);
    expectBound(sql.getQuery(), [PROBE]);
  });
});
