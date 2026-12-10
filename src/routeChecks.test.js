/*
 * The checks of the request values of /trees and /tree: a value that is
 * present must have its type, or the route answers 422 and sends no SQL
 * statement. The values of the real callers pass.
 */
const request = require("supertest");
const {Pool} = require("pg");

jest.mock("pg");
jest.mock("loglevel");
const app = require("./app");

const UUID = "5f607182-93a4-4c5b-86d7-e8f90a1b2c34";

describe("/trees", () => {
  let query;

  beforeEach(() => {
    query = jest.fn().mockResolvedValue({rows: [{count: "10"}]});
    Pool.prototype.query = query;
  });

  it.each([
    ["userid with a quote", "userid=1'x&zoom_level=10"],
    ["userid that is a word", "userid=abc&zoom_level=10"],
    ["userid 0", "userid=0&zoom_level=10"],
    ["userid out of range", "userid=2147483648&zoom_level=10"],
    ["userid with a fraction", "userid=1.5&zoom_level=10"],
    ["userid 2 times", "userid=1&userid=2&zoom_level=10"],
    ["empty userid", "userid=&zoom_level=10"],
    ["treeid with a quote", "treeid=1'x&zoom_level=10"],
    ["zoom_level that is a word", "zoom_level=x"],
    ["zoom_level with 3 digits", "zoom_level=100"],
    ["clusterRadius that is a word", "clusterRadius=x&zoom_level=10"],
    ["negative clusterRadius", "clusterRadius=-1&zoom_level=10"],
    ["bounds with 3 numbers", "bounds=1,2,3&zoom_level=10"],
    ["bounds with 5 numbers", "bounds=1,2,3,4,5&zoom_level=10"],
    ["bounds with a word", "bounds=1,2,3,x&zoom_level=10"],
    ["bounds with a quote", "bounds=1,2,3,4'x&zoom_level=10"],
    ["timeline with more text", "timeline=2015-01-01_2015-12-31'x&zoom_level=10"],
    ["timeline with month 13", "timeline=2015-13-01_2015-12-31&zoom_level=10"],
    ["timeline with 30 February", "timeline=2015-02-30_2015-03-01&zoom_level=10"],
    ["wallet as a list", "wallet[]=a&zoom_level=10"],
    ["map_name as an object", "map_name[a]=b&zoom_level=10"],
    ["token 2 times", "token=a&token=b&zoom_level=10"],
  ])("%s gives 422 and sends no statement", async (_, parameters) => {
    const response = await request(app).get(`/trees?${parameters}`);
    expect(response.statusCode).toBe(422);
    expect(response.body).toEqual({code: 422, message: expect.any(String)});
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ["a planter", "clusterRadius=0.05&zoom_level=10&userid=940"],
    ["a wallet name with signs", "clusterRadius=0.05&zoom_level=10&wallet=a.b-c_d%40e.org"],
    ["a wallet name with a space", "clusterRadius=0.05&zoom_level=10&wallet=a%20b"],
    ["a map name", "clusterRadius=0.05&zoom_level=10&map_name=freetown"],
    ["a tree", "zoom_level=17&treeid=951836&bounds=-13.1,8.43,-13.2,8.39"],
    ["a tree name", "zoom_level=17&tree_name=a-b-c"],
    ["a flavor and a token", "clusterRadius=0.004&zoom_level=15&flavor=a&token=b"],
    ["a timeline", "clusterRadius=0.003&zoom_level=16&bounds=36.6,-3.25,36.61,-3.27&timeline=2015-02-12_2016-01-15"],
    ["a radius of 0 and numbers with an exponent", "clusterRadius=0&zoom_level=2&bounds=-1e2,-45,1.5E2,45"],
  ])("%s passes", async (_, parameters) => {
    const response = await request(app).get(`/trees?${parameters}`);
    expect(response.statusCode).toBe(200);
    expect(query).toHaveBeenCalled();
  });
});

describe("/tree", () => {
  let query;

  beforeEach(() => {
    query = jest.fn().mockResolvedValue({rows: []});
    Pool.prototype.query = query;
  });

  it.each([
    ["tree_id with a quote", "tree_id=1'x"],
    ["tree_id that is a word", "tree_id=abc"],
    ["tree_id out of range", "tree_id=2147483648"],
    ["token that is not a uuid", "token=abc"],
    ["token with a quote", `token=${UUID}'x`],
    ["tree_name as a list", "tree_name[]=a"],
    ["uuid 2 times", `uuid=${UUID}&uuid=${UUID}`],
  ])("%s gives 422 and sends no statement", async (_, parameters) => {
    const response = await request(app).get(`/tree?${parameters}`);
    expect(response.statusCode).toBe(422);
    expect(response.body).toEqual({code: 422, message: expect.any(String)});
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ["tree_id=951838"],
    [`uuid=${UUID}`],
    ["tree_name=a-b-c"],
    [`token=${UUID}`],
  ])("%s gives 404 when no active tree matches", async (parameters) => {
    const response = await request(app).get(`/tree?${parameters}`);
    expect(response.statusCode).toBe(404);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
