/*
 * Search DB by trees table directly, like in the high zoom level, show trees
 * on the map;
 */
const SqlValues = require("./SqlValues");



class SQLCase2{
  

  addTreeFilter(treeid){
    this.treeid = treeid;
  }

  addTreeNameFilter(tree_name){
    this.tree_name = tree_name;
  }


  addTreesFilter(){
    throw new Error("dedicated");
  }

  addFilterByUserId(userId){
    this.userId = userId;
  }

  addFilterByWallet(wallet){
    this.wallet = wallet;
  }

  addFilterByFlavor(flavor){
    this.flavor = flavor;
  }

  addFilterByToken(token){
    this.token = token;
  }

  addFilterByMapName(mapName){
    this.mapName = mapName;
  }

  getFilter(values){
    let result = "";
    if(this.treeid){
      result += 'AND trees.id = ' + values.add(this.treeid) + ' \n';
    }
    if(this.tree_name){
      result += "AND trees.name = " + values.add(this.tree_name) + " \n";
    }
    if(this.mapName){
      const mapName = values.add(this.mapName);
      result += `
        AND trees.id IN(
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
          ) t1
        )
      `;
    }
    if(this.userId){
      result += "AND trees.planter_id = " + values.add(this.userId) + " \n";
    }
    if(this.wallet) {
      result += "AND wallet.wallet.name = " + values.add(this.wallet) + " ";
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

  getJoinCriteria(values){
    let result = "";
    if(this.flavor){
      result += "AND tree_attributes.key = 'app_flavor' AND tree_attributes.value = " + values.add(this.flavor) + " ";
    }
    if(this.token){
      result += "INNER JOIN certificates ON trees.certificate_id = certificates.id AND certificates.token = " + values.add(this.token) + " ";
    }
    return result;
  }

  getJoin(){
    let result = "";
    if(this.wallet){
      result += 'INNER JOIN wallet.token ON wallet.token.capture_id::text = trees.uuid \n';
      result += 'INNER JOIN wallet.wallet ON wallet.wallet.id = wallet.token.wallet_id \n';
    }
    if(this.flavor){
      result += "INNER JOIN tree_attributes ON tree_attributes.tree_id = trees.id";
    }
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
      ${this.getJoinCriteria(values)}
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


module.exports = SQLCase2;
