// Original coastal residential kit. Lightweight modular geometry; all
// dimensions are metres and the same catalogue drives the lot and renderer.
const walls=[0xe5c9a8,0xe7ded1,0xbfcfc0,0xd9b5a3,0xd1d9df,0xf0dbc2];
const roofs=[0x9c5140,0x7c5547,0x625d57,0x926353];
export const residentialModels=Array.from({length:12},(_,i)=>{
  const kind=i%6<3?'house':i%6<5?'townhouse':'apartment';
  const floors=kind==='house'?1:kind==='townhouse'?2:3+(i>5?1:0);
  const width=kind==='house'?9+(i%3)*1.1:kind==='townhouse'?10.5+(i%2):16;
  const depth=kind==='house'?10.5:kind==='townhouse'?13:15;
  const height=floors*3+(kind==='apartment'?.7:1.55);
  return {id:'enseada-res-'+i,modular:true,category:'residential',residentialKind:kind,
    width,depth,height,floors,frontYaw:0,wall:walls[i%walls.length],roof:roofs[i%roofs.length],
    trim:[0xf4e8d7,0x597f77,0x8b7461,0x576c7a][i%4],style:i,
    entrances:[{x:kind==='apartment'?0:-width*.26,z:depth/2,width:1.4,sill:.07,kind:'pedestrian'}]};
});
export function residentialFacade(m,box){
  if(m.irregular)return irregularFacade(m,box);
  if(m.hill)return hillsideFacade(m,box);
  if(m.suburban)return suburbanFacade(m,box);
  const {width:w,depth:d,floors,wall,roof,trim,residentialKind:kind}=m;
  const h=floors*3,front=d/2,glass=0x345563,white=0xf1e9da,dark=0x514943;
  box(0,h/2,0,w-.12,h,d-.12,wall);
  if(kind==='apartment'){
    box(0,h+.24,0,w,.48,d,trim);
    box(0,h+.57,0,w*.74,.24,d*.65,white);
  }else{
    box(0,h+.68,0,w,1.36,d,roof,0,0,'gable');
    box(0,h+.02,0,w,.16,d,roof);
  }
  const win=(x,y,z,span,sign=1)=>{
    box(x,y,z,span,1.52,.13,white,2);
    box(x,y,z+sign*.08,span-.19,1.29,.08,glass,1);
    box(x,y,z+sign*.13,.10,1.34,.07,trim,2);
    box(x,y-.79,z,span+.1,.12,.26,trim);
  };
  // Recessed residential entrance, no shopfronts.
  const door=m.entrances[0];
  box(door.x,1.17,front,1.5,2.34,.16,trim);
  box(door.x,1.17,front+.09,1.24,2.15,.08,dark,1);
  box(door.x+.43,1.12,front+.15,.08,.15,.07,white,2);
  if(kind==='apartment'){
    for(const x of [-w*.32,w*.32])win(x,1.72,front,w*.24);
  }else{
    win(w*.21,1.65,front,w*.39);
    box(door.x,2.56,front+.38,2.2,.20,.85,trim);
  }
  for(let f=1;f<floors;f++){
    const bays=kind==='apartment'?3:2;
    for(let i=0;i<bays;i++){
      const x=(i-(bays-1)/2)*w/bays;
      win(x,3*f+1.66,front,w/bays*.63);
      if(kind==='apartment'||m.style%2){
        box(x,3*f+.53,front+.33,w/bays*.78,.21,.76,white);
        box(x,3*f+1.01,front+.67,w/bays*.78,.75,.10,trim);
      }
    }
  }
  for(let f=0;f<floors;f++){
    for(const x of [-w*.24,w*.24])win(x,3*f+1.65,-front,w*.25,-1);
    for(const side of [-1,1])for(const z of [-d*.24,d*.24]){
      box(side*w/2,3*f+1.65,z,.12,1.45,d*.22,white,2);
      box(side*(w/2+.07),3*f+1.65,z,.08,1.23,d*.22-.16,glass,1);
    }
  }
}

