// Enseada das Pontes. All control points in metres, south is +Z.
export const reserves=[
  ['park',-204,-190,0,10],['cemetery',540,-400,770,-190],
  ['amusement',-790,530,-566,723],['skate',210,430,320,530]
];
export function reserve(x,z){
  for(const [name,l,t,r,b] of reserves)if(x>l&&x<r&&z>t&&z<b)return name;
}
export const places=[
  ['south','Praia da Enseada',166,820],['center','Parque Central',-100,10],
  ['canal','Cais das Pontes',-412,188],['west','Farol do Oeste',-900,-110],
  ['island','Parque de Diversões',-675,723],['cemetery','Cemitério das Flores',645,-190],
  ['north','Distrito Industrial',375,-512],['northeast','Pedreira',1080,-1010],
  ['fields','Vale Rural',-300,-1380],['skate','Praça do Skate',265,530]
].map(([id,name,x,z])=>({id,name,x,z,yaw:0}));

export function coastalGraph(){
  const xs=[-900,-790,-680,-566,-468,-412,-310,-204,-105,0,110,210,320,430,540,650,770,890];
  const zs=[-620,-510,-400,-290,-190,-90,10,110,202,282,338,430,530,630,723,820];
  const nodes=[],edges=[],ids=new Map();
  function node([x,z]){
    const key=x+','+z;
    if(!ids.has(key)){
      ids.set(key,nodes.length);
      nodes.push({x,z,id:nodes.length,roads:[],radius:0,infill:true});
    }
    return ids.get(key);
  }
  function road(kind,...points){
    const a=node(points[0]),b=node(points.at(-1));
    if(kind==='collector')nodes[a].infill=nodes[b].infill=false;
    edges.push({kind,a,b,points:points.map(([x,z])=>({x,z}))});
  }
  // Streets and alley mouths use the same warped coordinates. Freeze the
  // shoreline, both quays, rural connections and the landmark boundaries.
  function grid(x,z){
    const fade=d=>Math.min(1,Math.max(0,d/110));
    let weight=fade(Math.min(z+620,820-z,890-x,Math.abs(x+440)-29,Math.abs(z-310)-29));
    for(const [,l,t,r,b] of reserves)weight*=fade(Math.hypot(Math.max(l-x,0,x-r),Math.max(t-z,0,z-b)));
    const dx=31*Math.sin(z/112+x/224)+12*Math.sin(z/57-x/173);
    const dz=28*Math.cos(x/115-z/180)+10*Math.sin(x/58+z/137);
    return [x+weight*dx,z+weight*dz];
  }
  // Arterials cut across blocks. Remove alternating side approaches so
  // local traffic joins at staggered junctions instead of six-way stars.
  const diagonals=new Set(),omit=new Set();
  for(const route of [
    [[110,202],[210,110],[320,10],[430,-90],[540,-190]],
    [[430,723],[540,630],[650,530],[770,430],[890,338]],
    [[-412,-190],[-310,-290],[-204,-400],[-105,-510],[0,-620]],
    [[-900,202],[-790,110],[-680,10],[-566,-90]],
    [[-412,723],[-310,630],[-204,530],[-105,430],[0,338]]
  ]){
    for(let k=1;k<route.length;k++){
      const [x,z]=route[k-1],[u,v]=route[k];
      diagonals.add([x,v].join());
      const a=grid(x,z),b=grid(u,v);
      road('collector',a,b);
      if(k===route.length-1)continue;
      // Keep the avenues, quay roads and collectors uninterrupted.
      if(![10,530,-400].includes(v))omit.add([(x+u)/2,v].join());
      if(![0,430,-680,-412].includes(u))omit.add([u,(z+v)/2].join());
    }
  }
  const lanes=[],mouths=new Set();
  for(const [i,x] of xs.entries())for(const [j,z] of zs.entries()){
    const u=xs[i+1],v=zs[j+1];
    if(diagonals.has([x,z].join())||u===undefined||v===undefined||u-x<80||v-z<78||reserve((x+u)/2,(z+v)/2))continue;
    const seed=i*31+j*17+i*j*7;
    // Mix through lanes, angled courts and short cul-de-sacs.
    const vertical=(u-x)-(v-z)+30*Math.sin(seed)>0;
    const point=(along,across=.5)=>[x+(u-x)*(vertical?across:along),z+(v-z)*(vertical?along:across)];
    let reverse=seed%2===0;
    if(omit.has(point(reverse?1:0).join()))reverse=!reverse;
    const start=point(reverse?1:0),end=point(reverse?0:1);
    if(omit.has(start.join()))continue;
    const mid=point(.5,.5+.085*Math.sin(seed*1.7));
    const blind=seed%5===1||omit.has(end.join());
    const exit=blind?point(reverse?.25:.75):end;
    lanes.push([start,mid,exit]);
    mouths.add(start.join());
    if(!blind)mouths.add(end.join());
  }
  function street(kind,x,z,u,v){
    const mid=[(x+u)/2,(z+v)/2];
    if(omit.has(mid.join()))return;
    // Merge adjacent blocks into longer streets when both frontages
    // already have a parallel alley and no access depends on this link.
    if(kind==='local'&&!mouths.has(mid.join())&&x>-890&&u<890&&z>-620&&v<820&&
       ![-468,-412].includes(x)&&![282,338].includes(z)&&
       !reserves.some(([,l,t,r,b])=>mid[0]>=l&&mid[0]<=r&&mid[1]>=t&&mid[1]<=b)&&
       Math.cos(mid[0]*.13+mid[1]*.31)>.88)return;
    const steps=mouths.has(mid.join())?2:1;
    for(let k=0;k<steps;k++){
      const at=t=>grid(x+(u-x)*((k+t)/steps),z+(v-z)*((k+t)/steps));
      road(kind,at(0),at(.5),at(1));
    }
  }
  for(const [i,x] of xs.entries())for(const [j,z] of zs.entries()){
    const u=xs[i+1],v=zs[j+1];
    const horizontal=z===820||z===10?'avenue':[-400,530].includes(z)?'collector':'local';
    const vertical=[0,430].includes(x)?'avenue':[-680,-412,890].includes(x)?'collector':'local';
    if(u!==undefined&&!reserve((x+u)/2,z)&&!(x===-468&&z!==-400&&z!==10&&z!==530&&z!==820)){
      street(horizontal,x,z,u,z);
    }
    if(v&&!reserve(x,(z+v)/2)&&!(z===282&&x<650&&![-680,-412,0,430].includes(x))){
      street(vertical,x,z,x,v);
    }
  }
  for(const lane of lanes)road('neighborhood',...lane.map(([x,z])=>grid(x,z)));
  // A connected country loop, with a smaller road around the farms.
  road('collector',[-680,-620],[-700,-920],[-470,-1050],[-300,-1380]);
  road('local',[-300,-1380],[-710,-1470],[-830,-1820],[-500,-2030],[40,-1900]);
  road('collector',[-300,-1380],[-40,-1590],[40,-1900]);
  road('collector',[40,-1900],[510,-2110],[930,-1840],[1080,-1520]);
  road('local',[0,-620],[0,-860],[190,-1220],[-300,-1380]);
  road('collector',[1080,-1520],[980,-1280],[1080,-1010]);
  road('local',[1080,-1010],[1210,-1030],[1280,-1130],[1430,-1120],[1470,-970],[1340,-970]);
  road('collector',[1080,-1010],[945,-875],[890,-620]);
  road('local',[1080,-1520],[1620,-1540],[1960,-1220],[1860,-640],[1530,-360],[1380,140]);
  road('local',[1380,140],[890,110]);
  road('local',[890,820],[1090,836],[1350,710],[1530,300],[1380,140]);
  return {nodes,edges};
}
