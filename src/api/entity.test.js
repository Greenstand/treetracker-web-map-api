const request = require("supertest");
const express = require("express");
const {Pool} = require("pg");
const helper = require("../routeUtils");

jest.mock("pg");
const query = jest.fn();
Pool.mockImplementation(jest.fn(() => ({
  query,
})));

const entity = require("./entity");

// A row with each column of the entity table, and a column that a later
// migration could add. The values are made up.
const fullRow = (id, name) => ({
  id,
  type: "o",
  name,
  first_name: "Contact",
  last_name: "Person",
  email: "contact@example.org",
  phone: "555-0100",
  pwd_reset_required: false,
  website: "https://example.org",
  wallet: "example-wallet",
  password: "made-up-hash",
  salt: "made-up-salt",
  active_contract_id: 7,
  offering_pay_to_plant: false,
  tree_validation_contract_id: 8,
  logo_url: "https://example.org/logo.png",
  map_name: "example-map",
  stakeholder_uuid: "11111111-1111-4111-8111-111111111111",
  location: "a place",
  future_column: "new",
});

const publicRow = (id, name) => ({
  id,
  type: "o",
  name,
  map_name: "example-map",
  logo_url: "https://example.org/logo.png",
  website: "https://example.org",
});

describe("entity", () => {
  let app;

  beforeEach(() => {
    query.mockReset();
    app = express();
    app.use("/entities", entity);
    app.use(helper.errorHandler);
  });

  afterAll(() => {
    jest.clearAllMocks();
  });

  it("/entities/1 answers only the public fields", async () => {
    query.mockResolvedValue({rows: [fullRow(1, "zaven")]});
    const response = await request(app)
      .get("/entities/1");
    expect(response.statusCode).toBe(200);
    expect(query).toHaveBeenCalledWith({
      text: expect.stringMatching(/where id = \$1$/),
      values: ["1"],
    });
    expect(response.body).toEqual(publicRow(1, "zaven"));
  });

  it("/entities/999 answers an empty body when no row has the id", async () => {
    query.mockResolvedValue({rows: []});
    const response = await request(app)
      .get("/entities/999");
    expect(response.statusCode).toBe(200);
    expect(response.text).toBe("");
  });

  it.each(["abc", "1.5", "-1", "99999999999"])("/entities/%s answers 422 and reads nothing", async (id) => {
    const response = await request(app)
      .get(`/entities/${id}`);
    expect(response.statusCode).toBe(422);
    expect(query).not.toHaveBeenCalled();
  });

  it.each(["/entities/1", "/entities"])("%s answers 500 without the error text when the database fails", async (path) => {
    query.mockRejectedValue(new Error("made-up database error text"));
    const response = await request(app)
      .get(path);
    expect(response.statusCode).toBe(500);
    expect(response.text).not.toMatch(/made-up database error text/);
  });

  it("/entities answers only the public fields of each row", async () => {
    query.mockResolvedValue({rows: [fullRow(1, "zaven"), fullRow(2, "freetown")]});
    const response = await request(app)
      .get("/entities");
    expect(response.statusCode).toBe(200);
    expect(query).toHaveBeenCalledWith({
      text: expect.not.stringMatching(/where/),
      values: [],
    });
    expect(response.body).toEqual([publicRow(1, "zaven"), publicRow(2, "freetown")]);
  });

  it("/entities?wallet=zaven filters by the wallet", async () => {
    query.mockResolvedValue({rows: [fullRow(1, "zaven")]});
    const response = await request(app)
      .get("/entities?wallet=zaven");
    expect(response.statusCode).toBe(200);
    expect(query).toHaveBeenCalledWith({
      text: expect.stringMatching(/where wallet = \$1$/),
      values: ["zaven"],
    });
    expect(response.body).toEqual([publicRow(1, "zaven")]);
  });

  it("/entities?map_name=freetown filters by the map name", async () => {
    query.mockResolvedValue({rows: [fullRow(1, "freetown")]});
    const response = await request(app)
      .get("/entities?map_name=freetown");
    expect(response.statusCode).toBe(200);
    expect(query).toHaveBeenCalledWith({
      text: expect.stringMatching(/where map_name = \$1$/),
      values: ["freetown"],
    });
    expect(response.body).toEqual([publicRow(1, "freetown")]);
  });

  it("/entities?wallet=zaven&map_name=freetown filters by both", async () => {
    query.mockResolvedValue({rows: []});
    const response = await request(app)
      .get("/entities?wallet=zaven&map_name=freetown");
    expect(response.statusCode).toBe(200);
    expect(query).toHaveBeenCalledWith({
      text: expect.stringMatching(/where wallet = \$1 and map_name = \$2$/),
      values: ["zaven", "freetown"],
    });
    expect(response.body).toEqual([]);
  });

});
