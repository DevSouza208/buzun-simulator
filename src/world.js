import { ribbonPolygons,indexFootprints,isCovered } from './road-surface.js?v=0.0.182';

// Mapa fictício de testes. Coordenadas X/Z em metros, origem arbitrária.
// Circuito original e três vias conectadas por junções em relevo.
export const TRACK_HALF_SIZE = 48;
export const TRACK_RADIUS = 12;
export const ROAD_WIDTH = 7.2;
export const ROAD_LIFT = .055;
export const SPAWN = Object.freeze({ x: -46.2, z: 29, yaw: 0, speed: 0 });

const clamp01 = value => Math.max(0, Math.min(1, value));
const smooth = value => { const t = clamp01(value); return t * t * (3 - 2 * t); };

// Colina com platô ao norte. A borda desaparece suavemente no terreno plano.
// A elevação é definida no mundo, não localmente a cada chunk.
export function elevation(x, z) {
  const rise = smooth((30 - z) / 60);
  const fall = 1 - smooth((-65 - z) / 50);
  const lateral = 1 - smooth((Math.abs(x) - 64) / 48);
  return 6 * rise * fall * lateral;
}

// Interpolação igual à triangulação da malha 1 × 1 m: diagonal entre
// (x,z+1) e (x+1,z). A condução e o asfalto consultam o mesmo solo.
export function terrainHeight(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const u = x - ix, v = z - iz;
  const a = elevation(ix, iz), b = elevation(ix + 1, iz);
  const c = elevation(ix, iz + 1), d = elevation(ix + 1, iz + 1);
  return u + v <= 1 ? a + u * (b - a) + v * (c - a) :
    d + (1 - u) * (c - d) + (1 - v) * (b - d);
}

// Distância ao eixo: analítica no circuito, aproximada nas curvas novas.
// Usada para consultas de mapa, não por quadro; isOnRoad usa o índice espacial.
export function distanceToRoad(x, z) {
  const qx = Math.abs(x) - (TRACK_HALF_SIZE - TRACK_RADIUS);
  const qz = Math.abs(z) - (TRACK_HALF_SIZE - TRACK_RADIUS);
  const signed = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, qz), 0) - TRACK_RADIUS;
  let distance=Math.abs(signed);
  for(const samples of EXTRA_CENTERLINES){
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i];
      const dx=b.x-a.x,dz=b.z-a.z;
      const f=clamp01(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz));
      distance=Math.min(distance,Math.hypot(x-a.x-f*dx,z-a.z-f*dz));
    }
  }
  return distance;
}
export function isOnRoad(x, z) { return isCovered(ROAD_FOOTPRINT,x,z); }
export function drivingHeight(x, z) {
  return terrainHeight(x, z) + (isOnRoad(x, z) ? ROAD_LIFT : 0);
}

const line = (x1, z1, x2, z2) => ({ type: 'line', x1, z1, x2, z2, length: Math.hypot(x2-x1, z2-z1) });
const arc = (cx, cz, radius, start, end) => ({ type: 'arc', cx, cz, radius, start, end, length: radius * Math.abs(end-start) });
function cubicPoint(segment,t){
  const {p0,p1,p2,p3}=segment, q=1-t;
  const x=q*q*q*p0.x+3*q*q*t*p1.x+3*q*t*t*p2.x+t*t*t*p3.x;
  const z=q*q*q*p0.z+3*q*q*t*p1.z+3*q*t*t*p2.z+t*t*t*p3.z;
  const dx=3*(q*q*(p1.x-p0.x)+2*q*t*(p2.x-p1.x)+t*t*(p3.x-p2.x));
  const dz=3*(q*q*(p1.z-p0.z)+2*q*t*(p2.z-p1.z)+t*t*(p3.z-p2.z));
  const len=Math.hypot(dx,dz);
  return {x,z,tx:dx/len,tz:dz/len};
}
const point=(x,z)=>({x,z});
function cubic(p0,p1,p2,p3){
  const segment={type:'cubic',p0,p1,p2,p3,table:[0],length:0};
  let prev=cubicPoint(segment,0);
  for(let i=1;i<=128;i++){
    const p=cubicPoint(segment,i/128);
    segment.length+=Math.hypot(p.x-prev.x,p.z-prev.z);
    segment.table.push(segment.length);prev=p;
  }
  return segment;
}
const h = TRACK_HALF_SIZE, r = TRACK_RADIUS, t = h-r;
export const ROAD = Object.freeze({
  id: 'test-square',
  width: ROAD_WIDTH,
  closed: true,
  segments: Object.freeze([
    line(-h, t, -h, -t),
    arc(-t, -t, r, Math.PI, 1.5*Math.PI),
    line(-t, -h, t, -h),
    arc(t, -t, r, 1.5*Math.PI, 2*Math.PI),
    line(h, -t, h, t),
    arc(t, t, r, 0, .5*Math.PI),
    line(t, h, -t, h),
    arc(-t, t, r, .5*Math.PI, Math.PI),
  ])
});
export function roadLength(road) { return road.segments.reduce((sum, segment) => sum + segment.length, 0); }

