import { vehicleHandling } from './vehicle-handling.js?v=0.0.186';
import { spring } from './comfort.js?v=0.0.186';
// Coordenadas: metros do mapa. Velocidade interna: m/s equivalentes
// do velocímetro. A escala de deslocamento é compartilhada com o tráfego.
// Cabeçalho 0 aponta para -Z; +PI/2 aponta para +X.
export const MAX_FORWARD_SPEED = 26;
export const MAX_REVERSE_SPEED = 10;
export const FIXED_STEP = 1 / 120;
export const GEARS = Object.freeze(['D','N','R','P']);
export const SHIFT_STOP_SPEED = .15; // m/s; tolerância de quase parado.
// Ajuste de sensação de velocidade sem alterar dimensões de ruas/carros.
export const TRAVEL_SCALE = 1.4;
export function gameKphToWorldKph(gameKph) {
  return gameKph*TRAVEL_SCALE;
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
// O painel apresenta a velocidade equivalente, medida pelo deslocamento.
export function worldKphToGameKph(worldKph) {
  return worldKph/TRAVEL_SCALE;
}
export const WHEELBASE = 2 * 1.44 * .78;
export const TRACK_WIDTH = 2 * 1.02 * .78;
// Batente de estacionamento e redução contínua da curvatura com v².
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
export function steeringLimit(speed,vehicle) {
  const profile=vehicleHandling(vehicle);
  const ratio=Math.abs(speed)/profile.steeringSpeed;
  return Math.atan(profile.parkingTangent/(1+ratio*ratio));
}

// Tecla curta = correção de faixa; tecla mantida = esterço completo.
export function digitalSteeringRequest(seconds,speed){
  const kph=Math.abs(speed)*3.6,city=clamp(kph/40,0,1);
  const duration=.24+.38*city;
  const initial=.23-.12*city;
  const t=clamp(seconds/duration,0,1);
  return initial+(1-initial)*t*t*(3-2*t);
}

// Manobras lentas preservam a relação direta do volante. Em velocidade,
// uma curva cúbica dá mais precisão perto do centro, mantendo os batentes.
export function steeringResponse(request,speed,vehicle) {
  const value=clamp(request,-1,1);
  const t=clamp(Math.abs(speed)*3.6/80,0,1);
  const precision=vehicleHandling(vehicle).precision*t*t*(3-2*t);
  return value*(1-precision+precision*value*value);
}

// O chassi permanece cinemático, sem um sistema de derrapagem. Esta
// aproximação limita a aceleração lateral e dá inércia à resposta em
// movimento, preservando o raio geométrico de manobras a passo de homem.
export const MAX_LATERAL_ACCELERATION=6.8;
function stabilityBlend(speed){
  const t=clamp((Math.abs(speed)-2)/12,0,1);
  return t*t*(3-2*t);
}
export function stableYawRate(previous,target,speed,dt,vehicle){
  const velocity=Math.abs(speed);
  if(velocity<1e-6)return 0;
  const profile=vehicleHandling(vehicle);
  const maximum=profile.lateralGrip*TRAVEL_SCALE*TRAVEL_SCALE/velocity;
  const desired=clamp(target,-maximum,maximum);
  const current=clamp(previous,-maximum,maximum);
  const blend=stabilityBlend(speed/TRAVEL_SCALE);
  if(!blend)return desired;
  // Alívio e inversão do esterço respondem mais rápido que o início de
  // uma curva. Não gira sozinho para voltar à direção antiga ou à faixa.
  const reversing=current*desired<0;
  const easing=Math.abs(desired)<Math.abs(current);
  const tau=(reversing?.045:easing?.060:.135)*blend*profile.yawTime;
  return desired+(current-desired)*Math.exp(-dt/tau);
}

// Ângulo equivalente do modelo de bicicleta -> ângulo de cada roda.
// A interna faz um arco menor; física e volante continuam em ângulo central.
export function ackermannAngle(centerAngle,side,vehicle){
  const wheelbase=vehicle?.wheelbase??WHEELBASE,track=vehicle?.trackWidth??TRACK_WIDTH;
  const tangent=Math.tan(centerAngle);
  return Math.atan2(wheelbase*tangent,Math.max(wheelbase*.2,wheelbase-side*track/2*tangent));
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
  const handling=vehicleHandling(state.vehicle);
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
    ? demand-(demand-pedal)*Math.exp(-dt/handling.pedalRise) : demand;
  const motorThrottle=pedalResponse(state.pedal,handling.throttleLinear);
  const brakeForce=pedalResponse(brake,handling.brakeLinear);
  // Transição contínua entre marcha lenta e aceleração: tocar o pedal
  // nunca retira a força de marcha lenta antes de substituí-la.
  const creepSpeed=(motorDirection<0?3:5)/3.6;
  const creep=motorDirection&&!brake
    ? handling.creepForce*clamp(1-previousSpeed*motorDirection/creepSpeed,0,1):0;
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
    const tau=brake?handling.brakeRise:handling.driveRise;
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
  const rolling=handling.rolling;
  const air=handling.aero*state.speed**2;
  const engineBraking=motorDirection*state.speed>0&&!brake
    ? handling.engineBrake*(1-motorThrottle)*Math.min(1,Math.abs(state.speed)/3):0;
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

  const angleLimit = steeringLimit(state.speed,state.vehicle);
  const kph=Math.abs(state.speed)*3.6;
  const speedBlend=clamp(kph/100,0,1);
  // A assistência do gamepad suaviza o início da solicitação, mas não
  // multiplica de novo o limite de esterço já calibrado pela velocidade.
  const assist=clamp(input.padAssist||0,0,1);
  let steer=request;
  const returning=!request&&state.padActive;
  if(assist){
    const previous=Math.max(0,(state.padTravel||0)*Math.sign(request));
    const rate=(7-2*speedBlend)*handling.steerRate;
    state.padTravel=Math.sign(request)*Math.min(Math.abs(request),previous+rate*dt);
    steer=request+(state.padTravel-request)*assist;
  }else state.padTravel=0;
  state.padActive=assist>0||Boolean(returning&&Math.abs(state.steerAngle)>.00001);
  const targetAngle = steeringResponse(steer,state.speed,state.vehicle)*angleLimit;
  const currentAngle = clamp(state.steerAngle||0,-angleLimit,angleLimit);
  const countersteering=request*currentAngle<0;
  if(smooth){
    // Amortece o ângulo real da roda. Ao frear, o aumento do limite
    // não faz a roda saltar para um novo ângulo instantaneamente.
    const wheel=state.steeringSpring??={x:currentAngle,v:0};
    if(wheel.x!==currentAngle){wheel.x=currentAngle;wheel.v=0;}
    if(targetAngle===wheel.x||(targetAngle-wheel.x)*wheel.v<0)wheel.v=0;
    const before=wheel.x;
    const frequency=(steer===0?12+7*speedBlend+(returning?2:0):countersteering?24:17-4*speedBlend)*handling.steerRate;
    const next=spring(wheel,targetAngle,frequency,dt);
    // Sem passar do alvo nem oscilar em torno do centro.
    if((targetAngle-before)*(targetAngle-next)<0||Math.abs(next)>angleLimit){
      wheel.x=clamp(targetAngle,-angleLimit,angleLimit);wheel.v=0;
    }
    state.steerAngle=wheel.x;
  }else{
    state.steeringSpring=null;
    const tau=(steer===0?(.09-.045*speedBlend):countersteering?.055:(.095+.045*speedBlend))/handling.steerRate;
    state.steerAngle=clamp(currentAngle+(targetAngle-currentAngle)*(1-Math.exp(-dt/tau)),
      -angleLimit,angleLimit);
  }

  // A geometria das rodas fornece a curvatura desejada. A rotação real
  // segue esse alvo com inércia apenas em movimento e um limite lateral.
  const horizontalSpeed=state.speed*TRAVEL_SCALE/Math.hypot(1,grade);
  const wheelbase=state.vehicle?.wheelbase??WHEELBASE;
  const tangent=Math.tan(state.steerAngle);
  const geometricBeta=Math.atan(tangent/2);
  const desiredYaw=horizontalSpeed*Math.cos(geometricBeta)*tangent/wheelbase;
  const previousYaw=previousSpeed*state.speed<=0?0:state.yawRate||0;
  state.yawRate=stableYawRate(previousYaw,desiredYaw,horizontalSpeed,dt,state.vehicle);
  // A direção de deslocamento acompanha a curvatura REAL, não o ângulo
  // comandado antes do amortecimento. Em baixa velocidade dá o mesmo arco.
  const beta=horizontalSpeed?Math.asin(clamp(state.yawRate*wheelbase/(2*horizontalSpeed),-1,1)):0;
  const halfHeading=state.yaw+state.yawRate*dt/2;
  const direction=halfHeading+beta;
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
    // A batida continua transmitindo impulso. Com o carro em movimento
    // os pneus dissipam mais depressa o deslizamento transversal. O
    // contraesterço ajuda a amortecer o giro, sem apagar o impacto.
    const support=stabilityBlend(horizontalSpeed/TRAVEL_SCALE);
    const fx=Math.sin(state.yaw),fz=-Math.cos(state.yaw),rx=Math.cos(state.yaw),rz=Math.sin(state.yaw);
    const longitudinal=(driftX*fx+driftZ*fz)*Math.exp(-dt*2.8);
    const grip=Math.sqrt(handling.lateralGrip/MAX_LATERAL_ACCELERATION);
    const lateral=(driftX*rx+driftZ*rz)*Math.exp(-dt*(2.8+1.2*support)*grip);
    const nextX=longitudinal*fx+lateral*rx,nextZ=longitudinal*fz+lateral*rz;
    const counter=spin*state.yawRate<0?Math.abs(request)*support:0;
    const angular=Math.exp(-dt*(3.4+1.8*counter)*grip);
    state.impactVx=Math.abs(nextX)<.04?0:nextX;
    state.impactVz=Math.abs(nextZ)<.04?0:nextZ;
    state.impactSpin=Math.abs(spin*angular)<.015?0:spin*angular;
    state.yaw+=spin*dt;
  }
  state.yaw += state.yawRate * dt;
  state.yaw = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
  return state;
}



