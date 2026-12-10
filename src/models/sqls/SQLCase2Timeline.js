const SQLCase2 = require("./SQLCase2");
const SQLCase1Timeline = require("./SQLCase1Timeline");
const SqlValues = require("./SqlValues");

class SQLCase2Timeline extends SQLCase2{
  

  addTimeline(timeline){
    SQLCase1Timeline.checkTimeline(timeline);
    this.timeline = timeline;
  }

  getFilter(values){
    let result = "";
    if(this.timeline){
      const [, begin, end] = this.timeline.match(/^(.*)_(.*)$/);
      result += `
        AND trees.time_created > ${values.add(begin)} AND trees.time_created < ${values.add(end)}
      `;
    }
    return result;
  }

  setBounds(bounds){
    this.bounds = bounds;
  }

  getBoundingBoxQuery(values){
    let result = "";
    if (this.bounds) {
      result += 'AND trees.estimated_geometric_location && ST_MakeEnvelope(' + values.addBounds(this.bounds) + ', 4326) ';
    }
    return result;
  }

  getJoin(){
    const result = "";
    return result;
  }

  getQuery(){
    const values = new SqlValues();
    const sql = `
      /* sql case2 */
      SELECT /* DISTINCT ON(trees.id) */
      'point' AS type,
       trees.id, trees.lat, trees.lon 
      FROM trees 
      ${this.getJoin()}
      WHERE active = true 
      ${this.getBoundingBoxQuery(values)}
      ${this.getFilter(values)}
    ` 
    ;
    console.log(sql);

    const query = {
      text: sql,
      values: values.values,
    };
    return query;
  }
}


module.exports = SQLCase2Timeline;
