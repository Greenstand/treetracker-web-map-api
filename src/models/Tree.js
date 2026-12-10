const SQLTree = require("./sqls/SQLTree");
const { Pool } = require('pg');

class Tree {
  constructor() {
    this.pool = new Pool({ connectionString: process.env.DATABASE_URL });
  }

  async getTreeById(treeId) {
    const sql = new SQLTree();
    sql.setTreeId(treeId);
    const query = await sql.getQuery();
    const result = await this.pool.query(query);
    if (result.rows.length === 0) {
      //      throw new Error("can not find tree", treeId);
      return undefined;
    }
    const treeObject = result.rows[0];
    return treeObject;
  }

  async getTreeByUUID(uuid) {
    const sql = new SQLTree();
    sql.setTreeUUID(uuid);
    const query = await sql.getQueryUUID();
    const result = await this.pool.query(query);
    if (result.rows.length === 0) {
      //      throw new Error("can not find tree", treeId);
      return undefined;
    }
    const treeObject = result.rows[0];
    return treeObject;
  }

  async getTreeByName(treeName) {
    const sql = new SQLTree();
    sql.setTreeName(treeName);
    const query = await sql.getQuery();
    const result = await this.pool.query(query);
    if (result.rows.length === 0) {
      //      throw new Error(`can not find tree ${treeName}`);
      return undefined;
    }
    const treeObject = result.rows[0];
    return treeObject;
  }

  async getTreeByToken(token) {
    const sql = new SQLTree();
    sql.setToken(token);
    const query = await sql.getQuery();
    const result = await this.pool.query(query);
    if (result.rows.length === 0) {
      //      throw new Error("can not find tree", treeId);
      return undefined;
    }
    const treeObject = result.rows[0];
    return treeObject;
  }

}


module.exports = Tree;
