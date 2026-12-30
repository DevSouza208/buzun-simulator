import {officialDrivingHeight} from './official-roads.js?v=0.0.178';
import * as T from 'three';
import {shops,SHOP_ATLAS,shopTile,shopUV} from './boulevard.js?v=0.0.178';

import {shopFront,shopKind,shopStyles} from './shop-design.js?v=0.0.178';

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
    const brand='#'+color.toString(16).padStart(6,'0'),kind=shopKind(i),style=shopStyles[kind];
    ctx.fillStyle=style.sign==='light'?'#f4efdf':style.sign==='dark'?'#202a30':brand;
    ctx.fillRect(0,0,tileW,tileH);
    // Different typography and composition by business, original wordmarks.
    ctx.fillStyle=style.sign==='light'?brand:'#fff4d9';
    if(kind==='market'||kind==='pharmacy'||kind==='service'){
      ctx.fillRect(12,13,5,tileH-26);
      ctx.fillRect(tileW-17,13,5,tileH-26);
    }
    ctx.textAlign='center';
    const serif=kind==='fashion'||kind==='specialty'||kind==='restaurant'&&i%3===0;
    ctx.font=(serif?'bold 38px Georgia,serif':'900 37px sans-serif');
    ctx.fillText(title,tileW/2,44,tileW-44);
    ctx.font='bold 14px sans-serif';
    ctx.fillText(subtitle,tileW/2,66,tileW-62);
    if(style.sign==='dark'){
      ctx.fillStyle=brand;
      ctx.fillRect(20,73,tileW-40,4);
    }else if(kind==='restaurant'){
      ctx.fillRect(20,60,17,2);ctx.fillRect(tileW-37,60,17,2);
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
    const design=shopFront(lot);
    if(!design)continue;
    const i=lot.shop,c=Math.cos(lot.yaw),s=Math.sin(lot.yaw),front=lot.depth/2;
    const pos=(x,z)=>[lot.x+c*x+s*z,lot.z-s*x+c*z];
    for(const p of design.parts){
      const [x,z]=pos(p.x,front+p.z);
      modules.push({shape:p.shape,x,z,w:p.w,h:p.h,d:p.d,color:p.color,y:p.y-p.h/2,
        base:p.ground?officialDrivingHeight(x,z,network):lot.base,angle:0,yaw:lot.yaw,lot,finish:p.finish,pitch:p.pitch});
    }
    const sign=design.sign;
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const [x,z]=pos(sign.x+(a-.5)*sign.w,front+sign.z);
      positions.push(x,lot.base+sign.y+(b-.5)*sign.h,z);
      uv.push(...shopUV(i,a,b));
    }
    if(lot.model.cornerShop){
      // The same atlas entry faces the perpendicular avenue.
      for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        const [x,z]=pos(lot.width/2+.24,(.5-a)*Math.min(12,lot.depth-.7));
        positions.push(x,lot.base+3.56+(b-.5)*.59,z);
        uv.push(...shopUV(i,a,b));
      }
    }
  }
  if(!positions.length)return;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const signs=new T.Mesh(geo,material);
  signs.name='shop-signs';chunk.add(signs);
}



