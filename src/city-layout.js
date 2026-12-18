// Lotes vetoriais em metros: geometria e colisão independentes de Three.js.
import { ROADS, roadLength, pointOnRoad, roadFootprints, terrainHeight } from './world.js?v=0.0.16';
import { indexFootprints, intersectConvex } from './road-surface.js?v=0.0.16';
import { chunkAt, chunkKey, CHUNK_SIZE } from './chunks.js?v=0.0.16';
import { CITY_MODELS } from './city-models.js?v=0.0.16';

export const SIDEWALK_WIDTH = 2;
export function rectangle(x,z,yaw,width,depth){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
    const a=u*width/2,b=v*depth/2;
    return {x:x+c*a+s*b,z:z-s*a+c*b};
  });
}
function bounds(poly){
  return {minX:Math.min(...poly.map(p=>p.x)),maxX:Math.max(...poly.map(p=>p.x)),
    minZ:Math.min(...poly.map(p=>p.z)),maxZ:Math.max(...poly.map(p=>p.z))};
}
function overlapsIndex(poly,index){
  const b=bounds(poly);
  for(let z=Math.floor(b.minZ);z<=Math.floor(b.maxZ);z++)for(let x=Math.floor(b.minX);x<=Math.floor(b.maxX);x++){
    for(const entry of index.get(x+','+z)?.entries??[])
      if(intersectConvex(poly,entry.polygon).length)return true;
  }
  return false;
}
// Setores declarativos de ocupação, não sorteados: cada região recebe
// somente seu catálogo. A ordem dá prioridade à zona industrial.
export const CITY_DISTRICTS=Object.freeze([
  {id:'industrial',name:'Distrito industrial',contains:(x,z)=>x<-65||(x<-57&&z<10)},
  {id:'commercial',name:'Centro comercial',contains:(x,z)=>z<-23||x>25},
  {id:'residential',name:'Bairro residencial',contains:()=>true},
]);
export function districtAt(x,z){return CITY_DISTRICTS.find(d=>d.contains(x,z)).id;}
const byCategory=Object.groupBy?Object.groupBy(CITY_MODELS,m=>m.category):
  CITY_MODELS.reduce((g,m)=>((g[m.category]??=[]).push(m),g),{});

export function createCityLayout(roads=ROADS,heightAt=terrainHeight){
  const lots=[],blocked=indexFootprints(roadFootprints(roads,SIDEWALK_WIDTH+.8));
  for(const road of roads){
    const length=roadLength(road);
    // Vagas candidatas por eixo: lotes ajustam a orientação à tangente.
    for(const side of [-1,1])for(let s=8;s<length-(road.closed?1:6);s+=11){
      const p=pointOnRoad(road,s),nx=-p.tz*side,nz=p.tx*side;
      const cat=districtAt(p.x+nx*12,p.z+nz*12),models=byCategory[cat];
      const start=(Math.round(s/11)+(side>0?2:0)+roads.indexOf(road))%models.length;
      for(let attempt=0;attempt<models.length;attempt++){
        const model=models[(start+attempt)%models.length];
        const setback=road.width/2+SIDEWALK_WIDTH+2.1+model.depth/2;
        const x=p.x+nx*setback,z=p.z+nz*setback,yaw=Math.atan2(-nx,-nz);
        if(districtAt(x,z)!==cat)continue;
        const polygon=rectangle(x,z,yaw,model.width,model.depth);
        const lotPolygon=rectangle(x,z,yaw,model.width+1.4,model.depth+1.4);
        if(overlapsIndex(lotPolygon,blocked)||
          lots.some(l=>intersectConvex(lotPolygon,l.lotPolygon).length))continue;
        // Base nivelada sobre toda a projeção, não apenas o centro.
        let low=Infinity,high=-Infinity;
        const c=Math.cos(yaw),r=Math.sin(yaw);
        const stepsX=Math.ceil(model.width),stepsZ=Math.ceil(model.depth);
        for(let i=0;i<=stepsX;i++)for(let j=0;j<=stepsZ;j++){
          const u=(i/stepsX-.5)*model.width,v=(j/stepsZ-.5)*model.depth;
          const h=heightAt(x+c*u+r*v,z-r*u+c*v);
          low=Math.min(low,h);high=Math.max(high,h);
        }
        if(high-low>2.4)continue;
        lots.push({id:road.id+':'+side+':'+s,roadId:road.id,model,x,z,yaw,polygon,lotPolygon,
          base:high+.12,bottom:low-.12,bounds:bounds(polygon)});
        break;
      }
    }
  }
  return lots;
}
export function indexCity(lots){
  const byChunk=new Map(),collisionChunks=new Map();
  function add(map,key,lot){if(!map.has(key))map.set(key,[]);map.get(key).push(lot);}
  for(const lot of lots){
    const {x,z}=chunkAt(lot.x,lot.z);
    add(byChunk,chunkKey(x,z),lot);
    const b=lot.bounds;
    for(let cz=Math.floor(b.minZ/CHUNK_SIZE);cz<=Math.floor(b.maxZ/CHUNK_SIZE);cz++)
      for(let cx=Math.floor(b.minX/CHUNK_SIZE);cx<=Math.floor(b.maxX/CHUNK_SIZE);cx++)add(collisionChunks,chunkKey(cx,cz),lot);
  }
  return {byChunk,collisionChunks};
}
// Carro atual: envelope de 1,82 × 3,66 m; consulta só chunks próximos.
export function collidesWithCity(index,x,z,yaw){
  const polygon=rectangle(x,z,-yaw,1.82,3.66),b=bounds(polygon);
  for(let cz=Math.floor(b.minZ/CHUNK_SIZE);cz<=Math.floor(b.maxZ/CHUNK_SIZE);cz++)
    for(let cx=Math.floor(b.minX/CHUNK_SIZE);cx<=Math.floor(b.maxX/CHUNK_SIZE);cx++)
      for(const lot of index.collisionChunks.get(chunkKey(cx,cz))??[]){
        const o=lot.bounds;
        if(b.maxX<o.minX||b.minX>o.maxX||b.maxZ<o.minZ||b.minZ>o.maxZ)continue;
        if(intersectConvex(polygon,lot.polygon).length)return true;
      }
  return false;
}
// Conserva a condução original; bloqueia o passo inválido sem teleporte,
// sem somar a distância que não foi percorrida.
export function stopAtBuilding(state,previous,index){
  if(!collidesWithCity(index,state.x,state.z,state.yaw))return false;
  Object.assign(state,{x:previous.x,z:previous.z,yaw:previous.yaw,distance:previous.distance,
    speed:0,yawRate:0,driveAcceleration:0,longitudinalAcceleration:0});
  return true;
}
