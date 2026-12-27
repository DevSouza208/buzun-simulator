import * as T from 'three';

// Four seamless greyscale surfaces, sampled in metres. Mips suppress shimmer at speed.
// R asphalt, G staggered concrete, B small ceramic tiles, A promenade cobbles.
export const urban={urbanMap:{value:null},urbanEnabled:{value:false}};
export function updateUrban(enabled){
  urban.urbanEnabled.value=enabled;
  if(!enabled){
    urban.urbanMap.value?.dispose();
    urban.urbanMap.value=null;
    return;
  }
  if(urban.urbanMap.value)return;
  const size=512, pixels=new Uint8ClampedArray(size*size*4);
  let seed=1872;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const tones=Float32Array.from({length:1024},()=>random()-.5);
  function stone(x,y,w,h,stagger){
    const row=Math.floor(y/h);
    x+=stagger && (row&1)?w/2:0;
    const column=Math.floor(x/w)%(size/w);
    const dx=x%w,dy=y%h;
    const edge=Math.min(dx,dy,w-1-dx,h-1-dy);
    const tone=tones[row*32+column];
    if(edge<1)return 96+tone*22;
    const bevel=edge===1?(dx===1||dy===1?24:-14):0;
    return 177+tone*38+bevel+(random()-.5)*23;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=(x+y*size)*4;
    const grit=random();
    pixels[k]=166+(random()-.5)*76+(grit<.07?-72:grit>.93?68:0);
    pixels[k+1]=stone(x,y,128,64,true);
    pixels[k+2]=stone(x,y,32,32,false);
    pixels[k+3]=stone(x+Math.floor(random()*3),y+Math.floor(random()*3),16,16,true);
  }
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.anisotropy=2;
  map.needsUpdate=true;
  urban.urbanMap.value=map;
}
