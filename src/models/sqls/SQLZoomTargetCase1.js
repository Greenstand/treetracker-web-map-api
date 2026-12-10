/*
 * Case6, to search cluster for next zoom target
 */
const SqlValues = require("./SqlValues");

class SQLZoomTargetCase1{

  constructor(){
  }

  // A subclass can filter the trees (SQLZoomTargetCase1V2).
  getFilter(){
    return "";
  }

  setZoomLevel(zoomLevel){
    this.zoomLevel = zoomLevel;
  }

  getZoomLevel(){
    if(!this.zoomLevel){
      throw new Error("zoom level required");
    }
    return this.zoomLevel;
  }

  setBounds(bounds){
    this.bounds = bounds;
  }

  getBoundingBoxQuery(values){
    let result = "";
    if (this.bounds) {
      result += ' AND region.centroid && ST_MakeEnvelope(' + values.addBounds(this.bounds) + ', 4326) ';
    }
    return result;
  }

  getQuery(){
    const values = new SqlValues([this.getZoomLevel(), this.getZoomLevel() + 2]);
    // One filter text for the 2 subqueries: its values are added one time.
    const filter = this.getFilter(values);
    const query = {
      text: `
              /* case6 zoom target */
              SELECT DISTINCT ON (region.id)
                region.id region_id,
                contained.region_id most_populated_subregion_id,
                contained.total,
                contained.zoom_level,
                ST_ASGeoJson(contained.centroid) centroid
                FROM
                 (
                  SELECT region_id, zoom_level
                  FROM active_tree_region
                  WHERE zoom_level = $1
                  ${filter}
                  GROUP BY region_id, zoom_level
                 ) populated_region
                JOIN region
                ON region.id = populated_region.region_id
                JOIN (
                  SELECT region_id, zoom_level, count(active_tree_region.id) AS total, centroid
                  FROM active_tree_region
                  WHERE zoom_level = $2
                  ${filter}
                  GROUP BY region_id, zoom_level, centroid
                ) contained
                ON ST_CONTAINS(region.geom, contained.centroid)
                WHERE true 
                ${this.getBoundingBoxQuery(values)}
                ORDER BY region.id, total DESC`,
      values: values.values,
    }
    return query;
  }
}

module.exports = SQLZoomTargetCase1;
