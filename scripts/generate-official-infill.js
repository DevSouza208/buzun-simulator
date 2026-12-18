// Deterministic neighbourhood infill. Chords subdivide buildable blocks;
// both endpoints attach to existing streets, never free-floating roads.
// Run before urban and lot generation (original ROAD_EDGES stay untouched).
import fs from 'node:fs';
import {createOfficialBasePaths} from '../src/official-roads.js';
import {sampleProfile,neighborhoodPath} from '../src/official-infill.js';
import {urbanZoneAt,isBuildingZone} from '../src/official-urban.js';
import {coastDistance,isOfficialLand,officialElevation} from '../src/official-map.js';
const base=createOfficialBasePaths(),parents=base.roads.slice(),links=[],cells=new Map(),cuts=parents.map(r=>[0,r.length]);
const CELL=48,MAX=580,quant=v=>Math.round(v*1000)/1000;
const key=(x,z)=>x+','+z;
function addRoad(r,index){
  for(let i=1;i<r.samples.length;i++){
    const a=r.samples[i-1],b=r.samples[i],seg={a,b,index,dx:b.x-a.x,dz:b.z-a.z};
    for(let x=Math.floor(Math.min(a.x,b.x)/CELL);x<=Math.floor(Math.max(a.x,b.x)/CELL);x++)
      for(let z=Math.floor(Math.min(a.z,b.z)/CELL);z<=Math.floor(Math.max(a.z,b.z)/CELL);z++){
        const k=key(x,z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(seg);
      }
  }
}
parents.forEach(addRoad);
function nearby(x,z){
  const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL),out=[];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)out.push(...(cells.get(key(cx+i,cz+j))??[]));
  return out;
}
function rayHit(p,dx,dz,origin){
  let hit=null,tMin=MAX+1;const seen=new Set();
  for(let k=0;k<=MAX+15;k+=CELL*.5){
    if(k>tMin+CELL)break;
    for(const e of nearby(p.x+dx*k,p.z+dz*k)){
      if(seen.has(e))continue;seen.add(e);
      const denom=dx*e.dz-dz*e.dx;if(Math.abs(denom)<1e-7)continue;
      const x=e.a.x-p.x,z=e.a.z-p.z,t=(x*e.dz-z*e.dx)/denom,u=(x*dz-z*dx)/denom;
      if(t<1.1||t>MAX||t>=tMin||u<-.00001||u>1.00001)continue;
      if(e.index===origin&&t<9)continue;
      const s=e.a.s+(e.b.s-e.a.s)*Math.max(0,Math.min(1,u));
      tMin=t;hit={index:e.index,s:quant(s),t,angle:Math.abs(denom)/Math.hypot(e.dx,e.dz)};
    }
  }
  return hit;
}
function validCut(i,s,min){return cuts[i].every(q=>Math.abs(q-s)>=min);}
function zoneOK(x,z){return isBuildingZone(urbanZoneAt(x,z))&&coastDistance(x,z)>12&&isOfficialLand(x,z);}
function distanceTo(e,x,z){
  const t=Math.max(0,Math.min(1,((x-e.a.x)*e.dx+(z-e.a.z)*e.dz)/(e.dx*e.dx+e.dz*e.dz||1)));
  return Math.hypot(x-e.a.x-e.dx*t,z-e.a.z-e.dz*t);
}
function evaluate(i,s,p,dx,dz,config){
  const h=rayHit(p,dx,dz,i);
  if(!h||h.index===i||h.t<config.minLen||h.t>config.maxLen||h.angle<.61||!validCut(h.index,h.s,config.junction))return null;
  const target=parents[h.index],q=sampleProfile(target,h.s),len=Math.hypot(q.x-p.x,q.z-p.z);
  if(Math.abs(p.y-q.y)/len>.112)return null;
  const nx=(q.z-p.z)/len,nz=-(q.x-p.x)/len;
  // Filter steeply approaching existing roads: plenty of space for their
  // sidewalks, intersection markings and the first row of buildings.
  let buildable=0,samples=0;
  for(let d=12;d<len-10;d+=10){
    const t=d/len,x=p.x+(q.x-p.x)*t,z=p.z+(q.z-p.z)*t;
    if(!zoneOK(x,z)||!zoneOK(x+nx*4.6,z+nz*4.6)||!zoneOK(x-nx*4.6,z-nz*4.6))return null;
    if(d>22&&len-d>22){
      samples++;if(zoneOK(x+nx*13,z+nz*13)&&zoneOK(x-nx*13,z-nz*13))buildable++;
      const y=p.y+(q.y-p.y)*t;if(Math.abs(officialElevation(x,z)-y)>36)return null;
      for(const e of nearby(x,z)){
        if(e.index===i&&d<40||e.index===h.index&&len-d<40)continue;
        if(distanceTo(e,x,z)<config.clear+(parents[e.index].width/2-3)*.6)return null;
      }
    }
  }
  if(samples&&buildable/samples<.78)return null;
  return {link:[i,quant(s),h.index,h.s],q,len,score:Math.min(len,220)-Math.max(0,len-220)*.27+h.angle*25};
}
let length=0;
const goal=153000;
const configs=[
  {step:90,minLen:93,maxLen:440,clear:37,junction:46},
  {step:68,minLen:78,maxLen:360,clear:31,junction:39},
  {step:56,minLen:68,maxLen:300,clear:28,junction:34},
  {step:46,minLen:58,maxLen:260,clear:25,junction:30},
  {step:42,minLen:57,maxLen:250,clear:24,junction:29},
  {step:65,minLen:90,maxLen:580,clear:25,junction:30},
  {step:37,minLen:48,maxLen:250,clear:21,junction:26},
  {step:32,minLen:43,maxLen:200,clear:19,junction:25}
];
for(let pass=0;pass<configs.length&&length<goal;pass++){
  const cfg=configs[pass],candidates=[];
  // Stagger origins across streets rather than drawing a global grid.
  for(let i=0;i<parents.length;i++){
    const r=parents[i],offset=(i*29+pass*13)%cfg.step;
    for(let s=cfg.junction+offset;s<r.length-cfg.junction;s+=cfg.step)candidates.push([i,quant(s)]);
    if(r.length>cfg.junction*2&&r.length<cfg.step+cfg.junction*2)candidates.push([i,quant(r.length/2)]);
  }
  const hash=(i,s)=>((Math.imul(i+123,73856093)^Math.imul(Math.round(s),19349663))>>>0);
  candidates.sort((a,b)=>hash(...a)-hash(...b));
  for(const [i,s] of candidates){
    if(length>=goal)break;
    const r=parents[i];if(!validCut(i,s,cfg.junction))continue;
    const p=sampleProfile(r,s),ortho=Math.atan2(p.tx,-p.tz);
    // Side order alternates with deterministic hash. Directions follow
    // the original block's orientation, with modest oblique alternatives.
    for(const side of hash(i,s)%2?[-1,1]:[1,-1]){
      if(!validCut(i,s,cfg.junction))break;
      let best=null;
      for(const degrees of [0,-14,14,-28,28,-42,42]){
        const ang=ortho+(side<0?Math.PI:0)+degrees*Math.PI/180,dx=Math.cos(ang),dz=Math.sin(ang);
        if(!zoneOK(p.x+dx*20,p.z+dz*20))continue;
        const candidate=evaluate(i,s,p,dx,dz,cfg);if(candidate&&(!best||candidate.score>best.score))best=candidate;
      }
      if(!best)continue;
      const [a,sa,b,sb]=best.link,road=neighborhoodPath(sampleProfile(parents[a],sa),sampleProfile(parents[b],sb),links.length);
      if(road.length<cfg.minLen||!validCut(b,sb,cfg.junction))continue;
      links.push(best.link);cuts[a].push(sa);cuts[b].push(sb);
      const index=parents.length;parents.push(road);cuts.push([0,road.length]);addRoad(road,index);length+=road.length;
    }
  }
  console.log('pass',pass+1,'streets',links.length,'total km',Math.round(length/100)/10);
}
fs.writeFileSync('src/official-infill-data.js','// Generated neighbourhood links: [parent road A, metres A, parent road B, metres B].\nexport const INFILL_LINKS = [\n'+links.map(x=>JSON.stringify(x)).join(',\n')+'\n];\n');
console.log({newRoads:links.length,lengthKm:length/1000,original:base.roads.length});
// QA visualization: roads and zone colors in the same metric projection.
const size=800,pixels=new Uint8Array(size*size*3);
const colors=[[61,137,179],[120,121,118],[72,73,78],[145,130,138],[179,157,128],[224,224,212],[99,156,107],[146,175,99],[122,180,130],[150,147,170],[115,148,169],[205,147,194],[233,211,145]];
for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const p=(z*size+x)*3,c=colors[urbanZoneAt(x/(size-1)*6000-3000,z/(size-1)*6000-3000)]??colors[1];pixels.set(c,p);
}
for(const r of parents)for(let i=1;i<r.samples.length;i++){
  const a=r.samples[i-1],b=r.samples[i],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/3));
  for(let j=0;j<=n;j++){const t=j/n,x=Math.round((a.x+(b.x-a.x)*t+3000)/6000*(size-1)),z=Math.round((a.z+(b.z-a.z)*t+3000)/6000*(size-1));if(x>=0&&x<size&&z>=0&&z<size)pixels.set(r.infill?[185,88,64]:r.kind==='avenue'?[49,60,77]:[88,88,85],(z*size+x)*3);}
}
fs.writeFileSync('/tmp/buzun-infill25.ppm',Buffer.concat([Buffer.from('P6\n'+size+' '+size+'\n255\n'),pixels]));
