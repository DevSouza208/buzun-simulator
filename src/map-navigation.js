// Pure world/screen transforms and safe debug teleport selection.
export function mapView(width,height,x,z,span){
  const scale=Math.min(width,height)/span;
  return {width,height,x,z,span,scale,
    toScreen:(wx,wz)=>({x:width/2+(wx-x)*scale,y:height/2+(wz-z)*scale}),
    toWorld:(sx,sy)=>({x:x+(sx-width/2)/scale,z:z+(sy-height/2)/scale})};
}
export function zoomMap(view,sx,sy,factor,minSpan,maxSpan){
  const anchor=view.toWorld(sx,sy),span=Math.max(minSpan,Math.min(maxSpan,view.span/factor));
  const scale=Math.min(view.width,view.height)/span;
  return {x:anchor.x-(sx-view.width/2)/scale,z:anchor.z-(sy-view.height/2)/scale,span};
}

// Both directions are considered; projection and actual vehicle clearance
// decide whether the selected lane is a safe destination.
export function chooseTeleport({x,z,yaw=0,roads=[],valid,maxRoadOffset=5}){
  if(!Number.isFinite(x)||!Number.isFinite(z))return null;
  const candidates=[];
  for(const road of roads){
    if(road.pedestrian)continue;
    const half=road.width/2,offset=half-(road.laneWidth??half/(road.lanes??1))/2;
    for(let i=1;i<road.samples.length;i++){
      const a=road.samples[i-1],b=road.samples[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len<.01)continue;
      const f=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(len*len)));
      const px=a.x+dx*f,pz=a.z+dz*f,dist=Math.hypot(x-px,z-pz);
      if(dist>half+maxRoadOffset)continue;
      const tx=dx/len,tz=dz/len;
      for(const dir of road.oneWay?[1]:[-1,1]){
        const pose={x:px-tz*offset*dir,z:pz+tx*offset*dir,yaw:Math.atan2(tx*dir,-tz*dir)};
        candidates.push({pose,d:Math.hypot(x-pose.x,z-pose.z)});
      }
    }
  }
  candidates.sort((a,b)=>a.d-b.d);
  for(const {pose} of candidates)if(valid(pose))return pose;
  const exact={x,z,yaw};
  return valid(exact)?exact:null;
}

