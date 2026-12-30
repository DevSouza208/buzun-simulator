// A entrada está em coordenadas métricas já corrigidas para a fachada +Z.
// Caminho: soleira -> patamar (fora dos beirais) -> rampa -> calçada.
import { ROAD_LIFT, pointOnRoad, terrainHeight } from './world.js?v=0.0.183';
import { polygonArea, pointInConvex } from './road-surface.js?v=0.0.183';

export function facadeSize(model){
  return Math.abs(Math.sin(model.frontYaw))>.5
    ? {width:model.depth,depth:model.width}:{width:model.width,depth:model.depth};
}
export function localToWorld(lot,x,z){
  const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
  return {x:lot.x+c*x+s*z,z:lot.z-s*x+c*z};
}
export function buildAccesses(lot,road,roadS,side,sidewalkWidth,heightAt=terrainHeight,{pointAt=pointOnRoad,sidewalkHeightAt=null}={}){
  const result=[];
  for(const door of lot.model.entrances){
    const width=door.width+.16,half=width/2,sign=door.rear?-1:1,front=sign*(lot.depth/2+.10);
    const top=lot.base+door.sill+.012;
    const doorEdges=[-half,half].map(offset=>localToWorld(lot,door.x+offset,door.z-sign*.025));
    const landingEdges=[-half,half].map(offset=>localToWorld(lot,door.x+offset,front));
    let sidewalkEdges=[-half,half].map(offset=>{
      const p=pointAt(road,roadS-side*(door.x+offset));
      const reach=road.width/2+sidewalkWidth-.15;
      return {x:p.x-p.tz*side*reach,z:p.z+p.tx*side*reach};
    });
    if(door.rear){
      // Acesso de serviço/quintal: sai da soleira traseira até o solo,
      // sem falsamente estender o caminho pela frente do prédio.
      for(const run of [1.4,2.2,3.2,4.5,6,8]){
        sidewalkEdges=[-half,half].map(offset=>localToWorld(lot,door.x+offset,front-run));
        if(sidewalkEdges.every(p=>Math.abs(top-(heightAt(p.x,p.z)+.04))/run<=.35))break;
      }
    }
    const path=[doorEdges,landingEdges],heights=[[top,top],[top,top]];
    const run=Math.max(...landingEdges.map((p,i)=>Math.hypot(p.x-sidewalkEdges[i].x,p.z-sidewalkEdges[i].z)));
    const steps=Math.max(1,Math.ceil(run/.4));
    const endY=sidewalkEdges.map(p=>!door.rear&&sidewalkHeightAt?sidewalkHeightAt(p.x,p.z)+.004:heightAt(p.x,p.z)+(door.rear?.04:ROAD_LIFT+.02));
    for(let i=1;i<=steps;i++){
      const t=i/steps;
      const edges=landingEdges.map((p,j)=>({x:p.x+(sidewalkEdges[j].x-p.x)*t,z:p.z+(sidewalkEdges[j].z-p.z)*t}));
      path.push(edges);
      heights.push(edges.map((p,j)=>i===steps?endY[j]:Math.max(heightAt(p.x,p.z)+.035,top+(endY[j]-top)*t)));
    }
    const sections=path.map((edges,i)=>edges.map((p,j)=>({...p,y:heights[i][j]})));
    const polygons=[],triangles=[];
    for(let i=1;i<sections.length;i++){
      const [a,b]=sections[i-1],[c,d]=sections[i];
      for(const tri of [[a,b,d],[a,d,c]]){
        if(Math.abs(polygonArea(tri))<1e-8)continue;
        const ccw=polygonArea(tri)>0?tri:[tri[0],tri[2],tri[1]];
        polygons.push(ccw);triangles.push(ccw);
      }
    }
    const slope=Math.max(...sections.slice(2).flatMap((edges,i)=>edges.map((p,j)=>{
      const q=sections[i+1][j];
      return Math.abs(p.y-q.y)/Math.max(.001,Math.hypot(p.x-q.x,p.z-q.z));
    })));
    const points=sections.flat();
    const bounds={minX:Math.min(...points.map(p=>p.x)),maxX:Math.max(...points.map(p=>p.x)),
      minZ:Math.min(...points.map(p=>p.z)),maxZ:Math.max(...points.map(p=>p.z))};
    result.push({door,sections,polygons,triangles,slope,run,bounds});
  }
  return result;
}

// Interpolação da mesma malha de cima usada no desenho. A física não
// precisa de raycasts no Three.js nem depende de o modelo estar carregado.
export function accessHeightAt(access,x,z){
  const b=access.bounds;
  if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)return -Infinity;
  let height=-Infinity;
  for(const t of access.triangles){
    if(!pointInConvex(t,x,z))continue;
    const [a,b,c]=t,det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
    if(Math.abs(det)<1e-8)continue;
    const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/det;
    const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/det;
    height=Math.max(height,u*a.y+v*b.y+(1-u-v)*c.y);
  }
  return height;
}
export function accessGeometry(accesses,heightAt=terrainHeight){
  const positions=[],indices=[];
  function triangle(a,b,c){
    const i=positions.length/3;positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);indices.push(i,i+1,i+2);
  }
  const bottom=p=>({...p,y:Math.min(p.y,heightAt(p.x,p.z)-.035)});
  for(const access of accesses){
    for(const [a,b,c] of access.triangles)triangle(a,c,b);
    // Fechamento dos dois lados: nada de rampa flutuando na ladeira.
    for(let i=1;i<access.sections.length;i++){
      for(const side of [0,1]){
        const a=access.sections[i-1][side],b=access.sections[i][side],c=bottom(a),d=bottom(b);
        triangle(a,b,d);triangle(a,d,c);
      }
    }
  }
  return {positions,indices};
}



