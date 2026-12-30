import {AXIS,LENGTH} from './boulevard.js?v=0.0.187';

// Local coordinates along the avenue. s=0 at the junction, positive toward the sea.
export const EAST=690, NW=475, SE=Math.hypot(EAST-AXIS,LENGTH);
export const tx=(EAST-AXIS)/SE,tz=LENGTH/SE;
export const along=(s,d=0)=>({x:AXIS+s*tx-d*tz,z:-LENGTH+s*tz+d*tx});
export function diagonalDistance(x,z){
  const s=Math.max(-NW,Math.min(SE,(x-AXIS)*tx+(z+LENGTH)*tz));
  return Math.hypot(x-AXIS-s*tx,z+LENGTH-s*tz);
}
export const plaza=[along(-79,-17),along(-70,-33),along(70,-33),along(79,-17)];

// Narrow office towers with glass ribbons and stepped crowns.
export const skyline=Array.from({length:10},(_,i)=>{
  const floors=[16,21,14,19,25,17,12,22,15,18][i];
  return {id:'luz-'+i,modular:true,category:'commercial',width:21,depth:17,height:5+3*floors,
    floors,frontYaw:0,style:i,wall:[0x364662,0x1d3444,0x5c555d,0x283652][i%4],
    trim:[0xd2dae4,0xc9a887,0x57aab0][i%3],entrances:[{x:0,z:8.5,width:2,sill:.06,kind:'pedestrian'}]};
});
export function diagonalLots(lots,towers,padAt){
  for(const side of [-1,1]){
    for(let i=-19;i<=36;i++){
      const s=i*22.6;
      // Keep both acute corners free where the two grids meet.
      if(side>0&&s>=-23&&s<91)continue;
      if(s>SE-(side>0?97:45))continue;
      const square=side<0&&Math.abs(i)<=3;
      const screen=square||side>0&&[-3,-2,5].includes(i);
      const base=screen||i%4===0?skyline[(i+30+(side>0?3:0))%10]:towers[(i+21)*5%24];
      const model={...base,width:22.25,lotMargin:.08};
      lots.push({id:'luz-'+side+'-'+i,roadIndex:s<0?4:3,s:s<0?s+NW:s,side,
        setback:(square?22:17.95)+model.depth/2,pad:padAt(s),model,shop:(i+24+(side>0?5:0))%12,
        screen:screen?(i+12+(side>0?2:0))%8:null});
    }
  }
}
export function highrise(m,box,shop){
  const {width:w,height:h,depth:d,wall,trim,style}=m;
  box(0,h/2,0,w,h,d,wall);
  for(const sign of [-1,1]){
    if(sign<0||shop==null)box(0,2.1,sign*(d/2+.08),w-.6,4.1,.18,0x25415c,1);
    for(let j=0;j<m.floors;j++){
      const y=6.5+j*3;
      box(0,y,sign*(d/2+.05),w-.9,2,.14,0x386279,1);
      box(sign*(w/2+.05),y,0,.14,2,d-1,0x284960,1);
    }
    const lower=sign>0&&shop!=null?4:0;
    for(let j=-2;j<=2;j++)box(j*4.8,(h+lower)/2,sign*(d/2+.19),.28,h-lower,.36,trim,2);
  }
  if(shop==null)box(0,4.4,d/2+.55,w,.5,2,trim);
  for(let j=0;j<3;j++)box(0,h+.65+j*1.3,0,w-4*j,1.3,d-3*j,j===0?trim:wall);
  if(style%2)box(-3,h+7,0,.32,8,.32,trim);
}



