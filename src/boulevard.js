// Avenida das Flores. Distances along the boulevard increase inland (-Z).
export const AXIS=70, LENGTH=600, ISLAND=2.4, LANE=3.4, WALK=6;
export const breaks=[110,205,300,395,490];
// Separate median openings for U-turns, away from pedestrian crossings.
export const medianReturns=[155,345].map(s=>({s,half:12}));
export const gardens=[20,...breaks.map(s=>s+9)].map((a,i)=>[a,i<breaks.length?breaks[i]-9:LENGTH-41])
  .flatMap(([a,b])=>{
    const opening=medianReturns.find(r=>r.s-r.half>a&&r.s+r.half<b);
    return opening?[[a,opening.s-opening.half],[opening.s+opening.half,b]]:[[a,b]];
  });

export const shops=[
  ['MARÉ ALTA','PEIXES & GRELHADOS',0x126a73],
  ['CASA LUME','ILUMINAÇÃO',0x983e37],
  ['CAFÉ IPÊ','TORREFAÇÃO',0x88462a],
  ['VIOLETA','FLORES & JARDIM',0x664272],
  ['FORNO 27','PIZZA ARTESANAL',0xb33424],
  ['VENTO SUL','SURF SHOP',0x244960],
  ['GELATO','SORVETERIA',0xd45b57],
  ['FOLHA','LIVRARIA',0x285f4f],
  ['A VARANDA','COZINHA BRASILEIRA',0xb05824],
  ['ESTÚDIO 9','DESIGN',0x303943],
  ['TRIGO','PADARIA',0x976023],
  ['AMORA','MODA & ACESSÓRIOS',0x783649]
];

export function addGardens(part,levelAt){
  const bed=s=>levelAt(s)+.055;
  // Rotate each short slab about X. In this map increasing station is -Z.
  function strip(a,b,width,h,color,y,solid){
    const count=Math.ceil((b-a)/6);
    for(let i=0;i<count;i++){
      const start=a+(b-a)*i/count,end=a+(b-a)*(i+1)/count;
      const lo=bed(start),hi=bed(end),length=Math.hypot(end-start,hi-lo);
      const piece=part('box',AXIS,-(start+end)/2,width,h,length+.008,color,y,0,0,solid,(lo+hi)/2);
      piece.pitch=Math.atan2(hi-lo,end-start);
    }
  }
  function tree(x,z,i,ground){
    const h=3.1+.33*Math.sin(i*3.41);
    const green=[0x407f43,0x2f795e,0x508d45,0x337953][i%4];
    const flower=i%7===3?0xf3b82e:i%9===1?0xcf6692:null;
    part('round',x,z,.39,h+.45,.39,0x835435,0,0,0,true,ground);
    for(const s of [-1,1])part('round',x+s*.45,z,.21,1.75,.21,0x77553a,h-1.27,-s*.65,0,false,ground);
    part('crown',x,z,4.6,3.45,4.9,green,h-.37,0,i,false,ground);
    for(let k=0;k<3;k++){
      const angle=k*2.09+i;
      part('crown',x+Math.sin(angle)*1.1,z+Math.cos(angle)*1.15,3.1,2.8,3.25,
        flower??[0x75a747,0x529743,0x86ad50][k],h+.48+k*.29,0,angle,false,ground);
    }
  }
  for(const [a,b] of gardens){
    strip(a,b,ISLAND*2,.21,0xd6cdb7,-.02,true);
    strip(a+.19,b-.19,ISLAND*2-.38,.09,0x78a448,.12,false);
    const count=Math.floor((b-a)/9);
    for(let j=0;j<count;j++){
      const z=-(a+(j+.5)*(b-a)/count);
      tree(AXIS+.38*Math.sin(j+a),z,j+a,bed(-z)+.2);
      for(const s of [-1,1]){
        part('crown',AXIS+s*1.4,z+2,1.62,.84,2.85,0x367b49,.14,0,0,false,bed(-z-2));
        part('crown',AXIS+s*1.4,z+2,.93,.39,1.85,j%2?0xffb32d:0xe96e69,.72,0,0,false,bed(-z-2));
      }
    }
    for(const s of [-1,1])for(const d of [a+.71,b-.71])
      part('box',AXIS+s*1.53,-d,.14,.83,.14,0xffbd36,.2,0,0,false,bed(d));
  }
}

