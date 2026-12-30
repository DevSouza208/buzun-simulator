import {miranteLandmarks,miranteTargets,encostaLandmarks,encostaTargets} from './mirante-landmarks.js?v=0.0.188';
import {plazaRadius,plazaPoint} from './plaza-roundabout.js?v=0.0.188';
import {skyline} from './diagonal.js?v=0.0.188';
import {suburbanModels,yardTreeFor} from './residential.js?v=0.0.188';
import {shopTerraces} from './shop-design.js?v=0.0.188';
import {canalDistance} from './canal-avenues.js?v=0.0.188';
import {siteParts,frontages,towers} from './orla.js?v=0.0.188';
import {doorLink} from './door-links.js?v=0.0.188';
import {alleyHeight,projection} from './paving.js?v=0.0.188';
import {coastDistance,constrainCoast} from './official-map.js?v=0.0.188';
// Fixed metric lots for the authored road network. Low-cost CPU descriptors;
// buildings, pads and entrances are rendered only in the active chunks.
import {ORLA_CATALOG as CITY_MODELS} from './orla-catalog.js?v=0.0.188';
import {rectangle,indexCity} from './city-layout.js?v=0.0.188';
import {facadeSize,localToWorld} from './city-access.js?v=0.0.188';
import {addCurbCut,officialDrivingHeight,officialRoadBase,sidewalkBase,PAVEMENT_LIFT,pointAtRoad,roadTerrainElevation,isOfficialPaved} from './official-roads.js?v=0.0.188';
import {chunkAt,chunkKey,CHUNK_SIZE} from './chunks.js?v=0.0.188';
import {intersectConvex,pointInConvex,subtractConvex,polygonArea} from './road-surface.js?v=0.0.188';

