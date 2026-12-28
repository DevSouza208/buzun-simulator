// Shopping Enseada: original low-rise commercial landmark, local metres.
// The main entrance faces the waterfront (+Z).
export const MALL_STATION=17;
export const MALL_SETBACK=53;
export const mall={
  id:'shopping-enseada',name:'Shopping Enseada',modular:true,category:'commercial',
  width:36,depth:44,height:18.7,frontYaw:0,
  entrances:[{x:0,z:22,width:8,sill:.04,kind:'pedestrian',approachLength:25}]
};
export const mallSignBoards=[
  {x:0,y:13.55,z:22.06,width:18,height:3.2,yaw:0},
  {x:-18.06,y:13.55,z:1,width:17,height:3.0,yaw:-Math.PI/2}
];
export function mallFacade(box){
  const stone=0xd6cdbc,cream=0xf1eadb,marine=0x263d46,teal=0x397b80,glass=0x416e80,dark=0x263d4a,bronze=0xa78655;
  // Three low commercial floors and a set-back glazed upper volume.
  box(0,7.5,0,35.3,15,43.3,stone);
  box(0,16.15,-1.0,30,2.3,36,marine);
  box(0,17.38,-1.0,30.4,.25,36.4,cream);
  // Glass storefronts, tall central entrance and continuous pale cornices.
  for(const y of [2.45,7.0,11.2]){
    for(const side of [-1,1]){
      box(side*12.05,y,21.73,9.6,3.65,.23,glass,1);
      for(const k of [-1,0,1])box(side*12.05+k*3.0,y,21.89,.12,3.72,.11,marine,2);
      box(side*17.82,y,-8.4,.22,3.45,20.4,glass,1);
      for(const z of [-17,-12,-7,-2])box(side*17.94,y,z,.15,3.65,.12,marine,2);
    }
  }
  box(0,5.5,21.78,10.8,10.4,.26,glass,1);
  for(const x of [-5.45,-2.7,0,2.7,5.45])box(x,5.5,21.94,.15,10.5,.12,marine,2);
  for(const y of [3.8,7.3])box(0,y,21.93,10.95,.14,.13,marine,2);
  box(0,1.85,21.97,7.7,3.6,.05,dark,1);
  for(const x of [-3.8,-1.9,0,1.9,3.8])box(x,1.85,21.99,.10,3.65,.02,cream,2);
  for(const x of [-.38,.38])box(x,1.55,21.99,.10,.62,.025,bronze,2);
  // Deep fascia, illuminated-looking sign support and rhythm of bronze fins.
  box(0,13.55,21.75,35.6,3.5,.45,marine);
  box(-17.74,13.55,0,.48,3.5,43.4,marine);
  box(17.74,13.55,0,.48,3.5,43.4,marine);
  for(const y of [4.6,9.1,15.15]){
    box(0,y,21.8,35.7,.26,.36,cream,2);
    for(const side of [-1,1])box(side*17.83,y,0,.31,.26,43.6,cream,2);
  }
  for(const x of [-17,-7.1,7.1,17])box(x,6.7,21.84,.32,12.15,.25,bronze,2);
  for(const side of [-1,1]){
    // Metal-clad wings and visible display windows facing the intersection.
    for(const z of [4,7.8,11.6,15.4,19.2])box(side*17.82,6.8,z,.22,11.8,.42,teal,2);
    box(side*17.81,3.4,12.2,.24,4.9,11.3,glass,1);
  }
  // Roof atrium, service housings and coastal landscaping integrated in the facade.
  box(0,17.86,-1,13.2,.65,15.6,glass,1);
  for(let i=-2;i<=2;i++)box(i*2.5,18.22,-1,.10,.11,15.7,marine,2);
  for(const x of [-10.2,10.2]){
    box(x,17.9,-13.5,3.4,.75,3.0,stone);
    box(x,18.34,-13.5,3.55,.12,3.15,marine);
  }
  box(0,15.02,-21.75,35.7,.35,.42,cream);
  for(const x of [-10,-5,0,5,10])box(x,8,-21.79,3.3,5.4,.24,teal,1);
}
