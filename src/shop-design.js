// Small ground-floor storefront kit. All parts share the existing city mesh
// batch; the sign remains a quad in the shared atlas, never a separate texture.
import {shops,isTerraceShop} from './boulevard.js?v=0.0.183';

export function shopKind(i){
  if(isTerraceShop(i))return 'restaurant';
  const name=shops[i]?.[0]??'';
  if(['CARREFURTO','AÇAÍ ATACADISTA','ATACADINHO','PÃO DE SAL','ULTRA','OXXI','BRASILEIRAS','HAVANA','MERCADO SOLTO','LEROY MÁGICO','CONCHA','OLÉ','BICHOZ','COBICHO'].includes(name))return 'market';
  if(['RENDER','RIACHINHO','C&B','ZORA','NIKO','ADIBAS','ONÇA','CAIÇARAS','MINOTAURO','AMORA','VENTO SUL','PENTATHLON'].includes(name))return 'fashion';
  if(['TAÚ','BRADESKO','SANTANDRÉ','BUSBANK','BANCO DA ENSEADA','COFRE ECONÔMICO','LOCALIZOU','PARADA','JUNTADAS','PINGUIM HOTEL','PIRANGA','PETROBUS','AUTOZUEIRA'].includes(name))return 'service';
  if(['DROGASOL','DROGA PRAIA'].includes(name))return 'pharmacy';
  if(['SAMSOM','PERA','XIAUMIM','VIVÃO','ESCURO','TOM','MAGAZINE LUZIA','CASAS SERGIPE','CASA LUME','ESTÚDIO 9'].includes(name))return 'tech';
  if(['SMART FAT','GREENFIT','CINEBUS'].includes(name))return 'leisure';
  return 'specialty';
}

export const shopStyles=Object.freeze({
  restaurant:{wall:0x966c4c,frame:0x513d31,glass:0x54706d,base:0x564335,accent:0xffdfa8,sign:'color',awning:true},
  market:{wall:0xe8e2d1,frame:0x394d47,glass:0x526b65,base:0x8c8e7e,accent:0xf7edc9,sign:'light'},
  fashion:{wall:0xc6bdae,frame:0x292c30,glass:0x434e53,base:0x3f4140,accent:0xe0c696,sign:'dark'},
  service:{wall:0xb8c5c6,frame:0x43606c,glass:0x567685,base:0x637780,accent:0xe3e9e3,sign:'light'},
  pharmacy:{wall:0xf0eee5,frame:0x476c70,glass:0x6c9699,base:0xb8c7c5,accent:0xc3e6df,sign:'light'},
  tech:{wall:0x414b55,frame:0x232d36,glass:0x4f7788,base:0x38404b,accent:0x99d7e8,sign:'dark'},
  leisure:{wall:0x313e47,frame:0x202b33,glass:0x486b76,base:0x343b43,accent:0xe6cb79,sign:'color'},
  specialty:{wall:0xd9c6ad,frame:0x654e44,glass:0x556b66,base:0x826b57,accent:0xffe6bf,sign:'color',awning:true}
});

// Outdoor obstacles and visible furniture have the same bounds. The orla
// receives only wall-mounted fixtures, preserving its narrow pavement.
export function shopTerraces(lot){
  if(lot.shop==null||lot.shopSignOnly||!isTerraceShop(lot.shop))return [];
  return [-1,1].map(side=>({x:side*lot.width*.267,z:1.40,w:2.35,d:1.72}));
}