export const LOT_RECORD_BYTES=9;
const PAD_MARGIN=.75,PAD_BLEND=4.5;
const clamp01=v=>Math.max(0,Math.min(1,v));
const smooth=v=>{v=clamp01(v);return v*v*(3-2*v);};
export function polyBounds(poly){
  return {minX:Math.min(...poly.map(p=>p.x)),maxX:Math.max(...poly.map(p=>p.x)),minZ:Math.min(...poly.map(p=>p.z)),maxZ:Math.max(...poly.map(p=>p.z))};
}
export function chunksForBounds(b){
  const keys=[];
  for(let z=Math.floor(b.minZ/CHUNK_SIZE);z<=Math.floor(b.maxZ/CHUNK_SIZE);z++)
    for(let x=Math.floor(b.minX/CHUNK_SIZE);x<=Math.floor(b.maxX/CHUNK_SIZE);x++)keys.push(chunkKey(x,z));
  return keys;
}
export function indexBounds(index,b,item){
  for(const key of chunksForBounds(b)){if(!index.has(key))index.set(key,[]);index.get(key).push(item);}
}
export function intersectsRoad(poly,network){
  const seen=new Set();
  for(const key of chunksForBounds(polyBounds(poly)))for(const e of network.sidewalk.get(key)??[]){
    if(seen.has(e))continue;seen.add(e);
    if(intersectConvex(poly,e.polygon).length)return true;
  }
  return false;
}
function intersectsNewAvenue(poly,network,onlySlip=false){
  for(const key of chunksForBounds(polyBounds(poly)))for(const e of network.segments.get(key)??[]){
    if((e.road.oneWay||!onlySlip&&e.road.kind==='arterial')&&intersectConvex(poly,e.polygon).length)return true;
  }
  return false;
}
// Module URLs can coexist temporarily during a Pages deployment. Match
// authored models by their stable IDs, not JS object identity.
const modelIndices=new Map(CITY_MODELS.map((model,i)=>[model.id,i]));
export function beachfrontLots(network,records){
  const base=records??frontages();
  const lots=base.map((record,id)=>makeOfficialLot(network,{...record,modelIndex:modelIndices.get(record.model.id)??-1},record.id??id))
    .filter(l=>l.lotPolygon.every(p=>canalDistance(p.x,p.z)>2)&&!intersectsNewAvenue(l.lotPolygon,network)
      &&!intersectsNewAvenue(rectangle(l.x,l.z,l.yaw,l.width+6,l.depth+6),network,true));
  const streetOverlap=l=>chunksForBounds(polyBounds(l.lotPolygon)).some(key=>
    (network.segments.get(key)??[]).some(e=>(e.road.residentialStreet||e.road.suburb||e.road.hill||e.road.phase2District)&&intersectConvex(l.lotPolygon,e.polygon).length));
  // Only the buildings physically in the way of the new street are removed.
  const existing=lots.filter(l=>!streetOverlap(l)&&!(l.roadId==='road-2'&&l.s<125&&intersectsRoad(l.lotPolygon,network))&&
    (!network.roundabout||plazaRadius(l.x,l.z)>110||!intersectsRoad(l.lotPolygon,network)));
  // Make the square a continuous luminous commercial district, including
  // both sides of the previously empty Ipês approaches.
  if(network.roundabout){
    const near=existing.filter(l=>plazaRadius(l.x,l.z)<200);
    for(const lot of near)if(lot.model.category==='commercial'&&lot.model.modular&&!lot.model.footprint&&plazaRadius(lot.x,lot.z)<145){
      lot.screen=lot.screen??((Math.round(lot.s)+lot.roadIndex*3)%8);lot.plazaLighting=true;
    }
    const arms=network.nodes[3].roads;
    for(const road of arms){
      const roadIndex=network.roads.indexOf(road),start=road.a===3;
      for(const side of [-1,1])for(let j=0;j<5;j++){
        const d=66+j*21.35,s=start?d:road.length-d;
        const model={...skyline[(roadIndex*3+j+(side>0?2:0))%skyline.length],lotMargin:.08};
        const p=pointAtRoad(road,s),setback=road.width/2+road.sidewalk+.5+model.depth/2;
        const x=p.x-p.tz*side*setback,z=p.z+p.tx*side*setback;
        const pad=roadTerrainElevation(x,z,network);
        const l=makeOfficialLot(network,{roadIndex,s,side,model,modelIndex:modelIndices.get(model.id),setback,pad,shop:(roadIndex+j+4)%12,screen:(roadIndex+j+(side>0?3:0))%8},'plaza-'+road.id+'-'+side+'-'+j);
        if(intersectsRoad(l.lotPolygon,network)||near.some(q=>intersectConvex(l.lotPolygon,q.lotPolygon).length))continue;
        l.plazaLighting=true;existing.push(l);near.push(l);
      }
    }
    // Fill irregular corner parcels from the circular sidewalk outwards.
    // Each footprint must fit between the actual approach and nearby towers.
    corner:for(let i=0;i<48;i++){
      const a=i*Math.PI/24;
      for(const depth of [14,11])for(const r of [44+depth/2,48+depth/2]){
        const p=plazaPoint(a,r),base=towers[(i*5)%towers.length];
        const model={...base,width:depth===14?14:10,depth,lotMargin:.08,
          entrances:[{x:0,z:depth/2,width:1.8,sill:.06,kind:'pedestrian'}]};
        let nearest=null;
        for(const road of arms)for(const q of road.samples){
          const dist=Math.hypot(q.x-p.x,q.z-p.z);
          if(!nearest||dist<nearest.dist)nearest={road,q,dist};
        }
        const {road,q}=nearest,roadIndex=network.roads.indexOf(road);
        const l=makeOfficialLot(network,{roadIndex,s:q.s,side:1,modelIndex:modelIndices.get(model.id),model,
          setback:nearest.dist,pad:roadTerrainElevation(p.x,p.z,network),shop:i%12,screen:i%8,
          placement:{...p,yaw:Math.atan2(-Math.cos(a),-Math.sin(a))}},'plaza-corner-'+i);
        if(intersectsRoad(l.lotPolygon,network)||near.some(n=>intersectConvex(l.lotPolygon,n.lotPolygon).length))continue;
        l.plazaLighting=true;existing.push(l);near.push(l);continue corner;
      }
    }
  }
  // The four commercial corner parcels on Flores should reach the local
  // junction instead of ending with a broad lawn. Keep their far wall and
  // frontage fixed; grow only the end facing Enseadas until the curb binds.
  const avenue=network.roads[2],junction=network.trafficJunctions.find(j=>j.roadId===avenue.id&&!network.nodes[j.nodeId].suburb);
  if(junction)for(const side of [-1,1])for(const direction of [-1,1]){
    const station=junction.s;
    const corner=existing.filter(l=>l.roadId===avenue.id&&l.side===side&&l.model.category==='commercial'&&!l.model.footprint&&
      Math.sign(l.s-station)===direction).sort((a,b)=>Math.abs(a.s-station)-Math.abs(b.s-station))[0];
    if(!corner||Math.abs(corner.s-station)>38)continue;
    let best=corner;
    for(let extra=.25;extra<=12;extra+=.25){
      const model={...corner.model,width:corner.width+extra};
      const s=corner.s-direction*extra/2;
      const p=pointAtRoad(avenue,s),setback=Math.hypot(corner.x-pointAtRoad(avenue,corner.s).x,corner.z-pointAtRoad(avenue,corner.s).z);
      const l=makeOfficialLot(network,{roadIndex:corner.roadIndex,s,side,model,modelIndex:corner.modelIndex,
        setback,pad:corner.pad,shop:corner.shop,screen:corner.screen},corner.id.slice('official-lot-'.length));
      if(intersectsRoad(l.lotPolygon,network)||existing.some(q=>q!==corner&&intersectConvex(l.lotPolygon,q.lotPolygon).length))break;
      best=l;
    }
    if(best!==corner){best.plazaLighting=corner.plazaLighting;existing[existing.indexOf(corner)]=best;}
  }
  const occupied=new Map();
  for(const lot of existing)indexBounds(occupied,polyBounds(lot.lotPolygon),lot);
  const out=[...existing];
  // Continuous, narrow urban parcels along ALL residential streets, not just
  // the new western grid. Fit to the actual street envelope and existing
  // buildings; on short corner parcels reduce the depth before leaving a gap.
  const solids=siteParts().filter(p=>p.solid&&p.z<0).map(p=>({polygon:rectangle(p.x,p.z,p.yaw??0,p.w,p.d)}));
  for(const solid of solids)indexBounds(occupied,polyBounds(solid.polygon),{lotPolygon:solid.polygon});
  // Continue the mixed-use frontage outward from Praça da Luz on Ipês.
  // Ground-floor businesses and mid-rise buildings form a dense transition
  // between the luminous core and the future residential blocks.
  for(const road of network.roads.filter(r=>r.name==='Avenida dos Ipês'&&(r.a===3||r.b===3))){
    const roadIndex=network.roads.indexOf(road),edge=road.width/2+road.sidewalk;
    const start=road.a===3,limit=Math.min(road.length-20,360);
    for(const side of [-1,1]){
      let d=145,i=0;
      while(d+10<limit){
        const width=[12,15,16,11,14][(i+roadIndex)%5],depth=[12,14,12.5][i%3];
        const template=towers[(i*3+roadIndex+(side>0?5:0))%towers.length];
        const floors=2+(i+roadIndex)%4;
        const model={...template,width,depth,floors,height:4+floors*3,lotMargin:.06,
          entrances:[{x:0,z:depth/2,width:1.8,sill:.06,kind:'pedestrian'}]};
        const station=start?d+width/2:road.length-d-width/2,p=pointAtRoad(road,station);
        const setback=edge+.25+depth/2;
        const dock={x:p.x-p.tz*side*(edge-.2),z:p.z+p.tx*side*(edge-.2)};
        const pad=officialDrivingHeight(dock.x,dock.z,network)-.17;
        const lot=makeOfficialLot(network,{roadIndex,s:station,side,model,modelIndex:modelIndices.get(model.id),setback,pad,shop:(i+roadIndex)%12},'ipes-miolo-'+road.id+'-'+side+'-'+i);
        const clear=lot.lotPolygon.every(q=>coastDistance(q.x,q.z)>4)&&!intersectsRoad(lot.lotPolygon,network)&&
          !chunksForBounds(polyBounds(lot.lotPolygon)).some(key=>(occupied.get(key)??[]).some(q=>intersectConvex(lot.lotPolygon,q.lotPolygon).length));
        if(clear){out.push(lot);indexBounds(occupied,polyBounds(lot.lotPolygon),lot);d+=width+.20;}
        else d+=.65;
        i++;
      }
    }
  }
  // Reserve public and commercial parcels before housing so the block
  // remains contiguous and all landmarks connect to an actual sidewalk.
  for(const [i,model] of miranteLandmarks.entries()){
    const [tx,tz]=miranteTargets[i],candidates=[];
    if(model.landmark==='court'){
      const roadIndex=network.roads.findIndex(r=>r.id==='road-32'),road=network.roads[roadIndex];
      const lot=makeOfficialLot(network,{roadIndex,s:68,side:1,model,modelIndex:modelIndices.get(model.id),
        setback:road.width/2+road.sidewalk+.65+model.depth/2,pad:22.065},model.id);
      if(!intersectsRoad(lot.lotPolygon,network)){out.push(lot);indexBounds(occupied,polyBounds(lot.lotPolygon),lot);continue;}
    }
    for(const road of network.roads.filter(r=>r.hill&&!r.hillInfill)){
      const roadIndex=network.roads.indexOf(road),edge=road.width/2+road.sidewalk;
      for(let s=model.width/2+5;s<road.length-model.width/2-5;s+=2)for(const side of [-1,1]){
        const p=pointAtRoad(road,s),setback=edge+.65+model.depth/2;
        const dock={x:p.x-p.tz*side*(edge-.25),z:p.z+p.tx*side*(edge-.25)};
        const pad=officialDrivingHeight(dock.x,dock.z,network)-.14;
        const lot=makeOfficialLot(network,{roadIndex,s,side,modelIndex:modelIndices.get(model.id),model,setback,pad},model.id);
        const distance=Math.hypot(lot.x-tx,lot.z-tz);
        if(distance>120||intersectsRoad(lot.lotPolygon,network))continue;
        if(chunksForBounds(polyBounds(lot.lotPolygon)).some(key=>(occupied.get(key)??[]).some(q=>intersectConvex(lot.lotPolygon,q.lotPolygon).length)))continue;
        const heights=lot.polygon.map(q=>roadTerrainElevation(q.x,q.z,network));
        const relief=Math.max(...heights)-Math.min(...heights);
        if(relief>6||lot.polygon.some(q=>coastDistance(q.x,q.z)<3))continue;
        // Keep the broad athletic slab away from sharper bends.
        const a=pointAtRoad(road,s-model.width/2),b=pointAtRoad(road,s+model.width/2);
        if(a.tx*b.tx+a.tz*b.tz<.93)continue;
        candidates.push({lot,score:distance+relief*8});
      }
    }
    candidates.sort((a,b)=>a.score-b.score);
    const lot=candidates[0]?.lot;
    if(lot){out.push(lot);indexBounds(occupied,polyBounds(lot.lotPolygon),lot);}
  }
  // A house facing the end of a narrow street, not a rounded turning plaza.
  const free=lot=>!intersectsRoad(lot.lotPolygon,network)&&lot.lotPolygon.every(q=>coastDistance(q.x,q.z)>3&&canalDistance(q.x,q.z)>2)&&
    !chunksForBounds(polyBounds(lot.lotPolygon)).some(key=>(occupied.get(key)??[]).some(q=>intersectConvex(lot.lotPolygon,q.lotPolygon).length));
  // Through-lots where upper and lower streets almost meet: a single
  // hillside dwelling with a doorway at each street's level.
  for(const road of network.roads.filter(r=>r.hillInfill&&!r.pedestrian&&r.id!=='mirante-infill-2'||r.hill&&!r.hillInfill&&r.samples.some(p=>p.x<-440))){
    const roadIndex=network.roads.indexOf(road),edge=road.width/2+road.sidewalk;
    let placed=false;
    for(let s=12;s<road.length-9&&!placed;s+=2)for(const side of [-1,1]){
      if(placed)break;
      const p=pointAtRoad(road,s),nx=-p.tz*side,nz=p.tx*side;
      for(const width of [7.4,6.8,5.6])for(let depth=5.6;depth<=17&&!placed;depth+=.3){
        const dock={x:p.x+nx*(edge-.25),z:p.z+nz*(edge-.25)};
        const rear={x:p.x+nx*(edge+.18+depth+.45),z:p.z+nz*(edge+.18+depth+.45)};
        if(!isOfficialPaved(rear.x,rear.z,network))continue;
        const pad=officialDrivingHeight(dock.x,dock.z,network)-.14,base=pad+.12;
        const lower=base-officialDrivingHeight(rear.x,rear.z,network)+.025;
        if(lower<2.15||lower>3.15)continue;
        const model={...suburbanModels[3],width,depth,hill:true,throughHouse:true,splitLevel:lower,
          style:4,wall:0xc3a080,floors:1,height:4.15,lotMargin:.015,
          entrances:[{x:-width*.29,z:depth/2-.08,width:.95,sill:.02,kind:'pedestrian'},
            {x:0,z:-depth/2+.02,width:.95,sill:-lower+.02,rear:true,kind:'pedestrian'}]};
        const l=makeOfficialLot(network,{roadIndex,s,side,model,setback:edge+.18+depth/2,pad,modelIndex:modelIndices.get(model.id)},'duas-ruas-'+road.id);
        if(!free(l))continue;
        // Require both door approaches to land on real sidewalks.
        const provisional={paving:new Map(),erasers:new Map()};
        const links=model.entrances.map(d=>doorLink(l,d,provisional,network,(x,z)=>roadTerrainElevation(x,z,network)));
        if(links.some(a=>!a||a.slope>.5))continue;
        out.push(l);indexBounds(occupied,polyBounds(l.lotPolygon),l);placed=true;
      }
    }
  }
  for(const road of network.roads.filter(r=>r.hillInfill&&!r.pedestrian)){
    const roadIndex=network.roads.indexOf(road),p=pointAtRoad(road,road.length),template=suburbanModels[3];
    for(const [width,depth] of [[8.2,9],[7,8],[5.2,6],[4.2,5]]){
      const setback=3+road.sidewalk+.18+depth/2;
      const pose={x:p.x+p.tx*setback,z:p.z+p.tz*setback,yaw:Math.atan2(-p.tx,-p.tz)};
      const dock={x:p.x+p.tx*(3+road.sidewalk-.25),z:p.z+p.tz*(3+road.sidewalk-.25)};
      const pad=officialDrivingHeight(dock.x,dock.z,network)-.14;
      const variant=Number(road.id.split('-').at(-1))%6;
      const floors=[2,1,2,3,1,2][variant];
      const model={...template,width,depth,hill:true,terminalHouse:true,terminalVariant:variant,
        style:[4,3,8,1,6,2][variant],wall:[0xc6b49d,0xa6bcb0,0xc38d73,0xb5a9a0,0xe1c79d,0xaabaac][variant],
        floors,height:floors*2.9+1.25,lotMargin:.015,entrances:[{x:-width*.29,z:depth/2-.08,width:.95,sill:.02,kind:'pedestrian'}]};
      const l=makeOfficialLot(network,{roadIndex,s:road.length,side:1,model,setback,pad,modelIndex:modelIndices.get(model.id),placement:pose},'terminal-'+road.id);
      if(!free(l))continue;
      out.push(l);indexBounds(occupied,polyBounds(l.lotPolygon),l);break;
    }
  }
  // Reserve street-facing parcels on Luz before the interior of Jardim.
  // A curb chord defines the actual facade; the rear follows the parcel
  // boundaries and is clipped against neighbouring land and public space.
  const parcelQuery=(poly,map)=>[...new Set(chunksForBounds(polyBounds(poly)).flatMap(k=>map.get(k)??[]))];
  const emptyPaving={paving:new Map(),erasers:new Map()};
  function frontageParcel(road,side,s,width,depth,seed,avenue=false){
    const edge=road.width/2+road.sidewalk,roadIndex=network.roads.indexOf(road);
    const at=(station,offset)=>{
      const p=pointAtRoad(road,station);return {x:p.x-p.tz*side*offset,z:p.z+p.tx*side*offset};
    };
    const start=s-width/2,end=s+width/2;
    if(start<.25||end>road.length-.25)return null;
    const a=at(start,edge+.18),b=at(end,edge+.18);
    const dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz);
    if(span<3)return null;
    const nx=-dz/span*side,nz=dx/span*side;
    const yaw=Math.atan2(-nx,-nz),front={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
    const pose={x:front.x+nx*depth/2,z:front.z+nz*depth/2,yaw};
    const c=Math.cos(yaw),t=Math.sin(yaw);
    const local=q=>[c*(q.x-pose.x)-t*(q.z-pose.z),t*(q.x-pose.x)+c*(q.z-pose.z)];
    let original=[a,b,at(end,edge+.18+depth),at(start,edge+.18+depth)];
    if(polygonArea(original)<0)original.reverse();
    // Reject folded quadrilaterals on very sharp bends.
    if(original.some((v,i)=>{
      const u=original[(i+3)%4],w=original[(i+1)%4];
      return (v.x-u.x)*(w.z-v.z)-(v.z-u.z)*(w.x-v.x)<-1e-5;
    }))return null;
    const frontage=poly=>{
      const points=poly.map(local).filter(q=>Math.abs(q[1]-depth/2)<.035).map(q=>q[0]);
      return points.length>=2?[Math.min(...points),Math.max(...points)]:[0,0];
    };
    let poly=original;
    for(const obstacle of [...parcelQuery(original,network.sidewalk).map(q=>q.polygon),...parcelQuery(original,occupied).map(q=>q.lotPolygon)]){
      if(!intersectConvex(poly,obstacle).length)continue;
      poly=subtractConvex(poly,obstacle).filter(q=>{
        const [a,b]=frontage(q);return b-a>=3.1&&polygonArea(q)>=12;
      }).sort((a,b)=>polygonArea(b)-polygonArea(a))[0]??[];
      if(!poly.length)return null;
    }
    const [left,right]=frontage(poly);
    if(right-left<3.1||polygonArea(poly)<12)return null;
    const doorX=left+.70,dock=localToWorld(pose,doorX,depth/2+.40);
    const pad=officialDrivingHeight(dock.x,dock.z,network)-.14;
    const footprint=poly.map(local),floors=avenue?[2,3,2,4,1,3][seed%6]:road.encosta?[1,2,1,2,3,1][seed%6]:1+seed%3;
    const template=suburbanModels[seed%suburbanModels.length];
    const model={...template,suburban:false,urbanFrontage:true,avenueFrontage:avenue,irregular:true,
      width:Math.max(span,...footprint.map(q=>Math.abs(q[0])*2)),depth,footprint,collisionFootprint:footprint,
      lotMargin:0,floors,height:floors*2.9+.32,frontSpan:[left,right],
      residentialKind:floors>=3?'apartment':'townhouse',streetShop:(avenue||road.encosta&&road.character==='misto')&&seed%3===1&&right-left>5.6,
      entrances:[{x:doorX,z:depth/2-.025,width:.9,sill:.02,kind:'pedestrian'}]};
    const center=pointAtRoad(road,s),setback=Math.hypot(pose.x-center.x,pose.z-center.z);
    const lot=makeOfficialLot(network,{roadIndex,s,side,model,setback,pad,placement:pose,modelIndex:modelIndices.get(model.id)},'frente-'+road.id+'-'+side+'-'+seed);
    if(!free(lot))return null;
    const link=doorLink(lot,model.entrances[0],emptyPaving,network,()=>pad);
    if(!link||link.slope>.4||link.polygons.some(q=>parcelQuery(q,occupied).some(o=>intersectConvex(q,o.lotPolygon).length)))return null;
    return lot;
  }
  const luz=network.roads.find(r=>r.id==='road-3');
  if(luz&&network.roads.some(r=>r.phase2District==='jardim-flores')){
    let station=175,seed=0;
    while(station<luz.length-32){
      let lot=null,used=0;
      for(const width of [[10,8,12,7,9][seed%5],6,4.2]){
        for(const depth of [14,11,8,5.5]){
          lot=frontageParcel(luz,1,station+width/2,width,depth,seed,true);
          if(lot){used=width;break;}
        }
        if(lot)break;
      }
      if(lot){out.push(lot);indexBounds(occupied,polyBounds(lot.lotPolygon),lot);station+=used+.025;}
      else station+=.5;
      seed++;
    }
  }
  // A real frontage on the west side of Flores, not the backs of the
  // new Encosta houses. Respect all existing towers and avenue crossings.
  const flores=network.roads.find(r=>r.id==='road-2');
  if(flores&&network.roads.some(r=>r.encosta)){
    let s=345,seed=0;
    while(s<494){
      let found=null,used=0;
      for(const width of [10,7,4.2]){
        for(const depth of [12,8,5.5]){
          found=frontageParcel(flores,-1,s+width/2,width,depth,seed,true);
          if(found){used=width;break;}
        }
        if(found)break;
      }
      if(found){
        found.model={...found.model,encostaAvenue:true};
        out.push(found);indexBounds(occupied,polyBounds(found.lotPolygon),found);s+=used+.035;
      }else s+=.6;
      seed++;
    }
  }
  // Reserve the public square and shops BEFORE the continuous housing.
  // Their exact lot follows the nearest accessible curb, not a random lawn.
  for(const [i,model] of encostaLandmarks.entries()){
    const [tx,tz]=encostaTargets[i],candidates=[];
    for(const road of network.roads.filter(r=>r.encosta)){
      const roadIndex=network.roads.indexOf(road),edge=road.width/2+road.sidewalk;
      for(let s=model.width/2+5;s<road.length-model.width/2-5;s+=1.5)for(const side of [-1,1]){
        const p=pointAtRoad(road,s),setback=edge+.45+model.depth/2,dock=pointAtRoad(road,s);
        const pad=officialDrivingHeight(dock.x-dock.tz*side*(edge-.25),dock.z+dock.tx*side*(edge-.25),network)-.14;
        const lot=makeOfficialLot(network,{roadIndex,s,side,model,modelIndex:modelIndices.get(model.id),setback,pad},model.id);
        const d=Math.hypot(lot.x-tx,lot.z-tz);
        if(d>75||!free(lot))continue;
        const a=pointAtRoad(road,s-model.width/2),b=pointAtRoad(road,s+model.width/2);
        if(a.tx*b.tx+a.tz*b.tz<.97)continue;
        const hs=lot.polygon.map(q=>roadTerrainElevation(q.x,q.z,network));
        const relief=Math.max(...hs)-Math.min(...hs);if(relief>3.0)continue;
        const link=doorLink(lot,model.entrances[0],emptyPaving,network,()=>pad);
        if(link&&link.slope<.4)candidates.push({lot,score:d+relief*8});
      }
    }
    candidates.sort((a,b)=>a.score-b.score);
    const best=candidates[0]?.lot;
    if(best){out.push(best);indexBounds(occupied,polyBounds(best.lotPolygon),best);}
  }
  const streets=network.roads.filter(r=>(r.residentialStreet||r.suburb||r.hill||r.phase2District)&&(!r.pedestrian||r.homes)).sort((a,b)=>Number(!!b.pedestrian)-Number(!!a.pedestrian)||Number(b.id==='mirante-infill-5')-Number(a.id==='mirante-infill-5')||Number(!!b.hillInfill)-Number(!!a.hillInfill));
  for(const road of streets){
    const roadIndex=network.roads.indexOf(road);
    for(const side of [-1,1]){
      const seaSide=road.residentialStreet&&side===1;
      const offset=road.width/2+road.sidewalk;
      let s=.25,i=0;
      while(s+3.8<road.length-.25){
        const template=suburbanModels[(i+roadIndex*3+(side>0?5:0))%suburbanModels.length];
        let selected;
        const preferred=Math.min(road.pedestrian?[4.2,4.8,3.8,5.2][i%4]:road.hill?[4.8,5.5,6.2,4.4,5.1][(i+roadIndex)%5]:road.character==='jardim'?[8.4,9.6,7.5,10][i%4]:road.character==='popular'?[5.2,6,6.8,5.6][i%4]:template.width,road.length-.25-s);
        const widths=[preferred,Math.min(preferred,5.2),Math.min(preferred,4.2),Math.min(preferred,3.8)];
        for(const width of [...new Set(widths)]){
          if(width<3.8)continue;
          const station=s+width/2,p=pointAtRoad(road,station);
          if(road.pedestrian&&!road.encosta&&((p.x>-395&&p.x<-366&&side<0)||(p.x>-355&&side>0)))continue;
          const edge={x:p.x-p.tz*side*(offset+.2),z:p.z+p.tx*side*(offset+.2)};
          if(coastDistance(edge.x,edge.z)<=3||canalDistance(edge.x,edge.z)<=2)continue;
          const depths=road.pedestrian?[7.4,6,4.4]:road.hill?[10.5,8.5,7,5.2,4]:road.encosta?[14,11,9,7,5.2,4]:road.phase2District?[17,15,12,9,7]:seaSide?[16.65,14,12,9,7]:[19.6,16,12,9,7];
          for(const depth of depths){
            if(road.phase2District){
              const a=pointAtRoad(road,station-width/2),b=pointAtRoad(road,station+width/2);
              if(road.encosta||a.tx*b.tx+a.tz*b.tz<.9995){
                const fitted=frontageParcel(road,side,station,width,depth,i);
                if(fitted){selected=fitted;selected.stationWidth=width;break;}
                if(road.encosta)continue;
              }
            }
            const floors=road.hill?(i%17===0?3:i%3===0?2:1):!seaSide&&width>=6&&i%13===0?3:template.floors;
            const model={...template,width,depth,floors,lotMargin:.015,
              ...(road.hill?{hill:true,style:(i+roadIndex+side+12)%12,wall:[0xb7aca0,0xc4c2b7,0xad765b,0xc39b79,0xacc1ad,0xc9bca1,0x9b9c96,0xd0aeaa][(i+roadIndex)%8]}:{}),
              ...(road.character==='jardim'?{style:(i+roadIndex)%3*3+1,wall:[0xe4ded2,0xc4cbc8,0xd5c7b6,0xc1c7ae][i%4]}:road.character==='popular'?{style:(i+roadIndex)%12,wall:[0xc6b5a0,0xb68d73,0xa6b3a5,0xc7c5b9,0xd0ad96][i%5]}:{}),
              residentialKind:floors===3?'apartment':template.residentialKind,height:floors*2.9+1.25,
              entrances:[{x:-width*.29,z:depth/2-.08,width:Math.min(1.05,width*.24),sill:.02,kind:'pedestrian'}]};
            const setback=offset+.18+depth/2;
            const dock=(road.hill||road.phase2District)?pointAtRoad(road,station+side*width*.29):p;
            const pad=officialDrivingHeight(dock.x-dock.tz*side*(offset-.25),dock.z+dock.tx*side*(offset-.25),network)-.14;
            const l=makeOfficialLot(network,{roadIndex,s:station,side,modelIndex:modelIndices.get(model.id),model,setback,pad},'vila-'+road.id+'-'+side+'-'+i);
            if(seaSide&&l.bounds.maxZ>-36.4)continue;
            if(!l.lotPolygon.every(q=>coastDistance(q.x,q.z)>3&&canalDistance(q.x,q.z)>2))continue;
            const near=chunksForBounds(polyBounds(l.lotPolygon)).flatMap(key=>occupied.get(key)??[]);
            if(near.some(q=>intersectConvex(l.lotPolygon,q.lotPolygon).length)||intersectsRoad(l.lotPolygon,network))continue;
            selected=l;break;
          }
          if(selected)break;
        }
        if(selected){out.push(selected);indexBounds(occupied,polyBounds(selected.lotPolygon),selected);s+=(selected.stationWidth??selected.width)+.045;}
        else s+=.45;
        i++;
      }
    }
  }
  // Second-pass parcels take the shape of the actual leftover land.
  // Clip against curb envelopes and existing parcels; never cover an entrance.
  const query=(poly,map)=>[...new Set(chunksForBounds(polyBounds(poly)).flatMap(k=>map.get(k)??[]))];
  const protectedAccess=new Map(),emptyWalk={paving:new Map(),erasers:new Map()};
  for(const l of out)for(const door of l.model.entrances??[]){
    const link=doorLink(l,door,emptyWalk,network,()=>l.pad);
    if(link)for(const polygon of link.polygons)indexBounds(protectedAccess,polyBounds(polygon),{polygon});
  }
  let fitted=0;
  for(const compact of [false,true])for(const road of streets.filter(r=>r.hill&&!r.pedestrian||r.id==='mirante-viela-sol'||r.phase2District&&!r.entranceRamp)){
    const roadIndex=network.roads.indexOf(road),edge=road.width/2+road.sidewalk;
    for(const side of [-1,1])for(let s=2;s<road.length-2;s+=compact?.95:2.15){
      const p=pointAtRoad(road,s),nx=-p.tz*side,nz=p.tx*side;
      // Preserve the tree-covered strip and the court approach.
      if(road.pedestrian&&!road.encosta&&((p.x>-395&&p.x<-366&&side<0)||(p.x>-355&&side>0)))continue;
      const front={x:p.x+nx*(edge+.22),z:p.z+nz*(edge+.22)};
      // Preserve the existing wooded court perimeter in the compact pass.
      if(compact&&(road.pedestrian||front.x>-449&&front.x<-327&&front.z>-264&&front.z<-216))continue;
      const spot=rectangle(front.x,front.z,0,.35,.35);
      if(query(spot,occupied).some(l=>pointInConvex(l.lotPolygon,front.x,front.z)))continue;
      let placed=false;
      for(const [width,depth] of compact?[[4.5,4.8],[3.8,4.2],[3.2,3.8]]:[[10,10],[7.8,8],[6.2,7],[4.6,5.2],[3.6,4.4]]){
        const setback=edge+.18+depth/2,pose={x:p.x+nx*setback,z:p.z+nz*setback,yaw:Math.atan2(-nx,-nz)};
        const original=rectangle(pose.x,pose.z,pose.yaw,width,depth);
        const c=Math.cos(pose.yaw),t=Math.sin(pose.yaw);
        const local=q=>[c*(q.x-pose.x)-t*(q.z-pose.z),t*(q.x-pose.x)+c*(q.z-pose.z)];
        const frontage=poly=>{
          const points=poly.map(local).filter(q=>Math.abs(q[1]-depth/2)<.025).map(q=>q[0]);
          return points.length>=2?[Math.min(...points),Math.max(...points)]:[0,0];
        };
        let poly=original;
        const blockers=[...query(original,network.sidewalk).map(q=>q.polygon),...query(original,occupied).map(q=>q.lotPolygon),...query(original,protectedAccess).map(q=>q.polygon)];
        for(const obstacle of blockers){
          if(!intersectConvex(poly,obstacle).length)continue;
          const pieces=subtractConvex(poly,obstacle).filter(q=>{const [a,b]=frontage(q);return b-a>=2.65&&polygonArea(q)>=10;});
          pieces.sort((a,b)=>polygonArea(b)-polygonArea(a));
          poly=pieces[0]??[];if(!poly.length)break;
        }
        if(poly.length<3||polygonArea(poly)<11)continue;
        const [a,b]=frontage(poly),span=b-a;
        if(span<2.65)continue;
        // Keep the front door in the actual remaining wall, not the
        // centre of the original rectangle from which it was cut.
        const doorX=a+.68,footprint=poly.map(local),dock=localToWorld(pose,doorX,depth/2+.42);
        const pad=officialDrivingHeight(dock.x,dock.z,network)-.14;
        const floors=(fitted%3===0?2:1),template=suburbanModels[fitted%suburbanModels.length];
        const model={...template,width,depth,footprint,collisionFootprint:footprint,irregular:true,hill:!!road.hill,urbanFrontage:!!road.phase2District,compactInfill:compact,lotMargin:0,
          floors,height:floors*2.9+.32,wall:[0xb7aca0,0xc39b79,0xacc1ad,0xc9bca1,0xad765b][fitted%5],
          frontSpan:[a,b],entrances:[{x:doorX,z:depth/2-.025,width:.86,sill:.02,kind:'pedestrian'}]};
        const l=makeOfficialLot(network,{roadIndex,s,side,model,setback,pad,placement:pose,modelIndex:modelIndices.get(model.id)},'encaixe-'+road.id+'-'+side+'-'+fitted);
        if(!free(l))continue;
        const link=doorLink(l,model.entrances[0],emptyWalk,network,()=>pad);
        if(!link||link.slope>.6||link.polygons.some(q=>query(q,occupied).some(o=>intersectConvex(q,o.lotPolygon).length)))continue;
        out.push(l);indexBounds(occupied,polyBounds(l.lotPolygon),l);
        for(const polygon of link.polygons)indexBounds(protectedAccess,polyBounds(polygon),{polygon});
        fitted++;placed=true;break;
      }
      if(placed)s+=.75;
    }
  }
  // Upper street entry and lower floor exposed to the downhill side.
  // Use actual terrain at the back of the parcel, not random decoration.
  for(const l of out){
    if(!l.model.hill||l.model.throughHouse||l.model.irregular)continue;
    const rear=localToWorld(l,0,-l.depth/2-2.2);
    const drop=l.pad-roadTerrainElevation(rear.x,rear.z,network);
    if(drop>1.45&&l.depth>=5.2){
      const lower=Math.min(2.85,Math.max(1.65,drop));
      l.model={...l.model,splitLevel:lower};
      l.bottom=l.base-lower-.65;
    }
  }
  // Only walls with an actual view of a public street receive windows.
  // Geminated houses keep their shared, windowless party walls.
  for(const lot of out){
    if(lot.model.urbanFrontage){
      const edges=[];
      // Treat every actual exposed polygon edge as a potential corner
      // facade. Party walls remain blank; no rectangular proxy.
      for(let j=0;j<lot.polygon.length;j++){
        const a=lot.polygon[j],b=lot.polygon[(j+1)%lot.polygon.length],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
        if(len<2.15)continue;
        const [u,v]=lot.model.footprint[j],[u2,v2]=lot.model.footprint[(j+1)%lot.polygon.length];
        if(Math.abs(v-lot.depth/2)<.035&&Math.abs(v2-lot.depth/2)<.035)continue;
        const x=(a.x+b.x)/2,z=(a.z+b.z)/2,nx=dz/len,nz=-dx/len;
        let distance=null;
        for(let d=.25;d<=5;d+=.25)if(isOfficialPaved(x+nx*d,z+nz*d,network)){distance=d;break;}
        if(distance===null)continue;
        const ray=rectangle(x+nx*distance/2,z+nz*distance/2,Math.atan2(dx,dz),distance,1.25);
        if(parcelQuery(ray,occupied).some(n=>n!==lot&&intersectConvex(n.lotPolygon,ray).length))continue;
        const yaw=Math.atan2(v2-v,u-u2); // +Z faces the exterior of the CCW outline
        edges.push({x:(u+u2)/2,z:(v+v2)/2,yaw,width:Math.min(len-.45,2.6)});
      }
      if(edges.length)lot.model={...lot.model,cornerFaces:edges};
      if(network.roads[lot.roadIndex].encosta){
        const downhill=[];
        for(let j=0;j<lot.polygon.length;j++){
          const a=lot.polygon[j],b=lot.polygon[(j+1)%lot.polygon.length],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
          if(len<2.3)continue;
          const [u,v]=lot.model.footprint[j],[u2,v2]=lot.model.footprint[(j+1)%lot.polygon.length];
          if((v+v2)/2>-lot.depth*.20)continue;
          const x=(a.x+b.x)/2,z=(a.z+b.z)/2,nx=dz/len,nz=-dx/len;
          const clearance=rectangle(x+nx*1.1,z+nz*1.1,Math.atan2(-dz,dx),Math.min(2.2,len-.2),2);
          if(parcelQuery(clearance,occupied).some(n=>n!==lot&&intersectConvex(n.lotPolygon,clearance).length))continue;
          if(lot.base-roadTerrainElevation(x+nx*2.2,z+nz*2.2,network)<2.0)continue;
          downhill.push({x:(u+u2)/2,z:(v+v2)/2,yaw:Math.atan2(v2-v,u-u2),width:Math.min(len-.45,2.1)});
        }
        if(downhill.length){lot.model={...lot.model,lowerFaces:downhill,lowerStorey:2.7,splitLevel:2.7};lot.bottom=Math.min(lot.bottom,lot.base-3.25);
          for(const part of lot.collisionParts??[])part.cameraMinY=lot.bottom;}
      }
      continue;
    }
    if(!lot.model.suburban||lot.model.hill||lot.model.irregular)continue;
    const body=lot.depth-3.8,streetSides=[];
    if(body<3)continue;
    for(const side of [-1,1]){
      const stations=body>=8?[-1.8-body*.31,-1.8,-1.8+body*.31]:[-1.8];
      const windows=[];
      for(const z of stations){
        const reach=8;
        const mid=localToWorld(lot,side*(lot.width/2+reach/2),z);
        const ray=rectangle(mid.x,mid.z,lot.yaw,reach,1.45);
        // Finish the ray at the first edge of a sidewalk; no window looking
        // directly into another dwelling or a shared boundary.
        let distance=null;
        for(let d=.25;d<=reach;d+=.25){
          const p=localToWorld(lot,side*(lot.width/2+d),z);
          if(isOfficialPaved(p.x,p.z,network)){distance=d;break;}
        }
        if(distance==null||distance<.26)continue;
        const clear=localToWorld(lot,side*(lot.width/2+distance/2),z);
        const view=rectangle(clear.x,clear.z,lot.yaw,distance,1.45);
        const neighbors=chunksForBounds(polyBounds(ray)).flatMap(k=>occupied.get(k)??[]);
        if(neighbors.some(n=>n!==lot&&intersectConvex(n.lotPolygon,view).length))continue;
        windows.push(z);
      }
      if(windows.length)streetSides.push({side,windows});
    }
    if(streetSides.length)lot.model={...lot.model,streetSides};
  }
  // On the lower row, reuse the existing house as a two-level dwelling.
  // Only an actual, unobstructed upper sidewalk may receive the rear door.
  // No bridge over an empty lot, no additional footprint and no relocation.
  for(const lot of out.filter(l=>l.model.hill&&!l.model.irregular&&!l.model.throughHouse&&l.roadId==='road-29'&&l.x>-450&&l.x<-330)){
    for(const x of [0,lot.width*.22,-lot.width*.22]){
      const door={x,z:-lot.depth/2+.02,width:.95,sill:2.92,rear:true,upper:true,kind:'pedestrian'};
      const link=doorLink(lot,door,emptyWalk,network,()=>lot.pad);
      if(!link||link.slope>.20||link.run>3.5)continue;
      const end=link.sections.at(-1);
      if(!end.every(p=>network.sidewalk.get(chunkKey(Math.floor(p.x/CHUNK_SIZE),Math.floor(p.z/CHUNK_SIZE)))?.some(e=>e.roadId==='mirante-viela-sol'&&pointInConvex(e.polygon,p.x,p.z))))continue;
      if(link.polygons.some(poly=>query(poly,occupied).some(l=>l!==lot&&intersectConvex(poly,l.lotPolygon).length)))continue;
      const floors=Math.max(2,lot.model.floors);
      lot.model={...lot.model,floors,height:floors*2.9+1.25,rearUpper:door,entrances:[...lot.model.entrances,door]};
      break;
    }
  }
  // This leftover was only 1.8 m deep (12 m²), along the curve between
  // Travessa do Ipê and Viela do Sol. Keep the former grass and passage.
  // Remove after packing, so none of the neighboring houses are reshuffled.
  return out.filter(l=>l.id!=='official-lot-encaixe-mirante-viela-sol--1-0');
}
export function makeOfficialLot(network,record,id){
  const {roadIndex,s,side,modelIndex,setback,pad}=record,road=network.roads[roadIndex],template=record.model??CITY_MODELS[modelIndex],p=pointAtRoad(road,s);
  const tree=yardTreeFor(id,template),model=tree?{...template,yardTree:tree}:template;
  const {width,depth}=facadeSize(model),nx=-p.tz*side,nz=p.tx*side;
  const x=record.placement?.x??p.x+nx*setback,z=record.placement?.z??p.z+nz*setback,yaw=record.placement?.yaw??Math.atan2(-nx,-nz);
  const outline=(margin=0)=>model.footprint.map(([u,v])=>localToWorld({x,z,yaw},u*(1+2*margin/width),v*(1+2*margin/depth)));
  const polygon=model.footprint?outline():rectangle(x,z,yaw,width,depth);
  const margin=model.lotMargin??.55;
  const lotPolygon=model.footprint?outline(margin):rectangle(x,z,yaw,width+2*margin,depth+2*margin);
  const padBounds=polyBounds(rectangle(x,z,yaw,width+2*(PAD_MARGIN+PAD_BLEND),depth+2*(PAD_MARGIN+PAD_BLEND)));
  const accessBounds=polyBounds(rectangle(x,z,yaw,width+3,depth+2*Math.max(9,setback-road.width/2-road.sidewalk)));
  const lot={id:'official-lot-'+id,screen:record.screen,shop:record.shop,shopSignOnly:record.shopSignOnly,roadId:road.id,roadIndex,s,side,modelIndex,model,x,z,yaw,width,depth,polygon,lotPolygon,
    pad,base:pad+.12,bottom:pad-(road.hill||road.phase2District?2.5:road.kind==='collector'?.12:.58),bounds:polyBounds(polygon),padBounds,accessBounds,accesses:[]};
  if(model.urbanFrontage)lot.bottom=Math.min(lot.bottom,pad-1.2,...polygon.map(q=>roadTerrainElevation(q.x,q.z,network)-.25));
  if(model.splitLevel)lot.bottom=lot.base-model.splitLevel-.65;
  if(model.collisionRects||model.collisionFootprint)lot.collisionParts=(model.collisionRects??[]).map(([u,v,w,d])=>{
    const center=localToWorld(lot,u,v),polygon=rectangle(center.x,center.z,yaw,w,d);
    return {...center,id:lot.id,yaw,width:w,depth:d,polygon,bounds:polyBounds(polygon),cameraMinY:lot.base,cameraMaxY:lot.base+(model.landmark==='court'?3.7:model.landmark==='square'?4.8:1.15)};
  });
  if(model.collisionFootprint){
    const polygon=model.collisionFootprint.map(([u,v])=>localToWorld(lot,u,v));
    lot.collisionParts.push({id:lot.id,x,z,yaw,width,depth,polygon,bounds:polyBounds(polygon),cameraMinY:lot.bottom,cameraMaxY:lot.base+model.height});
  }
  return lot;
}
export function decodeOfficialLots(encoded,network){
  const binary=atob(encoded),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
  if(bytes.length%LOT_RECORD_BYTES!==0)throw Error('Dados de lotes inválidos.');
  const lots=[];
  for(let i=0;i<bytes.length;i+=LOT_RECORD_BYTES){
    const packed=view.getUint8(i+4);
    lots.push(makeOfficialLot(network,{roadIndex:view.getUint16(i,true),s:view.getUint16(i+2,true)/10,
      side:packed&128?-1:1,modelIndex:packed&127,setback:view.getUint16(i+5,true)/10,pad:view.getUint16(i+7,true)/10},lots.length));
  }
  return lots;
}
function insideBounds(p,b){return p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ;}
export function officialCityElevation(x,z,index,network,support=true){
  const h=lotElevation(x,z,index,network);
  const base=index.grade?index.grade(x,z,h):h;
  if(!network.walkLayer)return base;
  const c=chunkAt(x,z),key=chunkKey(c.x,c.z),paths=index.pathHalo?.get(key);
  const access=support&&index.accessChunks.has(key);
  if(coastDistance(x,z)<2)return base;
  if(isOfficialPaved(x,z,network)){
    if(!support||!index.streetBed||network.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,x,z)))return base;
    const bed=index.streetBed(x,z,key,base);
    return index.hillWalkBed?.(x,z,key,bed)??bed;
  }
  if(!access&&!paths)return base;
  if(access&&index.hillWalkBed){
    const bed=index.hillWalkBed(x,z,key,base);
    if(bed<base)return bed;
  }
  // Cut only the small support halo under the walk; never raise the house pad.
  if(access&&index.supportHeight){
    const bed=index.supportHeight(x,z,key,base);
    if(bed!==base)return bed;
  }
  if(index.padChunks.get(key)?.some(l=>insideBounds({x,z},l.bounds)))return base;
  if(!paths)return base;
  let best=Infinity,chosen;
  for(const part of paths){
    const d=projection(part,x,z).distance-part.width/2;
    if(d<best){best=d;chosen=part;}
  }
  if(best>=2)return base;
  const raw=(u,v)=>lotElevation(u,v,index,network);
  const target=alleyHeight([chosen],x,z,raw)-.15;
  return base+Math.min(.45,Math.max(0,target-base-.04))*(1-smooth(Math.max(0,best)/2));
}
// A lot on a hillside must not lift the outside edge of the sidewalk.
// Measure from the street envelope, including neighbouring chunks.
function streetGap(x,z,network){
  let best=4;
  for(let cz=Math.floor((z-4)/CHUNK_SIZE);cz<=Math.floor((z+4)/CHUNK_SIZE);cz++)
  for(let cx=Math.floor((x-4)/CHUNK_SIZE);cx<=Math.floor((x+4)/CHUNK_SIZE);cx++){
    for(const {a,b,road} of network.segments.get(chunkKey(cx,cz))??[]){
      const dx=b.x-a.x,dz=b.z-a.z;
      const t=clamp01(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1));
      best=Math.min(best,Math.hypot(x-a.x-t*dx,z-a.z-t*dz)-road.width/2-road.sidewalk);
    }
  }
  return Math.max(0,best);
}
function lotElevation(x,z,index,network){
  const base=roadTerrainElevation(x,z,network),c=chunkAt(x,z),lots=index.padChunks.get(chunkKey(c.x,c.z));
  if(!lots?.length||coastDistance(x,z)<=0)return base;
  let best=0,target=base,gap=Infinity;
  for(const l of lots){
    const dx=x-l.x,dz=z-l.z,a=Math.cos(l.yaw),b=Math.sin(l.yaw);
    const u=Math.abs(a*dx-b*dz),localZ=b*dx+a*dz,v=Math.abs(localZ);
    const edge=l.model.footprint?Math.max(...l.polygon.map((p,i)=>{
      const q=l.polygon[(i+1)%l.polygon.length],ex=q.x-p.x,ez=q.z-p.z;
      return (ez*(x-p.x)-ex*(z-p.z))/Math.hypot(ex,ez);
    })):Math.max(u-l.width/2,v-l.depth/2);
    const w=1-smooth((edge-PAD_MARGIN)/PAD_BLEND);
    if(w>best||w===best&&edge<gap){best=w;target=l.pad;gap=edge;
      // Cut the downhill rear into a lower terrace instead of raising a
      // mound to the upper doorway. Keep the front doorstep at its old cote.
      if(l.model.splitLevel)target-=l.model.splitLevel*smooth((-localZ+l.depth*.1)/(l.depth*.52));}
  }
  if(!best||isOfficialPaved(x,z,network))return base;
  if(gap>0){
    const d=streetGap(x,z,network);
    const blend=clamp01((d-.65)/Math.max(.1,d+gap-.65));
    best=Math.min(best,blend);
  }
  return constrainCoast(x,z,base+(target-base)*best);
}
export function officialCityTerrainHeight(x,z,index,network,support=true){
  const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz;
  const y=(a,b)=>{
    const ground=officialCityElevation(a,b,index,network,support);
    if(!support)return ground;
    const keys=chunksForBounds({minX:a-1.001,maxX:a+1.001,minZ:b-1.001,maxZ:b+1.001});
    if(!keys.some(key=>network.asphalt.has(key)||network.sidewalk.has(key)))return ground;
    const deck=officialRoadBase(a,b,network)-.12;

    // A road triangle crosses a cell even when its corner is outside the
    // asphalt. Lower the four surrounding terrain vertices, not just the
    // vertices classified as road, so no green needle crosses the pavement.
    const cell=rectangle(a,b,0,2.002,2.002);
    for(const key of keys)
      if((network.asphalt.get(key)??[]).some(e=>intersectConvex(cell,e.polygon).length))return Math.min(ground,deck,sidewalkBase(a,b,network)+PAVEMENT_LIFT-.075);
    for(const key of keys)
      if((network.sidewalk.get(key)??[]).some(e=>intersectConvex(cell,e.polygon).length))
        return Math.min(ground,sidewalkBase(a,b,network)+PAVEMENT_LIFT-.075);
    return ground;
  };
  if(!u&&!v)return y(ix,iz);
  const b=y(ix+1,iz),c=y(ix,iz+1);
  if(u+v<=1){const a=y(ix,iz);return a+u*(b-a)+v*(c-a);}
  const d=y(ix+1,iz+1);return d+(1-u)*(c-d)+(1-v)*(b-d);
}
// Close the exposed ends of back gardens and service corridors, without
// changing the interior setbacks or generating a wall across a driveway.
export function blockClosures(lots,network,index){
  const occupied=new Map(),out=[],walls=[];
  for(const lot of lots)indexBounds(occupied,lot.bounds,lot);
  const nearby=poly=>[...new Set(chunksForBounds(polyBounds(poly)).flatMap(k=>occupied.get(k)??[]))];
  const at=(road,s,offset)=>{const p=pointAtRoad(road,s);return {x:p.x-p.tz*offset,z:p.z+p.tx*offset};};
  const lotAt=p=>{const c=chunkAt(p.x,p.z);return (occupied.get(chunkKey(c.x,c.z))??[]).find(l=>pointInConvex(l.polygon,p.x,p.z));};
  const ground=p=>officialCityTerrainHeight(p.x,p.z,index,network,false);
  for(const road of network.roads)for(const side of [-1,1]){
    const edge=road.width/2+road.sidewalk,closed=[];
    for(const extra of [.65,1.4,2.5,3.75,5,7]){
      const offset=side*(edge+extra);
      let previous=null,endOfLot=0;
      for(let s=.25;s<road.length;s+=.5){
        const current=lotAt(at(road,s,offset));
        if(!current)continue;
        const start=endOfLot,end=s,span=end-start;
        if(previous&&previous!==current&&span>=(road.hill?1:2)&&span<=24&&
           !closed.some(([a,b])=>start<b+.7&&end>a-.7)){
          // Locate the two building edges accurately instead of leaving visible
          // holes between the masonry and a neighboring building.
          let lo=start,hi=start+.5;
          for(let i=0;i<10;i++){const m=(lo+hi)/2;if(lotAt(at(road,m,offset))===previous)lo=m;else hi=m;}
          const a=at(road,lo-.035,offset);
          lo=end-.5;hi=end;
          for(let i=0;i<10;i++){const m=(lo+hi)/2;if(lotAt(at(road,m,offset))===current)hi=m;else lo=m;}
          const b=at(road,hi+.035,offset),w=Math.hypot(b.x-a.x,b.z-a.z);
          const x=(a.x+b.x)/2,z=(a.z+b.z)/2,yaw=Math.atan2(a.z-b.z,b.x-a.x);
          const poly=rectangle(x,z,yaw,w,.24),near=nearby(poly);
          const middle=rectangle(x,z,yaw,Math.max(.1,w-.35),.24);
          const safe=w>(road.hill?.85:1.4)&&Math.abs(w-span)<1.5&&
            !intersectsRoad(poly,network)&&poly.every(p=>canalDistance(p.x,p.z)>2&&coastDistance(p.x,p.z)>2)&&
            !near.some(l=>intersectConvex(l.polygon,middle).length)&&
            !walls.some(p=>intersectConvex(p,poly).length)&&
            !nearby(rectangle(x,z,yaw,w+25,25)).some(l=>index.accessFor(l).some(access=>
              access.polygons.some(p=>intersectConvex(p,poly).length)))&&
            !chunksForBounds(polyBounds(poly)).some(k=>(index.collisionChunks.get(k)??[]).some(p=>
              p.solid&&intersectConvex(p.polygon,middle).length));
          const floor=ground({x,z}),grade=Math.max(Math.abs(ground(a)-floor),Math.abs(ground(b)-floor));
          if(safe&&road.hill&&(grade>=.55||w<1.4)&&grade<3.5){
            // Stepped solid boundary walls on sloping lots. Each segment
            // has its own foundation, so it never floats over a grassy gap.
            closed.push([start,end]);walls.push(poly);
            const count=Math.ceil(w/1.4),width=w/count,color=previous.model.wall??0xbfae94;
            for(let j=0;j<count;j++){
              const u=-w/2+(j+.5)*width,p=localToWorld({x,z,yaw},u,0);
              const heights=[ground(p),ground(localToWorld({x,z,yaw},u-width/2,0)),ground(localToWorld({x,z,yaw},u+width/2,0))];
              const base=Math.min(...heights)-.12,h=Math.max(...heights)-base+2.05;
              out.push({shape:'box',...p,w:width,h,d:.24,color,y:0,yaw,angle:0,solid:true,base,closure:true,stepped:true,roadId:road.id});
              out.push({shape:'box',...p,w:width,h:.12,d:.34,color:0x938777,y:h-.06,yaw,angle:0,solid:false,base,closure:true,stepped:true,roadId:road.id});
            }
          }else if(safe&&grade<1.05){
            closed.push([start,end]);walls.push(poly);
            const color=previous.model.wall??0xd0c2ae,gate=0x414c4c,base=floor-grade-.12,h=2.65+grade;
            const piece=(u,v,width,height,depth,col,y,solid=false)=>{
              const p=localToWorld({x,z,yaw},u,v);
              out.push({shape:'box',...p,w:width,h:height,d:depth,color:col,y,yaw,angle:0,solid,base,closure:true,roadId:road.id});
            };
            piece(0,0,w,h,.24,color,0,true);
            piece(0,0,w,.14,.35,0x938777,h-.08);
            const gw=Math.min(w-.4,w>4?3.25:1.1);
            // Face the road, regardless of which side of the centerline.
            const front=-side;
            piece(0,front*.145,gw,2.25,.06,gate,grade+.12);
            for(let j=1;j<Math.ceil(gw/.34);j++)piece(-gw/2+j*gw/Math.ceil(gw/.34),front*.18,.035,2.12,.035,0x58615d,grade+.18);
            for(const u of [-w/2+.15,w/2-.15])piece(u,0,.30,h+.05,.34,0xb4a58f,0);
            // Paved service threshold towards the sidewalk, in small pieces
            // following the terrain so it does not float on sloping streets.
            const mid=(start+end)/2;
            for(let d=extra-.38;d>.08;d-=.55){
              const p=at(road,mid,side*(edge+Math.max(.28,d))),width=Math.min(w-.2,gw+.45);
              const footprint=rectangle(p.x,p.z,yaw,width,.57);
              if(intersectsRoad(footprint,network)||nearby(footprint).some(l=>intersectConvex(l.polygon,footprint).length))continue;
              out.push({shape:'box',...p,w:width,h:.13,d:.57,color:0xc1bdb0,y:-.02,yaw,angle:0,solid:false,base:ground(p),closure:true,threshold:true,roadId:road.id});
            }
          }
        }
        previous=current;endOfLot=s;
      }
    }
  }
  // End-of-street side gaps are not longitudinal frontage gaps.
  // Connect the terminal house to its neighbours with real solid walls,
  // keeping the sidewalk cap, door ramps and court alley free.
  for(const terminal of lots.filter(l=>l.model.terminalHouse&&l.roadId!=='mirante-infill-2')){
    const road=network.roads[terminal.roadIndex];
    for(const side of [-1,1]){
      const origin=localToWorld(terminal,side*terminal.width/2,terminal.depth/2);
      const near=nearby(rectangle(origin.x,origin.z,0,25,25)).filter(l=>l!==terminal&&l.model.hill);
      const candidates=[];
      for(const l of near)for(const p of l.polygon){
        const d=Math.hypot(p.x-origin.x,p.z-origin.z);
        if(d>.35&&d<13)candidates.push({p,l,d});
      }
      candidates.sort((a,b)=>a.d-b.d);
      for(const {p,l,d} of candidates){
        const x=(origin.x+p.x)/2,z=(origin.z+p.z)/2,yaw=Math.atan2(origin.z-p.z,p.x-origin.x);
        const poly=rectangle(x,z,yaw,d+.10,.18),middle=rectangle(x,z,yaw,Math.max(.1,d-.65),.18);
        if(intersectsRoad(poly,network)||nearby(middle).some(q=>q!==terminal&&q!==l&&intersectConvex(q.polygon,middle).length)||
          walls.some(q=>intersectConvex(q,middle).length)||nearby(rectangle(x,z,yaw,d+22,22)).some(q=>index.accessFor(q).some(a=>a.polygons.some(v=>intersectConvex(v,poly).length))))continue;
        if(chunksForBounds(polyBounds(middle)).some(k=>(index.collisionChunks.get(k)??[]).some(q=>q.solid&&intersectConvex(q.polygon,middle).length)))continue;
        walls.push(poly);
        const count=Math.ceil(d/1.25),w=(d+.10)/count;
        for(let j=0;j<count;j++){
          const u=-(d+.10)/2+(j+.5)*w,p=localToWorld({x,z,yaw},u,0);
          const hs=[ground(p),ground(localToWorld({x,z,yaw},u-w/2,0)),ground(localToWorld({x,z,yaw},u+w/2,0))];
          const base=Math.min(...hs)-.15,h=Math.max(...hs)-base+2.30;
          out.push({shape:'box',...p,w,h,d:.18,color:terminal.model.wall,y:0,yaw,angle:0,solid:true,base,closure:true,terminalClosure:true,stepped:true,roadId:road.id});
          out.push({shape:'box',...p,w,h:.12,d:.26,color:0x938777,y:h-.06,yaw,angle:0,solid:false,base,closure:true,terminalClosure:true,roadId:road.id});
        }
        break;
      }
    }
  }
  return out;
}

