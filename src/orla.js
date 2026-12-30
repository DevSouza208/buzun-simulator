import {miranteFacade} from './mirante-landmarks.js?v=0.0.184';
import {LUZ_ROUNDABOUT,plazaPoint} from './plaza-roundabout.js?v=0.0.184';
import {residentialFacade} from './residential.js?v=0.0.184';
import {cornerBar,BAR_STATION,BAR_SETBACK,cornerBarFacade} from './corner-bar.js?v=0.0.184';
import {mall,MALL_STATION,MALL_SETBACK,mallFacade} from './mall.js?v=0.0.184';
import {canalX,CANAL_HALF_WIDTH,bankPoint,bankPath,IPES_WEST,IPES_EAST,LUZ_EXTENSION} from './canal-avenues.js?v=0.0.184';
import {PLAZA_RISE,floresRise,luzRise} from './avenue-grades.js?v=0.0.184';
import {EAST,NW,along,diagonalLots,skyline,highrise,tx,tz} from './diagonal.js?v=0.0.184';
import {cathedral,CATHEDRAL_STATION,cathedralFacade} from './cathedral.js?v=0.0.184';
import {AXIS,LENGTH,ENSEADAS_STATION,addGardens,shops,distributeShops} from './boulevard.js?v=0.0.184';
// Metres. Positive Z faces the sea, negative Z is the building frontage.
export const END=800,LEVEL=3.55,PROMENADE=9;
export const places=[
  ['south','Orla Oeste',-710],['center','Praia Central',0],['east','Orla Leste',750]
].map(([id,name,x])=>({id,name,x,z:5,yaw:Math.PI/2}));
places.push({id:'morro',name:'Morro do Mirante',x:-333,z:-258,yaw:Math.PI/2});
places.push({id:'quadra',name:'Quadra do Mirante',x:-365,z:-258,yaw:Math.PI/2});
places.push({id:'bairro',name:'Vila das Enseadas',x:-580,z:-110.2,yaw:Math.PI/2});
places.push({id:'enseadas',name:'Rua das Enseadas',x:-350,z:-ENSEADAS_STATION,yaw:Math.PI/2});
places.push({id:'flores',name:'Avenida das Flores',x:AXIS+7.5,z:-34,yaw:0});
places.push({id:'luz',name:'Praça da Luz',x:AXIS+7.5,z:-LENGTH+94,yaw:0});
const cathedralSpawn=along(CATHEDRAL_STATION,-7.1);
places.push({id:'catedral',name:'Catedral da Luz',...cathedralSpawn,yaw:Math.atan2(-tx,tz)});
places.push({id:"canal",name:"Avenida do Canal",x:-796.5,z:-190,yaw:0},{id:"ipes",name:"Avenida dos Ipês",x:350,z:-642,yaw:Math.PI/2});
export function coastalGraph(){
  const nodes=[[-END,0],[END,0],[AXIS,0],[AXIS,-LENGTH],[EAST,0],[along(-NW).x,along(-NW).z],...[-440,-930,-977].map(z=>{const p=bankPoint(z);return [p.x,p.z]}),[750,-905]].map(([x,z],id)=>({id,x,z,roads:[],radius:0}));
  const edge=(a,b,kind)=>({a,b,kind,points:[a,b].map(i=>({x:nodes[i].x,z:nodes[i].z}))});
  const curved=(a,b,name,points)=>({...edge(a,b,'arterial'),name,points:[{x:nodes[a].x,z:nodes[a].z},...points.slice(1,-1),{x:nodes[b].x,z:nodes[b].z}]});
  return {nodes,edges:[edge(0,2,'collector'),edge(2,4,'collector'),edge(2,3,'avenue'),
    edge(3,4,'diagonal'),edge(5,3,'diagonal'),edge(4,1,'collector'),
    curved(0,6,'Avenida do Canal',bankPath(0,-440)),
    curved(6,7,'Avenida do Canal',bankPath(-440,-930)),
    curved(7,8,'Avenida do Canal',bankPath(-930,-977)),
    curved(3,6,'Avenida dos Ipês',IPES_WEST),
    curved(3,9,'Avenida dos Ipês',IPES_EAST),
    curved(5,7,'Avenida da Luz',LUZ_EXTENSION)]};
}

