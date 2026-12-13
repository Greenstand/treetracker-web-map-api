/*
 * Case4, search DB via clusters table
 */
const SqlValues = require("./SqlValues");

class SQLCase4{

  constructor(){
  }

  setBounds(bounds){
    this.bounds = bounds;
  }

  getBoundingBoxQuery(values){
    let result = "";
    if (this.bounds) {
      result += 'AND location && ST_MakeEnvelope(' + values.addBounds(this.bounds) + ', 4326) ';
    }
    return result;
  }

  getQuery(){
      const values = new SqlValues();
      const query = {
        text: `
          /* case4 */
          SELECT 'cluster' as type,
            St_asgeojson(location) centroid, count
          FROM clusters
          WHERE zoom_level = 14 
          ${this.getBoundingBoxQuery(values)}
        `,
        values: values.values,
      }
    return query;
  }
}

module.exports = SQLCase4;