// View each hillside from the street. Trace the outside edge of the real
// sidewalk, closing exposed wedges and downhill backyards, rather than
// bridging arbitrary pairs of building centres. Doors and public paths
// have priority; masonry remains entirely on the private side.
function hillStreetFrontages(lots,network,index,oldWalls){
  const out=[],parcels=new Map(),accesses=new Map(),built=new Map();
  const query=(map,poly)=>[...new Set(chunksForBounds(polyBounds(poly)).flatMap(k=>map.get(k)??[]))];
  for(const l of lots)indexBounds(parcels,l.bounds,l);
  for(const l of lots)for(const a of index.accessFor(l))
    for(const polygon of a.polygons)indexBounds(accesses,polyBounds(polygon),{polygon});
  for(const p of oldWalls.filter(p=>p.solid)){
    const polygon=rectangle(p.x,p.z,p.yaw,p.w,p.d);
    indexBounds(built,polyBounds(polygon),{polygon});
  }
  const meets=(map,poly)=>query(map,poly).some(q=>intersectConvex(q.polygon,poly).length);
  for(const road of network.roads.filter(r=>r.hill&&!r.pedestrian||r.phase2District&&!r.entranceRamp&&!r.pedestrian||r.id==='road-3'||r.id==='road-2'))for(const side of [-1,1]){
    const edge=road.width/2+road.sidewalk,stations=[];
    const at=(s,extra)=>{const p=pointAtRoad(road,s);return {x:p.x-p.tz*side*(edge+extra),z:p.z+p.tx*side*(edge+extra)};};
    const count=Math.ceil(road.length/.85),step=road.length/count;
    for(let j=0;j<count;j++){
      const s=(j+.5)*step,p=pointAtRoad(road,s),a=at(s,.24),b=at(s,10);
      const search=rectangle((a.x+b.x)/2,(a.z+b.z)/2,Math.atan2(-p.tz,p.tx),.24,10.3);
      const near=query(parcels,search);
      let hit=null,dist=Infinity,clear=false;
      for(let d=.10;d<=10;d+=.18){
        const q=at(s,d);
        // Do not look through another street or its sidewalk.
        if(isOfficialPaved(q.x,q.z,network)){if(clear)break;continue;}
        clear=true;
        hit=near.find(l=>pointInConvex(l.polygon,q.x,q.z));
        if(hit){dist=d;break;}
      }
      stations.push({s,hit,dist});
    }
    let previous=null;
    for(let j=0;j<count;j++){
      const {s,hit,dist}=stations[j];
      if(hit?.model.landmark)continue;
      // A vacant wedge counts only if buildings actually enclose it.
      const reach=Math.ceil(8/step);
      let left=null,right=null;
      for(let k=j-1;k>=Math.max(0,j-reach);k--)if(stations[k].hit&&stations[k].dist<=4.2){left=stations[k].hit;break;}
      for(let k=j+1;k<Math.min(count,j+reach+1);k++)if(stations[k].hit&&stations[k].dist<=4.2){right=stations[k].hit;break;}
      const gap=(!hit||dist>4.2)&&left&&right&&left!==right&&!left.model.landmark&&!right.model.landmark;
      if(!hit&&!gap)continue;
      const owner=hit??left;
      if(!owner||(road.hill?!owner.model.hill:road.id==='road-3'?!owner.model.avenueFrontage&& !owner.roadId.startsWith('phase2-jardim-'):road.id==='road-2'?!owner.model.encostaAvenue&&!owner.roadId.startsWith('phase2-encosta-'):!(owner.model.suburban||owner.model.urbanFrontage)))continue;
      if(road.id==='road-3'&&(side!==1||s<175||s>road.length-32))continue;
      if(road.id==='road-2'&&(side!==-1||s<345||s>494))continue;
      const curb=at(s,-.20),streetY=officialDrivingHeight(curb.x,curb.z,network);
      // Preserve planting pockets around the court and direct doorways.
      if(curb.x>-449&&curb.x<-327&&curb.z>-264&&curb.z<-216)continue;
      if(hit&&hit.base>streetY-1.0&&!gap)continue;
      // A house closing the view already gives the lawn a purpose.
      // Only a genuinely open gap or a downhill edge needs masonry.
      // A visible front garden enclosed by its own gate is not a gap.
      if(hit&&hit.roadId===road.id&&hit.side===side&&dist<1.1&&hit.base>streetY-1)continue;
      for(const extra of [...new Set([...(previous?.j===j-1?[previous.extra]:[]),.11,.17,.24,.34,.48,.65,.85,1.10])]){
        const a=at(j*step,extra),b=at((j+1)*step,extra),w=Math.hypot(b.x-a.x,b.z-a.z)+.065,
          x=(a.x+b.x)/2,z=(a.z+b.z)/2,yaw=Math.atan2(a.z-b.z,b.x-a.x);
        const thickness=extra<.24?.13:.20,polygon=rectangle(x,z,yaw,w,thickness);
        if(intersectsRoad(polygon,network)||meets(parcels,polygon)||meets(accesses,polygon)||
          meets(built,rectangle(x,z,yaw,Math.max(.1,w-.14),thickness))||meets(index.collisionChunks,polygon))continue;
        // Keep the top visible from the upper street even where the land
        // drops a full storey. Foundation extends to the lower ground.
        const heights=[a,b,{x,z},...polygon].map(q=>officialCityTerrainHeight(q.x,q.z,index,network,false));
        const base=Math.min(...heights,streetY)-.18;
        const h=Math.max(streetY+1.75,Math.max(...heights)+1.55)-base;
        if(h>9)continue;
        const common={shape:'box',x,z,w,yaw,angle:0,base,closure:true,stepped:true,streetFrontage:true,wallReason:gap?'gap':'drop',behindLot:hit?.id??null,behindDistance:dist,behindDelta:hit?streetY-hit.base:null,roadId:road.id,side,station:s};
        out.push({...common,h,d:thickness,y:0,color:owner.model.wall??0xb7aca0,solid:true});
        out.push({...common,h:.10,d:thickness+.04,y:h-.06,color:0x938777,solid:false});
        indexBounds(built,polyBounds(polygon),{polygon});
        previous={j,extra};
        break;
      }
    }
  }
  return out;
}

