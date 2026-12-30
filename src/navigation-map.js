import {AXIS,ISLAND,gardens} from './boulevard.js?v=0.0.181';
import {mapView,zoomMap,chooseTeleport} from './map-navigation.js?v=0.0.181';
import {MAP_SIZE,HALF_MAP,OFFICIAL_SPAWNS} from './official-map.js?v=0.0.181';
import {urbanBaseElevation,urbanZoneAt,ZONES} from './official-urban.js?v=0.0.181';
import {polygonArea} from './road-surface.js?v=0.0.181';
import {getPhase2Plan,PHASE2_DISTRICTS,PHASE2_ACCESS_SPAWNS} from './phase2-plan.js?v=0.0.181';
import {getRoadMapSpawn,pointAtRoad} from './official-roads.js?v=0.0.181';
import {ROADS,roadLength,sampleRoadRange} from './world.js?v=0.0.181';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cssSize=canvas=>{
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  }
  return {width,height,dpr};
};
const WATER='#b5d7e5',LAND='#c8d8bb',INK='#3d504e';
export function cartographicColor(zone,y){
  if(y<=0||zone===ZONES.water)return [181,215,229];
  if(zone===ZONES.beach)return [237,223,187];
  if(zone===ZONES.urban||zone===ZONES.residential||zone===ZONES.industrial)return [237,234,225];
  return [202,219,188];
}
function renderTerrain(){
  const size=769,c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d'),image=ctx.createImageData(size,size);
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const x=col/(size-1)*MAP_SIZE-HALF_MAP,z=row/(size-1)*MAP_SIZE-HALF_MAP,y=urbanBaseElevation(x,z);
    const zone=urbanZoneAt(x,z),rgb=cartographicColor(zone,y);
    const shade=y<=0||zone!==ZONES.external?1:clamp(1-y*.0015+(urbanBaseElevation(x-32,z-32)-y)*.0018,.92,1.035);
    const i=(row*size+col)*4;
    for(let k=0;k<3;k++)image.data[i+k]=Math.round(clamp(rgb[k]*shade,0,255));
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);return c;
}
function addPolygon(path,polygon){
  const ring=polygonArea(polygon)<0?[...polygon].reverse():polygon;
  ring.forEach((p,i)=>i?path.lineTo(p.x,p.z):path.moveTo(p.x,p.z));
  path.closePath();
}
function indexedEntries(map){return new Set(map?[...map.values()].flat():[]);}
function polygonPath(entries){
  const path=new Path2D();
  for(const e of entries)if(e.polygon?.length>=3)addPolygon(path,e.polygon);
  return path;
}
export function officialMapFit(width,height,p){
  const aspect=Math.min(width,height);
  return {x:0,z:-460,span:Math.max(1100,1900*aspect/Math.max(1,width),
    (2*Math.abs(p.x)+100)*aspect/Math.max(1,width),
    (2*Math.abs(p.z+460)+100)*aspect/Math.max(1,height))};
}
function roadPath(roads){
  const path=new Path2D();
  for(const r of roads)r.samples.forEach((p,i)=>i?path.lineTo(p.x,p.z):path.moveTo(p.x,p.z));
  return path;
}
function drawStroke(ctx,path,width,color){
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(path);
}
function marker(ctx,x,y,yaw,r=10){
  ctx.save();ctx.translate(x,y);ctx.rotate(yaw);
  ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r*.67,r*.65);ctx.lineTo(0,r*.35);ctx.lineTo(-r*.67,r*.65);ctx.closePath();
  ctx.strokeStyle='#162721';ctx.lineWidth=2.5;ctx.fillStyle='#d1ef82';ctx.stroke();ctx.fill();ctx.restore();
}
function mapScale(ctx,w,h,scale){
  const target=72/scale,pow=10**Math.floor(Math.log10(target)),m=[1,2,5,10].map(a=>a*pow).reduce((best,a)=>Math.abs(a-target)<Math.abs(best-target)?a:best);
  const length=m*scale,x=w-12-length,y=h-12;
  ctx.font='11px system-ui';ctx.textAlign='right';ctx.fillStyle=INK;ctx.strokeStyle='#faf8f0';ctx.lineWidth=3;
  ctx.strokeText(m>=1000?(m/1000)+' km':m+' m',w-12,y-6);ctx.fillText(m>=1000?(m/1000)+' km':m+' m',w-12,y-6);
  ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x,y);ctx.lineTo(w-12,y);ctx.lineTo(w-12,y-3);
  ctx.strokeStyle='#faf8f0';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.stroke();
}
export function bindNavigationMap({official,network,cityIndex,getPlayer,validTeleport,onTeleport,onOpen,onClose}){
  const $=id=>document.getElementById(id);
  const mini=$('minimap-canvas'),button=$('minimap-button'),dialog=$('navigation-dialog'),full=$('navigation-canvas'),notice=$('navigation-notice');
  const title=$('navigation-title'),phaseButton=$('map-phase2');
  title.textContent=official?'Orla da Enseada':'Zona de teste';
  phaseButton.hidden=!official;
  let phase2=false,phasePaths=null;
  const accessPoints=official?PHASE2_ACCESS_SPAWNS.map(p=>({...p,...getRoadMapSpawn(p.id,network)})):[];
  function conceptPaths(){
    if(phasePaths)return phasePaths;
    const plan=getPhase2Plan(),built=(x,z)=>z<-59&&z>-475&&x>70&&x<690+z*620/600,
      housing=polygonPath(plan.lots.filter(l=>!built(l.polygon.reduce((n,p)=>n+p.x,0)/4,l.polygon.reduce((n,p)=>n+p.z,0)/4))),parks=new Path2D();
    for(const p of plan.parks.filter(p=>!built(p.x,p.z))){parks.moveTo(p.x+p.rx,p.z);parks.ellipse(p.x,p.z,p.rx,p.rz,0,0,Math.PI*2);}
    const streets=['collector','local','stub'].map(kind=>{
      const path=new Path2D();
      for(const r of plan.roads.filter(r=>r.kind===kind)){
        let connected=false;for(const p of r.points){if(built(p.x,p.z)){connected=false;continue;}
          if(connected)path.lineTo(p.x,p.z);else path.moveTo(p.x,p.z);connected=true;}
      }
      return {path,width:kind==='collector'?13:kind==='local'?7.2:5.2};
    });
    return phasePaths={housing,parks,streets};
  }
  const roads=official?network.roads:ROADS.map(r=>({...r,lanes:1,samples:sampleRoadRange(r,0,roadLength(r),1.5)}));
  const layers=[
    {kind:'neighborhood',width:4.6,fill:'#fffdf9'},
    {kind:'local',width:7.2,fill:'#fffdf9'},
    {kind:'avenue',width:18.4,fill:'#f7e3ac'},
    {kind:'collector',width:13.6,fill:'#f7e3ac'},
    {kind:'diagonal',width:21,fill:'#f7e3ac'},
    {kind:'arterial',width:14,fill:'#f7e3ac'},
    {kind:'slip',width:4.2,fill:'#fffdf9'}
  ].map(l=>({...l,path:roadPath(roads.filter(r=>(r.kind??'local')===l.kind))}));
  const roadAreas=official?polygonPath(indexedEntries(network.asphalt)):null;
  const walkAreas=official?polygonPath(indexedEntries(network.sidewalk)):null;
  let buildingSource=null,pavingSource=null,buildingPath=new Path2D(),housingPath=new Path2D(),parkPath=new Path2D(),courtPath=new Path2D(),pavingPath=new Path2D(),landmarks=[];
  function updateBuildings(){
    if(!cityIndex)return;
    if(buildingSource!==cityIndex.byChunk){
      buildingSource=cityIndex.byChunk;buildingPath=new Path2D();housingPath=new Path2D();parkPath=new Path2D();courtPath=new Path2D();landmarks=[];
      for(const lot of indexedEntries(buildingSource)){
        addPolygon(lot.model.landmark==='square'?parkPath:lot.model.landmark==='court'?courtPath:lot.model?.residentialKind?housingPath:buildingPath,lot.polygon);
        const name=lot.model?.id??'';
        if(name.includes('catedral')||name.includes('cathedral'))landmarks.push({x:lot.x,z:lot.z,name:'Catedral da Luz'});
        else if(lot.model.landmark||name.includes('shopping')||name.includes('mall'))landmarks.push({x:lot.x,z:lot.z,name:lot.model.name});
      }
    }
    if(pavingSource!==cityIndex.paving){pavingSource=cityIndex.paving;pavingPath=polygonPath(indexedEntries(pavingSource));}
  }
  const teleportRoads=official&&network.roundabout?[
    ...roads.map(r=>{
      if(r.a!==3&&r.b!==3)return r;
      const cut=network.roundabout.trim,p=pointAtRoad(r,r.a===3?cut:r.length-cut);
      const samples=r.a===3?[p,...r.samples.filter(q=>q.s>cut)]:[...r.samples.filter(q=>q.s<r.length-cut),p];
      return {...r,samples};
    }),
    {kind:'roundabout',oneWay:true,width:12,laneWidth:4,lanes:3,samples:Array.from({length:129},(_,i)=>{
      const a=-i*Math.PI*2/128,r=network.roundabout;
      return {x:r.x+Math.cos(a)*30,z:r.z+Math.sin(a)*30};
    })}
  ]:roads;
  const roadLabels=[];
  if(official){
    const seen=new Set();
    for(const road of roads){
      const name=road.kind==='collector'?'Avenida da Orla':road.kind==='avenue'?'Avenida das Flores':road.kind==='diagonal'?'Avenida da Luz':road.name;
      if(!name||road.kind==='slip'||seen.has(name))continue;
      seen.add(name);const p=pointAtRoad(road,road.length*.53);
      roadLabels.push({...p,name});
    }
  }
  let raster=null,viewState={x:0,z:0,span:official?MAP_SIZE*1.035:280},lastMini=-Infinity,lastPose=null;
  function draw(canvas,state,small=false){
    const {width,height,dpr}=cssSize(canvas),view=mapView(width,height,state.x,state.z,state.span);
    const ctx=canvas.getContext('2d'),p=getPlayer();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle=official?WATER:LAND;ctx.fillRect(0,0,width,height);
    ctx.save();ctx.translate(width/2-state.x*view.scale,height/2-state.z*view.scale);ctx.scale(view.scale,view.scale);
    ctx.lineJoin='round';ctx.lineCap='round';
    updateBuildings();
    if(official){
      raster??=renderTerrain();
      ctx.drawImage(raster,-HALF_MAP,-HALF_MAP,MAP_SIZE,MAP_SIZE);
      if(view.scale>.55){
        ctx.fillStyle='#d7d6cd';ctx.fill(walkAreas);ctx.fill(pavingPath);
      }
    }else{ctx.fillStyle=LAND;ctx.fillRect(-10000,-10000,20000,20000);}
    if(!official||view.scale>.24){
      ctx.fillStyle='#86968e';ctx.fill(housingPath);
      ctx.fillStyle='#657b73';ctx.fill(buildingPath);
      ctx.fillStyle='#a4c795';ctx.fill(parkPath);
      ctx.fillStyle='#769e97';ctx.fill(courtPath);
    }
    if(official&&phase2&&!small){
      const plan=conceptPaths();
      ctx.fillStyle='#b4a591';ctx.fill(plan.housing);
      ctx.fillStyle='#93bb7c';ctx.fill(plan.parks);
      for(const r of plan.streets)drawStroke(ctx,r.path,Math.max(r.width+1.6,2/view.scale),'#b4bdb0');
      for(const r of plan.streets)drawStroke(ctx,r.path,Math.max(r.width,1.4/view.scale),'#f7f4e9');
    }
    if(official){
      // Actual street polygons, including curved intersections, slip lanes
      // and compact ends. One shared fill covers internal segment seams.
      ctx.lineWidth=1.4/view.scale;ctx.strokeStyle='#a8b1a7';ctx.stroke(roadAreas);
      ctx.fillStyle='#fffdf9';ctx.fill(roadAreas);
      if(network.roundabout){
        const r=network.roundabout;
        ctx.beginPath();ctx.arc(r.x,r.z,r.inner-1,0,Math.PI*2);
        ctx.fillStyle='#a4c795';ctx.fill();
      }
    }else{
      for(const l of layers){
        const line=Math.max(l.width,1.3/view.scale);
        drawStroke(ctx,l.path,line+1.6/view.scale,'#a8b1a7');
      }
      for(const l of layers)drawStroke(ctx,l.path,Math.max(l.width,1.3/view.scale),l.fill);
    }
    if(official){
      ctx.fillStyle='#a4c795';
      for(const [a,b] of gardens)ctx.fillRect(AXIS-ISLAND,-b,2*ISLAND,b-a);
    }
    ctx.restore();
    if(official){
      ctx.save();ctx.textAlign='center';ctx.strokeStyle='#f9f7f0';ctx.lineWidth=3.5;ctx.fillStyle=INK;
      const labels=[];
      const drawLabel=(place,dy,poi=false)=>{
        const {x,y:sy}=view.toScreen(place.x,place.z),y=sy+dy,w=ctx.measureText(place.name).width/2+5;
        if(x<w+4||x>width-w-4||y<24||y>height-26||labels.some(l=>Math.abs(l.y-y)<19&&Math.abs(l.x-x)<l.w+w))return;
        if(Math.hypot(x-width/2,y-height/2)<22&&small)return;
        if(poi){ctx.beginPath();ctx.arc(x,sy,3.2,0,Math.PI*2);ctx.fillStyle='#528173';ctx.fill();ctx.fillStyle=INK;}
        ctx.strokeText(place.name,x,y);ctx.fillText(place.name,x,y);labels.push({x,y,w});
      };
      ctx.font='600 12px system-ui';
      if(!small){
        if(phase2){
          for(const district of PHASE2_DISTRICTS)drawLabel(district,0);
          for(const point of accessPoints){
            const screen=view.toScreen(point.x,point.z);
            ctx.beginPath();ctx.arc(screen.x,screen.y,5.5,0,Math.PI*2);
            ctx.fillStyle='#d1ef82';ctx.strokeStyle='#344d43';ctx.lineWidth=1.8;
            ctx.fill();ctx.stroke();ctx.fillStyle=INK;ctx.strokeStyle='#f9f7f0';ctx.lineWidth=3.5;
          }
        }else for(const district of PHASE2_DISTRICTS.filter(d=>d.existing))drawLabel(district,0);
        for(const place of OFFICIAL_SPAWNS.filter(p=>['south','center','east','luz'].includes(p.id)))
          drawLabel(place.id==='luz'&&network.roundabout?{...place,x:network.roundabout.x,z:network.roundabout.z}:place,-10);
        if(view.scale>.4)for(const place of landmarks)drawLabel(place,-9,true);
        if(!landmarks.some(p=>p.name==='Catedral da Luz'))for(const p of OFFICIAL_SPAWNS.filter(p=>p.id==='catedral'))drawLabel(p,-10,true);
      }
      ctx.font='500 11px system-ui';
      for(const place of roadLabels)drawLabel(place,-9);
      if(!small)for(const place of OFFICIAL_SPAWNS.filter(p=>['canal','ipes','enseadas','flores'].includes(p.id)&&!roadLabels.some(r=>r.name===p.name)))drawLabel(place,-9);
      ctx.restore();
    }
    const pos=view.toScreen(p.x,p.z);
    marker(ctx,pos.x,pos.y,p.yaw,small?9:12);
    ctx.font='700 12px system-ui';ctx.fillStyle=INK;ctx.strokeStyle='#faf8f0';ctx.lineWidth=3;ctx.textAlign='left';
    ctx.strokeText('N',9,18);ctx.fillText('N',9,18);
    mapScale(ctx,width,height,view.scale);
    return view;
  }
  function drawFull(){if(dialog.open)draw(full,viewState);}
  function drawMini(now=performance.now(),force=false){
    if(dialog.open||!force&&now-lastMini<100)return;
    const p=getPlayer();
    if(!force&&lastPose&&Math.hypot(p.x-lastPose.x,p.z-lastPose.z)<.3&&Math.abs(p.yaw-lastPose.yaw)<.025)return;
    lastMini=now;lastPose={x:p.x,z:p.z,yaw:p.yaw};
    draw(mini,{x:p.x,z:p.z,span:official?240:105},true);
  }
  function fit(){
    const p=getPlayer();
    viewState=official?officialMapFit(full.clientWidth,full.clientHeight,p):{x:(p.x+Math.max(-95,Math.min(65,p.x)))/2,z:(p.z+Math.max(-65,Math.min(65,p.z)))/2,span:Math.max(280,Math.abs(p.x)*2.3,Math.abs(p.z)*2.3)};
  }
  function setPhase2(value){
    phase2=official&&value;phaseButton.setAttribute('aria-pressed',String(phase2));
    phaseButton.textContent=phase2?'Mapa atual':'Fase 2';
    title.textContent=phase2?'Orla da Enseada · Fase 2':official?'Orla da Enseada':'Zona de teste';
    notice.textContent=phase2?'Planta em planejamento · pontos verdes: acessos já jogáveis.':'Toque ou clique no mapa para teleportar.';
    drawFull();
  }
  function open(){
    if(dialog.open)return;
    onOpen();dialog.showModal();fit();setPhase2(false);
  }
  function close(){if(dialog.open)dialog.close();}
  function getView(){return mapView(full.clientWidth,full.clientHeight,viewState.x,viewState.z,viewState.span);}
  function zoom(factor,x=full.clientWidth/2,y=full.clientHeight/2){
    viewState=zoomMap(getView(),x,y,factor,official?80:35,official?MAP_SIZE*2:Math.max(1000,viewState.span));
    drawFull();
  }
  function recenter(){const p=getPlayer();viewState={x:p.x,z:p.z,span:official?350:130};drawFull();}
  function teleport(sx,sy){
    if(phase2){
      const v=getView(),point=accessPoints.find(p=>{const s=v.toScreen(p.x,p.z);return Math.hypot(s.x-sx,s.y-sy)<=15;});
      if(!point){notice.textContent='Rua planejada, ainda não construída. Escolha um acesso verde.';return;}
      if(!validTeleport(point)){notice.textContent='Acesso temporariamente bloqueado.';return;}
      if(onTeleport(point)!==false)close();
      return;
    }
    const p=getPlayer(),target=getView().toWorld(sx,sy);
    if(official&&(Math.abs(target.x)>=HALF_MAP||Math.abs(target.z)>=HALF_MAP)){
      notice.textContent='Fora dos limites do mapa.';return;
    }
    const pose=chooseTeleport({...target,yaw:p.yaw,roads:teleportRoads,valid:validTeleport});
    if(!pose){notice.textContent='Local inacessível. Escolha uma rua ou terreno livre.';return;}
    if(onTeleport(pose)!==false)close();
  }
  const points=new Map();let gesture=null;
  function coord(e){const r=full.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  function midpoint(){const v=[...points.values()];return {x:(v[0].x+v[1].x)/2,y:(v[0].y+v[1].y)/2,d:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y)};}
  full.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    e.preventDefault();full.setPointerCapture(e.pointerId);const p=coord(e);points.set(e.pointerId,p);
    if(points.size===1)gesture={start:p,last:p,moved:false};
    else if(points.size===2){gesture={pinch:midpoint(),moved:true};}
  });
  full.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId)||!gesture)return;
    const p=coord(e);points.set(e.pointerId,p);
    if(points.size>=2){
      const next=midpoint(),prior=gesture.pinch;
      if(prior&&prior.d>0){
        const v=getView();viewState.x-=(next.x-prior.x)/v.scale;viewState.z-=(next.y-prior.y)/v.scale;
        viewState=zoomMap(getView(),next.x,next.y,next.d/prior.d,official?80:35,official?MAP_SIZE*2:Math.max(1000,viewState.span));
      }
      gesture={pinch:next,moved:true};drawFull();return;
    }
    if(!gesture.last)gesture={start:p,last:p,moved:true};
    if(Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)>5)gesture.moved=true;
    if(gesture.moved){const v=getView();viewState.x-=(p.x-gesture.last.x)/v.scale;viewState.z-=(p.y-gesture.last.y)/v.scale;drawFull();}
    gesture.last=p;
  });
  function release(e,cancel=false){
    if(!points.has(e.pointerId))return;
    const p=coord(e),tap=!cancel&&points.size===1&&gesture&&!gesture.moved&&Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)<6;
    points.delete(e.pointerId);
    if(points.size===1){const last=[...points.values()][0];gesture={start:last,last,moved:true};}
    else if(!points.size)gesture=null;
    if(tap)teleport(p.x,p.y);
  }
  full.addEventListener('pointerup',e=>release(e));
  full.addEventListener('pointercancel',e=>release(e,true));
  full.addEventListener('lostpointercapture',e=>release(e,true));
  full.addEventListener('wheel',e=>{e.preventDefault();const p=coord(e);zoom(Math.exp(-clamp(e.deltaY,-200,200)*.003),p.x,p.y);},{passive:false});
  phaseButton.addEventListener('click',()=>setPhase2(!phase2));
  button.addEventListener('click',open);$('navigation-close').addEventListener('click',close);
  $('map-zoom-in').addEventListener('click',()=>zoom(1.6));$('map-zoom-out').addEventListener('click',()=>zoom(1/1.6));
  $('map-center-player').addEventListener('click',recenter);$('map-fit').addEventListener('click',()=>{fit();drawFull();});
  dialog.addEventListener('close',()=>{points.clear();gesture=null;onClose();drawMini(performance.now(),true);button.focus({preventScroll:true});});
  window.addEventListener('resize',()=>{drawMini(performance.now(),true);drawFull();});
  return {open,close,drawMini,get isOpen(){return dialog.open;}};
}



