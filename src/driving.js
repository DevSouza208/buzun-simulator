// Unidades do mundo: metros, segundos, m/s e radianos.
// Cabeçalho 0 aponta para -Z; +PI/2 aponta para +X.
export const MAX_FORWARD_SPEED = 26;
export const MAX_REVERSE_SPEED = 10;
export const FIXED_STEP = 1 / 120;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function createVehicleState() {
  return { x: 0, z: 0, yaw: 0, speed: 0 };
}

export function modelYawFromHeading(heading) {
  return -heading;
}

// Física longitudinal/cinemática baseada nos coeficientes do protótipo antigo.
// Não depende de Three.js, terreno, ruas, câmera ou de um dispositivo de entrada.
export function stepVehicle(state, input, dt, grade = 0) {
  if (!Number.isFinite(dt) || dt <= 0) return state;
  const throttle = clamp(input.throttle || 0, 0, 1);
  const brake = clamp(input.brake || 0, 0, 1);
  const steer = clamp(input.steer || 0, -1, 1);
  const previousSpeed = state.speed;
  let acceleration = 0;

  // O freio tem prioridade sobre o acelerador; após parar, engata ré.
  if (brake) acceleration = -(state.speed > 0.2 ? 12 : 4.8) * brake;
  else if (throttle) acceleration = (state.speed < -0.2 ? 12 : 6.8) * throttle;

  // Subida positiva resiste ao movimento. Parado e sem comando conserva
  // a retenção automática do protótipo original.
  if (Math.abs(state.speed) > .45 || throttle || brake) {
    acceleration -= 9.81 * grade / Math.hypot(1, grade);
  }
  state.speed += acceleration * dt;
  if (!throttle && !brake) {
    const drag = (1.5 + 0.008 * state.speed ** 2) * dt;
    state.speed = Math.sign(state.speed) * Math.max(0, Math.abs(state.speed) - drag);
  }
  if (previousSpeed > 0 && state.speed < 0 && brake) state.speed = 0;
  if (previousSpeed < 0 && state.speed > 0 && throttle && !brake) state.speed = 0;
  if (!throttle && !brake && previousSpeed * state.speed < 0) state.speed = 0;
  state.speed = clamp(state.speed, -MAX_REVERSE_SPEED, MAX_FORWARD_SPEED);

  const steerFactor = Math.min(1, Math.abs(state.speed) / 6.7);
  state.yaw += steer * Math.sign(state.speed) * steerFactor * 1.25 * dt /
    (1 + Math.abs(state.speed) * 0.035);
  state.yaw = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
  const horizontalTravel = state.speed * dt / Math.hypot(1, grade);
  state.x += Math.sin(state.yaw) * horizontalTravel;
  state.z -= Math.cos(state.yaw) * horizontalTravel;
  return state;
}
