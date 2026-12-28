// Shopping Enseada: a convex, chamfered footprint follows the diagonal
// Avenida da Luz and turns into the waterfront facade. Local metres.
export const MALL_STATION=10;
export const MALL_SETBACK=44.5;
const footprint=[
  [-2,-30.5],[17,-30.5],[17,30.5],[6,30.5],
  [3,29.5],[0,27.5],[-17,8.5]
];
export const mall={
  id:'shopping-enseada',name:'Shopping Enseada',modular:true,category:'commercial',
  width:34,depth:61,height:18.7,frontYaw:0,footprint,
  entrances:[{x:11.5,z:30.5,width:9.4,sill:.04,kind:'pedestrian',approachLength:12}]
};
const edges=footprint.map(([x,z],i)=>{
  const [u,v]=footprint[(i+1)%footprint.length],length=Math.hypot(u-x,v-z);
  const tx=(u-x)/length,tz=(v-z)/length,nx=tz,nz=-tx;
  return {i,x:(x+u)/2,z:(z+v)/2,length,tx,tz,nx,nz,yaw:Math.atan2(nx,nz)};
});
export const mallSignBoards=[2,5].map(i=>{
  const e=edges[i];
  return {x:e.x+e.nx*.29,y:13.5,z:e.z+e.nz*.29,width:Math.min(18,e.length-.8),height:2.8,yaw:e.yaw};
});
export function mallFacade(box){
  const stone=0xd6cdbc,cream=0xf1eadb,marine=0x263d46,teal=0x397b80,glass=0x416e80,dark=0x263d4a,bronze=0xa78655;
  // Shared polygon mesh: body, roof cornice and recessed upper volume
  // use exactly the same outline as the foundation and collision.
  const shell=(y,h,scale,color)=>box(0,y,0,mall.width*scale,h,mall.depth*scale,color,0,0,'mall-shell');
  shell(7.5,15,1,stone);
  shell(15.12,.24,1,cream);
  shell(16.32,2.16,.85,marine);
  shell(17.52,.24,.86,cream);
  shell(17.95,.6,.66,glass);
  shell(18.32,.14,.67,marine);

  for(const e of edges){
    const {length,tx,tz,nx,nz,yaw}=e;
    // A local panel follows each facade segment, including the short
    // chamfers around the corner. No rectangular wings cross the lot.
    const panel=(along,y,w,h,depth,color,finish=0,offset=.025)=>
      box(e.x+tx*along+nx*offset,y,e.z+tz*along+nz*offset,w,h,depth,color,finish,0,'box',0,yaw);
    const span=length-.08;
    panel(0,13.5,span,3.1,.25,marine,0,.12);
    for(const y of [4.65,9.05,15.12])panel(0,y,span,.24,.27,cream,2,.11);
    if(e.i===2){
      // Main doors face the Orla and are nearly flush with the footway.
      panel(0,5.4,length-.7,10.5,.14,glass,1,.07);
      panel(0,1.85,9.4,3.6,.06,dark,1,.17);
      for(const t of [-4.7,-2.35,0,2.35,4.7])panel(t,1.85,.12,3.65,.08,cream,2,.22);
      for(const t of [-.4,.4])panel(t,1.55,.1,.65,.06,bronze,2,.26);
      panel(0,3.8,length-.7,.13,.12,marine,2,.18);
      panel(0,7.3,length-.7,.13,.12,marine,2,.18);
      continue;
    }
    const bays=Math.max(1,Math.round(length/5.5)),step=length/bays;
    for(let i=0;i<bays;i++){
      const t=-length/2+(i+.5)*step;
      for(const y of [2.45,6.94,11.15])panel(t,y,step-.22,3.65,.16,glass,1,.08);
      // Metal mullions trace the curved outline continuously.
      if(step>2)panel(t,6.9,.13,12.1,.18,marine,2,.17);
      if(i>0)panel(t-step/2,6.9,.15,12.1,.20,e.i>=3?bronze:teal,2,.14);
    }
  }
}
