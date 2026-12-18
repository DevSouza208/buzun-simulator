import {CITY_MODELS} from './city-models.js?v=0.0.29';
import {LANDSCAPE_MODELS} from './official-landscape.js?v=0.0.29';
import {facadeSize} from './city-access.js?v=0.0.29';
import {rectangle} from './city-layout.js?v=0.0.29';
import {polyBounds,indexBounds,chunksForBounds,intersectsRoad,createOfficialCityIndex} from './official-city-layout.js?v=0.0.29';
import {chunkAt,chunkKey} from './chunks.js?v=0.0.29';
import {isOfficialPaved} from './official-roads.js?v=0.0.29';
import {isOfficialLand,coastDistance} from './official-map.js?v=0.0.29';
import {intersectConvex} from './road-surface.js?v=0.0.29';

export const storageKey='buzun:official:edits:1';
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
    (o.type==='house'&&Number.isInteger(o.modelIndex)&&!!CITY_MODELS[o.modelIndex]||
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
export function createEdits(lots,network,state){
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
    const grades=new Map(),objects=new Map();
    for(const o of next.items){
      if(o.type!=='prop')indexBounds(grades,polyBounds(footprint(o,6)),o);
      const c=chunkAt(o.x,o.z),key=chunkKey(c.x,c.z);
      if(!objects.has(key))objects.set(key,[]);
      objects.get(key).push(o);
    }
    index.objects=objects;index.removed=removed;
    index.coveredByEdit=o=>{
      const c=chunkAt(o.x,o.z);
      return grades.get(chunkKey(c.x,c.z))?.some(shape=>gradeAt(shape,o.x,o.z)===1);
    };
    index.grade=(x,z,base)=>{
      if(!grades.size)return base;
      const c=chunkAt(x,z),list=grades.get(chunkKey(c.x,c.z));
      if(!list||isOfficialPaved(x,z,network)||coastDistance(x,z)<1)return base;
      let weight=0,target=base;
      for(const o of list){
        const w=gradeAt(o,x,z);
        if(w>=weight){weight=w;target=o.y;}
      }
      return base+(target-base)*weight;
    };
    index.clearAccess?.();
    state=next;
  }
  function check(o,player){
    if(!validEdit(o))return 'Posição inválida';
    const poly=footprint(o);
    if(![o,...poly].every(p=>isOfficialLand(p.x,p.z)&&coastDistance(p.x,p.z)>2))return 'Escolha terreno seco';
    if(o.type!=='prop'&&o.y<.7)return 'Eleve a base acima da água';
    if(intersectsRoad(poly,network))return 'Deixe a via livre';
    if(o.type==='house'&&intersectConvex(poly,rectangle(player.x,player.z,0,6,6)).length)return 'Muito perto do veículo';
    for(const k of chunksForBounds(polyBounds(poly)))for(const lot of index.collisionChunks.get(k)??[]){
      if(lot.id!==o.id&&intersectConvex(poly,lot.polygon).length)return 'Já existe uma construção aqui';
    }
    for(const item of state.items)if(item.id!==o.id&&item.type!=='house'&&intersectConvex(poly,footprint(item)).length)return 'Sobreposição com outra edição';
    return '';
  }
  apply(state);
  return {index,apply,check,get state(){return state;}};
}
