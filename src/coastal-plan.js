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
  // Bend residential streets inland but keep quays, parks and junctions aligned.
  function grid(x,z){
    const bend=z<202&&z>-620&&x<-566?Math.sin((z+620)/822*Math.PI)*31:0;
    const east=x>320&&z>338&&z<820?Math.sin((x-320)/570*Math.PI)*26:0;
    return [x+bend,z+east];
  }
  for(const [i,x] of xs.entries())for(const [j,z] of zs.entries()){
    const u=xs[i+1],v=zs[j+1];
    const horizontal=z===820||z===10?'avenue':[-400,530].includes(z)?'collector':'local';
    const vertical=[0,430].includes(x)?'avenue':[-680,-412,890].includes(x)?'collector':'local';
    if(u!==undefined&&!reserve((x+u)/2,z)&&!(x===-468&&z!==-400&&z!==10&&z!==530&&z!==820)){
      road(horizontal,grid(x,z),grid(u,z));
    }
    if(v&&!reserve(x,(z+v)/2)&&!(z===282&&x<650&&![-680,-412,0,430].includes(x))){
      road(vertical,grid(x,z),grid(x,v));
    }
  }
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
