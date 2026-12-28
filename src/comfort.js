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

export function followHeading(axis, yaw, dt, reset) {
  if(axis.x!=null && !reset){
    const delta=axis.x-yaw;
    axis.x=yaw+Math.atan2(Math.sin(delta),Math.cos(delta));
  }
  return spring(axis,yaw,9,dt,reset);
}

export function calmFraming(aspect) {
  const portrait=Math.max(0,Math.min(1,(1-aspect)*2));
  return {fov:48+portrait*9,distance:8.6+portrait*3.2,
    height:3.95+portrait*1.25,lookAhead:3.1-portrait*.8};
}

// Movimento da massa suspensa, somente visual. O limite de curso evita
// afundar a carroceria nos pneus ao combinar uma curva com uma frenagem.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const BODY_TRAVEL_LIMIT=.085;
export function bodyMotion(rig,player,dt,ground={},enabled=true) {
  rig.roll??={};rig.pitch??={};rig.heave??={};
  const speed=player.speed??0;
  const lateral=speed*(player.yawRate??0),longitudinal=player.longitudinalAcceleration??0;
  const grade=ground.grade??0;
  const roadVelocity=speed*grade/Math.hypot(1,grade);
  // Apenas a variação da velocidade vertical excita a suspensão; uma
  // ladeira constante não mantém a carroceria artificialmente rebaixada.
  const roadAcceleration=dt>0&&rig.roadVelocity!=null
    ? clamp((roadVelocity-rig.roadVelocity)/dt,-12,12):0;
  rig.roadVelocity=roadVelocity;
  const rollTarget=enabled ? .115*Math.tanh(lateral/5.5) : clamp(lateral*.0045,-.075,.075);
  const pitchTarget=enabled ? .085*Math.tanh(longitudinal/5.5) : clamp(longitudinal*.0028,-.032,.025);
  const heaveTarget=enabled&&roadAcceleration!==0?clamp(-roadAcceleration*.006,-.035,.035):0;
  const roll=spring(rig.roll,rollTarget,enabled?10:13,dt,!dt);
  const pitch=spring(rig.pitch,pitchTarget,enabled?11:14,dt,!dt);
  const heave=spring(rig.heave,heaveTarget,15,dt,!dt);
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
