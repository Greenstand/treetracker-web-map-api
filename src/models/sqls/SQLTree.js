const { TREE_COLUMNS } = require("../../publicFields");
const SqlValues = require("./SqlValues");

// The public columns of a tree, the first letter of the family name, and the
// joined public fields (publicFields.js).
const SELECT_LIST = [
  ...TREE_COLUMNS.map((column) => `trees.${column}`),
  "tree_species.name AS species_name",
  "planter.first_name AS first_name",
  "LEFT(planter.last_name, 1) AS last_name",
  "planter.image_url AS user_image_url",
  "token.id::text AS token_uuid",
  "wallet.name AS wallet",
].join(",\n          ");

// The token of the tree. The uuid clause lets the database find the token by
// its capture_id index (a tree by id or name); the text clause lets it find
// the tree by its uuid index (a tree by token). Both are true for the same row.
// The cast runs only for a uuid text in the form of capture_id::text, so a
// tree row with another uuid text cannot fail the read.
const TOKEN_JOIN = `LEFT JOIN wallet.token token ON token.capture_id = (
          CASE WHEN trees.uuid ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN trees.uuid::uuid END)
          AND token.capture_id::text = trees.uuid`;

class SQLTree {

  setTreeId(treeId) {
    this.treeId = treeId;
  }

  setTreeName(treeName) {
    this.treeName = treeName;
  }

  setToken(token) {
    this.token = token;
  }

  getQuery() {
    if (!this.treeId && !this.treeName && !this.token) {
      throw new Error("treeId or treeName or token required");
    }

    const values = new SqlValues();
    const query = {
      text: `
        SELECT
          ${SELECT_LIST}
        FROM
          trees
        INNER JOIN planter
        ON planter.id = trees.planter_id
        LEFT JOIN tree_species ON
          trees.species_id = tree_species.id
        ${TOKEN_JOIN}
        LEFT JOIN wallet.wallet wallet ON wallet.id = token.wallet_id 
        WHERE
        true 
        ${this.getFilter(values)}
        AND trees.active = true
      `,
      values: values.values,
    };
    console.log("tree:", query);
    return query;
  }

  getFilter(values) {
    let filter = "";
    if (this.treeId) {
      filter += `AND trees.id = ${values.add(this.treeId)}\n`;
    }
    if (this.treeName) {
      filter += `AND trees.name = ${values.add(this.treeName)}\n`;
    }
    if (this.token) {
      filter += `AND token.id = ${values.add(this.token)}\n`;
    }
    return filter;
  }

  setTreeUUID(uuid) {
    this.treeUUID = uuid;
  }

  getQueryUUID() {
    if (!this.treeUUID) {
      throw new Error("treeUUID required");
    }

    const query = {
      text: `
        SELECT
          ${SELECT_LIST}
        FROM
          trees
        INNER JOIN planter
        ON planter.id = trees.planter_id
        LEFT JOIN tree_species ON
          trees.species_id = tree_species.id
        ${TOKEN_JOIN}
        LEFT JOIN wallet.wallet wallet ON wallet.id = token.wallet_id 
        WHERE
          trees.uuid = $1 AND trees.active = true
      `,
      values: [this.treeUUID],
    };
    console.log("tree:", query);
    return query;
  }
}

module.exports = SQLTree;
