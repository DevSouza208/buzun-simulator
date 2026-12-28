import { spring } from './comfort.js?v=0.0.135';
// Unidades do mundo: metros, segundos e radianos. A velocidade interna
// é em m/s indicados no jogo; o deslocamento usa a curva arcade e um multiplicador global.
// Cabeçalho 0 aponta para -Z; +PI/2 aponta para +X.
export const MAX_FORWARD_SPEED = 26;
export const MAX_REVERSE_SPEED = 10;
export const FIXED_STEP = 1 / 120;
export const GEARS = Object.freeze(['D','N','R','P']);
export const SHIFT_STOP_SPEED = .15; // m/s indicados; tolerância de quase parado.
// Dobra a distância da curva anterior em todas as velocidades, inclusive em ré.
// O ganho adicional de baixa velocidade desaparece gradualmente entre 20 e 40.
const DISTANCE_MULTIPLIER = 2;
export const TRAVEL_SCALE = 1.5;
const BOOST_END_KPH = 20;
const NORMAL_KPH = 40;
const BOOSTED_KPH = BOOST_END_KPH * TRAVEL_SCALE;
const TRANSITION_SLOPE = (NORMAL_KPH - BOOSTED_KPH) / (NORMAL_KPH - BOOST_END_KPH);

export function gameKphToWorldKph(gameKph) {
  const v = Math.abs(gameKph);
  if (v >= NORMAL_KPH) return gameKph * DISTANCE_MULTIPLIER;
  const worldKph = v <= BOOST_END_KPH ? v * TRAVEL_SCALE :
    BOOSTED_KPH + (v - BOOST_END_KPH) * TRANSITION_SLOPE;
  return Math.sign(gameKph) * worldKph * DISTANCE_MULTIPLIER;
}
export const FORWARD_ACCELERATION = 2.8;
export const REVERSE_ACCELERATION = 2.2;
export const DEFAULT_PERFORMANCE=Object.freeze({
  maxKph:MAX_FORWARD_SPEED*3.6, reverseKph:MAX_REVERSE_SPEED*3.6,
  acceleration:FORWARD_ACCELERATION, reverseAcceleration:REVERSE_ACCELERATION, braking:12,
});
export function vehiclePerformance(vehicle){
  return vehicle?.performance??DEFAULT_PERFORMANCE;
}
export function forwardSpeedLimit(vehicle){
  return vehicle?.performance?vehicle.performance.maxKph/3.6:MAX_FORWARD_SPEED;
}
export function reverseSpeedLimit(vehicle){
  return vehicle?.performance?vehicle.performance.reverseKph/3.6:MAX_REVERSE_SPEED;
}
// Conversão inversa da mesma curva para o velocímetro medido.
export function worldKphToGameKph(worldKph) {
  const scaled = worldKph / DISTANCE_MULTIPLIER;
  const v = Math.abs(scaled);
  if (v >= NORMAL_KPH) return scaled;
  const gameKph = v <= BOOSTED_KPH ? v / TRAVEL_SCALE :
    BOOST_END_KPH + (v - BOOSTED_KPH) / TRANSITION_SLOPE;
  return Math.sign(worldKph) * gameKph;
}
export const WHEELBASE = 2 * 1.44 * .78;
export const TRACK_WIDTH = 2 * 1.02 * .78;
// Ajuste arcade: capacidade de completar as curvas do circuito inclusive
// com velocidade, sem usar o mesmo ângulo de estacionamento na reta rápida.
const STEERING_CURVE = [[0,33],[4,31],[8,24],[14,17],[20,13],[26,11],[36,8],[46,6],[56,5]];
const DEG = Math.PI / 180;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function createVehicleState(initial = {}) {
  const gear=GEARS.includes(initial.gear) ? initial.gear : 'P';
  return { x: 0, z: 0, yaw: 0, ...initial, gear,
    speed: gear==='P' ? 0 : (initial.speed??0),
    steerAngle: 0, yawRate: 0, distance: 0, driveAcceleration: 0, longitudinalAcceleration: 0 };
}

// Neutro pode ser selecionado em movimento. Engatar uma direção
// contrária ao movimento ou estacionar (P) exige que o veículo quase pare.
export function selectGear(state,gear) {
  if(!GEARS.includes(gear))return false;
  if(state.gear===gear)return true;
  const opposite=(gear==='D'&&state.speed<0)||(gear==='R'&&state.speed>0);
  if((gear==='P'||opposite)&&Math.abs(state.speed)>SHIFT_STOP_SPEED)return false;
  if(gear==='P'||opposite){state.speed=0;state.yawRate=0;}
  state.gear=gear;
  state.pedal=0;
  state.driveAcceleration=0;
  return true;
}

