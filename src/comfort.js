import {vehicleHandling} from './vehicle-handling.js?v=0.0.183';
// Solução exata de uma mola com amortecimento crítico para um alvo fixo.
// Conserva a velocidade entre quadros, inclusive em celulares a 30 Hz.
export function spring(axis, target, frequency, dt, reset=false) {
  if (reset || axis.x == null) {
    axis.x=target;
    axis.v=0;
  } else {
    const offset=axis.x-target;
    const k=axis.v+frequency*offset;
    const decay=Math.exp(-frequency*dt);
    axis.x=target+(offset+k*dt)*decay;
    axis.v=(axis.v-frequency*k*dt)*decay;
  }
  return axis.x;
}

export function followHeading(axis, yaw, dt, reset, frequency=9) {
  if(axis.x!=null && !reset){
    const delta=axis.x-yaw;
    axis.x=yaw+Math.atan2(Math.sin(delta),Math.cos(delta));
  }
  return spring(axis,yaw,frequency,dt,reset);
}

export function calmFraming(aspect,speed=0) {
  const portrait=Math.max(0,Math.min(1,(1-aspect)*2));
  const kph=Math.abs(speed)*3.6,flow=Math.min(1,kph/40),high=Math.min(1,Math.max(0,(kph-40)/50));
  return {fov:48+portrait*9+5*flow+2*high,distance:8.6+portrait*3.2,
    height:3.95+portrait*1.25,lookAhead:3.1-portrait*.8};
}

// Escalas relativas à câmera anterior (100%); preservam FOV, órbita e inércia.
export const DEFAULT_CAMERA_FRAMING=Object.freeze({height:65,distance:85});
export const CAMERA_FRAMING_LIMITS=Object.freeze({height:[45,125],distance:[65,130]});
export function normalizeCameraFraming(value){
  const result={...DEFAULT_CAMERA_FRAMING};
  for(const key of Object.keys(result)){
    const raw=value?.[key];
    if(typeof raw!=='number'&&!(typeof raw==='string'&&raw.trim()))continue;
    const n=Number(raw),[min,max]=CAMERA_FRAMING_LIMITS[key];
    if(Number.isFinite(n))result[key]=Math.min(max,Math.max(min,Math.round(n)));
  }
  return result;
}
export function adjustCameraFraming(framing,settings=DEFAULT_CAMERA_FRAMING){
  return {...framing,height:framing.height*settings.height/100,
    distance:framing.distance*settings.distance/100};
}

// Movimento da massa suspensa, somente visual. O limite de curso evita
// afundar a carroceria nos pneus ao combinar uma curva com uma frenagem.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const BODY_TRAVEL_LIMIT=.085;
export function bodyMotion(rig,player,dt,ground={},enabled=true) {
  rig.roll??={};rig.pitch??={};rig.heave??={};
  const handling=vehicleHandling(player.vehicle);
  const speed=player.speed??0;
  const lateral=speed*(player.yawRate??0),longitudinal=player.longitudinalAcceleration??0;
  const grade=ground.grade??0;
  const roadVelocity=speed*grade/Math.hypot(1,grade);
  // Apenas a variação da velocidade vertical excita a suspensão; uma
  // ladeira constante não mantém a carroceria artificialmente rebaixada.
  const roadAcceleration=dt>0&&rig.roadVelocity!=null
    ? clamp((roadVelocity-rig.roadVelocity)/dt,-12,12):0;
  rig.roadVelocity=roadVelocity;
  const rollTarget=enabled ? .115*handling.rollGain*Math.tanh(lateral/5.5) : clamp(lateral*.0045,-.075,.075);
  const pitchTarget=enabled ? .085*handling.pitchGain*Math.tanh(longitudinal/5.5) : clamp(longitudinal*.0028,-.032,.025);
  const heaveTarget=enabled&&roadAcceleration!==0?clamp(-roadAcceleration*.006*handling.heaveGain,-.035,.035):0;
  const roll=spring(rig.roll,rollTarget,enabled?10*handling.suspensionRate:13,dt,!dt);
  const pitch=spring(rig.pitch,pitchTarget,enabled?11*handling.suspensionRate:14,dt,!dt);
  const heave=spring(rig.heave,heaveTarget,enabled?15*handling.suspensionRate:15,dt,!dt);
  const halfTrack=(player.vehicle?.trackWidth??1.6)/2;
  const halfWheelbase=(player.vehicle?.wheelbase??2.25)/2;
  // Aproxima o deslocamento vertical máximo nos quatro cantos.
  const travel=halfTrack*Math.abs(roll)+halfWheelbase*Math.abs(pitch)+Math.abs(heave);
  const factor=travel>BODY_TRAVEL_LIMIT?BODY_TRAVEL_LIMIT/travel:1;
  return {roll:roll*factor,pitch:pitch*factor,heave:heave*factor};
}

