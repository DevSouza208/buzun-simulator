// Names and access points are independent of the final building models.
// Entries are on existing roads; no teleport into unbuilt streets.
export const PHASE2_DISTRICTS=Object.freeze([
  {id:'vila-canal',name:'Vila do Canal',x:-742,z:-755,entry:{x:-588,z:-780}},
  {id:'vila-ipes',name:'Vila dos Ipês',x:-350,z:-755,entry:{x:-365,z:-480}},
  {id:'alto-enseada',name:'Alto da Enseada',x:290,z:-900,entry:{x:330,z:-645}},
  {id:'vila-catedral',name:'Vila da Catedral',x:650,z:-455,entry:{x:488,z:-196}},
  {id:'jardim-flores',name:'Jardim das Flores',x:287,z:-140,entry:{x:255,z:-272},existing:true},
  {id:'encosta-mirante',name:'Encosta do Mirante',x:-345,z:-395,entry:{x:-345,z:-419},existing:true},
  {id:'centro-luz',name:'Centro da Luz',x:160,z:-670,entry:{x:180,z:-607}},
  {id:'morro',name:'Morro do Mirante',x:-380,z:-290,existing:true},
  {id:'bairro',name:'Vila das Enseadas',x:-375,z:-140,existing:true},
]);
export const PHASE2_ACCESS_SPAWNS=Object.freeze(PHASE2_DISTRICTS.filter(d=>d.entry).map(d=>({
  id:'acesso-'+d.id,name:d.name+(d.existing?'':' · acesso'),district:d.id,phase2Access:!d.existing,...d.entry,yaw:0
})));
// These are requirements for future construction, not promises made by the
// preliminary roof rectangles. A shared wall closes the lot at both ends.
export const PHASE2_FRONTAGE=Object.freeze({
  maxPartyWallGap:.05,sidewalkSetback:.08,closeIrregularCorners:true,
  fillResidualFrontageWithWall:true,frontGateOnAccessibleEdge:true,
  noOpenSideCorridors:true,followTerrain:true,allowCurvedLots:true,
  allowStaggeredHeights:true,allowMixedHousing:true
});