// Small public spaces in unused roadside pockets. Every kit fits in a
// checked rectangular envelope; no new lots, roads, or traffic logic.
export function streetPockets(lots,network,index){
  const out=[],pockets=[],reserved=new Map(),nearbyLots=new Map(),carts=[];
  const ground=p=>officialCityTerrainHeight(p.x,p.z,index,network,false);
  for(const l of lots)indexBounds(nearbyLots,l.bounds,l);
  const query=(map,poly)=>[...new Set(chunksForBounds(polyBounds(poly)).flatMap(k=>map.get(k)??[]))];
  const intersects=(a,b)=>intersectConvex(a,b).length>0;
  const roads=[...network.roads].sort((a,b)=>Number(!!b.suburb)-Number(!!a.suburb));
  // Larger pockets first; narrower verges are planted afterwards.
  const kits=[['cart',5.8,4.0,14],['garden',5.6,3.7,14],['tree',3.3,2.7,8],['bench',3.6,2.5,24],['flowers',3.4,1.05,5]];
  for(const [kind,w,d,spacing] of kits)for(const road of roads)for(const side of [-1,1]){
    if(road.encosta)continue;
    if(road.hill&&kind!=='tree'&&kind!=='flowers')continue;
    if(!road.suburb&&!road.residentialStreet&&!road.phase2District&&road.kind==='local')continue;
    const edge=road.width/2+road.sidewalk;
    const start=kind==='flowers'?3:6;
    let last=-Infinity;
    for(let s=start;s<road.length-start;s+=2){
      if(s-last<spacing)continue;
      const p=pointAtRoad(road,s),yaw=Math.atan2(-p.tz,p.tx)+(side<0?Math.PI:0),
        setback=edge+d/2+.24,x=p.x-p.tz*side*setback,z=p.z+p.tx*side*setback;
      const poly=rectangle(x,z,yaw,w,d);
      // The whole usable area stays outside the existing sidewalk and a
      // clear margin from houses, entrances, and the retaining walls.
      const envelope=rectangle(x,z,yaw,w+.32,d+.32);
      if(!envelope.every(q=>canalDistance(q.x,q.z)>2.4&&coastDistance(q.x,q.z)>2.5)||intersectsRoad(envelope,network))continue;
      if(query(reserved,rectangle(x,z,yaw,w+2.4,d+2.4)).some(q=>intersects(q.polygon,rectangle(x,z,yaw,w+2.4,d+2.4))))continue;
      const nearby=query(nearbyLots,rectangle(x,z,yaw,w+22,d+22));
      if(!nearby.some(l=>Math.hypot(x-l.x,z-l.z)<Math.max(l.width,l.depth)/2+11))continue;
      if(nearby.some(l=>intersects(l.lotPolygon,envelope)))continue;
      if(query(index.collisionChunks,envelope).some(o=>intersects(o.polygon,envelope)))continue;
      if(query(index.accessChunks,envelope).some(l=>index.accessFor(l).some(a=>a.polygons.some(q=>intersects(q,envelope)))))continue;
      if(kind==='cart'&&carts.some(q=>Math.hypot(q.x-x,q.z-z)<55))continue;
      if(kind==='bench'&&pockets.some(q=>['cart','bench','garden'].includes(q.kind)&&Math.hypot(q.x-x,q.z-z)<25))continue;
      // Keep sight lines at intersecting streets clear: low planting only
      // within 8 metres of an unrelated road / junction sidewalk.
      if(kind!=='flowers'&&intersectsRoad(rectangle(x,z,yaw,w+5,d),network))continue;
      const heights=[ground({x,z}),...poly.map(ground)],low=Math.min(...heights),high=Math.max(...heights);
      if(high-low>(kind==='flowers'?.65:.42))continue;
      const pocket={id:'pocket-'+pockets.length,kind,roadId:road.id,x,z,yaw,w,d,polygon:poly};
      pockets.push(pocket);indexBounds(reserved,polyBounds(poly),pocket);last=s;
      if(kind==='cart')carts.push(pocket);
      const box=(shape,u,v,width,height,depth,color,y,solid=false,base=null,extraYaw=0)=>{
        const q=localToWorld(pocket,u,v);
        out.push({shape,...q,w:width,h:height,d:depth,color,y,yaw:yaw+extraYaw,angle:0,solid,
          base:base??ground(q),pocket:pocket.id,kind,roadId:road.id});
      };
      // Narrow grass-filled concrete edging and colorful flower clusters.
      const bed=(u,v,width,depth)=>{
        const q=localToWorld(pocket,u,v),base=ground(q)-.035;
        box('box',u,v,width,.15,depth,0xb1aa97,0,false,base);
        box('box',u,v,width-.16,.07,depth-.16,0x71a052,.15,false,base);
      };
      const shrub=(u,v,i,flower=false,scale=1)=>{
        const colors=[0x4d814b,0x5b8d47,0x367550,0x78964b];
        box('crown',u,v,.69*scale,.54*scale,.65*scale,colors[i%4],.025);
        box('crown',u+.13*scale,v-.09*scale,.42*scale,.36*scale,.44*scale,colors[(i+1)%4],.21*scale);
        if(flower)box('crown',u-.10*scale,v+.08*scale,.30*scale,.20*scale,.31*scale,[0xe9bf52,0xeb8880,0xc780a6][i%3],.48*scale);
      };
      const natural=(u,v,width,depth)=>{
        // Use short earth/grass patches instead of identical raised trays.
        const n=Math.ceil(width/1.1);
        for(let k=0;k<n;k++){
          const dx=u+(k+.5-n/2)*width/n;
          box('box',dx,v,width/n+.025,.08,depth*(.86+.10*Math.sin(k*2+pockets.length)),[0x73904d,0x78964f,0x688b49][(k+pockets.length)%3],-.045);
        }
      };
      const tree=(u,v)=>{
        const i=pockets.length%4,scale=[.88,1,1.04,.96][i],h=[2.45,2.95,3.25,2.7][i];
        const greens=[[0x437e48,0x75a84c,0x347556],[0x356b4c,0x5c914e,0x6d9c53],[0x537943,0x85a94b,0x658e50],[0x387e60,0x5c9e55,0x417a45]][i];
        box('round',u,v,.25,h+.4,.25,0x8f6244,0,true);
        box('crown',u,v,2.45*scale,2.05*scale,2.3*scale,greens[0],h-.38);
        box('crown',u-.48*scale,v+.12,1.7*scale,1.8*scale,1.65*scale,greens[1],h+.43);
        box('crown',u+.50*scale,v-.24,1.5*scale,1.65*scale,1.6*scale,greens[2],h+.24);
      };
      const bench=(u,v)=>{
        for(const t of [-.64,.64])box('box',u+t,v,.17,.44,.48,0x65615a,0);
        box('box',u,v,1.8,.12,.58,0x9c734d,.44,true);
        for(const t of [-.68,.68])box('box',u+t,v+.25,.09,.52,.09,0x4c514a,.52);
        for(const y of [.64,.88])box('box',u,v+.265,1.80,.17,.10,0xa57d54,y);
      };
      if(kind==='flowers'){
        natural(0,0,w-.08,d-.08);
        for(let j=0;j<4;j++)shrub((j-1.5)*.76,.12*Math.sin(j*2+pockets.length),j+pockets.length,(j+pockets.length)%5===0,[.65,.92,.78,1][(j+pockets.length)%4]);
      }else if(kind==='tree'){
        natural(0,0,w-.1,d-.1);tree(0,0);shrub(-1.08,.25,pockets.length,false,.9);shrub(1.08,-.25,pockets.length+1,true,.78);
      }else if(kind==='bench'){
        box('box',0,-.25,w-.10,.13,d-1.0,0xbcb8ab,-.045);bench(0,.08);
        natural(0,.85,w-.10,.66);for(let j=0;j<4;j++)shrub((j-1.5)*.80,.85,j+pockets.length,j===2,.72);
      }else{
        box('box',0,0,w-.12,.18,d-.12,0xbcb8ab,-.06);
        if(kind==='garden'){
          bed(-1.36,.40,2.6,2.7);tree(-1.35,.40);shrub(-2.12,-.48,pockets.length);
          bed(1.26,1.12,2.7,.92);shrub(.55,1.12,0);shrub(1.25,1.12,1);shrub(1.95,1.12,2);
          bench(1.3,.15);box('round',2.2,-.70,.37,.66,.37,0x52615a,0,true);box('round',2.2,-.70,.43,.09,.43,0x343e38,.65);
        }else{
          // Compact Brazilian hot-dog cart: stainless counter, wheels,
          // condiment bottles, warmer, and a striped umbrella.
          const u=-1.0,v=.48,c=0xf4c34f;
          box('box',u,v,1.85,.92,.85,c,.16,true);
          box('box',u,v,1.96,.10,.96,0xbec8c8,1.06);
          for(const t of [-.62,.62]){
            box('round',u+t,v-.44,.44,.13,.44,0x383d40,.16);out.at(-1).pitch=Math.PI/2;
            box('round',u+t,v-.52,.19,.05,.19,0xb5baba,.2);out.at(-1).pitch=Math.PI/2;
          }
          // A little hot-dog emblem on the customer-facing side.
          box('box',u,v-.448,.89,.38,.04,0xf1e1bc,.53);
          box('box',u,v-.475,.72,.19,.035,0xd99b51,.62);
          box('box',u,v-.501,.58,.08,.035,0xa94e34,.68);
          box('box',u-.4,v+.08,.83,.36,.62,0xd2dddd,1.16);
          box('box',u-.4,v-.245,.79,.26,.05,0x789da4,1.21);
          for(let j=0;j<3;j++)box('round',u+.25+j*.18,v-.15,.10,.23,.10,[0xc94035,0xffd456,0xf1eee1][j],1.16);
          box('round',u+.20,v,.07,2.14,.07,0x9caa9f,.44);
          box('cone',u+.2,v,2.7,.57,2.7,0xd84636,2.43);
          bench(1.45,.66);
          bed(1.4,1.47,2.48,.7);shrub(.78,1.47,0);shrub(1.55,1.47,2);
        }
      }
    }
  }
  // Plant beside exposed corner masonry, not in the middle of the lawn.
  // Low hedges tie the houses to the landscape without closing sight lines.
  for(const lot of lots)for(const {side,windows} of lot.model.streetSides??[]){
    for(const v of windows){
      const center=localToWorld(lot,side*(lot.width/2+.48),v);
      const yaw=lot.yaw+Math.PI/2,w=2.45,d=.74;
      const poly=rectangle(center.x,center.z,yaw,w,d);
      if(intersectsRoad(poly,network)||query(nearbyLots,poly).some(l=>intersects(l.lotPolygon,poly))||
        query(reserved,poly).some(q=>intersects(q.polygon,poly))||
        query(index.collisionChunks,poly).some(q=>intersects(q.polygon,poly))||
        query(index.accessChunks,poly).some(l=>index.accessFor(l).some(a=>a.polygons.some(q=>intersects(q,poly)))))continue;
      if(!poly.every(p=>coastDistance(p.x,p.z)>2.5&&canalDistance(p.x,p.z)>2.4))continue;
      const pocket={id:'pocket-'+pockets.length,kind:'wallgarden',roadId:lot.roadId,...center,yaw,w,d,polygon:poly};
      pockets.push(pocket);indexBounds(reserved,polyBounds(poly),pocket);
      for(let j=0;j<4;j++){
        const p=localToWorld(pocket,(j-1.5)*.56,0),base=ground(p);
        out.push({shape:'crown',...p,w:.70,h:[.40,.53,.65,.45][(j+pockets.length)%4],d:.64,
          color:[0x407c45,0x578545,0x67994d,0x37764e][(j+pockets.length)%4],y:.015,yaw,angle:0,solid:false,
          base,pocket:pocket.id,kind:pocket.kind,roadId:lot.roadId});
      }
    }
  }
  return {pockets,parts:out};
}

