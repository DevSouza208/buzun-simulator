import test from 'node:test';
import assert from 'node:assert/strict';
import {lodLevel,keepDetail,terrainLODIndices} from '../src/lod.js';
import {sampleChunk,createChunkStream} from '../src/chunks.js';
import {facade,towers} from '../src/orla.js';
import {suburbanModels} from '../src/residential.js';
import {skyline} from '../src/diagonal.js';

test('LOD distance has three levels and a stable transition band',()=>{
  assert.equal(lodLevel(0,0,0,0),0);
  assert.equal(lodLevel(0,0,100,0),1);
  assert.equal(lodLevel(0,0,200,0),2);
  assert.equal(lodLevel(0,0,100,0,0),0);
  assert.equal(lodLevel(0,0,100,0,1),1);
  assert.equal(lodLevel(-1,-1,-1,-1),0);
});
test('stream replaces detail progressively without unloading the resident chunk',()=>{
  const events=[],stream=createChunkStream({deferred:true,variant:lodLevel,
    create(x,z,data,level){const key=x+','+z;events.push(['create',key,level]);return {key,level};},
    dispose(o){events.push(['dispose',o.key,o.level]);}});
  stream.update(0,0,5);while(stream.pump()){}
  assert.equal(stream.size,121);assert.ok(stream.lodCounts.every(n=>n>0));
  events.length=0;
  stream.update(96,0,5);while(stream.pump()){}
  assert.equal(stream.size,121);assert.equal(stream.remaining,0);
  for(let i=0;i<events.length;i++)if(events[i][0]==='dispose'&&events[i-1]?.[1]===events[i][1]){
    assert.equal(events[i-1][0],'create');
    assert.notEqual(events[i-1][2],events[i][2]);
  }
  stream.update(900,900,5);while(stream.pump()){}
  assert.equal(stream.size,121);assert.equal(stream.lodCounts.reduce((a,b)=>a+b,0),121);
});
test('houses and towers retain their structural mass while shedding details',()=>{
  for(const m of [towers[9],skyline[2],suburbanModels[0],{...suburbanModels[0],hill:true,width:5,depth:9}]){
    const parts=[];
    facade(m,(x,y,z,w,h,d,color,finish,pitch,shape='box')=>parts.push({w,h,d,shape,finish,y:y-h/2}));
    const mid=parts.filter(p=>keepDetail(p,1,m)),far=parts.filter(p=>keepDetail(p,2,m));
    assert.ok(mid.length<=parts.length&&far.length<parts.length);
    assert.ok(far.includes(parts[0]));
    assert.ok(far.every(p=>[p.w,p.h,p.d].every(Number.isFinite)));
  }
});
test('terrain LOD cuts triangles and preserves every boundary edge',()=>{
  const {heights}=sampleChunk(0,0,(x,z)=>x*.1+z*.2);
  const tiers=[0,1,2].map(n=>terrainLODIndices(heights,n));
  assert.equal(tiers[0].length/3,2048);
  assert.equal(tiers[1].length/3,1024);
  assert.equal(tiers[2].length/3,512);
  for(const t of tiers){
    const edges=new Map();
    for(let i=0;i<t.length;i+=3)for(const [a,b] of [[t[i],t[i+1]],[t[i+1],t[i+2]],[t[i+2],t[i]]]){
      assert.ok(a>=0&&a<1089&&b>=0&&b<1089&&a!==b);
      const k=[Math.min(a,b),Math.max(a,b)].join(',');edges.set(k,(edges.get(k)??0)+1);
    }
    const borders=[...edges].filter(([,n])=>n===1);
    assert.equal(borders.length,128);
    for(const [key] of borders){
      const [a,b]=key.split(',').map(Number),ax=a%33,az=Math.floor(a/33),bx=b%33,bz=Math.floor(b/33);
      assert.ok((ax===bx&&(ax===0||ax===32)&&Math.abs(az-bz)===1)||(az===bz&&(az===0||az===32)&&Math.abs(ax-bx)===1));
    }
  }
  const sharp=sampleChunk(0,0,(x,z)=>x===5&&z===5?4:0).heights;
  assert.ok(terrainLODIndices(sharp,2).length>tiers[2].length);
});
