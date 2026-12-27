import {BLOCK_WALKS,WALK_WIDTH} from './block-walks.js?v=0.0.100';
import {fillFaces,snapEdge} from './walk-tools.js?v=0.0.100';
import {partsOf,projection} from './paving.js?v=0.0.100';
import {CITY_MODELS} from './city-models.js?v=0.0.100';
import {LANDSCAPE_MODELS} from './official-landscape.js?v=0.0.100';
import {facadeSize} from './city-access.js?v=0.0.100';
import {rectangle} from './city-layout.js?v=0.0.100';
import {polyBounds,indexBounds,chunksForBounds,intersectsRoad,createOfficialCityIndex} from './official-city-layout.js?v=0.0.100';
import {chunkAt,chunkKey} from './chunks.js?v=0.0.100';
import {isOfficialPaved} from './official-roads.js?v=0.0.100';
import {isOfficialLand,coastDistance} from './official-map.js?v=0.0.100';
import {intersectConvex,pointInConvex,subtractConvex} from './road-surface.js?v=0.0.100';

export const storageKey='buzun:enseada:edits:2';
export const props=Object.values(LANDSCAPE_MODELS);
export const keyOf=o=>o.id??('prop:'+o.x.toFixed(4)+':'+o.z.toFixed(4));
export function dimensions(o){
  if(o.type==='house')return facadeSize(CITY_MODELS[o.modelIndex]);
  if(o.type==='walk')return {width:o.width,depth:o.depth};
  return {width:1.6,depth:1.6};
}
export function footprint(o,extra=0){
  const {width,depth}=dimensions(o);
  return rectangle(o.x,o.z,o.yaw,width+2*extra,depth+2*extra);
}
export function validEdit(o){
  return o&&typeof o.id==='string'&&[o.x,o.z,o.yaw,o.y].every(Number.isFinite)&&
    Math.max(Math.abs(o.x),Math.abs(o.z))<3000&&Math.abs(o.y)<300&&
    (o.type==='path'&&Number.isFinite(o.width)&&o.width>=1&&o.width<=6&&Math.abs(o.y)<=3&&
      Array.isArray(o.points)&&o.points.length>=2&&[undefined,"fill","erase"].includes(o.mode)&&o.points.every(p=>p&&[p.x,p.y,p.z].every(Number.isFinite)&&Math.max(Math.abs(p.x),Math.abs(p.z))<3000&&Math.abs(p.y)<300)&&(o.mode!=="fill"||fillFaces(o.points).length>0)||
    o.type==='house'&&Number.isInteger(o.modelIndex)&&!!CITY_MODELS[o.modelIndex]||
    o.type==='prop'&&Number.isInteger(o.modelIndex)&&!!props[o.modelIndex]||
    o.type==='walk'&&o.width>=1&&o.width<=6&&o.depth>=1&&o.depth<=30&&[o.width,o.depth].every(Number.isFinite));
}
export function readEdits(text){
  const state=JSON.parse(text);
  if(state?.version!==1||!Array.isArray(state.items)||!state.items.every(validEdit)||
    !Array.isArray(state.removed)||!state.removed.every(id=>typeof id==='string'))throw Error('Mapa inválido');
  return state;
}
export function emptyEdits(){return {version:1,items:[],removed:[]};}
export function gradeAt(o,x,z){
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw),dx=x-o.x,dz=z-o.z;
  const {width,depth}=dimensions(o);
  const edge=Math.max(Math.abs(c*dx-s*dz)-width/2,Math.abs(s*dx+c*dz)-depth/2);
  const t=Math.min(1,Math.max(0,(edge-1.42)/4));
  return 1-t*t*(3-2*t);
}

