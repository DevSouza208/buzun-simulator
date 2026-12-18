// Deterministic offline frontage placement, using the original zoning and
// road-shaped terrain. No thousands of models are constructed at startup.
import fs from 'node:fs';
import {getOfficialNetwork,pointAtRoad,roadTerrainHeight,officialRoadBase} from '../src/official-roads.js';
import {officialDistrictAt,urbanZoneAt,isBuildingZone,ZONES} from '../src/official-urban.js';
import {CITY_MODELS} from '../src/city-models.js';
import {facadeSize} from '../src/city-access.js';
import {rectangle} from '../src/city-layout.js';
import {makeOfficialLot,intersectsRoad,indexBounds,chunksForBounds,polyBounds,LOT_RECORD_BYTES} from '../src/official-city-layout.js';
import {isOfficialLand,coastDistance} from '../src/official-map.js';
import {intersectConvex} from '../src/road-surface.js';
const n=getOfficialNetwork(),lots=[],records=[],occupied=new Map();
const models=Object.fromEntries(['residential','commercial','industrial'].map(k=>[k,CITY_MODELS.map((m,i)=>m.category===k?i:-1).filter(i=>i>=0)]));
const byType={residential:0,commercial:0,industrial:0};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const quant=v=>Math.round(v*10)/10;
function legal(p,category){
  const zone=urbanZoneAt(p.x,p.z);
  return isOfficialLand(p.x,p.z)&&coastDistance(p.x,p.z)>7&&isBuildingZone(zone)&&(category==='industrial'?zone===ZONES.industrial:zone!==ZONES.industrial);
}
for(let i=0;i<n.roads.length;i++){
  const r=n.roads[i];
  for(const side of [-1,1]){
    let s=quant(Math.max(5,n.nodes[r.a].radius+1));
    while(s<Math.min(r.length-5,r.length-n.nodes[r.b].radius-1)){
      const p=pointAtRoad(r,s),nx=-p.tz*side,nz=p.tx*side;
      const reach=r.width/2+r.sidewalk+7;
      const cat=officialDistrictAt(p.x+nx*reach,p.z+nz*reach,r.kind);
      if(!cat){s=quant(s+8);continue;}
      const island=p.x<-2100&&p.z>825,exclusive=p.x>1950&&p.z<-337.5;
      const spacing=cat==='industrial'?15:cat==='commercial'?10.4:(island||exclusive?12:8.2);
      const options=models[cat],offset=(Math.floor(s/spacing)+i*7+(side>0?2:0))%options.length;
      let placed=false;
      // Tall towers are less frequent than shops in central blocks.
      const order=Array.from({length:options.length},(_,k)=>options[(offset+k)%options.length]);
      if(cat==='commercial'&&(Math.floor(s/spacing)+i)%3!==0)order.sort((a,b)=>(CITY_MODELS[a].height>20)-(CITY_MODELS[b].height>20));
      attempt:for(const modelIndex of order){
        const model=CITY_MODELS[modelIndex],{width,depth}=facadeSize(model);
        for(const extra of [0,1.5,3.5]){
          const setback=quant(r.width/2+r.sidewalk+(cat==='industrial'?4.2:cat==='commercial'?2.8:3.0)+depth/2+extra);
          const x=p.x+nx*setback,z=p.z+nz*setback,yaw=Math.atan2(-nx,-nz);
          const footprint=rectangle(x,z,yaw,width+1.5,depth+1.5);
          const core=rectangle(x,z,yaw,width+1.1,depth+1.1);
          const actual=rectangle(x,z,yaw,width,depth);
          // Fine coastline/zone contours may intersect inside a large
          // footprint even when the four outer corners are valid.
          const check=[...footprint,...core,...actual,...core.map((q,k)=>({x:(q.x+core[(k+1)%4].x)/2,z:(q.z+core[(k+1)%4].z)/2}))];
          if(!legal({x,z},cat)||!check.every(q=>legal(q,cat)))continue;
          if(intersectsRoad(footprint,n))continue;
          const b=polyBounds(footprint),seen=new Set();let blocked=false;
          for(const key of chunksForBounds(b))for(const other of occupied.get(key)??[]){
            if(seen.has(other))continue;seen.add(other);
            if(intersectConvex(footprint,other).length){blocked=true;break;}
          }
          if(blocked)continue;
          const near=p=>({x:p.x+nx*(r.width/2+r.sidewalk-.16),z:p.z+nz*(r.width/2+r.sidewalk-.16)});
          const front=near(p),street=officialRoadBase(front.x,front.z,n);
          const h=roadTerrainHeight(x,z,n),pad=quant(clamp(street*.75+h*.25,street-.55,street+.7));
          const ground=footprint.map(q=>roadTerrainHeight(q.x,q.z,n));
          if(Math.max(...ground.map(y=>Math.abs(y-pad)))>(cat==='industrial'?4.1:3.2)||pad<.9)continue;
          const record={roadIndex:i,s,side,modelIndex,setback,pad};
          const lot=makeOfficialLot(n,record,lots.length);
          records.push(record);lots.push(lot);indexBounds(occupied,b,footprint);byType[cat]++;placed=true;
          s=quant(s+Math.max(spacing,width+1.55));break attempt;
        }
      }
      if(!placed)s=quant(s+Math.min(6,spacing*.55));
    }
  }
}
const data=Buffer.alloc(records.length*LOT_RECORD_BYTES);
records.forEach((r,i)=>{const p=i*LOT_RECORD_BYTES;data.writeUInt16LE(r.roadIndex,p);data.writeUInt16LE(Math.round(r.s*10),p+2);
  data.writeUInt8(r.modelIndex|(r.side<0?128:0),p+4);data.writeUInt16LE(Math.round(r.setback*10),p+5);data.writeUInt16LE(Math.round(r.pad*10),p+7);});
for(const stale of fs.readdirSync("src").filter(n=>/^official-lots-data-\d+\.js$/.test(n)))fs.unlinkSync("src/"+stale);
const parts=[];const chunkBytes=30000-(30000%LOT_RECORD_BYTES);
for(let i=0;i<data.length;i+=chunkBytes){
  const name='official-lots-data-'+parts.length,base=data.subarray(i,i+chunkBytes).toString('base64');
  const chunks=base.match(/.{1,120}/g);
  fs.writeFileSync('src/'+name+'.js','// Generated compact lot records.\nexport default '+chunks.map(s=>JSON.stringify(s)).join('\n  + ')+';\n');parts.push(name);
}
fs.writeFileSync('src/official-lots-data.js',parts.map((p,i)=>"import part"+i+" from './"+p+".js';").join('\n')+'\nexport const LOT_PARTS=['+parts.map((_,i)=>'part'+i).join(',')+'];\n');
console.log({lots:lots.length,byType,bytes:data.length,parts:parts.length});