// A rotação XYZ com yaw zero é compensada em torno da altura do eixo,
// em vez de fazer toda a carroceria girar ao redor do nível do asfalto.
export function bodyPivotOffset(motion,pivotHeight){
  const c=Math.cos(motion.roll);
  return {
    x:pivotHeight*Math.sin(motion.roll),
    y:motion.heave+pivotHeight*(1-c*Math.cos(motion.pitch)),
    z:-pivotHeight*c*Math.sin(motion.pitch),
  };
}

// Braço de câmera relativo ao carro: nenhuma interpolação da posição
// absoluta no plano, que faria o carro fugir do enquadramento em velocidade.
const angleDelta=(from,to)=>Math.atan2(Math.sin(from-to),Math.cos(from-to));
function boundedSpring(axis,target,frequency,dt,reset,min,max){
  const value=spring(axis,target,frequency,dt,reset);
  const limited=clamp(value,min,max);
  if(limited!==value){axis.x=limited;axis.v=0;}
  return limited;
}
export function chaseMotion(rig,player,framing,dt,calm,reset=false){
  rig.heading??={};rig.surge??={};rig.sway??={};rig.lift??={};
  rig.fov??={};rig.distance??={};rig.height??={};rig.ahead??={};
  const pose=rig.pose??={};
  const reverse=player.gear==='R';
  reset=reset||rig.speed==null||rig.reverse!==reverse;
  if(!reset&&!(dt>0))return pose;
  const speed=player.speed??0;
  const acceleration=reset?0:clamp((speed-rig.speed)/dt*(reverse?-1:1),-12,8);
  const lateral=reset?0:clamp(Math.abs(speed)*(player.yawRate??0),-8,8);
  rig.speed=speed;rig.reverse=reverse;
  // Menos atraso ao manobrar, com trajeto angular curto mesmo após cruzar π.
  const fast=clamp(Math.abs(speed)/20,0,1);
  const heading=followHeading(rig.heading,player.yaw,dt,reset,(calm?13:17)-fast*3);
  const error=angleDelta(heading,player.yaw);
  const limit=calm?.24:.19;
  const limited=clamp(error,-limit,limit);
  if(limited!==error){rig.heading.x=player.yaw+limited;rig.heading.v=0;}
  pose.heading=player.yaw+limited;
  pose.aimCorrection=-limited*.45;
  // Deslocamentos curtos: aceleração alonga o braço; frenagem aproxima,
  // curva gera um pequeno deslocamento lateral. Sem inclinar o horizonte.
  const strength=calm?.65:1;
  const lag=Math.min(calm?.65:.4,Math.abs(speed)*.025);
  pose.surge=boundedSpring(rig.surge,lag+clamp(acceleration*.075*strength,-.48,.48),9,dt,reset,-.48,1.05);
  pose.sway=boundedSpring(rig.sway,-lateral*.045*strength,11,dt,reset,-.36,.36);
  pose.lift=boundedSpring(rig.lift,acceleration*.012*strength,12,dt,reset,-.12,.10);
  // FOV e enquadramento não reagem a cada oscilação do velocímetro.
  pose.fov=spring(rig.fov,framing.fov,7,dt,reset);
  pose.distance=spring(rig.distance,framing.distance,7,dt,reset);
  pose.height=spring(rig.height,framing.height,8,dt,reset);
  pose.lookAhead=spring(rig.ahead,framing.lookAhead,8,dt,reset);
  return pose;
}

// A altitude é filtrada no quadro renderizado (sem consultar terreno
// a cada passo físico). Em uma subida, o limite do terreno é imediato;
// depois a câmera desce com suavidade, em vez de atravessar o chão.
export function chaseVertical(rig,cameraY,aimY,terrainY,dt,reset=false){
  rig.cameraY??={};rig.aimY??={};
  const clearance=terrainY+1.1;
  const height=spring(rig.cameraY,cameraY,12,dt,reset);
  if(height<clearance){rig.cameraY.x=clearance;rig.cameraY.v=0;}
  return {height:Math.max(height,clearance),aim:spring(rig.aimY,aimY,13,dt,reset)};
}