const colors=[0xf3d3a0,0xf7ebcd,0x9bc7c4,0xe3a28a,0xb6c9df,0xecbe75,0xe8dfd4,0xb1c7a3];
const trims=[0x237c81,0xb55740,0x41638b,0x4c6862,0x975c42];
export const towers=Array.from({length:24},(_,i)=>{
  const floors=[4,7,5,10,3,8,6,12,5,9,4,6][i%12];
  const width=[14,18,16,21,15][i%5],depth=12+(i*7)%5;
  return {id:'orla-'+i,modular:true,category:'commercial',lotMargin:.08,width,depth,height:4+floors*3,
    floors,frontYaw:0,style:i%4,wall:colors[i%8],trim:trims[i%5],
    entrances:[{x:0,z:depth/2,width:2,sill:.06,kind:'pedestrian'}]};
});
// Infill of the western corner at the Orla/Flores junction.
// The rear remains three metres clear of the existing property wall.
export const floresBakery={...towers[4],id:'padaria-flores',name:'Padaria Pão de Sal',width:19.38,depth:18.3,
  floors:2,height:10,style:0,wall:0xe4c8a3,trim:0x735049,cornerShop:true,
  entrances:[{x:0,z:9.15,width:2.6,sill:.06,kind:'pedestrian'}]};
export function frontages(){
  const records=[];
  let x=-END+22,seed=315;
  const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  while(x<END-23){
    let i=Math.floor(roll()*towers.length);
    const last=records.at(-1)?.model;
    while(last&&(last.wall===towers[i].wall||last.floors===towers[i].floors))i=(i+1)%towers.length;
    const model=towers[i];
    if(x+model.width>END-18)break;
    records.push({model,roadIndex:0,s:x+model.width/2+END,side:-1,
      setback:11.35+model.depth/2+roll()*.10,pad:LEVEL});
    x+=model.width+.25+roll()*.05;
  }
  // Preserve original coastal lot IDs even where the new intersection removes buildings.
  const lots=[];
  records.forEach((r,id)=>{
    const x=r.s-END;
    if(Math.abs(x-AXIS)<r.model.width/2+16)return;
    if(x+ r.model.width/2>EAST-85&&x-r.model.width/2<EAST+26)return;
    lots.push({...r,id,roadIndex:x<AXIS?0:x<EAST?1:5,s:x<AXIS?r.s:x-(x<EAST?AXIS:EAST)});
  });
  for(const side of [-1,1]){
    let start=35,i=0;
    while(start<LENGTH-32){
      const model=towers[[0,2,5,4,9,1,8,6,10,12,14,16][(i+(side>0?4:0))%12]];
      if(start+model.width>LENGTH-(side>0?89:38))break;
      lots.push({id:'flores-'+side+'-'+i,model,roadIndex:2,side,s:start+model.width/2,
        pad:LEVEL+floresRise(start+model.width/2),setback:15.55+model.depth/2,shop:(i*5+(side>0?3:0))%shops.length});
      start+=model.width+.28;
      i++;
    }
  }
  diagonalLots(lots,towers,s=>LEVEL+luzRise(s));
  // Make room for the landmark's 56 x 82 m lot on the northeast frontage.
  const reserved=lots.filter(l=>!(l.roadIndex===3&&l.side===-1&&Math.abs(l.s-CATHEDRAL_STATION)<(cathedral.width+l.model.width)/2+2));
  reserved.push({id:'catedral-da-luz',model:cathedral,roadIndex:3,s:CATHEDRAL_STATION,side:-1,
    setback:62,pad:LEVEL+luzRise(CATHEDRAL_STATION)+.35});
  // Shopping no lote livre a leste do encontro da Luz com a Orla.
  // Acrescentado após as marcas, sem deslocar nenhuma loja já existente.
  return [...distributeShops(reserved),
    {id:floresBakery.id,model:floresBakery,roadIndex:0,s:END+43.25,side:-1,setback:20.85,pad:LEVEL,
      shop:shops.findIndex(s=>s[0]==='PÃO DE SAL'),shopSignOnly:true},
    {id:mall.id,model:mall,roadIndex:5,s:MALL_STATION,
    side:-1,setback:MALL_SETBACK,pad:LEVEL},{id:cornerBar.id,model:cornerBar,roadIndex:1,s:BAR_STATION,side:-1,setback:BAR_SETBACK,pad:LEVEL}];
}

