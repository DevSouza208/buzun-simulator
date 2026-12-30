// Geometria do veículo visual: eixos e rodas do modelo original, em metros.
import { WHEELBASE, TRACK_WIDTH } from './driving.js?v=0.0.183';

// Uma amostra por roda: plano médio, aclive longitudinal e inclinação lateral.
// A renderização usa essas inclinações para alinhar o carro à superfície.
export function sampleVehicleGround(state, heightAt) {
  const halfWheelbase=(state.vehicle?.wheelbase??WHEELBASE)/2;
  const halfTrack=(state.vehicle?.trackWidth??TRACK_WIDTH)/2;
  const fx = Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const rx = Math.cos(state.yaw), rz = Math.sin(state.yaw);
  function at(forward, right) {
    return heightAt(state.x+fx*forward+rx*right, state.z+fz*forward+rz*right);
  }
  const fl=at(halfWheelbase,-halfTrack), fr=at(halfWheelbase,halfTrack);
  const bl=at(-halfWheelbase,-halfTrack), br=at(-halfWheelbase,halfTrack);
  return {
    height: (fl+fr+bl+br)/4,
    grade: (fl+fr-bl-br)/(4*halfWheelbase),
    crossSlope: (fr+br-fl-bl)/(4*halfTrack),
  };
}




// All wheel pivots have +X axles and the car faces -Z. For positive travel
// the contact patch must move toward +Z relative to the hub (no slip).
export function wheelRollAngle(angle,distance,radius){
  return (angle-distance/Math.max(.01,radius))%(Math.PI*2);
}
