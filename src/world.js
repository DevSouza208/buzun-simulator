// Mapa fictício de testes. Coordenadas X/Z em metros, origem arbitrária.
// Quatro retas e quatro arcos formam um circuito de centro de pista fechado.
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

// Distância analítica ao eixo de um retângulo de cantos arredondados.
// Serve ao circuito de testes sem varrer centenas de amostras por passo.
export function distanceToRoad(x, z) {
  const qx = Math.abs(x) - (TRACK_HALF_SIZE - TRACK_RADIUS);
  const qz = Math.abs(z) - (TRACK_HALF_SIZE - TRACK_RADIUS);
  const signed = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, qz), 0) - TRACK_RADIUS;
  return Math.abs(signed);
}
export function isOnRoad(x, z) { return distanceToRoad(x, z) <= ROAD_WIDTH / 2; }
export function drivingHeight(x, z) {
  return terrainHeight(x, z) + (isOnRoad(x, z) ? ROAD_LIFT : 0);
}

const line = (x1, z1, x2, z2) => ({ type: 'line', x1, z1, x2, z2, length: Math.hypot(x2-x1, z2-z1) });
const arc = (cx, cz, radius, start, end) => ({ type: 'arc', cx, cz, radius, start, end, length: radius * Math.abs(end-start) });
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