// All dimensions relative to the lot base. One colored box batch per chunk.
export function facade(m,box,shop){
  if(m.landmark)return miranteFacade(m,box);
  if(m.id===cathedral.id)return cathedralFacade(box);
  if(m.id===mall.id)return mallFacade(box);
  if(m.id===cornerBar.id)return cornerBarFacade(box);
  if(m.residentialKind)return residentialFacade(m,box);
  if(skyline.some(model=>model.id===m.id))return highrise(m,box,shop);
  const {width:w,depth:d,height:h,wall,trim,style,floors}=m;
  const glass=0x345866,white=0xfff4df,front=d/2;
  box(0,h/2,0,w,h,d,wall);
  if(shop==null){
    box(0,1.9,front+.06,w-.6,3.5,.16,glass,1);
    box(0,1.52,front+.21,2.3,3,.17,0x182f40);
  }
  for(const side of [-1,1]){
    if(shop==null){
      box(side*1.25,1.62,front+.25,.21,3.25,.35,white);
      box(side*w*.42,1.9,front+.2,.55,3.8,.5,white);
    }
    box(side*(w/2+.03),h/2,0,.13,h,d*.17,trim);
    box(side*w*.26,h/2,-front-.04,w*.28,h-3,.12,glass,1);
  }
  if(shop==null){
    box(0,3.63,front+.65,w+.12,.38,1.7,trim);
    box(0,3.39,front+1.4,w,.14,.16,white);
  }
  // Ground-floor shopfronts and striped fabric shades.
  if(shop==null && style%2===0)for(const side of [-1,1]){
    const width=w*.34;
    for(let i=0;i<9;i++){
      const x=side*w*.255+(i-4)*width/9;
      box(x,3.05,front+.89,width/9,.15,1.72,i%2?white:trim,0,.24);
      box(x,2.74,front+1.71,width/9,.3,.08,i%2?white:trim);
    }
  }
  if(m.cornerShop){
    const edge=w/2,glass=0x4b6766,frame=0x503d33;
    const side=(along,y,width,height,depth,color,finish=0,offset=.06)=>
      box(edge+offset,y,along,width,height,depth,color,finish,0,'box',0,Math.PI/2);
    for(let i=0;i<4;i++){
      const z=(i-1.5)*d/4;
      side(z,1.60,d/4-.35,2.62,.12,frame);
      side(z,1.63,d/4-.62,2.35,.10,glass,1,.16);
      side(z,1.64,.10,2.40,.10,frame,2,.23);
    }
    side(0,3.56,d-.55,.66,.18,m.trim,0,.12);
    side(0,2.98,d-.55,.16,1.05,m.trim,0,.52);
    for(let f=0;f<floors;f++)for(let i=0;i<4;i++){
      const z=(i-1.5)*d/4,y=4+f*3+1.42;
      side(z,y,d/4*.64,1.93,.12,frame);
      side(z,y,d/4*.60,1.76,.10,glass,1,.15);
    }
  }
  const bays=style===1?4:3;
  for(let f=0;f<floors;f++){
    const y=4+f*3;
    for(let j=0;j<bays;j++){
      const x=(j-(bays-1)/2)*w/bays;
      box(x,y+1.42,front+.05,w/bays*.73,1.93,.14,glass,1);
      box(x,y+1.42,front+.15,.105,1.94,.09,white,2);
    }
    const span=style===0?w*.94:style===1?w*.46:w*.31;
    const offset=style===0?0:(style===2||f%2===0?1:-1)*(w-span)*.47;
    box(offset,y+.1,front+.57,span,.23,1.39,white);
    box(offset,y+.63,front+1.17,span,.89,.14,style===3?trim:0x88afb2);
    box(offset,y+1.1,front+1.17,span,.1,.17,white,2);
    if((f+style)%3===0){
      const x=offset+span*.23;
      box(x,y+1.19,front+.91,1.55,.29,.48,0xb86e4f);
      box(x,y+1.47,front+.91,1.42,.36,.51,0x4e8f56);
    }
  }
  if(style===2)box(-w*.44,h/2+2,front+.26,.8,h-3,.6,trim);
  box(0,h+.18,0,w+.65,.36,d+.65,white);
  box(-w*.17,h+1.2,-1,w*.42,2.2,d*.48,trim);
  box(-w*.17,h+2.37,-1,w*.44,.2,d*.5,white);
}

