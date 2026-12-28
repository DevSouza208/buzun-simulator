// Bar da Esquina: a low-rise corner restaurant with a wedge-shaped
// lot and a continuous terrace along the Orla and Avenida da Luz.
export const BAR_STATION=549;
export const BAR_SETBACK=30.5;
const footprint=[[-25,-17.5],[-7,-17.5],[26,14.5],[27,17.5],[-27,17.5]];
export const barBuilding=[[-23,-14.5],[-9,-14.5],[18,11.5],[-23,11.5]];
const tables=[[-19,14.2],[-13,14.2],[1,14.2],[7,14.2],[13,14.2],[19,14.2]];
export const cornerBar={
  id:'bar-da-esquina',name:'Bar da Esquina',category:'commercial',modular:true,
  width:54,depth:35,height:5.2,frontYaw:0,footprint,collisionFootprint:barBuilding,
  entrances:[{x:-6,z:11.5,width:4,sill:.11,kind:'pedestrian'}],
  // Only the building and furniture are solid; the terrace remains walkable.
  collisionRects:tables.map(([x,z])=>[x,z,2.65,2.65])
};
const edges=barBuilding.map(([x,z],i)=>{
  const [u,v]=barBuilding[(i+1)%barBuilding.length],length=Math.hypot(u-x,v-z);
  const tx=(u-x)/length,tz=(v-z)/length,nx=tz,nz=-tx;
  return {i,x:(x+u)/2,z:(z+v)/2,length,tx,tz,nx,nz,yaw:Math.atan2(nx,nz)};
});
export const barSignBoards=[{x:-6,y:3.64,z:11.78,width:16,height:1.0,yaw:0},
  {...(()=>{const e=edges[1];return {x:e.x+e.nx*.29,z:e.z+e.nz*.29,yaw:e.yaw};})(),y:3.64,width:15,height:1.0}];
export function cornerBarFacade(box){
  const cream=0xe6d6b3,green=0x31584b,wood=0x744b36,red=0x9f4234,
    glass=0x345b60,metal=0x353d37,tile=0xbcb19c,light=0xffdf9b;
  const shell=(y,h,scale,color,shape='bar-building')=>box(0,y,0,cornerBar.width*scale,h,cornerBar.depth*scale,color,0,0,shape);
  shell(.05,.10,1,tile,'bar-lot');
  shell(2,4,1,cream);
  shell(4.13,.26,1.008,red);
  shell(4.58,.64,.97,red);
  shell(4.96,.12,.91,wood);
  for(const e of edges){
    const {length,tx,tz,nx,nz,yaw}=e;
    const panel=(along,y,w,h,d,color,finish=0,offset=.06,pitch=0)=>
      box(e.x+tx*along+nx*offset,y,e.z+tz*along+nz*offset,w,h,d,color,finish,pitch,'box',0,yaw);
    if(e.i===0||e.i===3){
      // Service sides have fewer windows.
      for(let t=-length/2+3;t<length/2-2;t+=6)panel(t,1.85,2.8,2.2,.13,glass,1);
      continue;
    }
    panel(0,3.64,length-.1,1.12,.32,green,0,.12);
    const bays=Math.ceil(length/4.6),step=length/bays;
    for(let i=0;i<bays;i++){
      const t=-length/2+(i+.5)*step,worldX=e.x+tx*t;
      if(e.i===2&&Math.abs(worldX+6)<3.7)continue;
      panel(t,1.65,step-.24,2.65,.13,wood);
      panel(t,1.75,step-.46,2.24,.15,glass,1,.14);
      panel(t,.62,step-.48,.13,.16,wood,2,.21);
      panel(t,1.75,.12,2.24,.12,wood,2,.22);
    }
    // The striped canopy continues around the angled corner. The short
    // ends leave space for the adjacent roof edge instead of overlapping.
    const count=Math.floor((length-1.6)/1.05),strip=(length-1.6)/count;
    for(let i=0;i<count;i++){
      const t=-length/2+.8+(i+.5)*strip;
      panel(t,3.00,strip,.11,2.15,i%2?cream:red,0,1.1,.10);
      panel(t,2.85,strip,.22,.08,i%2?cream:red,0,2.16);
    }
    for(let t=-length/2+2;t<length/2-1;t+=8){
      panel(t,2.95,.17,.28,.13,metal,0,.23);
      panel(t,2.93,.13,.14,.07,light,2,.32);
    }
  }
  // Entrance and accessible central route from the waterfront.
  box(-6,1.58,11.60,4.25,3,.20,wood);
  box(-6,1.58,11.73,3.85,2.78,.09,glass,1);
  box(-6,1.58,11.80,.10,2.78,.08,wood,2);
  for(const x of [-6.30,-5.70])box(x,1.42,11.85,.07,.46,.06,cream,2);
  for(const [i,[x,z]] of tables.entries()){
    const chair=i%2?green:red;
    box(x,.52,z,.16,.70,.16,metal,0,0,'round');
    box(x,.86,z,1.18,.13,1.18,wood,0,0,'round');
    box(x,.17,z,.58,.12,.58,metal,0,0,'round');
    for(const [dx,dz,yaw] of [[-.96,0,-Math.PI/2],[.96,0,Math.PI/2],[0,-.96,Math.PI],[0,.96,0]]){
      const cx=x+dx,cz=z+dz;
      box(cx,.51,cz,.47,.12,.47,chair,0,0,'box',0,yaw);
      box(cx,.29,cz,.31,.43,.31,metal);
      box(cx+Math.sin(yaw)*.20,.79,cz+Math.cos(yaw)*.20,.47,.46,.08,chair,0,0,'box',0,yaw);
    }
  }
}