// Small Brazilian urban lots: shared side walls, street-facing gate and
// a short paved forecourt. The footprint is the enclosed property.
export const suburbanModels=Array.from({length:12},(_,i)=>{
  const width=[6,7.2,8.4,6.6][i%4],depth=19.6,floors=i%3===0?2:1;
  return {id:'vila-'+i,suburban:true,modular:true,category:'residential',residentialKind:floors===2?'townhouse':'house',
    width,depth,floors,height:floors*2.9+1.25,frontYaw:0,lotMargin:.035,style:i,
    wall:[0xc8b8a1,0xb8c7b0,0xcda894,0xb46e54,0xddcfad,0xb4bec6][i%6],
    roof:roofs[i%4],trim:[0x77766b,0x535b54,0x6d5146,0x8c8272][i%4],
    entrances:[{x:-width*.29,z:depth/2-.08,width:1.05,sill:.02,kind:'pedestrian'}]};
});
// Select by lot identity, not by house kit or render order, so the same
// tree stays in the same yard after chunk streaming and game reloads.
export function yardTreeFor(id,model){
  if(!model.suburban||model.hill||model.irregular||model.width<6||model.floors>2)return null;
  let hash=2166136261;
  for(const c of String(id))hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
  if(hash%100>=15)return null;
  const w=model.width,doorRight=-w*.29+Math.min(1.08,w*.24)/2,gateLeft=-w*.04;
  const strip=gateLeft-doorRight;
  if(strip<.8)return null;
  return {x:(doorRight+gateLeft)/2,z:model.depth/2-1.9,planter:Math.min(.86,strip-.15),
    size:[.82,.92,1,1.05][(hash>>>8)%4],palette:(hash>>>16)%4};
}
function yardTree(box,tree){
  const {x,z,planter,size,palette}=tree;
  const greens=[[0x387344,0x60984a,0x82a654],[0x2d7053,0x4a855a,0x79a861],
    [0x577d3c,0x79a24c,0x93b55b],[0x3f704a,0x568b4d,0x68995b]][palette];
  box(x,.13,z,planter,.12,.9,0x8f8c76);
  box(x,.205,z,planter-.09,.045,.81,0x688844);
  box(x,1.25*size+.17,z,.23,2.5*size,.23,0x815941,0,0,'round');
  box(x,2.7*size,z,2.1*size,1.65*size,2.1*size,greens[0],0,0,'crown');
  box(x-.36*size,3.16*size,z+.15*size,1.55*size,1.45*size,1.55*size,greens[1],0,0,'crown');
  box(x+.40*size,2.98*size,z-.2*size,1.35*size,1.32*size,1.4*size,greens[2],0,0,'crown');
}
function suburbanFacade(m,box){
  const {width:w,depth:d,floors,wall,roof,trim,style}=m;
  const h=floors*2.9,front=d/2,body=d-3.8,bz=-1.8,f=bz+body/2,metal=0x434c49,glass=0x385661;
  box(0,h/2,bz,w-.02,h,body,wall);
  if(style%3===1){
    box(0,h+.23,bz,w-.04,.46,body+.04,trim);
  }else box(0,h+.56,bz,w-.03,1.12,body+.08,roof,0,0,'gable');
  box(0,.04,front-1.85,w-.06,.08,3.7,0xb9b5a9);
  if(m.yardTree)yardTree(box,m.yardTree);
  box(-w*.29,1.13,f+.035,1.04,2.26,.07,metal);
  box(w*.17,1.65,f+.06,w*.45,1.18,.12,trim);
  box(w*.17,1.65,f+.13,w*.45-.19,.98,.06,glass,1);
  for(let i=0;i<3;i++)box(w*.17+(i-1)*w*.10,1.65,f+.18,.035,1.03,.035,metal);
  for(let floor=1;floor<floors;floor++){
    const y=floor*2.9+1.6;
    box(0,y,f+.08,w*.72,1.25,.12,trim);
    box(0,y,f+.16,w*.72-.16,1.08,.06,glass,1);
    box(0,y,f+.21,.07,1.09,.06,metal);
  }
  // Corner houses have a secondary street facade instead of a giant
  // featureless side wall. Do not model openings in shared masonry.
  for(const {side,windows} of m.streetSides??[]){
    const edge=side*w/2;
    const shade=(color,k)=>((Math.round((color>>16&255)*k)<<16)|(Math.round((color>>8&255)*k)<<8)|Math.round((color&255)*k));
    box(edge,.20,bz,.065,.40,body,shade(wall,.78));
    box(edge,h-.13,bz,.09,.26,body,shade(wall,.90));
    for(let floor=0;floor<floors;floor++){
      for(let i=0;i<windows.length;i++){
        const z=windows[i],y=floor*2.9+1.62,span=Math.min(1.38,body*.35)*(i%2?.84:1);
        box(edge+side*.035,y,z,.12,1.18,span,trim);
        box(edge+side*.10,y,z,.06,.96,span-.17,glass,1);
        box(edge+side*.135,y,z,.05,.96,.065,trim);
        box(edge+side*.12,y-.65,z,.25,.105,span+.1,0xd6cbb8);
        if((style+i)%3===0)for(const dz of [-.25,.25])box(edge+side*.16,y,z+dz,.045,1.04,.035,metal);
      }
    }
    if(windows.length>=2){
      const z=windows[0]+.88;
      box(edge+side*.11,.94,z,.19,.32,.28,0xbebeb2);
      box(edge+side*.10,1.9,z,.07,1.6,.065,0x8a8b81);
    }
  }
  for(const side of [-1,1]){
    box(side*(w/2-.075),.9,front-1.85,.15,1.8,3.7,wall);
    box(side*(w/2-.08),1.80,front-1.85,.19,.10,3.7,trim);
  }
  const gate=w*.46,door=Math.min(1.08,w*.24),gateX=w*.19,doorX=-w*.29,z=front-.115;
  const left=doorX-door/2,right=gateX+gate/2,midA=doorX+door/2,midB=gateX-gate/2;
  for(const [a,b] of [[-w/2,left],[midA,midB],[right,w/2]])if(b-a>.03)box((a+b)/2,.95,z,b-a,1.9,.18,wall);
  box(doorX,.96,z,door,1.92,.13,metal);
  if(style%2===0)box(gateX,.96,z,gate,1.92,.12,metal);
  else{
    box(gateX,.36,z,gate,.72,.12,metal);
    box(gateX,1.87,z,gate,.1,.12,metal);
    for(let i=0;i<8;i++)box(gateX+gate*(i/7-.5),1.27,z,.055,1.18,.08,metal);
  }
}