export function siteParts(){
  const out=[];
  function part(shape,x,z,w,h,d,color,y,angle=0,yaw=0,solid=false,base=null){
    const piece={shape,x,z,w,h,d,color,y,angle,yaw,solid,base};
    out.push(piece);return piece;
  }
  for(let x=-775;x<=775;x+=25){
    const z=14.65,h=5.7+Math.cos(x)*.8,base=LEVEL+.205;
    part('round',x,z,.44,h,.44,0x956c49,0,0,0,true,base);
    for(let i=0;i<13;i++){
      const a=i*2.4+x,top=i>=8;
      part('frond',x,z,(top?2.05:3.1)+.34*Math.sin(a),1,.94,
        [0x186e59,0x398849,0x78a845,0x26906a][i%4],h-.56,top?.37:-.18+.1*Math.sin(a),a,false,base);
    }
    for(let i=0;i<3;i++)part('round',x+.24*Math.sin(i*2.1),z+.24*Math.cos(i*2.1),.32,.48,.32,0x986227,h-.44,0,0,false,base);
  }
  for(let x=-765;x<780;x+=34){
    const z=25+3*Math.sin(x*.09),color=[0xe36248,0x269baf,0xeeb945][Math.abs(x)%3];
    part('round',x,z,.095,2.3,.095,0xf5e6c6,-.12);
    part('cone',x,z,3.9,.85,3.9,color,2.12);
  }
  // Low masonry quay wall along the east bank, clear of both bridge
  // sidewalks. It follows the raised dry land, not the water surface.
  for(const [start,limit] of [[-82,-ENSEADAS_STATION-6],[-ENSEADAS_STATION+6,-12]])for(let z=start;z<limit;z+=10){
    const end=Math.min(z+10,limit),center=(z+end)/2;
    const x=canalX(center)+CANAL_HALF_WIDTH+3;
    part('box',x,center,.65,LEVEL+.48,end-z,0xa8aaa2,-.06,0,0,true,0);
    part('box',x,center,.84,.16,end-z,0xc6c5b6,LEVEL+.42,0,0,false,0);
  }
  // Rear lot line separating the towers from the residential back gardens.
  for(const [start,end] of [[-740,49],[91,586],[722,775]]){
    for(let a=start;a<end;a+=12){
      const b=Math.min(end,a+12),x=(a+b)/2;
      part('box',x,-33.25,b-a,2.2,.30,0xd9c9b1,-.35,0,0,true,LEVEL);
      part('box',x,-33.25,b-a,.12,.38,0x947f70,1.85,0,0,false,LEVEL);
      part('box',a+.2,-33.25,.4,2.35,.4,0xb8a590,-.35,0,0,false,LEVEL);
    }
  }
  addGardens(part,s=>LEVEL+floresRise(s));
  // Central garden, set below the curb collar. The border is segmented
  // for collision so no invisible square obstructs the circulating lanes.
  const center=LUZ_ROUNDABOUT,base=null;
  const plazaPart=(...args)=>{const p=part(...args);p.plaza=true;return p;};
  for(let i=0;i<48;i++){
    const angle=(i+.5)*Math.PI*2/48,p=plazaPoint(angle,22.25);
    plazaPart('box',p.x,p.z,2.94,.28,.46,0xd6cfc1,.03,0,-angle-Math.PI/2,true,base);
  }
  // Trees, circular beds and a low ornamental monument.
  for(let i=0;i<9;i++){
    const angle=i*Math.PI*2/9,p=plazaPoint(angle,14);
    plazaPart('round',p.x,p.z,.47,4,.47,0x8d674c,0,0,0,true,base);
    for(let j=0;j<3;j++){
      const a=angle+j*2.094;
      plazaPart('crown',p.x+Math.cos(a)*1.15,p.z+Math.sin(a)*1.15,4.2,3.6,4.2,[0x4f8b48,0x75a758,0x639a54][j],3.1,0,a,false,base);
    }
  }
  for(let i=0;i<24;i++){
    const p=plazaPoint(i*Math.PI*2/24,18);
    plazaPart('crown',p.x,p.z,2.65,.65,1.9,0x548748,.08,0,i,false,base);
    const q=plazaPoint(i*Math.PI*2/24,18.2);
    plazaPart('crown',q.x,q.z,1.3,.46,1.2,i%2?0xf0b95e:0xe87c95,.55,0,i,false,base);
  }
  plazaPart('round',center.x,center.z,9,.45,9,0xd4cabc,0,0,0,false,base);
  plazaPart('round',center.x,center.z,4.6,.85,4.6,0xa2b5b4,.45,0,0,true,base);
  plazaPart('round',center.x,center.z,1.7,3.8,1.7,0xe1ded0,1.3,0,0,true,base);
  plazaPart('crown',center.x,center.z,2.5,2.5,2.5,0xd7b766,4.8,0,0,false,base);
  return out;
}



