/*
 * Case1, search DB via active_tree_region table,
 */
const SqlValues = require("./SqlValues");

class SQLCase1{

  constructor(){
    this.isFilteringByUserId = false;
    this.userId = undefined;
  }
  
  addFilterByWallet(wallet){
    this.wallet = wallet;
  }
         
  addFilterByUserId(userId){
    this.isFilteringByUserId = true;
    this.userId = userId;
  }

  getJoin(){
    let result = "";
		if(this.isFilteringByUserId || this.wallet){
			result += "JOIN trees ON tree_region.tree_id = trees.id\n";
		}
    if(this.wallet){
      result += 'INNER JOIN wallet.token ON wallet.token.capture_id::text = trees.uuid \n';
      result += 'INNER JOIN wallet.wallet ON wallet.wallet.id = wallet.token.wallet_id \n';
    }
    return result;
  }

  getFilter(values){
    let result = "";
    if(this.isFilteringByUserId){
      result += "AND planter_id = " + values.add(this.userId) + " ";
    }
		if(this.wallet) {
			result += "AND wallet.wallet.name = " + values.add(this.wallet) + " ";
		}
    if(this.mapName){
      const mapName = values.add(this.mapName);
      result += `
        AND tree_region.tree_id IN(
          select distinct * from ( 
            SELECT trees.id as id from trees
              INNER JOIN (
                SELECT id FROM planter
                JOIN (
                  SELECT entity_id FROM getEntityRelationshipChildren(
                    (SELECT id FROM entity WHERE map_name = ${mapName})
                  )
                ) org ON planter.organization_id = org.entity_id
              ) planter_ids
              ON trees.planter_id = planter_ids.id
          union all 
            SELECT trees.id as id from trees
              INNER JOIN (
                SELECT id FROM planter
                JOIN (
                  SELECT entity_id FROM getEntityRelationshipChildren(
                    (SELECT id FROM entity WHERE map_name = ${mapName})
                  )
                ) org ON planter.organization_id = org.entity_id
              ) planter_ids
              ON trees.planter_id = planter_ids.id

          UNION ALL
              select id from trees where planting_organization_id = (
                  select id from entity where map_name = ${mapName}
              )
          ) t1
        )
      `;
    }
    return result;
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
      result += ' AND centroid && ST_MakeEnvelope(' + values.addBounds(this.bounds) + ', 4326) \n';
    }
    return result;
  }

  addMapNameFilter(mapName){
    this.mapName = mapName;
  }

  getQuery(){
    const values = new SqlValues([this.getZoomLevel()]);
    const query = {
      text: `
      /* sql case1 */
      SELECT 'cluster' AS type,
      region_id id, ST_ASGeoJson(centroid) centroid,
      type_id as region_type,
      count(tree_region.id)
      FROM active_tree_region tree_region
      ${this.getJoin()}
      WHERE zoom_level = $1
      ${this.getFilter(values)}
      ${this.getBoundingBoxQuery(values)}
      GROUP BY region_id, centroid, type_id`,
      values: values.values,
    };
    return query;
  }
}

module.exports = SQLCase1;
