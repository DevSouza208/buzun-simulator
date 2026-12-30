// Connected, metric neighbourhood streets. The original traced paths
// remain intact: split their sampled geometry at new T-junctions instead
// of re-rounding or displacing existing avenues.
import {INFILL_LINKS} from './official-infill-data.js?v=0.0.177';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function sampleProfile(road,s){
  s=clamp(s,0,road.length);let lo=0,hi=road.samples.length-1;
  while(lo+1<hi){const m=(lo+hi)>>1;if(road.samples[m].s<=s)lo=m;else hi=m;}
  const a=road.samples[lo],b=road.samples[hi],t=clamp((s-a.s)/(b.s-a.s||1),0,1);
  const tx=a.tx+(b.tx-a.tx)*t,tz=a.tz+(b.tz-a.tz)*t,len=Math.hypot(tx,tz)||1;
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,tx:tx/len,tz:tz/len,s,y:a.y+(b.y-a.y)*t};
}
export function neighborhoodPath(a,b,index){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz),tx=dx/length,tz=dz/length,steps=Math.ceil(length/5);
  return {id:'neighborhood-'+index,sourceId:'neighborhood-'+index,infill:true,kind:'neighborhood',width:6,lanes:1,sidewalk:1.6,length,
    samples:Array.from({length:steps+1},(_,i)=>{const t=i/steps;return {x:a.x+dx*t,z:a.z+dz*t,tx,tz,s:length*t,y:a.y+(b.y-a.y)*t};})};
}
export function buildInfillGraph(originalNodes,originalRoads,links=INFILL_LINKS){
  const nodes=originalNodes.map(n=>({...n,roads:[],radius:0})),parents=originalRoads.map(r=>({...r,sourceId:r.id,
    cuts:[{s:0,node:r.a},{s:r.length,node:r.b}]}));
  function attach(parent,s){
    const old=parent.cuts.find(c=>Math.abs(c.s-s)<.01);if(old)return old.node;
    const p=sampleProfile(parent,s),node=nodes.length;
    nodes.push({id:node,x:p.x,z:p.z,y:p.y,roads:[],radius:0,infill:true});
    parent.cuts.push({s:p.s,node});return node;
  }
  for(let i=0;i<links.length;i++){
    const [a,sa,b,sb]=links[i],pa=parents[a],pb=parents[b];
    if(!pa||!pb)throw Error('Invalid neighbourhood link '+i);
    const na=attach(pa,sa),nb=attach(pb,sb);
    const path=neighborhoodPath(sampleProfile(pa,sa),sampleProfile(pb,sb),i);
    parents.push({...path,a:na,b:nb,cuts:[{s:0,node:na},{s:path.length,node:nb}]});
  }
  const roads=[];
  for(const parent of parents){
    const cuts=parent.cuts.sort((a,b)=>a.s-b.s);
    for(let k=1;k<cuts.length;k++){
      const a=cuts[k-1],b=cuts[k],length=b.s-a.s;
      if(length<.01)continue;
      const samples=[sampleProfile(parent,a.s),...parent.samples.filter(p=>p.s>a.s+1e-6&&p.s<b.s-1e-6),sampleProfile(parent,b.s)]
        .map(p=>({...p,s:p.s-a.s}));
      const road={id:parent.id+':'+(k-1),sourceId:parent.sourceId,kind:parent.kind,width:parent.width,lanes:parent.lanes,sidewalk:parent.sidewalk,
        infill:!!parent.infill,a:a.node,b:b.node,length,samples,markStart:0,markEnd:length,parentStart:a.s,parentEnd:b.s};
      roads.push(road);
      for(const ni of [road.a,road.b]){nodes[ni].roads.push(road);nodes[ni].radius=Math.max(nodes[ni].radius,road.width/2+1);}
    }
  }
  return {nodes,roads,parents};
}