// Generated footpaths share the editor's paving, door links and terrain
// support. Keep them out of the user's save and clip around local edits.
function blockParts(){
  return BLOCK_WALKS.flatMap((line,i)=>{
    const points=[];
    for(let j=0;j<line.length;j+=2)points.push({x:line[j],z:line[j+1]});
    return partsOf({type:'path',points,width:WALK_WIDTH,id:'block-'+i});
  });
}
export function createEdits(lots,network,state){
  const paths=blockParts();
  const index=createOfficialCityIndex(lots,network);
  let houses='';
  function apply(next){
    const removed=new Set(next.removed),manual=next.items.filter(o=>o.type==='house');
    const signature=JSON.stringify([next.removed.filter(id=>id.startsWith('official-lot-')),manual]);
    if(signature!==houses&&!!(houses||manual.length||removed.size)){
      const buildings=lots.filter(l=>!removed.has(l.id));
      for(const o of manual){
        const polygon=footprint(o),bounds=polyBounds(polygon);
        buildings.push({...o,...dimensions(o),manual:true,model:CITY_MODELS[o.modelIndex],polygon,bounds,
          lotPolygon:polygon,padBounds:polyBounds(footprint(o,6)),accessBounds:bounds,
          pad:o.y,base:o.y+.05,bottom:o.y-1,accesses:[]});
      }
      createOfficialCityIndex(buildings,network,index);
      houses=signature;
    }
    const grades=new Map(),objects=new Map(),paving=new Map(),erasers=new Map(),pathHalo=new Map();
    for(const o of next.items){
      if(o.type==='path'||o.type==='walk'){
        for(const part of partsOf(o)){
          const b=polyBounds(part.polygon);
          if(o.mode==="erase"){indexBounds(erasers,b,part);continue;}
          if(part.a!==part.b)indexBounds(pathHalo,{minX:b.minX-2,maxX:b.maxX+2,minZ:b.minZ-2,maxZ:b.maxZ+2},part);
          indexBounds(paving,b,part);
          indexBounds(grades,{minX:b.minX-5,maxX:b.maxX+5,minZ:b.minZ-5,maxZ:b.maxZ+5},part);
        }
        continue;
      }
      if(o.type==='house')indexBounds(grades,polyBounds(footprint(o,6)),o);
      const c=chunkAt(o.x,o.z),key=chunkKey(c.x,c.z);
      if(!objects.has(key))objects.set(key,[]);
      objects.get(key).push(o);
    }
    const masks=new Map(erasers);
    for(const o of next.items)if(o.type==='house'||o.type==='prop'){
      const polygon=footprint(o,.25);
      for(const key of chunksForBounds(polyBounds(polygon)))masks.set(key,[...(masks.get(key)??[]),{polygon}]);
    }
    for(const part of paths){
      const bounds=polyBounds(part.polygon);
      let pieces=[part.polygon];
      if(masks.size){
        const seen=new Set();
        for(const key of chunksForBounds(bounds))for(const mask of masks.get(key)??[]){
          if(seen.has(mask))continue;
          seen.add(mask);
          pieces=pieces.flatMap(p=>subtractConvex(p,mask.polygon));
        }
      }
      for(const polygon of pieces){
        const piece=polygon===part.polygon?part:{...part,polygon};
        const b=polygon===part.polygon?bounds:polyBounds(polygon);
        indexBounds(paving,b,piece);
        const halo={minX:b.minX-2,maxX:b.maxX+2,minZ:b.minZ-2,maxZ:b.maxZ+2};
        if(part.a!==part.b)indexBounds(pathHalo,halo,piece);
        indexBounds(grades,halo,piece);
      }
    }
    index.pathHalo=pathHalo;index.erasers=erasers;index.paving=paving;index.objects=objects;index.removed=removed;
    index.coveredByEdit=o=>{
      const c=chunkAt(o.x,o.z);
      return grades.get(chunkKey(c.x,c.z))?.some(shape=>shape.fill?pointInConvex(shape.polygon,o.x,o.z):shape.a?projection(shape,o.x,o.z).weight===1:gradeAt(shape,o.x,o.z)===1);
    };
    const hasPads=manual.length>0;
    index.grade=(x,z,base)=>{
      if(!hasPads)return base;
      const c=chunkAt(x,z),list=grades.get(chunkKey(c.x,c.z));
      if(!list||isOfficialPaved(x,z,network)||coastDistance(x,z)<1)return base;
      let weight=0,target=base;
      for(const o of list){
        // Pavement only masks vegetation. Only building pads change the relief.
        if(o.a)continue;
        const w=gradeAt(o,x,z);
        if(w>=weight){weight=w;target=o.y;}
      }
      return base+(target-base)*weight;
    };
    index.clearAccess?.();
    state=next;
  }
  function check(o,player){
    if(o.mode==='fill'&&!fillFaces(o.points).length)return 'Marque 3 a 128 pontos sem cruzar as bordas';
    if(!validEdit(o))return 'Posição inválida';
    if(o.type==='path'){
      let dry=false;
      for(const part of partsOf(o)){
        const poly=part.polygon;

        for(const p of poly){
          if(!isOfficialLand(p.x,p.z)||coastDistance(p.x,p.z)<2)return 'Escolha terreno seco';
          const c=chunkAt(p.x,p.z);
          if(!network.asphalt.get(chunkKey(c.x,c.z))?.some(e=>pointInConvex(e.polygon,p.x,p.z)))dry=true;
        }
        if(o.mode==="erase")continue;
        for(const k of chunksForBounds(polyBounds(poly)))for(const lot of index.collisionChunks.get(k)??[]){
          if(intersectConvex(poly,lot.polygon).length)return 'Desvie da construção ou reduza a largura';
        }
      }
      return dry?'':'O traçado já está sobre a via';
    }
    const poly=footprint(o);
    if(![o,...poly].every(p=>isOfficialLand(p.x,p.z)&&coastDistance(p.x,p.z)>2))return 'Escolha terreno seco';
    if(o.type==='house'&&o.y<.7)return 'Eleve a base acima da água';
    if(intersectsRoad(poly,network))return 'Deixe a via livre';
    if(o.type==='house'&&intersectConvex(poly,rectangle(player.x,player.z,0,6,6)).length)return 'Muito perto do veículo';
    for(const k of chunksForBounds(polyBounds(poly)))for(const lot of index.collisionChunks.get(k)??[]){
      if(lot.id!==o.id&&intersectConvex(poly,lot.polygon).length)return 'Já existe uma construção aqui';
    }
    for(const item of state.items)if(item.mode!=='erase'&&item.id!==o.id&&item.type!=='house'&&(item.type==='path'?partsOf(item).some(p=>intersectConvex(poly,p.polygon).length):intersectConvex(poly,footprint(item)).length))return 'Sobreposição com outra edição';
    return '';
  }
  function previewParts(o){
    return partsOf(o).flatMap(({polygon})=>{
      let pieces=[polygon];
      const seen=new Set();
      for(const key of chunksForBounds(polyBounds(polygon)))for(const road of network.asphalt.get(key)??[]){
        if(seen.has(road))continue;
        seen.add(road);
        pieces=pieces.flatMap(poly=>subtractConvex(poly,road.polygon));
      }
      return pieces;
    });
  }
  apply(state);
  return {index,apply,check,previewParts,snap:(p,id)=>snapEdge(p,network,index,id),get state(){return state;}};
}
