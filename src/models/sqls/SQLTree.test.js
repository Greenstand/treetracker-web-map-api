const SQLTree = require("./SQLTree");

// The public columns of the trees table, written down here on their own.
const publicColumns = [
  "id", "uuid", "time_created", "time_updated", "image_url", "lat", "lon",
  "active", "approved", "verified", "status", "morphology", "age",
  "species_id", "planter_id", "planting_organization_id", "token_id",
];

const expectPublicSelect = (text) => {
  const select = text.slice(0, text.search(/\bFROM\b/));
  expect(select).not.toMatch(/\*/);
  const trees = select.match(/trees\.[a-z_]+/g).map((column) => column.slice("trees.".length));
  expect(trees.sort()).toEqual([...publicColumns].sort());
  expect(select).toMatch(/LEFT\(planter\.last_name, 1\) AS last_name/);
  expect(select).not.toMatch(/planter\.last_name(?!, 1\))/);
  expect(select).toMatch(/AS species_name/);
  expect(select).toMatch(/AS token_uuid/);
  expect(select).toMatch(/AS wallet/);
};

describe("SQLTree", () => {

  it("reads a tree by id with only the public columns", () => {
    const sql = new SQLTree();
    sql.setTreeId(1);
    const query = sql.getQuery();
    expectPublicSelect(query.text);
    expect(query.text).toMatch(/inner join planter.*left join tree_species.*left join wallet\.token.*left join wallet\.wallet/is);
  });

  it("reads a tree by uuid with only the public columns", () => {
    const sql = new SQLTree();
    sql.setTreeUUID("1b2c3d4e-5f60-4718-8293-a4b5c6d7e8f9");
    const query = sql.getQueryUUID();
    expectPublicSelect(query.text);
    expect(query.values).toEqual(["1b2c3d4e-5f60-4718-8293-a4b5c6d7e8f9"]);
  });
});
