// Geometria viária 2D pura: recorte convexos por célula, união sem
// sobreposição e projeção sobre os mesmos triângulos do relevo.
const EPS = 1e-9;
const cellKey = (x,z) => x+','+z;
const cross = (a,b,p) => (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
export function polygonArea(poly) {
  let area=0;
  for(let i=1;i+1<poly.length;i++) area+=cross(poly[0],poly[i],poly[i+1]);
  return area/2;
}
const valid = p => p.length>=3 && polygonArea(p)>EPS;

// Polígonos convexos, orientados no sentido anti-horário em X/Z.
function clipHalfPlane(poly,a,b,side=1) {
  const length=Math.hypot(b.x-a.x,b.z-a.z);
  if(length<EPS)return side===1?poly:[];
  const out=[];
  const push=p=>{
    const last=out.at(-1);
    if(!last||Math.hypot(p.x-last.x,p.z-last.z)>EPS)out.push(p);
  };
  for(let i=0;i<poly.length;i++){
    const p=poly[i], q=poly[(i+1)%poly.length];
    const dp=side*cross(a,b,p)/length, dq=side*cross(a,b,q)/length;
    const pin=dp>=-EPS, qin=dq>=-EPS;
    if(pin) push(p);
    if(pin!==qin){
      const t=Math.max(0,Math.min(1,dp/(dp-dq)));
      push({x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t});
    }
  }
  if(out.length>1&&Math.hypot(out[0].x-out.at(-1).x,out[0].z-out.at(-1).z)<=EPS)out.pop();
  return out;
}
export function intersectConvex(subject,clip) {
  let result=subject;
  for(let i=0;i<clip.length&&result.length>=3;i++)
    result=clipHalfPlane(result,clip[i],clip[(i+1)%clip.length]);
  return valid(result)?result:[];
}
// Diferença A–B: cada metade externa é coletada uma única vez.
export function subtractConvex(subject,clip) {
  if(!intersectConvex(subject,clip).length) return [subject];
  const result=[];
  let inside=subject;
  for(let i=0;i<clip.length&&valid(inside);i++){
    const a=clip[i],b=clip[(i+1)%clip.length];
    const outer=clipHalfPlane(inside,a,b,-1);
    if(valid(outer))result.push(outer);
    inside=clipHalfPlane(inside,a,b);
  }
  return result;
}
export function pointInConvex(poly,x,z) {
  const p={x,z};
  return poly.every((a,i)=>cross(a,poly[(i+1)%poly.length],p)>=-EPS);
}

const offset = (point,across) => ({x:point.x-point.tz*across,z:point.z+point.tx*across});
// Fitas independentes de renderização: segmentos de centro e largura.
export function ribbonPolygons(samples,left,right,roadId) {
  const out=[];
  for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i];
    const polygon=[offset(a,left),offset(b,left),offset(b,right),offset(a,right)];
    if(valid(polygon))out.push({roadId,polygon});
  }
  return out;
}
export function indexFootprints(footprints,bounds=null) {
  const cells=new Map();
  for(const entry of footprints){
    const {polygon}=entry;
    const minX=Math.floor(Math.min(...polygon.map(p=>p.x)));
    const maxX=Math.floor(Math.max(...polygon.map(p=>p.x)));
    const minZ=Math.floor(Math.min(...polygon.map(p=>p.z)));
    const maxZ=Math.floor(Math.max(...polygon.map(p=>p.z)));
    const left=bounds?Math.max(minX,bounds.x):minX,right=bounds?Math.min(maxX,bounds.right):maxX;
    const top=bounds?Math.max(minZ,bounds.z):minZ,bottom=bounds?Math.min(maxZ,bounds.bottom):maxZ;
    for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++){
      const key=cellKey(x,z);
      let cell=cells.get(key);
      if(!cell)cells.set(key,cell={x,z,entries:[]});
      cell.entries.push(entry);
    }
  }
  return cells;
}
export function isCovered(index,x,z) {
  const cell=index.get(cellKey(Math.floor(x),Math.floor(z)));
  return cell?.entries.some(entry=>pointInConvex(entry.polygon,x,z))??false;
}
export function terrainTriangles(x,z) {
  const a={x,z},b={x:x+1,z},c={x,z:z+1},d={x:x+1,z:z+1};
  return [[a,b,c],[b,d,c]];
}

// Retorna polygons disjuntos em cada triângulo base. A união evita
// z-fighting nas junções; exclusão retira pinturas no interior de outra via.
export function surfaceTiles(index,excludeIndex=null) {
  const result=[];
  for(const [key,cell] of index){
    const {x,z,entries}=cell;
    const exclusions=excludeIndex?.get(key)?.entries??[];
    for(const triangle of terrainTriangles(x,z)){
      const union=[];
      for(const entry of entries){
        const piece=intersectConvex(entry.polygon,triangle);
        if(!piece.length)continue;
        let parts=[piece];
        for(const other of exclusions){
          if(other.roadId!==entry.roadId)
            parts=parts.flatMap(p=>subtractConvex(p,other.polygon));
          if(!parts.length)break;
        }
        for(const prior of union){
          parts=parts.flatMap(p=>subtractConvex(p,prior));
          if(!parts.length)break;
        }
        union.push(...parts);
      }
      if(!union.length)continue;
      // Evita milhares de triângulos desnecessários em células cobertas.
      const area=union.reduce((sum,p)=>sum+polygonArea(p),0);
      result.push({x,z,triangle,polygons:Math.abs(area-.5)<1e-8?[triangle]:union});
    }
  }
  return result;
}
export function meshFromTiles(tiles,heightAt,lift) {
  const positions=[],indices=[],vertices=new Map();
  function vertex(p){
    // Solda vértices compartilhados, inclusive nas fronteiras de células.
    const x=Math.round(p.x*1e7)/1e7,z=Math.round(p.z*1e7)/1e7;
    const key=cellKey(x,z);
    let index=vertices.get(key);
    if(index===undefined){
      index=positions.length/3;
      vertices.set(key,index);positions.push(x,heightAt(x,z)+lift,z);
    }
    return index;
  }
  for(const tile of tiles)for(const poly of tile.polygons){
    const a=vertex(poly[0]);
    for(let i=1;i+1<poly.length;i++){
      if(cross(poly[0],poly[i],poly[i+1])<=EPS)continue;
      const b=vertex(poly[i]),c=vertex(poly[i+1]);
      // X/Z anti-horário => face de cima com ordem invertida.
      if(a!==b&&b!==c&&a!==c)indices.push(a,c,b);
    }
  }
  return {positions,indices};
}
