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

export function bodyMotion(rig, player, dt) {
  const lateral=player.speed*player.yawRate;
  const tilt=.089*Math.tanh(lateral/10);
  const pitch=.056*Math.tanh(player.longitudinalAcceleration/5);
  return {
    roll:spring(rig.roll,tilt,12,dt,!dt),
    pitch:spring(rig.pitch,pitch,14,dt,!dt)
  };
}