// Compact masonry homes with shallow entrances, concrete slabs, modest
// windows and occasional exposed brick. All parts fit the lot footprint.
function hillsideFacade(m,box){
  const {width:w,depth:d,floors,wall,roof,style}=m;
  const yard=style%4===0?.55:1.55,body=d-yard,bz=-yard/2,f=bz+body/2,front=d/2,h=floors*2.9;
  const concrete=0x898982,metal=0x515754,glass=0x405761;
  box(0,h/2,bz,w-.035,h,body-.04,wall);
  const rear=-d/2;
  if(m.splitLevel){
    const lower=m.splitLevel;
    box(0,-lower/2,bz,w-.035,lower,body-.04,wall);
    if(m.throughHouse){
      box(0,-lower+1.04,rear-.045,.95,2.08,.085,metal);
      box(w*.30,-lower+1.68,rear-.075,w*.24,.88,.05,glass,1);
    }else{
      box(0,-.78,rear-.015,w*.58,.85,.10,concrete);
      box(0,-.78,rear-.075,w*.58-.12,.68,.04,glass,1);
    }
  }
  // The uphill entrance belongs to the same masonry house, at its upper floor.
  if(m.rearUpper){
    const door=m.rearUpper;
    box(door.x,3.96,rear-.035,door.width+.14,2.18,.12,concrete);
    box(door.x,3.96,rear-.11,door.width,2.08,.055,metal);
    box(door.x,2.93,rear-.14,door.width+.18,.12,.28,concrete);
  }
  // Back elevation: high windows on every visible floor, no blind row of boxes.
  for(let floor=0;floor<floors;floor++){
    if(floor===1&&m.rearUpper)continue;
    const y=floor*2.9+1.82,span=w*.56;
    box(0,y,rear-.015,span,1.02,.10,concrete);
    box(0,y,rear-.075,span-.13,.86,.045,glass,1);
    box(0,y,rear-.102,.045,.88,.035,metal);
  }
  box(0,.05,front-yard/2,w-.03,.10,yard,concrete);
  if(style%3===0)box(0,h+.46,bz,w-.03,.92,body,roof,0,0,'gable');
  else{
    box(0,h+.12,bz,w,.24,body,concrete);
    if(style%3===1){
      box(0,h+.42,f-.14,w,.36,.21,wall);
      box(0,h+.42,-d/2+.14,w,.36,.21,wall);
    }
  }
  // Simple steel doors, recessed windows, and modest external shutters.
  box(-w*.29,1.05,f+.035,.92,2.10,.07,metal);
  for(let floor=0;floor<floors;floor++){
    const y=floor*2.9+1.69,span=floor?w*.63:w*.43,x=floor?0:w*.17;
    box(x,y,f+.045,span,1.08,.12,concrete);
    box(x,y,f+.115,span-.14,.90,.05,glass,1);
    for(const u of [-.25,0,.25])box(x+span*u,y,f+.15,.035,.93,.04,metal);
    box(x,y-.58,f+.07,span+.06,.10,.20,concrete);
  }
  if(style%4===2){
    // Sparse horizontal mortar bands on an unpainted masonry facade.
    for(let i=0;i<6;i++)box(w*.37,.3+i*.38,f+.03,w*.19,.025,.04,0x9f8a78);
  }
  if(yard>1){
    for(const side of [-1,1])box(side*(w/2-.08),.7,front-yard/2,.16,1.4,yard,wall);
    const gate=Math.min(1.05,w*.26),doorX=-w*.29,edge=front-.09;
    for(const [a,b] of [[-w/2,doorX-gate/2],[doorX+gate/2,w/2]])if(b-a>.04)box((a+b)/2,.72,edge,b-a,1.44,.15,wall);
    box(doorX,.75,edge,gate,1.50,.12,metal);
    if(style%2===0)for(let i=0;i<5;i++)box(doorX-gate*.4+i*gate*.2,1.67,edge,.045,.34,.055,metal);
  }
  if(style%5===0){
    box(w*.29,h+.43,bz-body*.27,.68,.50,.68,0x395b86,0,0,'round');
  }
}


