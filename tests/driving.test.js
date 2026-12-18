import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, stepVehicle, modelYawFromHeading, MAX_FORWARD_SPEED, MAX_REVERSE_SPEED, FIXED_STEP } from '../src/driving.js';

const neutral = { throttle: 0, brake: 0, steer: 0 };
function seconds(state, n, control) {
  for (let i = 0; i < Math.round(n / FIXED_STEP); i++) stepVehicle(state, { ...neutral, ...control }, FIXED_STEP);
  return state;
}
test('começa em repouso, sem deslocamento nem giro com volante esterçado', () => {
  const car = seconds(createVehicleState(), 3, { steer: 1 });
  assert.deepEqual(car, createVehicleState());
});
test('acelera com os coeficientes anteriores em metros por segundo', () => {
  const car = seconds(createVehicleState(), 1, { throttle: 1 });
  assert.ok(Math.abs(car.speed - 6.8) < 1e-9);
  assert.equal(car.x, 0);
  assert.ok(car.z < -3.4);
});
test('limita as velocidades de avanço e ré', () => {
  assert.equal(seconds(createVehicleState(), 30, { throttle: 1 }).speed, MAX_FORWARD_SPEED);
  assert.equal(seconds(createVehicleState(), 30, { brake: 1 }).speed, -MAX_REVERSE_SPEED);
});
test('freia até zero antes de passar para ré', () => {
  const car = seconds(createVehicleState(), 1, { throttle: 1 });
  let stopped = false;
  for (let i = 0; i < 150; i++) {
    stepVehicle(car, { ...neutral, brake: 1 }, FIXED_STEP);
    if (car.speed === 0) stopped = true;
    if (car.speed < 0) { assert.ok(stopped); return; }
  }
  assert.fail('não engatou a ré');
});
test('sem pedais perde velocidade até parar (sem cruzar o zero)', () => {
  for (const speed of [13, -6]) {
    const car = { ...createVehicleState(), speed };
    seconds(car, 20, {});
    assert.equal(Math.abs(car.speed), 0);
  }
});
test('vira para a direita em avanço e a esquerda em ré quando esterça à direita', () => {
  const forward = seconds(createVehicleState(), 1, { throttle: 1, steer: 1 });
  const reverse = seconds(createVehicleState(), 1, { brake: 1, steer: 1 });
  assert.ok(forward.yaw > 0 && forward.x > 0);
  assert.ok(reverse.yaw < 0 && reverse.z > 0);
});
test('renderização preserva a orientação do modelo', () => {
  for (const heading of [0, Math.PI / 6, Math.PI / 2, Math.PI, -2.4]) {
    const rotation = modelYawFromHeading(heading);
    assert.ok(Math.abs(-Math.sin(rotation) - Math.sin(heading)) < 1e-12);
    assert.ok(Math.abs(-Math.cos(rotation) + Math.cos(heading)) < 1e-12);
  }
});
test('exploração livre não impõe limite de coordenadas', () => {
  const car = seconds(createVehicleState(), 600, { throttle: 1 });
  assert.ok(car.z < -15000);
  assert.ok(Number.isFinite(car.z));
});
test('freio tem prioridade quando os dois pedais estão pressionados', () => {
  const car = { ...createVehicleState(), speed: 10 };
  stepVehicle(car, { brake: 1, throttle: 1, steer: 0 }, FIXED_STEP);
  assert.ok(car.speed < 10);
});
