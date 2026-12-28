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
