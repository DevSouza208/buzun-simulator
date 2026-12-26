// Compact, deterministic props grouped by their owner chunk. Coordinates are
// relative to the local terrain unless a common foundation is supplied.
export function siteParts(){
  const out=[];
  function part(shape,x,z,w,h,d,color,y=0,angle=0,solid=false,base=null){
    if(shape==='box'&&!angle&&Math.max(w,d)>32){
      const nx=Math.ceil(w/32),nz=Math.ceil(d/32);
      for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)
        part(shape,x+w*((i+.5)/nx-.5),z+d*((j+.5)/nz-.5),w/nx,h,d/nz,color,y,angle,solid,base);
      return;
    }
    out.push({shape,x,z,w,h,d,color,y,angle,solid,base});
  }
  const box=(...args)=>part('box',...args),round=(...args)=>part('round',...args);
  const stone=0xc9c1a8,red=0xc44634,ivory=0xffefd2,ink=0x334957,teal=0x188d98,gold=0xf5bd42;
  function hall(x,z,w,d,h,paint,roof,base){
    box(x,z,w,h,d,paint,-.1,0,true,base);
    for(const side of [-1,1]){
      box(x+w*.25*side,z,w*.61,.35,d+1,roof,h+w*.115,-side*.48,false,base);
      for(let i=-1;i<=1;i++)box(x+w*.502*side,z+i*d*.28,.12,1.7,1.35,ink,h*.35,0,false,base);
    }
    box(x,z+d/2,w*.31,h*.73,.25,ink,0,0,false,base);
    for(let i=0;i<6;i++)box(x,z,w*(1-i/6),w*.048,d,paint,h-.12+i*w*.043,0,false,base);
  }
  // Cross-shaped promenades, fountain, water jets and flower beds.
  box(-102,-90,5,.1,180,stone);
  box(-102,-90,184,.11,5,stone);
  round(-102,-90,35,.13,35,stone);
  round(-102,-90,21,.8,21,ivory,0,0,true);
  round(-102,-90,20,.12,20,0x43b9c4,.8);
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    round(-102+6*Math.sin(angle),-90+6*Math.cos(angle),.18,1.8,.18,0xabedef,.92);
  }
  round(-102,-90,3,3,3,stone,.9);
  round(-102,-90,8,.55,8,ivory,3.9);
  round(-102,-90,.45,3,.45,0x8edce9,4.45);
  for(const x of [-158,-46])for(const z of [-140,-40]){
    round(x,z,22,.48,22,0x437547);
    for(let i=0;i<30;i++)round(x+9*Math.sin(i*2.1),z+9*Math.cos(i*2.1),1.6,.7,1.6,i%2?0xf3848c:gold,.42);
  }
  // Chapel, perimeter wall with a south entrance and avenues of graves.
  hall(655,-349,15,24,8,ivory,red,3.55);
  box(655,-340,5,14,5,ivory);
  part('cone',655,-340,8,6,8,ink,14);
  box(655,-340,.32,3,.32,ink,19.7);box(655,-340,1.9,.32,.32,ink,21.6);
  box(655,-268,6,.08,142,stone);
  for(const x of [553,757])box(x,-295,1,1.5,184,stone,0,0,true);
  for(const x of [600,710])box(x,-203,94,1.5,1,stone,0,0,true);
  box(655,-387,204,1.5,1,stone,0,0,true);
  for(let x=570;x<=740;x+=8)for(let z=-370;z<=-217;z+=9){
    if(Math.abs(x-655)<14||Math.abs(z+290)<8)continue;
    box(x,z,1.45,.32,2.7,0xaba99f,0,0,true);
    box(x,z-1,1.26,1.22,.28,0xd8d6cc,.24);
    if((x+z)%3===0)round(x,z+.7,.6,.44,.6,0xe88888,.32);
  }
  // Ferris wheel facing the seafront. Double rim and suspended cabins.
  const cx=-670,cz=652;
  box(cx,cz,39,.6,13,teal,0,0,true);
  for(const side of [-1,1]){
    box(cx+side*7,cz,1.45,34,1.45,ink,.2,side*.42);
    for(let i=0;i<20;i++){
      const t=i*Math.PI/10,a=t+Math.PI/20;
      box(cx+26*Math.cos(a),cz+side*1.5,.8,8.35,.8,ivory,31+26*Math.sin(a)-4.175,a);
      box(cx+13*Math.cos(t),cz+side*1.5,.31,26,.31,teal,18+13*Math.sin(t),t-Math.PI/2);
      if(side>0){
        const x=cx+26*Math.cos(t),y=31+26*Math.sin(t),color=[red,gold,teal,0x6854ac][i%4];
        box(x,cz,3.9,1.4,3.2,color,y-3);
        box(x,cz,3.55,1.3,3,0x83bbce,y-1.6);
        box(x,cz,4.2,.42,3.4,color,y-.3);
      }
    }
  }
  for(const [x,z] of [[-735,580],[-608,599],[-748,670]]){
    round(x,z,30,1,30,red,0,0,true);
    for(let i=0;i<12;i++)round(x+12*Math.cos(i*.524),z+12*Math.sin(i*.524),.6,6,.6,i%2?gold:ivory,1);
    part('cone',x,z,34,10,34,iColor(x),7);round(x,z,.45,4,.45,ink,16);
    box(x+2,z,4,2,.2,gold,18);
  }
  function iColor(x){return x===-608?teal:red}
  for(let i=0;i<7;i++){
    const x=-751+i*23;
    box(x,700,9,3.5,5,ivory,0,0,true);
    box(x,700,10,1,6,i%2?teal:red,3.5);
    box(x,702.55,7,1.6,.2,ink,1.1);
  }
  // Skate plaza and ramps.
  box(265,480,72,.2,60,0xa8acaa);
  for(const side of [-1,1])box(265+side*24,480,9,.48,15,ink,1.7,side*.4,true);
  for(let i=0;i<6;i++)box(265,466+i,11,.32*(i+1),1,stone,.2,0,true);
  // Striped coastal light.
  for(let i=0;i<6;i++)round(-926,-110,7-i*.45,3,7-i*.45,i%2?red:ivory,3*i,0,i===0);
  round(-926,-110,8,1,8,ink,18);round(-926,-110,4,3,4,gold,19);
  part('cone',-926,-110,7,3,7,red,22);
  for(let x=-861;x<=851;x+=28){
    if(Math.abs(x+440)<22)continue;
    const z=850+4*Math.sin(x/47);
    round(x,z,.13,2.5,.13,stone);
    part('cone',x,z,4,1.1,4,x%3?teal:gold,2.4);
  }
  // Barns and silos, away from the travel lanes.
  for(const [x,z] of [[-261,-1320],[-610,-1540],[225,-1820],[680,-1890],[155,-1040]]){
    hall(x,z,17,26,7,red,ink,[x,z]);
    for(const dx of [17,26]){
      round(x+dx,z,8,15,8,0xb2bfbe,-2,0,true);
      part('cone',x+dx,z,8,3,8,ink,13);
    }
    for(let i=0;i<6;i++)round(x-22,z+i*4,3,2,3,0xcda844);
  }
  // Stone stockpiles, crusher shed and conveyor in the pit.
  hall(1375,-1040,17,16,8,0xb18858,ink,[1375,-1040]);
  box(1350,-1040,42,1.3,3,ink,5,.24,true,[1350,-1040]);
  for(let i=0;i<9;i++)part('cone',1310+i*7,-1010,13,4+i%3,12,i%2?0x777875:0x979188,0,0,true);
  return out;
}
