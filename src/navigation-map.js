import {AXIS,ISLAND,gardens} from './boulevard.js?v=0.0.140';
import {mapView,zoomMap,chooseTeleport} from './map-navigation.js?v=0.0.140';
import {MAP_SIZE,HALF_MAP,OFFICIAL_SPAWNS,officialColorAt} from './official-map.js?v=0.0.140';
import {urbanBaseElevation,urbanZoneAt,ZONES} from './official-urban.js?v=0.0.140';
import {CHUNK_SIZE,chunkAt,chunkKey} from './chunks.js?v=0.0.140';
import {ROADS,roadLength,sampleRoadRange} from './world.js?v=0.0.140';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cssSize=canvas=>{
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  }
  return {width,height,dpr};
};
function renderTerrain(){
  const c=document.createElement('canvas');c.width=c.height=769;
  const ctx=c.getContext('2d'),image=ctx.createImageData(769,769);
  const reserved={[ZONES.skate]:[.43,.68,.43],[ZONES.amusement]:[.64,.46,.58],[ZONES.cemetery]:[.49,.57,.62],[ZONES.special]:[.48,.49,.60],[ZONES.industrial]:[.56,.55,.53]};
  for(let row=0;row<769;row++)for(let col=0;col<769;col++){
    const x=col/768*MAP_SIZE-HALF_MAP,z=row/768*MAP_SIZE-HALF_MAP,y=urbanBaseElevation(x,z);
    const zone=urbanZoneAt(x,z);
    const rgb=y<=0?[.25,.46,.57]:reserved[zone]??officialColorAt(x,z,y);
    const shade=y<=0?1:clamp(.88+(urbanBaseElevation(x-32,z-32)-y)*.008,.68,1.1);
    const i=(row*769+col)*4;
    for(let k=0;k<3;k++)image.data[i+k]=Math.round(clamp(rgb[k]*shade*255,0,255));
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);return c;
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
  ctx.font='11px system-ui';ctx.textAlign='right';ctx.fillStyle='#f5f9ee';ctx.strokeStyle='#152821';ctx.lineWidth=3;
  ctx.strokeText(m>=1000?(m/1000)+' km':m+' m',w-12,y-6);ctx.fillText(m>=1000?(m/1000)+' km':m+' m',w-12,y-6);
  ctx.beginPath();ctx.moveTo(x,y-3);ctx.lineTo(x,y);ctx.lineTo(w-12,y);ctx.lineTo(w-12,y-3);
  ctx.strokeStyle='#162721';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle='#eef4e6';ctx.lineWidth=2;ctx.stroke();
}
export function bindNavigationMap({official,network,cityIndex,getPlayer,validTeleport,onTeleport,onOpen,onClose}){
  const $=id=>document.getElementById(id);
  const mini=$('minimap-canvas'),button=$('minimap-button'),dialog=$('navigation-dialog'),full=$('navigation-canvas'),notice=$('navigation-notice');
  const title=$('navigation-title');title.textContent=official?'Orla da Enseada':'Zona de teste';
  const roads=official?network.roads:ROADS.map(r=>({...r,lanes:1,samples:sampleRoadRange(r,0,roadLength(r),1.5)}));
  const layers=[
    {kind:'neighborhood',width:4.6,fill:'#d6dac8'},
    {kind:'local',width:7.2,fill:'#e4e6d6'},
    {kind:'avenue',width:18.4,fill:'#e3dfcc'},
    {kind:'collector',width:13.6,fill:'#c7d7d3'},
    {kind:'diagonal',width:21,fill:'#efdbbf'},
    {kind:'arterial',width:14,fill:'#e4d7b8'},
    {kind:'slip',width:4.2,fill:'#e4d7b8'}
  ].map(l=>({...l,path:roadPath(roads.filter(r=>(r.kind??'local')===l.kind))}));
  const lots=cityIndex&&!official?[...cityIndex.byChunk.values()].flat():[],buildingPath=new Path2D();
  for(const l of lots){l.polygon.forEach((p,i)=>i?buildingPath.lineTo(p.x,p.z):buildingPath.moveTo(p.x,p.z));buildingPath.closePath();}
  let raster=null,viewState={x:0,z:0,span:official?MAP_SIZE*1.035:280},lastMini=-Infinity,lastPose=null;
  const localPaths=view=>{
    if(!official)return layers;
    const a=view.toWorld(0,0),b=view.toWorld(view.width,view.height),start=chunkAt(a.x-15,a.z-15),end=chunkAt(b.x+15,b.z+15);
    const seen=new Set(),paths=layers.map(l=>({...l,path:new Path2D()}));
    for(let cz=start.z;cz<=end.z;cz++)for(let cx=start.x;cx<=end.x;cx++){
      for(const s of network.segments.get(chunkKey(cx,cz))??[]){
        if(seen.has(s))continue;seen.add(s);
        const p=(paths.find(l=>l.kind===s.road.kind)??paths[1]).path;
        p.moveTo(s.a.x,s.a.z);p.lineTo(s.b.x,s.b.z);
      }
    }
    return paths;
  };
  function draw(canvas,state,small=false){
    const {width,height,dpr}=cssSize(canvas),view=mapView(width,height,state.x,state.z,state.span);
    const ctx=canvas.getContext('2d'),p=getPlayer();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle=official?'#254b5e':'#58725a';ctx.fillRect(0,0,width,height);
    ctx.save();ctx.translate(width/2-state.x*view.scale,height/2-state.z*view.scale);ctx.scale(view.scale,view.scale);
    if(official){
      raster??=renderTerrain();
      ctx.drawImage(raster,-HALF_MAP,-HALF_MAP,MAP_SIZE,MAP_SIZE);
      if(!small&&view.scale>.42&&cityIndex){
        const a=view.toWorld(0,0),b=view.toWorld(width,height);
        const first=chunkAt(a.x-15,a.z-15),last=chunkAt(b.x+15,b.z+15);
        if(view.scale>.75){
          ctx.beginPath();
          const seen=new Set();
          for(let z=first.z;z<=last.z;z++)for(let x=first.x;x<=last.x;x++){
            for(const piece of cityIndex.paving?.get(chunkKey(x,z))??[]){
              if(seen.has(piece))continue;
              seen.add(piece);
              piece.polygon.forEach((q,i)=>i?ctx.lineTo(q.x,q.z):ctx.moveTo(q.x,q.z));
              ctx.closePath();
            }
          }
          ctx.fillStyle='#f3edce';ctx.fill();
        }
        ctx.beginPath();
        for(let z=first.z;z<=last.z;z++)for(let x=first.x;x<=last.x;x++){
          for(const lot of cityIndex.byChunk.get(chunkKey(x,z))??[]){
            lot.polygon.forEach((q,i)=>i?ctx.lineTo(q.x,q.z):ctx.moveTo(q.x,q.z));
            ctx.closePath();
          }
        }
        ctx.fillStyle='#dedcca';ctx.fill();
        ctx.strokeStyle='#516b5d';ctx.lineWidth=.75/view.scale;ctx.stroke();
      }
    }else{
      ctx.fillStyle='#86a27a';ctx.fillRect(-10000,-10000,20000,20000);
      ctx.fillStyle='#43574e';ctx.fill(buildingPath);
      ctx.strokeStyle='#62766a';ctx.lineWidth=1/view.scale;ctx.stroke(buildingPath);
    }
    ctx.lineJoin='round';ctx.lineCap='round';
    const paths=small?localPaths(view):layers;
    for(const l of paths){
      const line=Math.max(l.width,(small?1.2:1.3)/view.scale);
      drawStroke(ctx,l.path,line+Math.max(1.2,1.2/view.scale),'#34463f');
      drawStroke(ctx,l.path,line,l.fill);
    }
    if(official){
      ctx.fillStyle='#568456';
      for(const [a,b] of gardens)ctx.fillRect(AXIS-ISLAND,-b,2*ISLAND,b-a);
    }
    ctx.restore();
    if(official&&!small){
      ctx.save();ctx.font='bold 12px system-ui';ctx.textAlign='center';
      ctx.strokeStyle='#17352f';ctx.lineWidth=3;ctx.fillStyle='#fffbe8';
      const labels=[];
      for(const place of OFFICIAL_SPAWNS){
        const {x,y}=view.toScreen(place.x,place.z),w=ctx.measureText(place.name).width/2+4;
        if(x<w||x>width-w||y<24||y>height||labels.some(l=>Math.abs(l.y-y)<17&&Math.abs(l.x-x)<l.w+w))continue;
        ctx.strokeText(place.name,x,y-11);ctx.fillText(place.name,x,y-11);
        labels.push({x,y,w});
      }
      ctx.restore();
    }
    const pos=view.toScreen(p.x,p.z);
    marker(ctx,pos.x,pos.y,p.yaw,small?9:12);
    ctx.font='700 12px system-ui';ctx.fillStyle='#f5f9ee';ctx.strokeStyle='#152821';ctx.lineWidth=3;ctx.textAlign='left';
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
    viewState=official?{x:0,z:0,span:Math.max(1750,2*Math.abs(p.x)+100,2*Math.abs(p.z)+100)}:{x:(p.x+Math.max(-95,Math.min(65,p.x)))/2,z:(p.z+Math.max(-65,Math.min(65,p.z)))/2,span:Math.max(280,Math.abs(p.x)*2.3,Math.abs(p.z)*2.3)};
  }
  function open(){
    if(dialog.open)return;
    onOpen();fit();notice.textContent='Toque ou clique no mapa para teleportar.';dialog.showModal();drawFull();
  }
  function close(){if(dialog.open)dialog.close();}
  function getView(){return mapView(full.clientWidth,full.clientHeight,viewState.x,viewState.z,viewState.span);}
  function zoom(factor,x=full.clientWidth/2,y=full.clientHeight/2){
    viewState=zoomMap(getView(),x,y,factor,official?80:35,official?MAP_SIZE*2:Math.max(1000,viewState.span));
    drawFull();
  }
  function recenter(){const p=getPlayer();viewState={x:p.x,z:p.z,span:official?350:130};drawFull();}
  function teleport(sx,sy){
    const p=getPlayer(),target=getView().toWorld(sx,sy);
    if(official&&(Math.abs(target.x)>=HALF_MAP||Math.abs(target.z)>=HALF_MAP)){
      notice.textContent='Fora dos limites do mapa.';return;
    }
    const pose=chooseTeleport({...target,yaw:p.yaw,roads,valid:validTeleport});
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
  button.addEventListener('click',open);$('navigation-close').addEventListener('click',close);
  $('map-zoom-in').addEventListener('click',()=>zoom(1.6));$('map-zoom-out').addEventListener('click',()=>zoom(1/1.6));
  $('map-center-player').addEventListener('click',recenter);$('map-fit').addEventListener('click',()=>{fit();drawFull();});
  dialog.addEventListener('close',()=>{points.clear();gesture=null;onClose();drawMini(performance.now(),true);button.focus({preventScroll:true});});
  window.addEventListener('resize',()=>{drawMini(performance.now(),true);drawFull();});
  return {open,close,drawMini,get isOpen(){return dialog.open;}};
}


