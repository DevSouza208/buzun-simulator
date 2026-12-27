// Original Gothic-inspired landmark. Local metres; +Z faces Avenida da Luz.
export const CATHEDRAL_STATION=429.4;
export const cathedral={
  id:'catedral-da-luz',name:'Catedral de Nossa Senhora da Luz',modular:true,
  category:'commercial',width:56,depth:82,height:66,frontYaw:0,
  entrances:[{x:0,z:41,width:5,sill:.04,kind:'pedestrian'}],
  // Separate actual solid footprints from the open pedestrian forecourt.
  collisionRects:[[0,-7,28,58],[-15.5,15,11,14],[15.5,15,11,14],
    [0,26,19,10],[-23,32,4,12],[23,32,4,12]]
};

// The callback is the same instanced facade builder as the other lots.
// Additional shapes share a tiny set of reusable primitive geometries.
export function cathedralFacade(box){
  const stone=0xd9cdbc,trim=0xeee3d0,shadow=0x9c8f7f,roof=0x3e5056;
  const glass=0x294e72,gold=0xc99b59,red=0x9c394f,blue=0x355fa0,teal=0x3b9d92;
  function piece(shape,x,y,z,w,h,d,color,finish=0,pitch=0,roll=0,yaw=0){
    box(x,y,z,w,h,d,color,finish,pitch,shape,roll,yaw);
  }
  const block=(x,y,z,w,h,d,color=stone)=>piece('box',x,y,z,w,h,d,color);
  const pointed=(x,y,z,w,h,d,color,yaw=0)=>piece('gable',x,y,z,w,h,d,color,0,0,0,yaw);
  const disk=(x,y,z,r,depth,color)=>piece('round',x,y,z,r,depth,r,color,0,Math.PI/2);
  const spire=(x,y,z,w,h,d,color=roof)=>piece('spire',x,y,z,w,h,d,color);
  function lancet(x,y,z,w,h,yaw=0,color=glass){
    piece('box',x,y,z,w,h,.18,shadow,0,0,0,yaw);
    pointed(x,y+h/2+w*.5,z,w,w,.22,shadow,yaw);
    piece('box',x,y,z,w*.72,h-.4,.24,color,1,0,0,yaw);
    pointed(x,y+h/2+w*.31,z,w*.72,w*.65,.28,color,yaw);
    piece('box',x,y+.2,z,.13,h-.2,.34,trim,0,0,0,yaw);
  }
  // Nave, stone plinth, steep long roof and a taller central facade.
  block(0,.12,-7,28,.24,58,shadow);
  block(0,13.5,-7,26,23,58);
  pointed(0,30,-7,29,10,59,roof);
  block(0,15,21.6,24,26,1.2);
  pointed(0,32,21.6,24,8,1.4,stone);
  block(0,3,-7,27,.7,58.5,trim);
  block(0,25,-7,27.4,.7,58.5,trim);
  // Tall nave windows and gothic buttresses on the two side walls.
  for(const side of [-1,1]){
    for(let z=-29;z<=13;z+=7){
      lancet(side*13.13,15,z,3.2,9,side*Math.PI/2,
        [blue,teal,red][Math.abs(Math.round(z))%3]);
      block(side*13.7,7,z-3.4,1.9,10,1.15,shadow);
      block(side*13.7,13,z-3.4,1.3,4,1.05,trim);
      spire(side*13.7,16,z-3.4,1.3,2,1.3,stone);
    }
  }
  // Recessed central portal, pointed stone arch, ornamental rose window.
  lancet(0,6,22.35,5.7,8,0,0x513d32);
  lancet(-6.4,5.7,22.35,2.8,6.8,0,0x4a3c33);
  lancet(6.4,5.7,22.35,2.8,6.8,0,0x4a3c33);
  disk(0,19,22.43,10.3,.42,shadow);
  disk(0,19,22.69,9.3,.34,trim);
  disk(0,19,22.94,8.1,.28,glass);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    disk(Math.sin(a)*2.65,19+Math.cos(a)*2.65,23.12,1.4,.19,[blue,red,teal,gold][i%4]);
    piece('box',Math.sin(a)*2.1,19+Math.cos(a)*2.1,23.25,.12,3.6,.13,trim,0,0,-a);
  }
  disk(0,19,23.35,1.45,.23,gold);
  // Twin bell towers. Each square stone shaft ends in a tapered spire.
  for(const side of [-1,1]){
    const x=side*15.5;
    block(x,22,15,10.8,44,13.6);
    for(const y of [2,12,26,39,43.5])block(x,y,15,11.5,.65,14.2,trim);
    for(const a of [-1,1])for(const b of [-1,1]){
      block(x+a*4.8,22,15+b*6.1,.75,43,.8,shadow);
      spire(x+a*4.8,46,15+b*6.1,1.4,4,1.4,trim);
    }
    lancet(x,17,21.88,3.1,8);
    lancet(x-2.25,34,21.88,2.6,7,0,0x263333);
    lancet(x+2.25,34,21.88,2.6,7,0,0x263333);
    lancet(x+side*5.48,34,15,3.5,7,side*Math.PI/2,0x263333);
    spire(x,54,15,10.7,20,13.4,roof);
    block(x,65,15,.32,2,.32,gold);
    block(x,65.15,15,1.25,.28,.29,gold);
  }
  // Main staircase and public forecourt; open paved space, not a building.
  block(0,.05,31.5,55.5,.10,18.5,0xbcb2a0);
  for(let i=0;i<8;i++)block(0,(i+1)*.125,30.5-i*1.1,18,(i+1)*.25,1.12,trim);
  block(0,1.04,22.9,18,2.08,2.1,trim);
  for(const side of [-1,1]){
    block(side*23,.28,32,4,.56,12,stone);
    block(side*23,.59,32,3.5,.10,11.5,0x526f43);
    for(const z of [28,35.8]){
      piece('round',side*23,2.1,z,.37,3.2,.37,0x796347);
      piece('crown',side*23,4.6,z,3.5,3.4,3.5,0x547c47);
      block(side*19.6,.62,z,1.3,.16,3.3,0x6b5944);
      block(side*19.6,.29,z,1.1,.5,2.8,shadow);
    }
  }
}