// O limite é um ângulo real das rodas dianteiras, não uma rotação do carro
// aplicada diretamente a partir de cada tecla pressionada.
export function steeringLimit(speed) {
  const v = Math.abs(speed);
  for (let i=1; i<STEERING_CURVE.length; i++) {
    const [end, endAngle] = STEERING_CURVE[i];
    if (v <= end) {
      const [start, startAngle] = STEERING_CURVE[i-1];
      return (startAngle + (endAngle-startAngle)*(v-start)/(end-start))*DEG;
    }
  }
  return STEERING_CURVE.at(-1)[1]*DEG;
}

export function modelYawFromHeading(heading) {
  return -heading;
}

// Curva de pedal monotônica, com extremos preservados.
export function pedalResponse(value,linearShare){
  const p=clamp(value,0,1);
  return p*(linearShare+(1-linearShare)*p);
}

// Física longitudinal/cinemática baseada nos coeficientes do protótipo antigo.
// Não depende de Three.js, terreno, ruas, câmera ou de um dispositivo de entrada.
export function stepVehicle(state, input, dt, grade = 0, smooth = false) {
  if (!Number.isFinite(dt) || dt <= 0) return state;
  const performance=vehiclePerformance(state.vehicle);
  const maxForward=forwardSpeedLimit(state.vehicle),maxReverse=reverseSpeedLimit(state.vehicle);
  const throttle = clamp(input.throttle || 0, 0, 1);
  const brake = clamp(input.brake || 0, 0, 1);
  const request = clamp(input.steer || 0, -1, 1);
  // Em P a transmissão fica travada: nem o motor nem a gravidade
  // deslocam o carro. O volante ainda pode esterçar normalmente.
  if(state.gear==='P'){
    state.speed=0;
    state.driveAcceleration=0;
  }
  const previousSpeed = state.speed;
  const motorDirection=state.gear==='R'?-1:state.gear==='D'?1:0;
  // O comando analógico continua de 0 a 1. A curva dá mais resolução
  // aos primeiros centímetros de pedal sem limitar a força máxima.
  const demand=brake?0:throttle*Math.abs(motorDirection);
  const pedal=state.pedal??0;
  state.pedal=smooth && demand>pedal
    ? demand-(demand-pedal)*Math.exp(-dt/.28) : demand;
  const motorThrottle=pedalResponse(state.pedal,.60);
  const brakeForce=pedalResponse(brake,.50);
  // Transição contínua entre marcha lenta e aceleração: tocar o pedal
  // nunca retira a força de marcha lenta antes de substituí-la.
  const creepSpeed=(motorDirection<0?3:5)/3.6;
  const creep=motorDirection&&!brake
    ? 1.2*clamp(1-previousSpeed*motorDirection/creepSpeed,0,1):0;
  const motorForce=motorDirection<0?performance.reverseAcceleration:performance.acceleration;
  const traction=creep+(Math.max(creep,motorForce)-creep)*motorThrottle;
  // O freio tem prioridade absoluta e nunca inverte o movimento.
  const targetAcceleration=brake
    ? -Math.sign(previousSpeed)*performance.braking*brakeForce
    : motorDirection*traction;

  const coasting=!motorThrottle&&!brake&&!creep;
  let actuator=state.driveAcceleration||0;
  if(targetAcceleration===0 || (!brake && !motorDirection))actuator=0;
  else {
    if(actuator*targetAcceleration<0)actuator=0;
    const tau=brake?.09:.15;
    actuator+=(targetAcceleration-actuator)*(1-Math.exp(-dt/tau));
  }
  state.driveAcceleration=actuator;
  let acceleration=actuator;

  // Gravidade atua em todas as marchas livres, inclusive a partir do repouso.
  if(state.gear!=='P' && !(brake && previousSpeed===0)){
    acceleration-=9.81*grade/Math.hypot(1,grade);
  }
  state.speed+=acceleration*dt;
  // Resistência contínua também sob aceleração. Em N não existe freio
  // motor; em D/R ele desaparece gradualmente à medida que se acelera.
  const rolling=.10;
  const air=.00053*state.speed**2;
  const engineBraking=motorDirection*state.speed>0&&!brake
    ? .10*(1-motorThrottle)*Math.min(1,Math.abs(state.speed)/3):0;
  const drag=(rolling+air+engineBraking)*dt;
  state.speed=Math.sign(state.speed)*Math.max(0,Math.abs(state.speed)-drag);
  if (brake && (previousSpeed===0 || previousSpeed*state.speed<=0)) {
    state.speed=0;
    state.driveAcceleration=0;
  }
  // Sem marcha motriz, um aclive pode parar o carro; a descida em N
  // permite retomada pelo peso no passo seguinte.
  if (coasting && previousSpeed*state.speed<0)state.speed=0;
  state.speed = state.gear==='P'?0:clamp(state.speed, -maxReverse, maxForward);
  state.longitudinalAcceleration = (state.speed-previousSpeed)/dt;

  const angleLimit = steeringLimit(state.speed);
  // Limit large stick excursions at the physics rate. Releasing or
  // countersteering drops the old request immediately, before damping.
  const assist=clamp(input.padAssist||0,0,1);
  let steer=request;
  const returning=!request && state.padActive;
  if(assist){
    const kph=Math.abs(state.speed)*3.6;
    const previous=Math.max(0,(state.padTravel||0)*Math.sign(request));
    const rate=7-2*Math.min(1,kph/90);
    state.padTravel=Math.sign(request)*Math.min(Math.abs(request),previous+rate*dt);
    const authority=1/(1+(kph/40)**2);
    // Above city speeds, take the direct component out of short taps
    // and small corrections. Restore it at sustained full lock.
    const t=clamp((kph-60)/30,0,1);
    const precision=t*t*(3-2*t)*(1-state.padTravel**2);
    const blend=assist+1.65*assist*(1-assist)*precision;
    steer+=Math.min(1,blend)*(state.padTravel*authority-request);
  }else state.padTravel=0;
  state.padActive=assist>0||Boolean(returning&&Math.abs(state.steerAngle)>.00001);
  const targetAngle = steer * angleLimit;
  const currentAngle = state.steerAngle || 0;
  if(smooth){
    const wheel=state.steeringSpring??={x:currentAngle/angleLimit,v:0};
    // Cancel outward spring momentum when the thumb comes back.
    if((assist||returning)&&(steer-wheel.x)*wheel.v<0)wheel.v=0;
    const frequency=returning?20:steer===0 ? 13 : 16-3*Math.min(1,Math.abs(state.speed)/maxForward);
    state.steerAngle=angleLimit*clamp(spring(wheel,steer,frequency,dt),-1,1);
  }else{
    state.steeringSpring=null;
    const tau = returning ? .052 : steer === 0 ? .075 : .105 + .035 * Math.min(1,Math.abs(state.speed)/maxForward);
    state.steerAngle = clamp(currentAngle + (targetAngle-currentAngle) * (1-Math.exp(-dt/tau)),
      -angleLimit, angleLimit);
  }

  // Cinemática dos dois eixos: o centro do carro segue o arco definido
  // pelo ângulo dianteiro e o entre-eixos. A traseira não pivota no lugar.
  // O mesmo fator alimenta deslocamento e velocidade angular, preservando
  // o raio de curva ao aumentar a distância por segundo.
  const horizontalSpeed = gameKphToWorldKph(state.speed * 3.6) / (3.6 * Math.hypot(1, grade));
  const tangent = Math.tan(state.steerAngle);
  const beta = Math.atan(tangent/2);
  state.yawRate = horizontalSpeed * Math.cos(beta) * tangent / (state.vehicle?.wheelbase??WHEELBASE);
  const halfHeading = state.yaw + state.yawRate * dt / 2;
  const direction = halfHeading + beta;
  const oldX=state.x, oldZ=state.z;
  state.x += Math.sin(direction) * horizontalSpeed * dt;
  state.z -= Math.cos(direction) * horizontalSpeed * dt;
  // Mede o deslocamento das coordenadas no mundo, corrigido pela
  // componente vertical da inclinação. Não usa o número do velocímetro.
  state.distance = (state.distance || 0) +
    Math.hypot(state.x-oldX,state.z-oldZ)*Math.hypot(1,grade);
  // A collision can leave a sideways velocity and angular momentum.
  // Tyre friction dissipates these without changing normal handling.
  const driftX=state.impactVx??0,driftZ=state.impactVz??0,spin=state.impactSpin??0;
  if(driftX||driftZ||spin){
    state.x+=driftX*dt;state.z+=driftZ*dt;
    state.distance+=(Math.hypot(state.x-oldX,state.z-oldZ)-Math.abs(horizontalSpeed*dt))*Math.hypot(1,grade);
    const friction=Math.exp(-dt*2.8),angular=Math.exp(-dt*3.4);
    state.impactVx=Math.abs(driftX*friction)<.04?0:driftX*friction;
    state.impactVz=Math.abs(driftZ*friction)<.04?0:driftZ*friction;
    state.impactSpin=Math.abs(spin*angular)<.015?0:spin*angular;
    state.yaw+=spin*dt;
  }
  state.yaw += state.yawRate * dt;
  state.yaw = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
  return state;
}