// Preserve pockets of spontaneous vegetation around the court. No palms,
// formal planters or conifers: branching trunks and irregular broad crowns.
function miranteWoodland(lots,network,index){
  const out=[],trees=[],near=new Map();
  for(const l of lots)indexBounds(near,l.bounds,l);
  const query=(map,poly)=>[...new Set(chunksForBounds(polyBounds(poly)).flatMap(k=>map.get(k)??[]))];
  const occupied=(poly)=>query(near,poly).some(l=>intersectConvex(l.polygon,poly).length)||
    query(index.collisionChunks,poly).some(l=>intersectConvex(l.polygon,poly).length)||
    query(index.accessChunks,poly).some(l=>index.accessFor(l).some(a=>a.polygons.some(q=>intersectConvex(q,poly).length)));
  const rand=(i,j)=>{const t=Math.sin(i*51.17+j*73.91)*43758.5453;return t-Math.floor(t);};
  const plant=(px,pz,poly,i,j,roadId=null)=>{
    const species=roadId?'amoreira':rand(i+5,j+9)<.23?'ipe':'amoreira',s=roadId?.56:.8+rand(i+9,j)*.48,h=3.4*s;
    const base=officialCityTerrainHeight(px,pz,index,network,false);
    const tree={id:'mirante-arvore-'+trees.length,x:px,z:pz,species,polygon:poly,roadId};
    trees.push(tree);
    const part=(shape,x,z,w,h,d,y,color,solid=false,yaw=0)=>out.push({shape,x,z,w,h,d,y,color,solid,yaw,angle:0,base,kind:'mirante-woodland',treeId:tree.id,species,roadId});
    part('round',px,pz,.32*s,h,.32*s,0,0x795744,true);
    // Multiple overlapping, differently sized low-poly crown lobes.
    const palette=species==='ipe'?[0xcaa33b,0xeacb4b,0xf0d56b,0x6c8948]:[0x3d6d40,0x507f44,0x72944b,0x345e3b];
    for(let k=0;k<5;k++){
      const a=rand(i+k,j+13)*Math.PI*2,r=k?(.7+rand(j+k,i)*.65)*s:0;
      const size=(k?2.3:3.15)*s*(.85+rand(i,j+k)*.22);
      part('crown',px+Math.cos(a)*r,pz+Math.sin(a)*r,size,2.0*s,size*.95,h-.45*s+(k%2)*.5*s,palette[k%4]);
    }
  };
  for(let z=-264,j=0;z<=-216;z+=3.2,j++)for(let x=-449,i=0;x<=-327;x+=3.2,i++){
    const px=x+(rand(i,j)-.5)*2.8,pz=z+(rand(j,i+88)-.5)*2.8;
    if(rand(i+2,j+7)<.34)continue;
    const poly=rectangle(px,pz,0,2.4,2.4);
    if(intersectsRoad(poly,network)||occupied(poly)||trees.some(t=>Math.hypot(t.x-px,t.z-pz)<3.6))continue;
    // Keep the gate's sight line and the doorstep of the terminal house clear.
    if(px>-362&&px<-338&&pz>-240&&pz<-227)continue;
    plant(px,pz,poly,i,j);
  }
  // Small broad-leaved trees in explicitly selected residual roadside
  // pockets on Rua do Mirante. A crown may overhang low masonry, but the
  // trunk and roots remain off the pavement, buildings and entrances.
  for(const road of network.roads.filter(r=>r.name==='Rua do Mirante')){
    const candidates=[];
    for(const side of [-1,1])for(let s=4;s<road.length-4;s+=.8){
      const p=pointAtRoad(road,s),edge=road.width/2+road.sidewalk;
      for(const d of [1.0,1.4,2.2,3.0,3.8]){
        const x=p.x-p.tz*side*(edge+d),z=p.z+p.tx*side*(edge+d);
        const poly=rectangle(x,z,0,.95,.95),crown=rectangle(x,z,0,2.5,2.5);
        if(intersectsRoad(poly,network)||occupied(poly)||trees.some(t=>Math.hypot(t.x-x,t.z-z)<6))continue;
        if(query(near,crown).some(l=>intersectConvex(l.polygon,crown).length))continue;
        const homes=query(near,rectangle(x,z,0,12,12)).filter(l=>l.model.hill);
        if(homes.length<2)continue;
        // Prefer a pocket between homes, within sight of the middle of
        // the street and not a new isolated lawn at its outer boundary.
        candidates.push({x,z,poly,score:Math.abs(s-road.length/2)+d*2});
      }
    }
    candidates.sort((a,b)=>a.score-b.score);
    const best=candidates[0];
    if(best)plant(best.x,best.z,best.poly,road.a,road.b,road.id);
  }
  return {trees,parts:out};
}

