import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrafficLayout,phaseAt,lightAt,SIGNAL_TIMING,CROSSWALK_DEPTH,STOP_GAP } from '../src/traffic.js';
import { ROADS,JUNCTIONS,ROAD_FOOTPRINT,ROAD_LIFT,terrainHeight,isOnRoad,roadFootprints,roadMarkingFootprints,pointOnRoad } from '../src/world.js';
import { indexFootprints,surfaceTiles,meshFromTiles,polygonArea,intersectConvex } from '../src/road-surface.js';
const layout=createTrafficLayout();
const roadBlockers=indexFootprints(roadFootprints(ROADS,.25));
const zebraIndex=indexFootprints([...layout.crosswalks,...layout.stopLines]);
const zebraTiles=surfaceTiles(zebraIndex,roadBlockers);
const paintArea=tiles=>tiles.reduce((a,t)=>a+t.polygons.reduce((b,p)=>b+polygonArea(p),0),0);
const assertClose=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);

test('todos os acessos do X, Y e T recebem faixa, retenção e semáforo',()=>{
  assert.equal(layout.skipped.length,0);
  assert.equal(layout.approaches.length,13);
  for(const node of JUNCTIONS){
    const entries=layout.approaches.filter(a=>a.nodeId===node.id);
    assert.equal(entries.length,node.type==='crossing'?4:3);
    for(const a of entries){
      assert.ok(a.crosswalkStart>0);
      assertClose(a.crosswalkEnd-a.crosswalkStart,CROSSWALK_DEPTH);
      assertClose(a.stopLine-a.crosswalkEnd,STOP_GAP);
      assert.ok(a.signal);
      const {x,z,ox,oz}=a.signal;
      assert.ok(!isOnRoad(x,z));
      assertClose(Math.hypot(ox,oz),1);
      // A face aponta para quem se aproxima pelo acesso.
      const road=ROADS.find(r=>r.id===a.roadId);
      const outbound=pointOnRoad(road,a.s+a.dir*(a.stopLine+2));
      assert.ok((outbound.x-x)*ox+(outbound.z-z)*oz>0);
    }
  }
  for(let i=0;i<layout.approaches.length;i++)for(let j=i+1;j<layout.approaches.length;j++){
    const a=layout.approaches[i].signal,b=layout.approaches[j].signal;
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.6);
  }
});
test('faixas e retenções permanecem sobre o asfalto e conservam quase toda a área de pintura',()=>{
  const raw=surfaceTiles(zebraIndex);
  assert.ok(paintArea(zebraTiles)>paintArea(raw)*.98);
  for(const tile of zebraTiles)for(const poly of tile.polygons){
    const x=poly.reduce((sum,p)=>sum+p.x,0)/poly.length,z=poly.reduce((sum,p)=>sum+p.z,0)/poly.length;
    assert.ok(isOnRoad(x,z));
  }
  const mesh=meshFromTiles(zebraTiles,terrainHeight,ROAD_LIFT+.012);
  assert.ok(mesh.indices.length/3<6000);
  for(let i=0;i<mesh.indices.length;i+=3){
    const p=mesh.indices.slice(i,i+3).map(id=>mesh.positions.slice(id*3,id*3+3));
    const [x,y,z]=[0,1,2].map(j=>(p[0][j]+p[1][j]+p[2][j])/3);
    assertClose(y,terrainHeight(x,z)+ROAD_LIFT+.012);
  }
});
test('marcações longitudinais não se sobrepõem às faixas de pedestres',()=>{
  const {edges,centers}=roadMarkingFootprints();
  const exclusions=indexFootprints([...roadFootprints(ROADS,.25),...layout.masks]);
  const tiles=surfaceTiles(indexFootprints([...edges,...centers]),exclusions);
  const masks=indexFootprints(layout.masks);
  for(const tile of tiles)for(const m of masks.get(tile.x+','+tile.z)?.entries??[])for(const poly of tile.polygons){
    assert.ok(polygonArea(intersectConvex(poly,m.polygon))<1e-7);
  }
});
test('ciclo verde, amarelo e vermelho total é determinístico e não libera ruas conflitantes',()=>{
  for(const plan of layout.junctionPlans){
    const start=-plan.offset;
    assert.equal(phaseAt(plan,start).state,'green');
    assert.equal(phaseAt(plan,start+SIGNAL_TIMING.green).state,'yellow');
    assert.equal(phaseAt(plan,start+SIGNAL_TIMING.green+SIGNAL_TIMING.yellow).state,'red');
    assert.equal(phaseAt(plan,start+19).group,plan.groups[1]);
    const duration=19*plan.groups.length;
    assert.deepEqual(phaseAt(plan,start),phaseAt(plan,start+duration));
    for(let t=-2;t<duration*2;t+=.125){
      const active=plan.groups.filter(id=>lightAt(plan,id,t)!=='red');
      assert.ok(active.length<=1);
      for(const road of plan.groups)assert.ok(['red','yellow','green'].includes(lightAt(plan,road,t)));
    }
  }
});