function irregularFacade(m,box){
  const [a,b]=m.frontSpan,front=m.depth/2,door=m.entrances[0],metal=0x515754,glass=0x405761,trim=0x898982;
  box(door.x,1.06,front+.014,door.width+.13,2.12,.075,trim);
  box(door.x,1.04,front+.065,door.width,2.05,.055,metal);
  box(door.x+.28,1.04,front+.10,.055,.14,.04,0xb9ad8e);
  box(door.x,.055,front+.04,door.width+.13,.11,.16,trim);
  if(m.urbanFrontage){
    const w=b-a,mid=(a+b)/2;
    box(mid,m.floors*2.9-.12,front+.025,w,.18,.12,m.trim);
    if(m.streetShop){
      const left=door.x+.66,right=b-.15,span=right-left,x=(right+left)/2;
      box(x,1.18,front+.018,span,2.32,.09,trim);
      box(x,1.22,front+.08,span-.13,2.06,.055,glass,1);
      for(let j=1;j<Math.ceil(span/1.4);j++)box(left+j*span/Math.ceil(span/1.4),1.22,front+.12,.065,2.06,.045,metal);
      box(x,2.60,front+.10,span,.40,.19,m.trim);
    }
  }
  for(const face of m.lowerFaces??[]){
    const {x,z,yaw,width}=face,nx=Math.sin(yaw),nz=Math.cos(yaw);
    box(x+nx*.035,-1.12,z+nz*.035,width,1.08,.10,trim,2,0,"box",0,yaw);
    box(x+nx*.09,-1.12,z+nz*.09,width-.12,.92,.05,glass,1,0,"box",0,yaw);
  }
  for(const face of m.cornerFaces??[])for(let floor=0;floor<m.floors;floor++){
    const {x,z,yaw,width}=face,y=1.7+floor*2.9,nx=Math.sin(yaw),nz=Math.cos(yaw);
    box(x+nx*.025,y,z+nz*.025,width,1.1,.10,trim,2,0,"box",0,yaw);
    box(x+nx*.085,y,z+nz*.085,width-.12,.94,.05,glass,1,0,"box",0,yaw);
  }
  for(let floor=0;floor<m.floors;floor++){
    const left=floor?a+.17:door.x+.60,right=b-.17,x=(left+right)/2,w=right-left,y=1.72+floor*2.9;
    if(w<.58||m.streetShop&&floor===0)continue;
    box(x,y,front+.02,w,1.10,.10,trim);
    box(x,y,front+.08,w-.12,.93,.045,glass,1);
    for(let j=1;j<Math.max(2,Math.ceil(w/1.5));j++)box(left+j*w/Math.max(2,Math.ceil(w/1.5)),y,front+.11,.045,.95,.04,metal);
    box(x,y-.59,front+.065,w+.06,.10,.18,trim);
  }
}
