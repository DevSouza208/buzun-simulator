// Avenida das Flores. Distances along the boulevard increase inland (-Z).
export const AXIS=70, LENGTH=600, ISLAND=2.4, LANE=3.4, WALK=6;
export const ENSEADAS_STATION=59;
export const breaks=[ENSEADAS_STATION,205,300,395,490];
// Separate median openings for U-turns, away from pedestrian crossings.
export const medianReturns=[155,345].map(s=>({s,half:12}));
export const gardens=[20,...breaks.map(s=>s+9)].map((a,i)=>[a,i<breaks.length?breaks[i]-9:LENGTH-41])
  .flatMap(([a,b])=>{
    const opening=medianReturns.find(r=>r.s-r.half>a&&r.s+r.half<b);
    return opening?[[a,opening.s-opening.half],[opening.s+opening.half,b]]:[[a,b]];
  });

// Original fictional brands: independent wordmarks, colours and descriptors.
// Fourth field selects outdoor café tables; all other branches use displays.
export const shops=[
  ['MARÉ ALTA','PEIXES & GRELHADOS',0x126a73,true],
  ['CASA LUME','ILUMINAÇÃO',0x983e37],
  ['CAFÉ IPÊ','TORREFAÇÃO',0x88462a,true],
  ['VIOLETA','FLORES & JARDIM',0x664272],
  ['FORNO 27','PIZZA ARTESANAL',0xb33424,true],
  ['VENTO SUL','SURF SHOP',0x244960],
  ['GELATO','SORVETERIA',0xd45b57,true],
  ['FOLHA','LIVRARIA',0x285f4f],
  ['A VARANDA','COZINHA BRASILEIRA',0xb05824,true],
  ['ESTÚDIO 9','DESIGN',0x303943],
  ['TRIGO','PADARIA',0x976023,true],
  ['AMORA','MODA & ACESSÓRIOS',0x783649],
  ['McDÔNIBUS','LANCHES & BATATAS',0x72334e,true],
  ['BURGER QUEEN','HAMBÚRGUERES',0x395d68,true],
  ['KFG','KENTUCKY FRANGO GRELHADO',0x4d6750,true],
  ['BUSWAY','SANDUÍCHES',0x654086,true],
  ['OUTBUS','GRILL & STEAKHOUSE',0x38566a,true],
  ['HABIBUS','ESFIHAS & CIA.',0x723c26,true],
  ["ROB'S",'LANCHONETE',0x335f99,true],
  ['STARBUX','CAFÉ & CONVERSA',0x564464,true],
  ['PIZZA BOX','PIZZARIA',0x415c3d,true],
  ['ZEBRAFFAS','COMIDA DO DIA',0x94632b,true],
  ['CARREFURTO','MERCADO',0x72558c],
  ['AÇAÍ ATACADISTA','MERCADO EXPRESS',0x3d6c76],
  ['ATACADINHO','ATACADO & VAREJO',0x36543d],
  ['PÃO DE SAL','MERCADO DE BAIRRO',0x86533a],
  ['ULTRA','MINIMERCADO',0x42617d],
  ['OXXI','CONVENIÊNCIA',0x52745a],
  ['BRASILEIRAS','LOJAS DE DEPARTAMENTO',0x72507a],
  ['HAVANA','UTILIDADES & LAR',0x7b5036],
  ['MAGAZINE LUZIA','CASA & ELETRÔNICOS',0x46673d],
  ['CASAS SERGIPE','MÓVEIS & ELETRO',0x8b4c44],
  ['MERCADO SOLTO','RETIRADA DE PEDIDOS',0x336d74],
  ['RENDER','MODA URBANA',0x344b69],
  ['RIACHINHO','MODA & ESTILO',0x7b4267],
  ['C&B','VESTUÁRIO',0x47664e],
  ['ZORA','MODA CONTEMPORÂNEA',0x66574b],
  ['NIKO','CALÇADOS & ESPORTES',0x3e6b78],
  ['ADIBAS','ROUPAS ESPORTIVAS',0x815c39],
  ['ONÇA','ESPORTES & AVENTURA',0x574c7b],
  ['CAIÇARAS','CHINELOS & PRAIA',0x3c7573],
  ['MINOTAURO','ARTIGOS ESPORTIVOS',0x7b4239],
  ['CONCHA','CONVENIÊNCIA AUTOMOTIVA',0x216478],
  ['PIRANGA','SERVIÇOS AUTOMOTIVOS',0x514a76],
  ['PETROBUS','ENERGIA & SERVIÇOS',0x694c3c],
  ['OLÉ','CONVENIÊNCIA',0x49674e],
  ['AUTOZUEIRA','AUTOPEÇAS & ACESSÓRIOS',0x4b5871],
  ['LOCALIZOU','ALUGUEL DE VEÍCULOS',0x775444],
  ['PARADA','ALUGUEL DE CARROS',0x3f6072],
  ['JUNTADAS','LOCAÇÃO DE VEÍCULOS',0x634a75],
  ['TAÚ','BANCO DIGITAL',0x46666d],
  ['BRADESKO','AGÊNCIA BANCÁRIA',0x525a88],
  ['SANTANDRÉ','BANCO & INVESTIMENTOS',0x356a60],
  ['BUSBANK','SERVIÇOS FINANCEIROS',0x88633a],
  ['BANCO DA ENSEADA','AGÊNCIA BANCÁRIA',0x3d6175],
  ['COFRE ECONÔMICO','SERVIÇOS BANCÁRIOS',0x684858],
  ['SAMSOM','ELETRÔNICOS',0x36564d],
  ['PERA','TECNOLOGIA',0x645171],
  ['XIAUMIM','CELULARES & ACESSÓRIOS',0x42657e],
  ['VIVÃO','TELEFONIA',0x3f766a],
  ['ESCURO','INTERNET & TELEFONIA',0x504658],
  ['TOM','COMUNICAÇÕES',0x92663c],
  ['SMART FAT','ACADEMIA',0x365f79],
  ['GREENFIT','ACADEMIA & SAÚDE',0x6e4d78],
  ['DROGASOL','FARMÁCIA',0x356f79],
  ['DROGA PRAIA','FARMÁCIA',0x785872],
  ['BICHOZ','PET SHOP',0x7b5b40],
  ['COBICHO','MUNDO PET',0x3c6d63],
  ['CINEBUS','CINEMA & INGRESSOS',0x70485d],
  ['PINGUIM HOTEL','RECEPÇÃO & RESERVAS',0x3e617e],
  ['LEROY MÁGICO','CASA & REFORMA',0x725547],
  ['PENTATHLON','ESPORTES & LAZER',0x425b7f]
];

