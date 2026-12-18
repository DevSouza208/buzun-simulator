import test from 'node:test';
import assert from 'node:assert/strict';
import {createEdits,emptyEdits,readEdits,gradeAt,footprint} from '../src/map-edits.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {officialCityTerrainHeight,decodeOfficialLots} from '../src/official-city-layout.js';
import {LOT_PARTS} from '../src/official-lots-data.js';
import {collidesWithCity} from '../src/city-layout.js';
const network=getOfficialNetwork(),lots=decodeOfficialLots(LOT_PARTS.join(''),network);
const editor=createEdits(lots,network,emptyEdits()),index=editor.index;
const height=(x,z)=>officialCityTerrainHeight(x,z,index,network);
test('placing pavement grades the same metric surface used by the vehicle, then restores it',()=>{
  const o={id:'user:1',type:'walk',x:0,z:0,y:2,yaw:.63,width:2,depth:8};
  const player={x:0,z:0};
  for(let x=160;x<500;x+=5){
    o.x=x;o.z=1420;if(!editor.check(o,player))break;
  }
  assert.equal(editor.check(o,player),'');
  const before=height(o.x,o.z);
  for(const delta of [-.75,.75]){
    o.y=before+delta;
    editor.apply(readEdits(JSON.stringify({...emptyEdits(),items:[o]})));
    for(const p of [o,...footprint(o)])assert.ok(Math.abs(height(p.x,p.z)-o.y)<.001);
    assert.equal(gradeAt(o,o.x+20,o.z),0);
    assert.equal(editor.check({...o,id:'user:2'},player),'Sobreposição com outra edição');
    editor.apply(emptyEdits());assert.equal(height(o.x,o.z),before);
  }
});
test('moving a generated building updates selection and collision indices and can be undone',()=>{
  const lot=lots.find(l=>l.model.category==='residential');
  const probe=(x,z)=>collidesWithCity(index,x,z,0,{width:1,length:1});
  assert.ok(probe(lot.x,lot.z));
  const o={id:lot.id,type:'house',modelIndex:lot.modelIndex,x:0,z:1420,y:2,yaw:0};
  for(let x=100;x<1000;x+=4){o.x=x;if(!editor.check(o,{x:0,z:0}))break;}
  assert.equal(editor.check(o,{x:0,z:0}),'');
  o.y=height(o.x,o.z);
  editor.apply({version:1,removed:[lot.id],items:[o]});
  assert.ok(!probe(lot.x,lot.z));assert.ok(probe(o.x,o.z));
  editor.apply(emptyEdits());
  assert.ok(probe(lot.x,lot.z));assert.ok(!probe(o.x,o.z));
});
test('corrupt local map edits fail validation',()=>{
  assert.throws(()=>readEdits('{"version":1,"items":[{}],"removed":[]}'));
});
