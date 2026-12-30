// Original neighborhood landmarks in metres. Shared across renderer, lots,
// collision and navigation map. Court has a real open gate, not a solid box.
const make=(id,name,kind,width,depth,height,wall,trim,sign,extra={})=>({
  id:'mirante-'+id,name,landmark:kind,modular:true,category:'commercial',frontYaw:0,
  width,depth,height,wall,trim,lotMargin:.04,sign,
  entrances:[{x:0,z:depth/2-.04,width:kind==='court'?1.8:1.25,sill:.025,kind:'pedestrian'}],...extra
});
export const miranteLandmarks=[
  make('quadra','Quadra do Mirante','court',30,20,4.4,0x71877e,0x3d6458,
    {title:'QUADRA DO MIRANTE',subtitle:'ESPORTE E COMUNIDADE',x:0,y:2.55,z:10.03,width:5.4,height:.64},
    {collisionRects:[[0,-9.88,30,.24],[-14.88,-8.55,.24,2.9],[-14.88,2.55,.24,14.9],[14.88,0,.24,20],[-8,9.88,13.8,.24],[8,9.88,13.8,.24]]}),
  make('capela','Capela São José','chapel',9.6,13,8.5,0xf2e4cd,0x7193ad,
    {title:'CAPELA SÃO JOSÉ',subtitle:'COMUNIDADE DO MIRANTE',x:0,y:3.55,z:6.57,width:6.6,height:.66}),
  make('bar','Bar do Zé','bar',7.8,10,4.8,0xd6b383,0x3e7459,
    {title:'BAR DO ZÉ',subtitle:'CAFÉ • PORÇÕES • SUCOS',x:0,y:3.14,z:5.1,width:7.2,height:.73}),
  make('mercado','Mercadinho da Vila','market',10.6,12,5.1,0xe5d5b7,0xa95c43,
    {title:'MERCADINHO DA VILA',subtitle:'PADARIA • HORTIFRÚTI',x:0,y:3.38,z:6.1,width:9.9,height:.75}),
  make('praca','Praça das Andorinhas','square',17,13,4.8,0x869b70,0x8c8e7d,
    {title:'PRAÇA DAS ANDORINHAS',subtitle:'MORRO DO MIRANTE',x:0,y:1.95,z:6.28,width:4.5,height:.58},
    {collisionRects:[[-5,-3,.42,.42],[5,-3,.42,.42],[0,-5,1.6,.45]]})
];
// Independent public places for the new northern Encosta sector.
export const encostaLandmarks=[
  {...miranteLandmarks[4],id:'encosta-praca-amoreiras',name:'Praça das Amoreiras',
    sign:{...miranteLandmarks[4].sign,title:'PRAÇA DAS AMOREIRAS',subtitle:'ENCOSTA DO MIRANTE'}},
  {...miranteLandmarks[2],id:'encosta-bar-nascente',name:'Bar da Nascente',
    sign:{...miranteLandmarks[2].sign,title:'BAR DA NASCENTE',subtitle:'CAFÉ • SUCOS • LANCHES'}},
  {...miranteLandmarks[3],id:'encosta-mercado-mina',name:'Mercado da Mina',
    sign:{...miranteLandmarks[3].sign,title:'MERCADO DA MINA',subtitle:'PADARIA • HORTIFRÚTI'}}
];
export const encostaTargets=[[-340,-385],[-520,-397],[-145,-416]];
// Preferred points deliberately spread sites across the existing hill;
// the lot placer finds the nearest buildable, street-facing parcel.
export const miranteTargets=[[-350,-252],[-516,-300],[-450,-221],[-115,-264],[-310,-303]];
export function miranteFacade(m,box){
  const {width:w,depth:d,wall,trim,landmark:k}=m,f=d/2;
  if(k==='court'){
    box(0,.055,0,w,.11,d,0xa7a89a);
    box(0,.13,0,w-1.3,.055,d-1.3,0x557e74);
    const line=(x,z,a,b)=>box(x,.163,z,a,.014,b,0xf3f0d8);
    const halfX=w/2-1.5,halfZ=d/2-1.5;
    for(const x of [-halfX,halfX,0])line(x,0,.10,halfZ*2);
    for(const z of [-halfZ,halfZ])line(0,z,halfX*2,.10);
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
      const x=Math.cos((a+b)/2)*2.65,z=Math.sin((a+b)/2)*2.65;
      box(x,.163,z,.70,.014,.09,0xf3f0d8,0,0,'box',0,-(a+b)/2-Math.PI/2);
    }
    for(const side of [-1,1]){
      const x=side*halfX;
      for(const z of [-2,2]){
        box(x-side*.8,1.10,z,.10,2,.10,0xecebdd);
        box(x-side*.4,.15,z,.8,.10,.10,0xecebdd);
      }
      box(x-side*.8,2.06,0,.10,.10,4.1,0xecebdd);
      line(x-side*3,0,.10,7);
      for(const z of [-3.5,3.5])line(x-side*1.5,z,3,.10);
      // Low masonry with metal rail and mesh bars, in instanced geometry.
      const railX=side*(w/2-.12),sections=side<0?[[-8.55,2.9],[2.55,14.9]]:[[0,d]];
      for(const [z,span] of sections){
        box(railX,.32,z,.24,.64,span,0xa3a092);
        for(let i=0;i<=Math.ceil(span);i++)box(railX,2.13,z-span/2+i*span/Math.ceil(span),.065,3.08,.065,0x334e49);
        for(const y of [1.1,2.35,3.65])box(railX,y,z,.065,.055,span,0x334e49);
      }
      if(side<0){
        // Open pedestrian gate, matching the collision gap. Two jambs and
        // an overhead crossbar, with an inward-folded metal leaf.
        for(const z of [-7.1,-4.9])box(railX,1.25,z,.14,2.5,.14,0x334e49);
        box(railX,2.52,-6,.14,.14,2.35,0x334e49);
        box(-15.13,.055,-6,.56,.11,2.10,0xa7a89a);
        for(let i=0;i<7;i++)box(railX+.14+i*.24,1.16,-7.1,.045,2.2,.045,0x49635a);
        box(railX+.82,2.22,-7.1,1.65,.055,.065,0x49635a);
      }
    }
    for(const z of [-f+.12,f-.12]){
      const spans=z<0?[[0,w]]:[[-8,13.8],[8,13.8]];
      for(const [x,span] of spans){
        box(x,.32,z,span,.64,.24,0xa3a092);
        for(let i=0;i<=Math.ceil(span/1.3);i++)box(x-span/2+i*span/Math.ceil(span/1.3),2.12,z,.035,3.06,.035,0x49635a);
        for(const y of [1.1,2.35,3.65])box(x,y,z,span,.055,.065,0x334e49);
      }
    }
    // Gate sign header leaves pedestrian access clear below it.
    box(0,2.55,f-.04,5.5,.68,.12,trim);
    for(const x of [-w/2+1,w/2-1]){
      box(x,2.1,-f+1,.13,4.2,.13,0x4b5551);
      box(x,4.22,-f+1,.8,.16,.36,0xdcd7a5);
    }
    return;
  }
  if(k==='square'){
    box(0,.05,0,w,.1,d,0x90a371);
    box(0,.11,0,3.1,.10,d,0xc4b9a1);
    box(0,.11,-2,w-1,.10,2.5,0xc4b9a1);
    for(const x of [-5,5]){
      box(x,1.4,-3,.42,2.8,.42,0x795945);
      box(x,3.25,-3,3.5,2.8,3.3,0x527d48,0,0,'crown');
      box(x+.5,.57,.2,2.2,.17,.55,0x91704b);
      box(x+.5,.88,-.03,2.2,.37,.10,0x91704b);
      for(const t of [-.8,.8])box(x+.5+t,.28,.2,.12,.55,.42,0x454d48);
    }
    box(0,.75,-5,1.6,1.5,.45,0xc1b29c);
    for(const x of [-1.9,1.9])box(x,1.05,f-.3,.10,2.1,.10,0x4b5450);
    box(0,1.95,f-.3,4.6,.61,.12,trim);
    return;
  }
  if(k==='chapel'){
    box(0,2.15,0,w-.16,4.3,d-.16,wall);
    box(0,4.85,0,w,1.2,d,0xa65e49,0,0,'gable');
    box(0,1.35,f,2.15,2.7,.14,trim);
    box(0,1.3,f+.06,1.7,2.55,.07,0x51463e);
    for(const x of [-3.1,3.1]){
      box(x,2.02,f+.01,1.24,1.76,.12,trim);
      box(x,2.02,f+.08,.96,1.49,.07,0x597577,1);
    }
    box(0,3.55,f-.02,6.7,.75,.13,trim);
    const towerZ=f-1.55; // Campanário sobre a entrada, voltado para a rua.
    box(0,5.48,towerZ,2.4,2.5,2.4,wall);
    box(0,7.02,towerZ,2.8,.9,2.8,trim,0,0,'spire');
    box(0,7.92,towerZ,.18,1.05,.18,0x544d42);
    box(0,8.05,towerZ,.70,.15,.18,0x544d42);
    for(const x of [-1.21,1.21])box(x,5.9,towerZ,.055,.9,.7,0x585c56);
    box(0,5.98,towerZ+1.22,.72,1.0,.065,0x585c56);
    return;
  }
  const h=k==='bar'?3.8:4.15,glass=0x3e595b;
  box(0,h/2,0,w-.12,h,d-.12,wall);
  box(0,h+.23,0,w,.46,d,trim);
  box(0,1.4,f+.015,2.05,2.8,.10,0x434743);
  for(const side of [-1,1]){
    const x=side*w*.275,span=w*.32;
    box(x,1.65,f+.01,span,2.1,.12,trim);
    box(x,1.65,f+.08,span-.22,1.85,.08,glass,1);
    box(x,1.65,f+.14,.08,1.85,.06,0xdbccaa);
    for(let i=0;i<4;i++)box(x+(i-1.5)*span/5,2.37,f+.13,span/5,.23,.04,0x99968a);
    for(let i=0;i<3;i++)box(x+(i-1)*span/4,1.16,f+.14,.26,.35,.035,[0xe9ce83,0xc77750,0xdcd2a9][i]);
  }
  box(0,m.sign.y,f+.015,w-.2,m.sign.height+.08,.14,trim);
  // Decorative small awning stays above the public sidewalk.
  box(0,2.55,f+.43,w-.3,.15,.96,trim,0,.10);
  if(k==='bar'){
    for(let i=0;i<8;i++)box((i-3.5)*(w-.3)/8,2.53,f+.44,(w-.3)/8,.06,.92,i%2?0xbba97e:trim,0,.10);
  }
}
