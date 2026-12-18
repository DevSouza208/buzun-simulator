// Geometria do veículo visual: eixos e rodas do modelo original, em metros.
import { WHEELBASE, TRACK_WIDTH } from './driving.js?v=0.0.12';
const HALF_WHEELBASE = WHEELBASE / 2;
const HALF_TRACK = TRACK_WIDTH / 2;

// Uma amostra por roda: plano médio, aclive longitudinal e inclinação lateral.
// A renderização usa essas inclinações para alinhar o carro à superfície.
export function sampleVehicleGround(state, heightAt) {
  const fx = Math.sin(state.yaw), fz = -Math.cos(state.yaw);
  const rx = Math.cos(state.yaw), rz = Math.sin(state.yaw);
  function at(forward, right) {
    return heightAt(state.x+fx*forward+rx*right, state.z+fz*forward+rz*right);
  }
  const fl=at(HALF_WHEELBASE,-HALF_TRACK), fr=at(HALF_WHEELBASE,HALF_TRACK);
  const bl=at(-HALF_WHEELBASE,-HALF_TRACK), br=at(-HALF_WHEELBASE,HALF_TRACK);
  return {
    height: (fl+fr+bl+br)/4,
    grade: (fl+fr-bl-br)/(4*HALF_WHEELBASE),
    crossSlope: (fr+br-fl-bl)/(4*HALF_TRACK),
  };
}