// One compact shared atlas; every sign remains in its own padded tile.
export const SHOP_ATLAS=Object.freeze({width:2048,height:1024,cols:6,tileW:336,tileH:84,pad:5});
export function shopTile(i){
  const {cols,tileW,tileH}=SHOP_ATLAS;
  return {x:i%cols*tileW,y:Math.floor(i/cols)*tileH};
}
export function shopUV(i,u,v){
  const {x,y}=shopTile(i),{width,height,tileW,tileH,pad}=SHOP_ATLAS;
  return [(x+pad+(tileW-2*pad)*u)/width,1-(y+pad+(tileH-2*pad)*(1-v))/height];
}
export const isTerraceShop=i=>Boolean(shops[i]?.[3]);

// Deterministic shuffled catalog, without repeating a shop until every brand
// has had a frontage. No extra buildings or random changes while streaming.
export function distributeShops(lots){
  const order=shops.map((_,i)=>i);
  let seed=20261227;
  for(let i=order.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=seed%(i+1);
    [order[i],order[j]]=[order[j],order[i]];
  }
  let k=0;
  return lots.map(lot=>{
    if(!lot.model?.modular||lot.model.category!=='commercial'||lot.id==='catedral-da-luz')return lot;
    const shopSignOnly=lot.shop==null;
    const shop=order[k++%order.length];
    return {...lot,shop,shopSignOnly};
  });
}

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

