const SQLCase3 = require("./SQLCase3");
const SqlValues = require("./SqlValues");

class SQLCase3Timeline extends SQLCase3{

  constructor(){
    super();
    this.timeline = undefined;
  }

  static checkTimeline(timeline){
    if(!/^\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/.test(timeline)){
      throw Error("Wrong timeline:" + timeline);
    }
  }

  addTimeline(timeline){
    SQLCase3Timeline.checkTimeline(timeline);
    this.timeline = timeline;
  }

  /* overwrite getJoin totally */
  getJoin(){
    const result = "";
    //disable parent getJoin, so, just do my job
    //no need to join it anymore
//    result += super.getJoin();
//    if(this.timeline){
//      result += "JOIN trees ON tree_region.tree_id = trees.id";
//    }
    return result;
  }
  
  /*the getFilter */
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

  getQuery(){
    console.log('case 3 timline');
    const values = new SqlValues([this.getClusterRadius()]);
    const query = {
      text: `
        /* case3 timelinej*/
        SELECT 'cluster'                                           AS type,
        St_asgeojson(St_centroid(clustered_locations))                 centroid,
        St_numgeometries(clustered_locations)                          count
        FROM   (
        SELECT Unnest(St_clusterwithin(estimated_geometric_location, $1)) clustered_locations
        FROM   trees 
        ${this.getJoin()}
        WHERE  active = true 
        ${this.getBoundingBoxQuery(values)} 
        ${this.getFilter(values)} 
        ${this.getJoinCriteria(values)}  
        ) clusters`,
      values: values.values,
    };
    return query;
  }
}

module.exports = SQLCase3Timeline;
