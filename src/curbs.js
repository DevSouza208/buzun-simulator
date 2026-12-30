// Longitudinal ramps along both sides of a crossing or garage entrance.
export const CURB=.15;
export function curbHeight(x,z,cuts){
  let lift=CURB;
  for(const c of cuts){
    const dx=x-c.x,dz=z-c.z;
    if(Math.abs(dx*c.tz-dz*c.tx)>c.depth)continue;
    const t=Math.min(1,Math.max(0,(Math.abs(dx*c.tx+dz*c.tz)-c.half)/1.6));
    lift=Math.min(lift,.006+(CURB-.006)*t*t*(3-2*t));
  }
  return lift;
}
// Welded top mesh: only open edges need a vertical face. Skip clipping
// seams between adjacent chunks. Duplicate vertices for hard normals.
export function curbWalls(mesh,base,x0,z0,size,paved){
  const {positions:p,indices:idx}=mesh,edges=new Map(),stride=p.length/3;
  for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
    const a=idx[i+j],b=idx[i+(j+1)%3],k=Math.min(a,b)*stride+Math.max(a,b);
    if(!edges.delete(k))edges.set(k,[a,b]);
  }
  for(const [a,b] of edges.values()){
    const [x,y,z]=p.slice(3*a,3*a+3),[u,v,w]=p.slice(3*b,3*b+3);
    if((x===u&&(x===x0||x===x0+size))||(z===w&&(z===z0||z===z0+size)))continue;
    // T junctions can have one long edge opposed by two shorter edges.
    // Suppress internal faces even when the vertex indices differ.
    if(paved){
      const length=Math.hypot(u-x,w-z);
      if(length<1e-6)continue;
      const dx=(z-w)/length,dz=(u-x)/length,mx=(x+u)/2,mz=(z+w)/2;
      const facing=d=>Number(paved(mx+dx*d,mz+dz*d))-Number(paved(mx-dx*d,mz-dz*d));
      // A genuine boundary has pavement on exactly one side at both scales.
      // Thin clipped slivers and internal seams must not generate a wall.
      const fine=facing(.0002);
      if(!fine||facing(.012)!==fine)continue;
    }
    const k=p.length/3;
    p.push(x,y,z,u,v,w,x,base(x,z),z,u,base(u,w),w);
    idx.push(k+1,k,k+2,k+1,k+2,k+3);
  }
  return mesh;
}

