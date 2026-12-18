// Volante em graus de batente a batente. + = giro horário, direção à direita.
export const WHEEL_ROTATIONS = Object.freeze([270, 540, 900]);
export const DEFAULT_CONTROLS = Object.freeze({ mode: 'wheel', rotation: 270 });

export function normalizeControls(value = {}) {
  const rotation = Number(value?.rotation);
  return {
    mode: value?.mode === 'arrows' ? 'arrows' : 'wheel',
    rotation: WHEEL_ROTATIONS.includes(rotation) ? rotation : DEFAULT_CONTROLS.rotation,
  };
}

export function signedAngleDelta(previous, next) {
  return ((next-previous+540)%360)-180;
}

export function pointerAngle(clientX, clientY, bounds) {
  const x=clientX-bounds.left-bounds.width/2;
  const y=clientY-bounds.top-bounds.height/2;
  // Ao cruzar o miolo, a tangente fica instável. Espera o dedo sair
  // da região central, sem saltar para um novo ângulo.
  if (Math.hypot(x,y)<Math.min(bounds.width,bounds.height)*.11) return null;
  return Math.atan2(y,x)*180/Math.PI;
}

export function createWheelState(rotation = DEFAULT_CONTROLS.rotation) {
  let total=normalizeControls({rotation}).rotation;
  let angle=0, previous=null, active=false;
  const limit=()=>total/2;
  const clamp=value=>Math.max(-limit(),Math.min(limit(),value));
  function begin(polar) { active=true; previous=polar; }
  function move(polar) {
    if (!active) return;
    if (polar==null) { previous=null; return; }
    if (previous!=null) angle=clamp(angle+signedAngleDelta(previous,polar));
    previous=polar;
  }
  function release() { active=false; previous=null; }
  function reset() { release(); angle=0; }
  function setRotation(value) { total=normalizeControls({rotation:value}).rotation; reset(); }
  function setAngle(value) {
    active=true;
    previous=null;
    angle=clamp(value);
  }
  function tick(dt) {
    if (active || !(dt>0)) return;
    angle*=Math.exp(-Math.min(dt,1)/.11);
    if (Math.abs(angle)<.1) angle=0;
  }
  return {
    begin,move,release,reset,setRotation,setAngle,tick,
    get angle() { return angle; },
    get total() { return total; },
    get steer() { return angle/limit(); },
    get active() { return active; }
  };
}
