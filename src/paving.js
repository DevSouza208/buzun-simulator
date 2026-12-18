import {rectangle} from './city-layout.js?v=0.0.30';
import {indexFootprints,surfaceTiles,meshFromTiles} from './road-surface.js?v=0.0.30';
import {CHUNK_SIZE,chunkKey} from './chunks.js?v=0.0.30';

export function partsOf(path){
  const parts=[],r=path.width/2;
  for(let i=0;i<path.points.length;i++){
    const a=path.points[i],b=path.points[i+1];
    const disk=Array.from({length:12},(_,j)=>{
      const angle=j*Math.PI/6;
      return {x:a.x+r*Math.cos(angle),z:a.z+r*Math.sin(angle)};
    });
    parts.push({a,b:a,polygon:disk,width:path.width,offset:path.y,roadId:path.id});
    if(!b)continue;
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    if(len<.01)continue;
    // Keep the spatial index narrow even for long diagonal strokes.
    const n=Math.ceil(len/12);
    for(let k=0;k<n;k++){
      const t=(k+.5)/n;
      parts.push({a,b,width:path.width,offset:path.y,roadId:path.id,
        polygon:rectangle(a.x+dx*t,a.z+dz*t,Math.atan2(dx,dz),path.width,len/n)});
    }
  }
  return parts;
}
export function projection(part,x,z){
  const {a,b}=part,dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
  const distance=Math.hypot(x-a.x-t*dx,z-a.z-t*dz);
  const u=Math.max(0,Math.min(1,(distance-part.width/2-1)/3.5));
  return {distance,weight:1-u*u*(3-2*u),height:a.y+(b.y-a.y)*t+part.offset};
}
export function pavingMesh(parts,cx,cz,network,heightAt){
  const cells=indexFootprints(parts);
  for(const [key,c] of cells)if(Math.floor(c.x/CHUNK_SIZE)!==cx||Math.floor(c.z/CHUNK_SIZE)!==cz)cells.delete(key);
  const streets=network.sidewalk.get(chunkKey(cx,cz))??[];
  return meshFromTiles(surfaceTiles(cells,indexFootprints(streets)),heightAt,.04);
}
