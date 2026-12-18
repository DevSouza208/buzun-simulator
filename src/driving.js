// Unidades do mundo: metros, segundos e radianos. A velocidade interna
// é em m/s indicados no jogo; o deslocamento recebe um ganho apenas em baixa velocidade.
// Cabeçalho 0 aponta para -Z; +PI/2 aponta para +X.
export const MAX_FORWARD_SPEED = 26;
export const MAX_REVERSE_SPEED = 10;
export const FIXED_STEP = 1 / 120;
// Calibração arcade: 1,5× até 20 km/h; transição monotônica até
// 40 km/h, onde a velocidade física volta a coincidir com a indicada.
export const TRAVEL_SCALE = 1.5;
const BOOST_END_KPH = 20;
const NORMAL_KPH = 40;
const BOOSTED_KPH = BOOST_END_KPH * TRAVEL_SCALE;
const TRANSITION_SLOPE = (NORMAL_KPH - BOOSTED_KPH) / (NORMAL_KPH - BOOST_END_KPH);

export function gameKphToWorldKph(gameKph) {
  const v = Math.abs(gameKph);
  if (v >= NORMAL_KPH) return gameKph;
  const worldKph = v <= BOOST_END_KPH ? v * TRAVEL_SCALE :
    BOOSTED_KPH + (v - BOOST_END_KPH) * TRANSITION_SLOPE;
  return Math.sign(gameKph) * worldKph;
}
export const FORWARD_ACCELERATION = 2.8;
export const REVERSE_ACCELERATION = 2.2;
// Conversão inversa da mesma curva para o velocímetro medido.
export function worldKphToGameKph(worldKph) {
  const v = Math.abs(worldKph);
  if (v >= NORMAL_KPH) return worldKph;
  const gameKph = v <= BOOSTED_KPH ? v / TRAVEL_SCALE :
    BOOST_END_KPH + (v - BOOSTED_KPH) / TRANSITION_SLOPE;
  return Math.sign(worldKph) * gameKph;
}
export const WHEELBASE = 2 * 1.44 * .78;
export const TRACK_WIDTH = 2 * 1.02 * .78;
// Ajuste arcade: capacidade de completar as curvas do circuito inclusive
// com velocidade, sem usar o mesmo ângulo de estacionamento na reta rápida.
const STEERING_CURVE = [[0,33],[4,31],[8,24],[14,17],[20,13],[26,11]];
const DEG = Math.PI / 180;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function createVehicleState(initial = {}) {
  return { x: 0, z: 0, yaw: 0, speed: 0, ...initial, steerAngle: 0, yawRate: 0, distance: 0, driveAcceleration: 0, longitudinalAcceleration: 0 };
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

// Física longitudinal/cinemática baseada nos coeficientes do protótipo antigo.
// Não depende de Three.js, terreno, ruas, câmera ou de um dispositivo de entrada.
export function stepVehicle(state, input, dt, grade = 0) {
  if (!Number.isFinite(dt) || dt <= 0) return state;
  const throttle = clamp(input.throttle || 0, 0, 1);
  const brake = clamp(input.brake || 0, 0, 1);
  const steer = clamp(input.steer || 0, -1, 1);
  const previousSpeed = state.speed;
  let targetAcceleration = 0;

  // O freio tem prioridade sobre o acelerador; após parar, engata ré.
  if (brake) targetAcceleration = -(state.speed > 0.2 ? 12 : REVERSE_ACCELERATION) * brake;
  else if (throttle) targetAcceleration = (state.speed < -0.2 ? 12 : FORWARD_ACCELERATION) * throttle;

  // A força motriz cresce progressivamente, simulando a massa do carro.
  // O freio responde mais rápido que o motor e nunca herda a aceleração
  // de um comando contrário. Ao soltar ambos os pedais, o carro embala.
  const coasting = !throttle && !brake;
  let actuator = state.driveAcceleration || 0;
  if (coasting) actuator = 0;
  else {
    if (actuator * targetAcceleration < 0) actuator = 0;
    const brakingMotion = previousSpeed * targetAcceleration < 0;
    const tau = brakingMotion ? .09 : .15;
    actuator += (targetAcceleration-actuator) * (1-Math.exp(-dt/tau));
  }
  state.driveAcceleration = actuator;
  let acceleration = actuator;

  // Subida positiva resiste ao movimento. Parado e sem comando conserva
  // a retenção automática do protótipo original.
  if (Math.abs(state.speed) > .45 || throttle || brake) {
    acceleration -= 9.81 * grade / Math.hypot(1, grade);
  }
  state.speed += acceleration * dt;
  if (coasting) {
    // Resistência de rolamento e arrasto: perder velocidade gradualmente,
    // sem aplicar o equivalente a um freio forte ao soltar o acelerador.
    const drag = (.55 + .0035 * state.speed ** 2) * dt;
    state.speed = Math.sign(state.speed) * Math.max(0, Math.abs(state.speed) - drag);
  }
  if ((previousSpeed > 0 && state.speed < 0 && brake) ||
      (previousSpeed < 0 && state.speed > 0 && throttle && !brake)) {
    state.speed = 0;
    state.driveAcceleration = 0;
  }
  if (!throttle && !brake && previousSpeed * state.speed < 0) state.speed = 0;
  state.speed = clamp(state.speed, -MAX_REVERSE_SPEED, MAX_FORWARD_SPEED);
  state.longitudinalAcceleration = (state.speed-previousSpeed)/dt;

  const angleLimit = steeringLimit(state.speed);
  const targetAngle = steer * angleLimit;
  const currentAngle = state.steerAngle || 0;
  // Resposta rápida ao segurar, porém progressiva. Ao soltar a seta ou
  // inverter a direção, o volante retorna sem a antiga virada instantânea.
  const tau = steer === 0 ? .075 : .105 + .035 * Math.abs(state.speed)/MAX_FORWARD_SPEED;
  state.steerAngle = clamp(currentAngle + (targetAngle-currentAngle) * (1-Math.exp(-dt/tau)),
    -angleLimit, angleLimit);

  // Cinemática dos dois eixos: o centro do carro segue o arco definido
  // pelo ângulo dianteiro e o entre-eixos. A traseira não pivota no lugar.
  // O mesmo fator alimenta deslocamento e velocidade angular, preservando
  // o raio de curva ao aumentar a distância por segundo.
  const horizontalSpeed = gameKphToWorldKph(state.speed * 3.6) / (3.6 * Math.hypot(1, grade));
  const tangent = Math.tan(state.steerAngle);
  const beta = Math.atan(tangent/2);
  state.yawRate = horizontalSpeed * Math.cos(beta) * tangent / WHEELBASE;
  const halfHeading = state.yaw + state.yawRate * dt / 2;
  const direction = halfHeading + beta;
  const oldX=state.x, oldZ=state.z;
  state.x += Math.sin(direction) * horizontalSpeed * dt;
  state.z -= Math.cos(direction) * horizontalSpeed * dt;
  // Mede o deslocamento das coordenadas no mundo, corrigido pela
  // componente vertical da inclinação. Não usa o número do velocímetro.
  state.distance = (state.distance || 0) +
    Math.hypot(state.x-oldX,state.z-oldZ)*Math.hypot(1,grade);
  state.yaw += state.yawRate * dt;
  state.yaw = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw));
  return state;
}
