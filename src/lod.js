// Render-only LOD. World coordinates and collision geometry never change.
// Distance is measured to the chunk's closest edge, not its centre.
import {CHUNK_SIZE} from './chunks.js?v=0.0.183';
export const LOD_NEAR=64,LOD_FAR=128,LOD_HYSTERESIS=12;
export function chunkDistance(cx,cz,x,z){
  const left=cx*CHUNK_SIZE,top=cz*CHUNK_SIZE;
  return Math.hypot(Math.max(left-x,0,x-left-CHUNK_SIZE),Math.max(top-z,0,z-top-CHUNK_SIZE));
}
export function lodLevel(cx,cz,x,z,previous=null){
  const d=chunkDistance(cx,cz,x,z);
  // Separate enter and exit thresholds prevent jitter at boundaries.
  const near=LOD_NEAR+(previous===0?LOD_HYSTERESIS:previous===null?0:-LOD_HYSTERESIS);
  const far=LOD_FAR+(previous!==null&&previous<=1?LOD_HYSTERESIS:previous===2?-LOD_HYSTERESIS:0);
  return d<near?0:d<far?1:2;
}
// Filter the original building's primitives, rather than replacing houses
// by generic cubes. Masses, roof forms, tall spires and glass survive.
export function keepDetail(part,level,model=null){
  if(level===0)return true;
  const {w,h,d,shape,finish=0}=part;
  const dimensions=[w,h,d].sort((a,b)=>a-b),[thin,mid,long]=dimensions;
  const area=mid*long,volume=w*h*d;
  if(shape==='mall-shell'||shape==='bar-lot'||shape==='bar-building')return true;
  if(shape==='spire'||shape==='gable')return level===1?area>.3:area>1.7;
  if(shape==='crown')return area>(level===1?.9:3);
  if(shape==='frond')return area>(level===1?.25:1.5);
  if(!model){ // benches, trees, boundary walls, carts and larger street props
    if(part.solid)return true;
    return level===1?area>.35:area>1.6&&volume>.12;
  }
  if(level===1)return (finish===1&&area>.65)||volume>.35||area>3.5;
  // Keep the original shell and roof, important structural strips and
  // large glazed ribbon windows, but omit mullions and balcony fittings.
  if(model.id?.startsWith('luz-')&&finish===1&&h<2.5&&Number.isFinite(part.y))return Math.round((part.y-5.5)/3)%2===0;
  return volume>1.3&&thin>.12||area>10&&thin>.055||finish===1&&area>7;
}

// Adaptive terrain indices using the existing one-metre vertices. Every
// block uses every perimeter vertex; neighbors at ANY LOD share exactly
// the same boundary edges and normals. Subdivide where the height differs
// from the original samples by more than a few centimetres.
export function terrainLODIndices(heights,level,waterLevel=null,size=CHUNK_SIZE){
  const stride=size+1,idx=(x,z)=>z*stride+x,out=[];
  const cell=(x,z)=>{const a=idx(x,z),b=a+1,c=a+stride,d=c+1;out.push(a,c,b,c,d,b);};
  if(level===0){for(let z=0;z<size;z++)for(let x=0;x<size;x++)cell(x,z);return out;}
  const step=level===1?4:8,tolerance=level===1?.035:.075;
  function block(x,z,n){
    if(n===1){cell(x,z);return;}
    const half=n/2,cx=x+half,cz=z+half,centre=heights[idx(cx,cz)];
    let ok=n>=4,wet=false,dry=false;
    for(let j=0;ok&&j<=n;j++)for(let i=0;ok&&i<=n;i++){
      const actual=heights[idx(x+i,z+j)];
      if(waterLevel!==null){wet||=actual<=waterLevel+.15;dry||=actual>waterLevel+.15;if(wet&&dry){ok=false;break;}}
      const dx=i-half,dz=j-half,r=Math.max(Math.abs(dx),Math.abs(dz))/half;
      if(!r)continue;
      const ex=Math.max(x,Math.min(x+n,x+half+dx/r)),ez=Math.max(z,Math.min(z+n,z+half+dz/r));
      const a=Math.round(ex),b=Math.round(ez);
      let edge;
      if(Math.abs(ex-a)<1e-7)edge=heights[idx(a,Math.floor(ez))]+(heights[idx(a,Math.ceil(ez))]-heights[idx(a,Math.floor(ez))])*(ez-Math.floor(ez));
      else edge=heights[idx(Math.floor(ex),b)]+(heights[idx(Math.ceil(ex),b)]-heights[idx(Math.floor(ex),b)])*(ex-Math.floor(ex));
      if(Math.abs(actual-(centre+(edge-centre)*r))>tolerance)ok=false;
    }
    if(!ok){for(const dz of [0,half])for(const dx of [0,half])block(x+dx,z+dz,half);return;}
    const ring=[];
    for(let i=0;i<n;i++)ring.push(idx(x+i,z));
    for(let i=0;i<n;i++)ring.push(idx(x+n,z+i));
    for(let i=0;i<n;i++)ring.push(idx(x+n-i,z+n));
    for(let i=0;i<n;i++)ring.push(idx(x,z+n-i));
    const c=idx(cx,cz);
    for(let i=0;i<ring.length;i++)out.push(c,ring[(i+1)%ring.length],ring[i]);
  }
  for(let z=0;z<size;z+=step)for(let x=0;x<size;x+=step)block(x,z,step);
  return out;
}