export function createOfficialCityIndex(lots,network,target={}){
  const index=Object.assign(target,indexCity(lots)),padChunks=new Map(),cache=new Map();
  index.padChunks=padChunks;
  network.garages=new Map();
  index.siteChunks=new Map();
  for(const part of siteParts()){
    if(canalDistance(part.x,part.z)<2||!part.plaza&&intersectsNewAvenue(rectangle(part.x,part.z,0,part.w,part.d),network))continue;
    const c=chunkAt(part.x,part.z),key=chunkKey(c.x,c.z);
    if(!index.siteChunks.has(key))index.siteChunks.set(key,[]);
    index.siteChunks.get(key).push(part);
    if(part.solid){
      const polygon=rectangle(part.x,part.z,part.yaw??0,part.w,part.d),bounds=polyBounds(polygon);
      indexBounds(index.collisionChunks,bounds,{...part,width:part.w,depth:part.d,yaw:part.yaw??0,polygon,bounds});
    }
  }
  // Match the exact terrace groups rendered by the storefront kit.
  for(const lot of lots)for(const t of shopTerraces(lot)){
    const {x,z}=localToWorld(lot,t.x,lot.depth/2+t.z),width=t.w,depth=t.d;
    const polygon=rectangle(x,z,lot.yaw,width,depth),bounds=polyBounds(polygon);
    indexBounds(index.collisionChunks,bounds,{x,z,yaw:lot.yaw,width,depth,polygon,bounds});
  }
  for(const l of lots)for(const door of l.model.entrances){
    if(door.kind!=='garage')continue;
    if(!l.manual){
      const road=network.roads[l.roadIndex],p=pointAtRoad(road,l.s-l.side*door.x);
      const reach=l.side*(road.width/2+road.sidewalk/2);
      addCurbCut(network.garages,{x:p.x-p.tz*reach,z:p.z+p.tx*reach},p,door.width/2+.2,road.sidewalk/2+.6);
    }else for(let d=0;d<12;d+=.25){
      const p=localToWorld(l,door.x,l.depth/2+d);
      if(!isOfficialPaved(p.x,p.z,network))continue;
      addCurbCut(network.garages,p,{tx:Math.cos(l.yaw),tz:-Math.sin(l.yaw)},door.width/2+.2,3);break;
    }
  }
  for(const l of lots){indexBounds(padChunks,l.padBounds,l);const reach=Math.max(13,...l.model.entrances.map(d=>Math.min(30,d.approachLength??12)+1));l.accessBounds=polyBounds(rectangle(l.x,l.z,l.yaw,l.width+4,l.depth+2*reach));indexBounds(index.accessChunks,l.accessBounds,l);}
  // Resolve doors against the unmodified ground before grading their approaches.
  const terrain=(x,z)=>officialCityTerrainHeight(x,z,index,network,false);
  index.clearAccess=()=>{cache.clear();index.clearWalks?.();};
  index.accessFor=lot=>{

    if(cache.has(lot.id)){const value=cache.get(lot.id);cache.delete(lot.id);cache.set(lot.id,value);return value;}
    const accesses=lot.model.entrances.map(door=>doorLink(lot,door,index,network,terrain)).filter(a=>{
      if(!a||a.slope>.5)return false;
      // A ramp must not cross a neighbor's footprint or the asphalt.
      const seen=new Set();
      for(const key of chunksForBounds(a.bounds))for(const other of index.collisionChunks.get(key)??[]){
        if(other===lot||other.id===lot.id||seen.has(other))continue;seen.add(other);
        if(a.polygons.some(p=>intersectConvex(p,other.polygon).length))return false;
      }
      // The end of a front access intentionally touches the sidewalk;
      // reject only asphalt intersections away from that endpoint.
      for(const key of chunksForBounds(a.bounds))for(const e of network.asphalt.get(key)??[]){
        if(a.polygons.some(p=>intersectConvex(p,e.polygon).length))return false;
      }
      return true;
    });
    if(cache.size>=600)cache.delete(cache.keys().next().value);
    cache.set(lot.id,accesses);return accesses;
  };
  // Compute against the original door links, then register solids so driving
  // collisions and visible walls use the exact same geometry.
  index.closures=network.beachfront?blockClosures(lots,network,index):[];
  if(network.beachfront)index.closures.push(...hillStreetFrontages(lots,network,index,index.closures));
  for(const part of index.closures){
    const c=chunkAt(part.x,part.z),key=chunkKey(c.x,c.z);
    if(!index.siteChunks.has(key))index.siteChunks.set(key,[]);
    index.siteChunks.get(key).push(part);
    if(part.solid){
      const polygon=rectangle(part.x,part.z,part.yaw,part.w,part.d),bounds=polyBounds(polygon);
      indexBounds(index.collisionChunks,bounds,{...part,width:part.w,depth:part.d,polygon,bounds});
    }
  }
  cache.clear();
  const decoration=network.beachfront?streetPockets(lots,network,index):{pockets:[],parts:[]};
  index.streetPockets=decoration.pockets;
  for(const part of decoration.parts){
    const c=chunkAt(part.x,part.z),key=chunkKey(c.x,c.z);
    if(!index.siteChunks.has(key))index.siteChunks.set(key,[]);
    index.siteChunks.get(key).push(part);
    if(part.solid){
      const polygon=rectangle(part.x,part.z,part.yaw,part.w,part.d),bounds=polyBounds(polygon);
      indexBounds(index.collisionChunks,bounds,{...part,width:part.w,depth:part.d,polygon,bounds});
    }
  }
  cache.clear();
  const woodland=network.beachfront?miranteWoodland(lots,network,index):{trees:[],parts:[]};
  index.miranteTrees=woodland.trees;
  for(const part of woodland.parts){
    const c=chunkAt(part.x,part.z),key=chunkKey(c.x,c.z);
    if(!index.siteChunks.has(key))index.siteChunks.set(key,[]);
    index.siteChunks.get(key).push(part);
    if(part.solid){
      const polygon=rectangle(part.x,part.z,part.yaw,part.w,part.d),bounds=polyBounds(polygon);
      indexBounds(index.collisionChunks,bounds,{...part,width:part.w,depth:part.d,polygon,bounds});
    }
  }
  cache.clear();
  index.alleyAt=(x,z)=>{
    const c=chunkAt(x,z),parts=index.paving?.get(chunkKey(c.x,c.z));
    return parts?.some(p=>pointInConvex(p.polygon,x,z))?alleyHeight(parts,x,z,terrain):-Infinity;
  };
  index.accessAt=(x,z)=>{
    const c=chunkAt(x,z),p={x,z},out=[];
    for(const lot of index.accessChunks.get(chunkKey(c.x,c.z))??[]){
      if(insideBounds(p,lot.accessBounds))out.push(...index.accessFor(lot));
    }
    return out;
  };
  return index;
}



