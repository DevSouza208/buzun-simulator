// Pure geometry and visibility transaction, independent of WebGL.
// Column-major projection * view matrix (WebGL clip space).
export function frustumPlanes(matrix){
  const e=matrix.elements??matrix;
  if(e.length!==16||!Array.from(e).every(Number.isFinite))return null;
  const planes=[];
  for(const axis of [0,1,2])for(const sign of [-1,1]){
    const a=e[3]+sign*e[axis],b=e[7]+sign*e[4+axis],c=e[11]+sign*e[8+axis],d=e[15]+sign*e[12+axis];
    const len=Math.hypot(a,b,c);
    if(len<1e-12)return null;
    planes.push([a/len,b/len,c/len,d/len]);
  }
  return planes;
}
// A box may straddle a plane. Only reject if its most positive vertex is
// outside, so tall towers, long bridges and objects at corners do not pop.
export function intersectsFrustum(bounds,planes,margin=.08){
  if(!bounds||!planes)return true;
  const {min,max}=bounds;
  if(![...min,...max].every(Number.isFinite))return true;
  for(const [a,b,c,d] of planes){
    const x=a>=0?max[0]:min[0],y=b>=0?max[1]:min[1],z=c>=0?max[2]:min[2];
    if(a*x+b*y+c*z+d < -margin)return false;
  }
  return true;
}
// Apply independently for each render pass, and always restore. Selection,
// physics, editor, animation and chunk residency never see a hidden world.
export function withCulledRoots(roots,planes,shadowPlanes,draw){
  const hidden=[],stats={tested:0,visible:0,culled:0,shadowProtected:0};
  try{
    for(const {root,bounds,castsShadow} of roots){
      if(!root.visible)continue;
      stats.tested++;
      if(intersectsFrustum(bounds,planes)){stats.visible++;continue;}
      if(castsShadow&&shadowPlanes&&intersectsFrustum(bounds,shadowPlanes)){stats.shadowProtected++;stats.visible++;continue;}
      root.visible=false;hidden.push(root);stats.culled++;
    }
    draw();
    return stats;
  }finally{
    for(const root of hidden)root.visible=true;
  }
}
