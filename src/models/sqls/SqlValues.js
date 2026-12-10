/*
 * The bound values of one SQL statement.
 *
 * add() keeps a value and returns its placeholder ($1, $2, ...), so that a
 * request value goes to the database as a bound value and never becomes a
 * part of the SQL text.
 */
class SqlValues {

  /** @param {unknown[]} [values] the values of the first placeholders */
  constructor(values = []) {
    this.values = [...values];
  }

  /**
   * @param {unknown} value
   * @returns {string} the placeholder of the value
   */
  add(value) {
    this.values.push(value);
    return `$${this.values.length}`;
  }

  /**
   * The placeholders of the 4 numbers of a bounds value ("west,south,east,north").
   * @param {string} bounds
   * @returns {string}
   */
  addBounds(bounds) {
    const parts = String(bounds).split(",");
    if (parts.length !== 4) {
      throw new Error("bounds must have 4 numbers");
    }
    return parts.map((part) => this.add(part)).join(", ");
  }
}

module.exports = SqlValues;