export function pointOnSegment(segment, distance) {
  const f = clamp01(distance / segment.length);
  if (segment.type === 'line') {
    const dx = segment.x2-segment.x1, dz = segment.z2-segment.z1;
    return { x: segment.x1+f*dx, z: segment.z1+f*dz, tx: dx/segment.length, tz: dz/segment.length };
  }
  if (segment.type === 'arc') {
    const angle = segment.start + (segment.end-segment.start)*f;
    const sign = Math.sign(segment.end-segment.start);
    return { x: segment.cx+segment.radius*Math.cos(angle), z: segment.cz+segment.radius*Math.sin(angle),
      tx: -Math.sin(angle)*sign, tz: Math.cos(angle)*sign };
  }
  if(segment.type==='cubic'){
    const target=f*segment.length;
    let lo=0,hi=128;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(segment.table[mid]<=target)lo=mid;else hi=mid;
    }
    const t=(lo+(target-segment.table[lo])/(segment.table[hi]-segment.table[lo]))/128;
    return cubicPoint(segment,t);
  }
  throw new Error('Tipo de segmento viário desconhecido: '+segment.type);
}

// Ponto e tangente associados à distância percorrida, independentes da cena.
export function pointOnRoad(road, distance) {
  const length = roadLength(road);
  let s = road.closed ? ((distance % length) + length) % length : Math.max(0, Math.min(length, distance));
  for (const segment of road.segments) {
    if (s <= segment.length) return pointOnSegment(segment, s);
    s -= segment.length;
  }
  const last = road.segments.at(-1);
  return pointOnSegment(last, last.length);
}

// Preserva os pontos exatos de união entre retas e arcos.
export function segmentRanges(road) {
  let start = 0;
  return road.segments.map(segment => {
    const end = start + segment.length;
    const value = [start, end];
    start = end;
    return value;
  });
}

export function sampleRoadRange(road, start, end, step = .5) {
  if (!(step > 0) || end < start) throw new RangeError('Faixa de amostragem inválida.');
  const bounds = [start, ...segmentRanges(road).map(range => range[1])
    .filter(s => s > start && s < end), end];
  const result = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i], b = bounds[i+1], steps = Math.max(1, Math.ceil((b-a)/step));
    for (let j = 0; j < steps; j++) result.push(pointOnRoad(road, a+(b-a)*j/steps));
  }
  result.push(pointOnRoad(road, end));
  return result;
}

// Cruzamento (X) na subida ocidental, e bifurcação em Y no mesmo relevo.
// Os dois braços da bifurcação terminam na lateral leste do circuito.
const openRoad=(id,segments)=>Object.freeze({id,width:ROAD_WIDTH,closed:false,segments:Object.freeze(segments)});
export const ROADS=Object.freeze([
  ROAD,
  openRoad('diagonal', [line(-92,22,-12,-18)]),
  openRoad('upper-fork', [cubic(point(-12,-18),point(7,-34),point(32,-32),point(48,-32))]),
  openRoad('lower-fork', [cubic(point(-12,-18),point(7,-4),point(30,16),point(48,16))]),
]);
export const JUNCTIONS=Object.freeze([
  {id:'hill-crossing',type:'crossing',x:-48,z:0,roads:['test-square','diagonal']},
  {id:'hill-fork',type:'fork',x:-12,z:-18,roads:['diagonal','upper-fork','lower-fork']},
  {id:'north-merge',type:'tee',x:48,z:-32,roads:['test-square','upper-fork']},
  {id:'south-merge',type:'tee',x:48,z:16,roads:['test-square','lower-fork']},
]);
export const ROAD_SAMPLE_STEP=.5;
export function roadFootprints(roads=ROADS,extraWidth=0,nodes=JUNCTIONS){
  const ribbons=roads.flatMap(road=>{
    const half=road.width/2+extraWidth;
    return ribbonPolygons(sampleRoadRange(road,0,roadLength(road),ROAD_SAMPLE_STEP),-half,half,road.id);
  });
  // Nós pavimentados: completam as pequenas cunhas entre as seções
  // transversais das vias que chegam ao encontro em ângulos distintos.
  const ids=new Set(roads.map(r=>r.id));
  for(const node of nodes){
    if(!node.roads.every(id=>ids.has(id)))continue;
    const radius=ROAD_WIDTH/2+extraWidth;
    const polygon=Array.from({length:32},(_,i)=>{
      const angle=i*2*Math.PI/32;
      return {x:node.x+radius*Math.cos(angle),z:node.z+radius*Math.sin(angle)};
    });
    ribbons.push({roadId:'junction:'+node.id,polygon});
  }
  return ribbons;
}
const EXTRA_CENTERLINES=ROADS.slice(1).map(road=>sampleRoadRange(road,0,roadLength(road),ROAD_SAMPLE_STEP));
export const ROAD_FOOTPRINT=indexFootprints(roadFootprints());

export function roadMarkingFootprints(roads=ROADS){
  const edges=[],centers=[];
  const ribbon=(road,bands,ranges)=>ranges.flatMap(([start,end])=>{
    const samples=sampleRoadRange(road,start,end,ROAD_SAMPLE_STEP);
    return bands.flatMap(([left,right])=>ribbonPolygons(samples,left,right,road.id));
  });
  for(const road of roads){
    const length=roadLength(road),edge=road.width/2-.2;
    edges.push(...ribbon(road,[[-edge-.065,-edge+.065],[edge-.065,edge+.065]],[[0,length]]));
    const count=Math.max(1,Math.round(length/7)),period=length/count,dashes=[];
    for(let i=0;i<count;i++)dashes.push([i*period,i*period+period*.44]);
    centers.push(...ribbon(road,[[-.065,.065]],dashes));
  }
  return {edges,centers};
}