export function shopFront(lot){
  const i=lot.shop,entry=shops[i];
  if(!entry||lot.width<7)return null;
  const kind=shopKind(i),style=shopStyles[kind],color=entry[2],w=lot.width;
  const parts=[];
  const box=(x,y,z,w,h,d,color,finish=0,shape='box',ground=false,pitch=0)=>parts.push({x,y,z,w,h,d,color,finish,shape,ground,pitch});
  const inner=w-.48,door=kind==='service'||kind==='market'?2.6:2.25,win=(inner-door-.42)/2;
  // A masonry/metal surround and recessed glass, with a real central access.
  box(0,1.95,.024,inner,3.84,.11,style.wall);
  box(0,.16,.12,inner,.32,.14,style.base);
  box(0,1.45,.12,door+.22,2.86,.16,style.frame);
  box(0,1.46,.225,door-.12,2.64,.10,style.glass,1);
  box(0,1.45,.31,.075,2.66,.075,style.frame,2);
  for(const side of [-1,1]){
    box(side*.15,1.30,.31,.055,.40,.08,style.accent,2);
    const x=side*(door/2+.20+win/2);
    const sill=kind==='fashion'?.50:kind==='market'?.34:.42;
    const top=kind==='restaurant'||kind==='specialty'?2.63:2.78;
    box(x,(top+sill)/2,.11,win,top-sill,.17,style.frame);
    box(x,(top+sill)/2,.21,win-.22,top-sill-.20,.08,style.glass,1);
    box(x,sill,.27,win,.085,.26,style.frame,2);
    // Variations in window rhythm; each type gets a distinct storefront.
    const bays=kind==='market'?3:kind==='tech'||kind==='service'?2:kind==='restaurant'?3:1;
    for(let k=1;k<bays;k++)box(x-win/2+win*k/bays,(top+sill)/2,.29,.075,top-sill,.07,style.frame,2);
    // Compact silhouettes of goods sit inside the window plane; no furniture
    // or collision bodies on the pavement for non-food stores.
    if(kind==='market'||kind==='pharmacy'){
      for(let row=0;row<2;row++){
        const y=.82+row*.62;
        box(x,y,.27,win-.38,.075,.08,style.frame);
        for(let k=0;k<4;k++){
          const px=x+(k-1.5)*(win-.7)/4;
          box(px,y+.20,.28,Math.min(.48,win*.11),.32+.09*((i+k+row)%3),.07,
            [0xe8cf91,0xd6e2d4,color,0xd6a786][(i+k+row)%4]);
        }
      }
    }else if(kind==='fashion'){
      for(let k=-1;k<=1;k++){
        const px=x+k*win*.25,shade=[0xe5d7bf,color,0x8698a1][(i+k+3)%3];
        box(px,1.52,.27,.46,.75,.08,shade);
        box(px,1.89,.27,.70,.17,.08,shade);
        box(px,.88,.27,.32,.55,.08,style.base);
      }
    }else if(kind==='tech'){
      box(x,.82,.27,win-.36,.12,.12,style.accent);
      for(let k=-1;k<=1;k++){
        const px=x+k*win*.27;
        box(px,1.30,.27,.44,.72,.08,0x222d35,2);
        box(px,1.30,.32,.34,.57,.015,k===0?color:style.accent,2);
      }
    }else if(kind==='service'||kind==='leisure'){
      box(x,1.73,.27,Math.min(win*.52,1.4),.80,.05,color,2);
      box(x,1.83,.30,Math.min(win*.35,.92),.06,.02,style.accent,2);
      box(x,1.63,.30,Math.min(win*.23,.6),.05,.02,style.accent,2);
    }else{
      box(x,.75,.27,win-.35,.10,.12,style.base);
      for(let k=-1;k<=1;k++)box(x+k*win*.28,1.01,.28,.42,.36+.08*((i+k+4)%3),.075,[style.accent,color,0xb88756][(i+k+3)%3]);
    }
    // Optional compact fabric shade. Its top is safely below the sign.
    if(style.awning){
      const n=5;
      for(let k=0;k<n;k++)box(x-win/2+(k+.5)*win/n,2.61,.64,win/n,.10,.76,k%2?style.accent:color,0,'box',false,.13);
      box(x,2.46,.99,win,.16,.065,color);
    }else if(kind==='market'||kind==='pharmacy'){
      box(x,2.89,.24,win,.11,.26,color,2);
    }
  }
  // Continuous fascia conceals the former generic building header. The sign
  // sits on the foremost surface; the balcony starts just above 3.98m.
  const signW=Math.min(kind==='market'||kind==='pharmacy'?7.4:6.8,w*.60);
  const signH=1.14,sign={x:0,y:3.34,z:.48,w:signW,h:signH};
  box(0,3.34,.13,inner,1.15,.22,kind==='fashion'||kind==='tech'?style.frame:color,2);
  box(0,3.34,.35,signW+.14,signH+.10,.22,style.frame,2);
  // Low-profile accent strips make the fascia read at road speed.
  box(0,3.94,.22,inner,.07,.16,style.accent,2);
  if(kind==='pharmacy'){
    for(const side of [-1,1]){
      const x=side*(w/2-.75);
      box(x,3.35,.30,.50,.15,.12,style.accent,2);
      box(x,3.35,.30,.15,.50,.12,style.accent,2);
    }
  }

  for(const t of shopTerraces(lot)){
    box(t.x,.73,t.z,.92,.09,.66,0x9a734e,0,'box',true);
    box(t.x,.38,t.z,.12,.68,.12,style.frame,2,'box',true);
    for(const side of [-1,1]){
      box(t.x+side*.78,.40,t.z,.39,.55,.43,color,0,'box',true);
      box(t.x+side*.95,.76,t.z,.07,.46,.43,style.frame,0,'box',true);
    }
    box(t.x,.88,t.z,.19,.19,.19,style.accent,0,'box',true);
  }
  return {kind,style,sign,parts};
}

