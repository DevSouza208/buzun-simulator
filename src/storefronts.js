import {officialDrivingHeight} from './official-roads.js?v=0.0.133';
import * as T from 'three';
import {shops,SHOP_ATLAS,shopTile,shopUV,isTerraceShop} from './boulevard.js?v=0.0.133';

// One atlas for the entire avenue. Each streamed block owns one strip of signs.
export function signMaterial(){
  const canvas=document.createElement('canvas');
  const {width,height,tileW,tileH}=SHOP_ATLAS;
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  shops.forEach(([title,subtitle,color],i)=>{
    const {x,y}=shopTile(i);
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle='#'+color.toString(16).padStart(6,'0');
    ctx.fillRect(0,0,tileW,tileH);
    ctx.fillStyle='#fff4d9';
    ctx.textAlign='center';
    ctx.font=(i%3===0?'bold 34px Georgia,serif':'bold 34px sans-serif');
    ctx.fillText(title,tileW/2,42,tileW-30);
    ctx.font='bold 13px sans-serif';
    ctx.fillText(subtitle,tileW/2,65,tileW-60);
    if(i%3===1){
      ctx.fillRect(16,59,14,2);ctx.fillRect(tileW-30,59,14,2);
    }else if(i%3===2){
      ctx.fillRect(16,73,tileW-32,2);
    }
    ctx.restore();
  });
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return new T.MeshBasicMaterial({map,side:T.DoubleSide});
}

export function shopsForChunk(chunk,lots,material,modules,network){
  const positions=[],uv=[];
  for(const lot of lots){
    if(lot.shop==null)continue;
    const i=lot.shop,c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
    const pos=(x,z)=>[lot.x+c*x+s*z,lot.z-s*x+c*z];
    const front=lot.depth/2;
    const color=shops[i][2],cream=0xffefd2,wood=0x986439;
    let furnitureBase=lot.base;
    function box(x,y,z,w,h,d,color){
      const [px,pz]=pos(x,front+z);
      modules.push({shape:'box',x:px,z:pz,w,h,d,color,y:y-h/2,base:furnitureBase,angle:0,yaw:lot.yaw,lot});
    }
    const signW=Math.min(6.4,lot.width*.42);
    box(0,3.12,.51,signW+.14,1.51,.29,color);
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const [x,z]=pos((a-.5)*signW,front+.67);
      positions.push(x,lot.base+2.40+1.43*b,z);
      uv.push(...shopUV(i,a,b));
    }
    if(lot.shopSignOnly)continue;
    // Two shop windows and a clear central entrance.
    for(const side of [-1,1]){
      furnitureBase=lot.base;
      const x=side*lot.width*.263;
      box(x,2.64,.91,lot.width*.32,.16,1.65,color);
      box(x,2.51,1.69,lot.width*.32,.22,.11,cream);
      for(let k=-2;k<=2;k++)box(x+k*lot.width*.064,2.51,1.76,lot.width*.032,.22,.05,color);
      furnitureBase=officialDrivingHeight(...pos(x,front+1.5),network);
      box(x,.29,.42,lot.width*.31,.41,.52,wood);
      if(isTerraceShop(i)){
        box(x,.84,1.92,1.13,.09,.76,wood);
        box(x,.44,1.92,.14,.8,.15,0x283737);
        for(const chair of [-1,1]){
          box(x+chair*.84,.38,1.92,.39,.58,.45,color);
          box(x+chair*1.03,.79,1.92,.07,.49,.46,color);
        }
        box(x,.99,1.92,.17,.22,.17,cream);
        box(x,1.16,1.92,.27,.17,.27,0x64a24d);
      }else{
        for(let j=-1;j<=1;j++){
          const h=.47+.22*((i+j+1)%3);
          box(x+j*.98,.5+h/2,.39,.87,h,.3,j===0?color:cream);
          box(x+j*.98,.55+h,.39,.96,.1,.35,wood);
        }
      }
      const pot=side*(lot.width/2-1.1);
      furnitureBase=officialDrivingHeight(...pos(pot,front+1.21),network);
      box(pot,.44,1.21,.86,.78,.89,0xb46042);
      box(pot,1.13,1.21,.95,.94,.98,0x3b8452);
    }
  }
  if(!positions.length)return;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const signs=new T.Mesh(geo,material);
  signs.name='shop-signs';chunk.add(signs);
}


