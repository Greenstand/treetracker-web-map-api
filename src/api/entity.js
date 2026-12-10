/*
 * The entity business, (entity table)
 *
 * The routes answer only the public fields of an entity (publicFields.js).
 */
const express = require("express");
const router = express.Router();
const {Pool} = require("pg");
const HttpError = require("../HttpError");
const helper = require("../routeUtils");
const {ENTITY_FIELDS, publicEntity} = require("../publicFields");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const SELECT_PUBLIC = `select ${ENTITY_FIELDS.join(", ")} from entity`;
// The largest value of an integer column in PostgreSQL.
const MAX_ID = 2147483647;

router.get("/:id", helper.handlerWrapper(async function(req, res){
  const id = req.params.id;
  if (!/^[0-9]+$/.test(id) || Number(id) > MAX_ID) {
    throw new HttpError(422, "id must be a positive integer");
  }
  console.log("id:", id);
  const query = {
    text: `${SELECT_PUBLIC} where id = $1`,
    values: [id],
  }
  const result = await pool.query(query);
  const row = (result && result.rows && result.rows.length > 0 && result.rows[0]) || null;
  res.status(200).send(row && publicEntity(row));
}));

router.get("/", helper.handlerWrapper(async function(req, res){
  const conditions = [];
  const values = [];
  if(req.query.wallet){
    values.push(req.query.wallet);
    conditions.push(`wallet = $${values.length}`);
  }
  if(req.query.map_name){
    values.push(req.query.map_name);
    conditions.push(`map_name = $${values.length}`);
  }
  const where = conditions.length > 0 ? ` where ${conditions.join(" and ")}` : "";
  const query = {
    text: SELECT_PUBLIC + where,
    values,
  }
  const result = await pool.query(query);
  res.status(200).send(result.rows.map(publicEntity));
}));

module.exports = router;
