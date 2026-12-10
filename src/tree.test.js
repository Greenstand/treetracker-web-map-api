const request = require("supertest");
const {Pool} = require("pg");

jest.mock("pg");
jest.mock("loglevel");
jest.mock("./models/Map");
const log = require("loglevel");
const app = require("./app");

// A row of the tree read: each column of the trees table, a column that a
// later migration could add, and the joined fields. The values are made up.
const fullRow = (lastName) => ({
  id: 951836,
  time_created: "2020-01-05T00:00:00.000Z",
  time_updated: "2020-01-06T00:00:00.000Z",
  missing: false,
  priority: false,
  cause_of_death_id: null,
  planter_id: 940,
  primary_location_id: null,
  settings_id: null,
  override_settings_id: null,
  dead: 0,
  photo_id: null,
  image_url: "https://example.org/tree.jpg",
  certificate_id: null,
  estimated_geometric_location: "0101000020E6100000",
  lat: "1.5",
  lon: "36.5",
  gps_accuracy: 4,
  active: true,
  planter_photo_url: "https://example.org/selfie.jpg",
  planter_identifier: "555-0940",
  device_id: 5,
  sequence: 1,
  note: "a note",
  verified: true,
  uuid: "1b2c3d4e-5f60-4718-8293-a4b5c6d7e8f9",
  approved: true,
  status: "approved",
  cluster_regions_assigned: true,
  species_id: 1,
  planting_organization_id: 1,
  payment_id: null,
  contract_id: null,
  token_issued: true,
  morphology: "seedling",
  age: "new_tree",
  species: "old species text",
  capture_approval_tag: null,
  rejection_reason: null,
  matching_hash: "hash-1",
  device_identifier: "DEVICE-940",
  images: {a: 1},
  domain_specific_data: {b: 2},
  image_url_backup: null,
  token_id: "5f607182-93a4-4c5b-86d7-e8f90a1b2c34",
  name: "tree name",
  earnings_id: null,
  session_id: null,
  future_column: "new",
  species_name: "Test species",
  first_name: "Ada",
  last_name: lastName,
  user_image_url: "https://example.org/planter.jpg",
  token_uuid: "5f607182-93a4-4c5b-86d7-e8f90a1b2c34",
  wallet: "example-wallet",
});

const publicTree = (lastName) => ({
  id: 951836,
  uuid: "1b2c3d4e-5f60-4718-8293-a4b5c6d7e8f9",
  time_created: "2020-01-05T00:00:00.000Z",
  time_updated: "2020-01-06T00:00:00.000Z",
  image_url: "https://example.org/tree.jpg",
  lat: "1.5",
  lon: "36.5",
  active: true,
  approved: true,
  verified: true,
  status: "approved",
  morphology: "seedling",
  age: "new_tree",
  species_id: 1,
  planter_id: 940,
  planting_organization_id: 1,
  token_id: "5f607182-93a4-4c5b-86d7-e8f90a1b2c34",
  species_name: "Test species",
  first_name: "Ada",
  last_name: lastName,
  user_image_url: "https://example.org/planter.jpg",
  token_uuid: "5f607182-93a4-4c5b-86d7-e8f90a1b2c34",
  wallet: "example-wallet",
});

describe("/tree", () => {
  let query;

  beforeEach(() => {
    query = jest.fn();
    Pool.prototype.query = query;
  });

  it.each([
    ["tree_id=951836"],
    ["uuid=1b2c3d4e-5f60-4718-8293-a4b5c6d7e8f9"],
    ["tree_name=tree%20name"],
    ["token=5f607182-93a4-4c5b-86d7-e8f90a1b2c34"],
  ])("/tree?%s answers only the public fields", async (parameter) => {
    query
      .mockResolvedValueOnce({rows: [fullRow("Lovelace")]})
      .mockResolvedValueOnce({rows: [{key: "app_version", value: "1.0.0"}]});
    const response = await request(app)
      .get(`/tree?${parameter}`);
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual(publicTree("L"));
  });

  it.each([
    ["Ünal", "Ü"],
    ["\u{1D504}bc", "\u{1D504}"],
    ["", ""],
    [null, null],
  ])("/tree answers the family name %j as %j", async (lastName, initial) => {
    query
      .mockResolvedValueOnce({rows: [fullRow(lastName)]})
      .mockResolvedValueOnce({rows: [{key: "app_version", value: "1.0.0"}]});
    const response = await request(app)
      .get("/tree?tree_id=951836");
    expect(response.statusCode).toBe(200);
    expect(response.body.last_name).toEqual(initial);
  });

  it("/tree answers 500 when no active tree has the id, as before", async () => {
    query.mockResolvedValueOnce({rows: []});
    const response = await request(app)
      .get("/tree?tree_id=951838");
    expect(response.statusCode).toBe(500);
  });

  it("/tree answers no attributes of the tree", async () => {
    query
      .mockResolvedValueOnce({rows: [fullRow("Lovelace")]})
      .mockResolvedValueOnce({rows: [{key: "app_version", value: "1.0.0"}]});
    const response = await request(app)
      .get("/tree?tree_id=951836");
    expect(response.statusCode).toBe(200);
    expect(response.body).not.toHaveProperty("attributes");
  });

  describe("with a database address", () => {
    const before = process.env.DATABASE_URL;

    beforeEach(() => {
      process.env.DATABASE_URL = "postgresql://user:made-up-secret@db.example.org/db";
    });

    afterEach(() => {
      if (before === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = before;
      }
    });

    it("/tree writes no database address to the log", async () => {
      const spies = ["log", "info", "warn", "error", "debug"].map(
        (method) => jest.spyOn(console, method).mockImplementation(() => {}),
      );
      try {
        query
          .mockResolvedValueOnce({rows: [fullRow("Lovelace")]})
          .mockResolvedValueOnce({rows: []});
        const response = await request(app)
          .get("/tree?tree_id=951836");
        expect(response.statusCode).toBe(200);
        const loggers = [...spies, log.trace, log.debug, log.info, log.warn, log.error];
        const calls = loggers.flatMap((logger) => logger.mock.calls);
        expect(JSON.stringify(calls)).not.toMatch(/made-up-secret/);
      } finally {
        spies.forEach((spy) => spy.mockRestore());
      }
    });
  });

  it("/tree answers 500 without the error text when the database fails", async () => {
    query.mockRejectedValueOnce(new Error("made-up database error text"));
    const response = await request(app)
      .get("/tree?tree_id=951836");
    expect(response.statusCode).toBe(500);
    expect(response.text).not.toMatch(/made-up database error text/);
  });

});
