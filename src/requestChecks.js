/*
 * The checks of the request values of /trees and /tree.
 *
 * Each value stays optional, as before. A value that is present must be one
 * text value of its type; else the route answers 422 and sends no SQL
 * statement. The SQL builders bind each value in any case (SqlValues.js).
 */
const HttpError = require("./HttpError");

// The largest value of an integer column in PostgreSQL.
const MAX_ID = 2147483647;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMELINE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})_([0-9]{4})-([0-9]{2})-([0-9]{2})$/;

/**
 * @typedef {{ message: string, test: (value: string) => boolean }} Type
 */

// A decimal number, also with an exponent ("0.004", "-13.1", "1e2"); not
// "Infinity", not hexadecimal, not empty.
/** @param {string} value */
const isNumber = (value) => /^[-+.0-9eE]+$/.test(value) && Number.isFinite(Number(value));

/**
 * @param {string} year
 * @param {string} month
 * @param {string} day
 */
const isDate = (year, month, day) => {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.getUTCFullYear() === Number(year)
    && date.getUTCMonth() === Number(month) - 1
    && date.getUTCDate() === Number(day);
};

/** @type {Type} */
const ID = {
  message: "must be a positive integer",
  test: (value) => /^[0-9]{1,10}$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_ID,
};

/** @type {Type} */
const ZOOM = {
  message: "must be an integer from 0 to 99",
  test: (value) => /^[0-9]{1,2}$/.test(value),
};

/** @type {Type} */
const RADIUS = {
  message: "must be a number, 0 or more",
  test: (value) => isNumber(value) && Number(value) >= 0,
};

/** @type {Type} */
const BOUNDS = {
  message: "must be 4 numbers, separated by commas",
  test: (value) => {
    const parts = value.split(",");
    return parts.length === 4 && parts.every(isNumber);
  },
};

/** @type {Type} */
const DATES = {
  message: "must be 2 dates, YYYY-MM-DD_YYYY-MM-DD",
  test: (value) => {
    const match = value.match(TIMELINE);
    return match !== null && isDate(match[1], match[2], match[3]) && isDate(match[4], match[5], match[6]);
  },
};

/** @type {Type} */
const UUID_TEXT = {
  message: "must be a uuid",
  test: (value) => UUID.test(value),
};

/** @type {Type} */
const TEXT = {
  message: "must be one text value",
  test: () => true,
};

/**
 * Only the own keys of the query (a Map), never a key of the prototype.
 * @param {Record<string, unknown>} query
 * @param {[string, Type][]} rules
 */
const check = (query, rules) => {
  const values = new Map(Object.entries(query));
  rules.forEach(([name, type]) => {
    if (!values.has(name)) {
      return;
    }
    const value = values.get(name);
    if (typeof value !== "string") {
      throw new HttpError(422, `${name} must be one text value`);
    }
    if (!type.test(value)) {
      throw new HttpError(422, `${name} ${type.message}`);
    }
  });
};

/**
 * The values that /trees reads (Map.js).
 * @param {Record<string, unknown>} query
 */
const checkTreesQuery = (query) => check(query, [
  ["treeid", ID],
  ["tree_name", TEXT],
  ["zoom_level", ZOOM],
  ["userid", ID],
  ["clusterRadius", RADIUS],
  ["map_name", TEXT],
  ["bounds", BOUNDS],
  ["wallet", TEXT],
  ["flavor", TEXT],
  ["token", TEXT],
  ["timeline", DATES],
]);

/**
 * The values that /tree reads (app.js). The token of a tree is a wallet token id (a uuid).
 * @param {Record<string, unknown>} query
 */
const checkTreeQuery = (query) => check(query, [
  ["tree_id", ID],
  ["uuid", TEXT],
  ["token", UUID_TEXT],
  ["tree_name", TEXT],
]);

module.exports = {
  checkTreesQuery,
  checkTreeQuery,
};
