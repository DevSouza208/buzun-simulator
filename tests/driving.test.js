import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, stepVehicle, modelYawFromHeading, MAX_FORWARD_SPEED, MAX_REVERSE_SPEED, FIXED_STEP, steeringLimit, WHEELBASE, TRAVEL_SCALE, FORWARD_ACCELERATION, gameKphToWorldKph, selectGear } from '../src/driving.js';

const neutral = { throttle: 0, brake: 0, steer: 0 };
function seconds(state, n, control) {
  for (let i = 0; i < Math.round(n / FIXED_STEP); i++) stepVehicle(state, { ...neutral, ...control }, FIXED_STEP);
  return state;
}
test('começa em repouso, sem deslocamento nem giro com volante esterçado', () => {
  const car = seconds(createVehicleState(), 3, { steer: 1 });
  assert.equal(car.x, 0);
  assert.equal(car.z, 0);
  assert.equal(car.yaw, 0);
  assert.equal(car.speed, 0);
  assert.equal(Math.abs(car.yawRate), 0);
  assert.ok(car.steerAngle > .5, 'rodas esterçam sem girar ou deslocar o carro parado');
});
test('força motriz cresce progressivamente até o novo limite mais suave', () => {
  const car=createVehicleState();
  stepVehicle(car,{throttle:1},FIXED_STEP);
  assert.ok(car.driveAcceleration>0 && car.driveAcceleration<1);
  seconds(car,1-FIXED_STEP,{throttle:1});
  assert.ok(car.speed>2.2 && car.speed<FORWARD_ACCELERATION);
  assert.ok(car.driveAcceleration>2.7 && car.driveAcceleration<=FORWARD_ACCELERATION);
  assert.equal(car.x,0);
  assert.ok(car.z<-1.5);
});
test('limita as velocidades de avanço e ré', () => {
  assert.equal(seconds(createVehicleState(), 30, { throttle: 1 }).speed, MAX_FORWARD_SPEED);
  assert.equal(seconds(createVehicleState({gear:'R'}), 30, { throttle: 1 }).speed, -MAX_REVERSE_SPEED);
});
test('freio para em D e nunca engata ré sozinho', () => {
  const car=seconds(createVehicleState(),2,{throttle:1});
  seconds(car,5,{brake:1});
  assert.equal(car.speed,0);
  assert.equal(car.gear,'D');
  const z=car.z;
  seconds(car,5,{brake:1});
  assert.equal(car.speed,0);assert.equal(car.z,z);
  assert.equal(selectGear(car,'R'),true);
  seconds(car,1,{throttle:1});
  assert.ok(car.speed<0&&car.z>z);
});
test('R acelera de ré e freio sempre resiste ao sentido de movimento',()=>{
  const car=seconds(createVehicleState({gear:'R'}),2,{throttle:1});
  assert.ok(car.speed<-3);
  const before=car.speed;
  stepVehicle(car,{throttle:1,brake:1},FIXED_STEP);
  assert.ok(car.speed>before);
  seconds(car,5,{brake:1,throttle:1});
  assert.equal(car.speed,0);assert.equal(car.gear,'R');
});
test('intertravamento não permite engatar sentido oposto em movimento',()=>{
  const car=createVehicleState({speed:10});
  assert.equal(selectGear(car,'R'),false);assert.equal(car.gear,'D');
  assert.equal(car.speed,10);
  assert.equal(selectGear(car,'N'),true);assert.equal(car.speed,10);
  assert.equal(selectGear(car,'R'),false);
  assert.equal(selectGear(car,'D'),true);
  assert.equal(selectGear(car,'invalid'),false);
  seconds(car,3,{brake:1});assert.equal(car.speed,0);
  assert.equal(selectGear(car,'R'),true);
  seconds(car,2,{throttle:1});
  assert.equal(selectGear(car,'D'),false);
  assert.equal(selectGear(car,'N'),true);
  assert.equal(selectGear(car,'D'),false);
  seconds(car,3,{brake:1});
  assert.equal(selectGear(car,'D'),true);
});
test('neutro desacopla motor, conserva inércia e permite frear',()=>{
  const stopped=createVehicleState({gear:'N'});
  seconds(stopped,5,{throttle:1});
  assert.equal(stopped.speed,0);assert.equal(stopped.distance,0);
  const moving=seconds(createVehicleState(),2,{throttle:1});
  const speed=moving.speed;selectGear(moving,'N');
  seconds(moving,.2,{throttle:1});assert.ok(moving.speed>0&&moving.speed<speed);
  seconds(moving,3,{brake:1});assert.equal(moving.speed,0);
  assert.equal(moving.gear,'N');
});
test('neutro rola pela gravidade na ladeira, freio imobiliza em todas as marchas',()=>{
  const coast=createVehicleState({gear:'N'});
  for(let i=0;i<240;i++)stepVehicle(coast,{},FIXED_STEP,.15);
  assert.ok(coast.speed<0);
  for(const gear of ['D','N','R']){
    const car=createVehicleState({gear});
    for(let i=0;i<240;i++)stepVehicle(car,{brake:1},FIXED_STEP,.15);
    assert.equal(car.speed,0);
    assert.equal(car.distance,0);
  }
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
  const reverse = seconds(createVehicleState({gear:'R'}), 1, { throttle: 1, steer: 1 });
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


test('seta segurada esterça progressivamente, e ao soltar retorna rapidamente', () => {
  const state = createVehicleState({ speed: 8 });
  stepVehicle(state,{ throttle:1,steer:1 },FIXED_STEP);
  const first = state.steerAngle;
  assert.ok(first > 0 && first < steeringLimit(8)*.15);
  seconds(state,.3,{ steer:1 });
  assert.ok(state.steerAngle > first*5);
  const before = state.steerAngle;
  stepVehicle(state,{ steer:0 },FIXED_STEP);
  assert.ok(state.steerAngle > 0 && state.steerAngle < before);
  seconds(state,.4,{});
  assert.ok(state.steerAngle < .005);
});
test('máximo esterçamento diminui com a velocidade, mas continua capaz de fazer o circuito', () => {
  assert.ok(steeringLimit(0)>steeringLimit(10));
  assert.ok(steeringLimit(10)>steeringLimit(26));
  for (const speed of [6,12,18,26]) {
    const angle=steeringLimit(speed);
    const beta=Math.atan(Math.tan(angle)/2);
    const radius=WHEELBASE/(Math.cos(beta)*Math.tan(angle));
    assert.ok(radius < 12.2, 'raio de giro de '+radius+' m a '+speed+' m/s');
  }
});
test('a plena velocidade, manter direção por um quarto de volta faz uma curva fechada', () => {
  const car=createVehicleState({speed:26});
  // Estabilize o ângulo para medir o arco, independente do instante inicial.
  seconds(car,1,{throttle:1,steer:1});
  const start={...car};
  let headingChange=0;
  for(let i=0;i<120 && headingChange<Math.PI/2;i++){
    const previous=car.yaw;
    stepVehicle(car,{throttle:1,steer:1},FIXED_STEP);
    headingChange+=Math.atan2(Math.sin(car.yaw-previous),Math.cos(car.yaw-previous));
  }
  assert.ok(headingChange>=Math.PI/2);
  const chord=Math.hypot(car.x-start.x,car.z-start.z);
  assert.ok(chord < 17.5, 'diagonal da curva de aproximadamente 12 m de raio');
});
test('inverter o volante cruza suavemente pelo centro em vez de inverter o carro instantaneamente', () => {
  const car=createVehicleState({speed:5});
  seconds(car,.3,{steer:1});
  const before=car.steerAngle;
  assert.ok(before>0);
  stepVehicle(car,{steer:-1},FIXED_STEP);
  assert.ok(car.steerAngle > 0 && car.steerAngle < before);
  seconds(car,.35,{steer:-1});
  assert.ok(car.steerAngle<0);
});


test('ao soltar o acelerador a velocidade permanece e decai lentamente', () => {
  const initial=25/3.6;
  const car=createVehicleState({speed:initial});
  seconds(car,1,{});
  assert.ok(car.speed>6.2 && car.speed<initial);
  assert.ok(car.distance>gameKphToWorldKph(car.speed*3.6)/3.6 && car.distance<gameKphToWorldKph(initial*3.6)/3.6);
  seconds(car,3,{});
  assert.ok(car.speed>4, 'continua embalado depois de quatro segundos');
});
test('freio responde imediatamente e mais rápido que a aceleração, mesmo após acelerar', () => {
  const car=seconds(createVehicleState(),3,{throttle:1});
  assert.ok(car.driveAcceleration>2.7);
  const before=car.speed;
  stepVehicle(car,{brake:1,throttle:1},FIXED_STEP);
  assert.ok(car.speed<before);
  assert.ok(car.driveAcceleration<0);
  seconds(car,.2,{brake:1});
  assert.ok(car.driveAcceleration < -9);
});
test('ré ao soltar pedal também conserva inércia sem cruzar o repouso', () => {
  const car=createVehicleState({speed:-5,gear:'R'});
  seconds(car,1,{});
  assert.ok(car.speed < -4.2);
  assert.ok(car.z>4.4*TRAVEL_SCALE);
  seconds(car,20,{});
  assert.equal(Math.abs(car.speed),0);
});


test('ganho de velocidade agora é gradual: 20 km/h em cerca de dois segundos e 50 em cerca de cinco', () => {
  const car=createVehicleState();
  let time20=null,time50=null;
  for(let i=1;i<=1200;i++){
    stepVehicle(car,{throttle:1},FIXED_STEP);
    if(time20==null && car.speed*3.6>=20)time20=i*FIXED_STEP;
    if(time50==null && car.speed*3.6>=50){time50=i*FIXED_STEP;break;}
  }
  assert.ok(time20>1.9&&time20<2.5,'0–20: '+time20+' s');
  assert.ok(time50>4.8&&time50<5.6,'0–50: '+time50+' s');
});

test('P mantém o veículo imóvel no plano, aclive e declive, inclusive acelerando',()=>{
  for(const grade of [-.22,0,.22]){
    const car=createVehicleState({x:10,z:-5,gear:'P',speed:5});
    for(let i=0;i<1200;i++)stepVehicle(car,{throttle:1,steer:1},FIXED_STEP,grade);
    assert.equal(car.gear,'P');assert.equal(car.speed,0);
    assert.equal(car.distance,0);assert.equal(car.x,10);assert.equal(car.z,-5);
    assert.equal(Math.abs(car.yawRate),0);assert.equal(car.driveAcceleration,0);
    assert.ok(car.steerAngle>0);
  }
});
test('P recusa engate em movimento e libera a marcha depois de parar',()=>{
  for(const [gear,speed] of [['D',7],['R',-5],['N',6]]){
    const car=createVehicleState({gear,speed});
    assert.equal(selectGear(car,'P'),false);assert.equal(car.gear,gear);assert.equal(car.speed,speed);
    seconds(car,3,{brake:1});
    assert.equal(car.speed,0);assert.equal(selectGear(car,'P'),true);
    const before=car.distance;
    seconds(car,3,{throttle:1});
    assert.equal(car.distance,before);
    assert.equal(selectGear(car,'D'),true);
    seconds(car,1,{throttle:1});assert.ok(car.speed>0);
  }
});
test('P engata com velocidade residual sem deslocamento posterior',()=>{
  const car=createVehicleState({speed:.12});
  assert.equal(selectGear(car,'P'),true);
  assert.equal(car.speed,0);
  for(let i=0;i<100;i++)stepVehicle(car,{},FIXED_STEP,-.18);
  assert.equal(car.speed,0);assert.equal(car.distance,0);
});

test('pedal parcial equilibra resistência no plano e responde à inclinação',()=>{
  function run(throttle,grade=0){
    const car=createVehicleState({speed:40/3.6});
    for(let i=0;i<1200;i++)stepVehicle(car,{throttle},FIXED_STEP,grade);
    return car.speed*3.6;
  }
  assert(Math.abs(run(.26)-40)<1);
  assert(run(.1)<35);
  assert(run(.5)>50);
  assert(run(.26,.04)<35);
  assert(run(.26,-.04)>45);
});
