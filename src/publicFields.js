/*
 * The fields that the public routes answer for each object.
 *
 * Each route reads only these columns from the database, and keeps only
 * these keys in its answer. So a new column of a table is not in an answer
 * until it is added here, and a family name is in an answer only as its
 * first letter.
 */

// The public columns of the entity table (an organization or a person).
const ENTITY_FIELDS = ["id", "type", "name", "map_name", "logo_url", "website"];

// The public columns of the trees table.
const TREE_COLUMNS = [
  "id",
  "uuid",
  "time_created",
  "time_updated",
  "image_url",
  "lat",
  "lon",
  "active",
  "approved",
  "verified",
  "status",
  "morphology",
  "age",
  "species_id",
  "planter_id",
  "planting_organization_id",
  "token_id",
];

// The public fields of a tree: its public columns, and the fields that the
// tree read joins or adds.
const TREE_FIELDS = [
  ...TREE_COLUMNS,
  "species_name",
  "first_name",
  "last_name",
  "user_image_url",
  "token_uuid",
  "wallet",
];

// The first letter of a family name. Array.from splits by code point, so a
// letter outside the basic plane stays whole.
/**
 * @param {unknown} name
 * @returns {unknown}
 */
function initial(name) {
  if (typeof name !== "string") {
    return name;
  }
  return Array.from(name).slice(0, 1).join("");
}

// A copy of object with only the keys in fields. A missing key stays missing.
/**
 * @param {Record<string, unknown>} object
 * @param {readonly string[]} fields
 * @returns {Record<string, unknown>}
 */
function pick(object, fields) {
  /** @type {Record<string, unknown>} */
  const result = {};
  fields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(object, field)) {
      result[field] = object[field];
    }
  });
  return result;
}

/** @param {Record<string, unknown>} entity */
function publicEntity(entity) {
  return pick(entity, ENTITY_FIELDS);
}

/** @param {Record<string, unknown>} tree */
function publicTree(tree) {
  const result = pick(tree, TREE_FIELDS);
  if (Object.prototype.hasOwnProperty.call(result, "last_name")) {
    result.last_name = initial(result.last_name);
  }
  return result;
}

module.exports = {
  ENTITY_FIELDS,
  TREE_COLUMNS,
  TREE_FIELDS,
  initial,
  pick,
  publicEntity,
  publicTree,
};
