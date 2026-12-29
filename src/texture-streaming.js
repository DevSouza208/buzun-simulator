// World texture residency independent of geometry LOD. One texture per asset,
// one GPU resolution at a time, original decoded pixels retained on the CPU.
export const TEXTURE_DISTANCES=Object.freeze([30,100,250]);
const HYSTERESIS=10,SCAN_MS=180,DOWNGRADE_MS=1800,IDLE_MS=3000;
export function textureLevel(distance,previous=null){
  if(!Number.isFinite(distance))return 3;
  let level=0;
  for(let i=0;i<TEXTURE_DISTANCES.length;i++){
    const h=previous===null?0:previous<=i?HYSTERESIS:-HYSTERESIS;
    if(distance>=TEXTURE_DISTANCES[i]+h)level++;
  }
  return level;
}
export function textureSize(width,height,level){
  // Preserve atlas UVs/aspect and never enlarge a source.
  const scale=Math.min(1,Math.max(2**-level,64/Math.min(width,height)));
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))];
}
export function textureBytes(width,height,mips=true){return Math.ceil(width*height*4*(mips?4/3:1));}
export function distanceToBounds(bounds,position){
  if(!bounds)return 0;
  return Math.hypot(...position.map((p,i)=>Math.max(bounds.min[i]-p,0,p-bounds.max[i])));
}
export function worldTexture(texture){
  return !!(texture?.isTexture&&(texture.isCanvasTexture||texture.userData?.streamWorld)&&
    !texture.isDataTexture&&!texture.isCompressedTexture&&!texture.isVideoTexture&&!texture.isRenderTargetTexture&&
    !texture.mipmaps?.length&&texture.image?.width>0&&texture.image?.height>0);
}
function resizeCanvas(source,w,h){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,0,0,w,h);return canvas;
}
export function createTextureStreaming({budgetMB=32,resize=resizeCanvas,scanMs=SCAN_MS}={}){
  const entries=new Map();
  let lastScan=-Infinity,stats={textures:0,bytes:0,fullBytes:0,levels:[0,0,0,0],idle:0,pending:0};
  function register(texture,now){
    if(entries.has(texture))return entries.get(texture);
    if(!worldTexture(texture))return null;
    const image=texture.image;
    const e={texture,image,width:image.width,height:image.height,level:0,target:0,distance:Infinity,seen:now,changed:now,resident:true,failed:false,fresh:true};
    entries.set(texture,e);return e;
  }
  function bytes(e,level=e.level){return textureBytes(...textureSize(e.width,e.height,level),e.texture.generateMipmaps!==false);}
  function scan(now,collect){
    // Nearest consumer wins, even when temporarily behind the camera.
    // Reflections, rear view and quick turns therefore retain nearby detail.
    for(const e of entries.values())e.distance=Infinity;
    for(const [texture,distance] of collect()){
      const e=register(texture,now);
      if(e){e.distance=Math.min(e.distance,distance);e.seen=now;}
    }
    const active=[...entries.values()].filter(e=>Number.isFinite(e.distance)&&!e.failed);
    const targets=new Map(active.map(e=>[e,textureLevel(e.distance,e.level)]));
    let total=active.reduce((sum,e)=>sum+bytes(e,targets.get(e)),0);
    // Soft budget: do not sacrifice objects close to the camera. Far assets
    // yield first; small signs retain a 64px minimum dimension.
    for(const e of active.sort((a,b)=>b.distance-a.distance)){
      if(total<=budgetMB*1024*1024||e.distance<100)break;
      while(total>budgetMB*1024*1024&&targets.get(e)<3){
        const l=targets.get(e);total-=bytes(e,l)-bytes(e,l+1);targets.set(e,l+1);
      }
    }
    for(const e of entries.values()){
      const target=targets.get(e)??3;
      if(target!==e.target){e.target=target;e.changed=e.fresh?now-DOWNGRADE_MS:now;}
      e.fresh=false;
    }
  }
  function swap(e,level,evict=false){
    const [w,h]=textureSize(e.width,e.height,level);
    try{
      const current=e.texture.image;
      if(w!==current.width||h!==current.height){
        const next=w===e.width&&h===e.height?e.image:resize(e.image,w,h);
        // Immutable WebGL storage cannot be resized in place. Dispose the
        // old allocation first, then preserve the texture identity and UVs.
        e.texture.dispose();
        // GLTF maps may share a Source. Detach before changing its pixels.
        if(e.texture.source?.constructor&&e.texture.source.constructor!==Object)e.texture.source=new e.texture.source.constructor(next);
        else e.texture.image=next;
        e.texture.needsUpdate=true;
      }else if(evict)e.texture.dispose();
      e.level=level;e.resident=!evict;
    }catch(error){
      // Unsupported canvas/image source: leave the original usable and stop
      // retrying every frame. This never affects game simulation.
      e.failed=true;console.warn('Buzun: textura sem streaming',error);
    }
  }
  return {
    tick(now,collect){
      if(now-lastScan>=scanMs){lastScan=now;scan(now,collect);}
      const pending=[];
      for(const e of entries.values()){
        if(e.failed)continue;
        const used=Number.isFinite(e.distance);
        if(used&&!e.resident)e.resident=true;
        if(!used&&e.resident&&now-e.seen>=IDLE_MS)pending.push({e,evict:true,priority:2});
        else if(used&&e.target<e.level)pending.push({e,priority:0});
        else if(used&&e.target>e.level&&now-e.changed>=DOWNGRADE_MS)pending.push({e,priority:1});
      }
      // At most one resample/upload request per rendered frame.
      pending.sort((a,b)=>a.priority-b.priority||(a.priority===0?a.e.distance-b.e.distance:b.e.distance-a.e.distance));
      const job=pending[0];if(job)swap(job.e,job.evict?3:job.e.target,job.evict);
      const next={textures:entries.size,bytes:0,fullBytes:0,levels:[0,0,0,0],idle:0,pending:Math.max(0,pending.length-1)};
      for(const e of entries.values()){
        next.fullBytes+=bytes(e,0);
        if(e.resident){next.bytes+=bytes(e);next.levels[e.level]++;}else next.idle++;
      }
      stats=next;
    },
    get stats(){return stats;}
  };
}
