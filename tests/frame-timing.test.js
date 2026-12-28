import test from 'node:test';
import assert from 'node:assert/strict';
import { createFixedClock, createFrameMeter, createTravelMeter, chaseFraming } from '../src/frame-timing.js';
import { createVehicleState, stepVehicle, FIXED_STEP, gameKphToWorldKph, worldKphToGameKph } from '../src/driving.js';
const approx = (a,b,eps=1e-8) => assert.ok(Math.abs(a-b)<eps,a+' != '+b);

test('cinco FPS e sessenta FPS percorrem a mesma distância em cinco segundos reais',()=>{
  const results=[];
  for(const fps of [5,10,30,60,144]){
    const clock=createFixedClock(FIXED_STEP);
    const car=createVehicleState({gear:'D'});
    for(let i=0;i<fps*5;i++)clock.advance(1/fps,dt=>stepVehicle(car,{throttle:1},dt));
    results.push(car);
  }
  assert.ok(results[0].distance>10);
  for(const car of results){
    approx(car.z,results[0].z);
    approx(car.speed,results[0].speed);
    approx(car.distance,Math.abs(car.z));
  }
});
test('aferição física: 25 km/h reais representam 6,944 m por segundo até a 5 FPS',()=>{
  const meter=createTravelMeter(.99),clock=createFixedClock(FIXED_STEP);
  let x=0,kph=null;
  for(let i=0;i<5;i++){
    const before=x;
    clock.advance(.2,dt=>x+=25/3.6*dt);
    kph=meter.sample(.2,x-before);
  }
  approx(x,25/3.6);
  approx(kph,25);
});
test('velocímetro medido acusa metade da velocidade quando metade do tempo se perde',()=>{
  const meter=createTravelMeter(.19);
  // Simulação antiga a 5 FPS processava apenas 0,1 s em cada 0,2 s real.
  const kph=meter.sample(.2,25/3.6*.1);
  approx(kph,12.5);
});
test('intervalos irregulares mantêm passos e sobra; pausa limpa apenas a sobra',()=>{
  const clock=createFixedClock(.01);
  let ticks=0;
  for(const t of [.14,.003,.027,.299,.531])clock.advance(t,()=>ticks++);
  assert.equal(ticks,100);
  clock.advance(.009,()=>ticks++);
  clock.reset();
  clock.advance(.002,()=>ticks++);
  assert.equal(ticks,100);
});
test('travamento excepcional tem limite, sem enfileirar atraso infinito',()=>{
  const clock=createFixedClock(.01,1);
  let steps=0;
  clock.advance(15,()=>steps++);
  assert.equal(steps,100);
  clock.advance(.01,()=>steps++);
  assert.equal(steps,101);
});
test('FPS é medido separadamente dos passos de física',()=>{
  const meter=createFrameMeter(.99);
  let fps;
  for(let i=0;i<5;i++) fps=meter.sample(.2);
  approx(fps,5);
});
test('câmera em tela retrato fica mais afastada e inclinada para o solo',()=>{
  const portrait=chaseFraming(.55,0);
  const landscape=chaseFraming(16/9,0);
  assert.ok(portrait.distance>landscape.distance);
  assert.ok(portrait.height>landscape.height);
  assert.ok(portrait.lookAhead<landscape.lookAhead);
  assert.ok(portrait.fov>landscape.fov);
  assert.ok(chaseFraming(.55,25).fov>portrait.fov);
});


test('velocidade constante em escala 1:1: odômetro e velocímetro em avanço e ré',()=>{
  // Limite artificial apenas na fixture: mantém a velocidade exatamente
  // constante sob aceleração, sem desativar a resistência do carro.
  for(const fps of [5,30,60,144])for(const indicated of [-30,-10,0,5,20,25,40,50,94,145]){
    const kph=Math.abs(indicated);
    const gear=indicated===0?'P':indicated<0?'R':'D';
    const vehicle={performance:{maxKph:kph,reverseKph:kph,acceleration:4,reverseAcceleration:4,braking:12}};
    const car=createVehicleState({speed:indicated/3.6,gear,vehicle});
    const clock=createFixedClock(FIXED_STEP),meter=createTravelMeter(1-1e-9);
    car.driveAcceleration=indicated<0?-4:4;
    let measured;
    for(let i=0;i<fps;i++){
      const before=car.distance;
      clock.advance(1/fps,dt=>stepVehicle(car,{throttle:1},dt));
      measured=meter.sample(1/fps,car.distance-before)??measured;
    }
    approx(car.distance,kph/3.6,1e-6);
    approx(-car.z,indicated/3.6,1e-6);
    approx(measured,kph,1e-6);
  }
});

test('conversão métrica contínua e reversível, inclusive marcha à ré',()=>{
  for(let i=-20000;i<=20000;i++){
    const kph=i/100;
    assert.equal(gameKphToWorldKph(kph),kph);
    assert.equal(worldKphToGameKph(kph),kph);
  }
});

test('1 km no odômetro corresponde a 1 km de deslocamento a 50 km/h',()=>{
  const vehicle={performance:{maxKph:50,reverseKph:30,acceleration:2.8,reverseAcceleration:2.2,braking:12}};
  const car=createVehicleState({gear:'D',speed:50/3.6,vehicle});
  car.driveAcceleration=2.8;
  for(let i=0;i<72/FIXED_STEP;i++)stepVehicle(car,{throttle:1},FIXED_STEP);
  approx(car.distance,1000,1e-6);
  approx(car.z,-1000,1e-6);
});

test('câmera externa começa próxima e recupera gradualmente o enquadramento antigo em velocidade',()=>{
  for(const aspect of [.5,.7,1,16/9]){
    const portrait=Math.max(0,Math.min(1,(1-aspect)/.5));
    const stopped=chaseFraming(aspect,0);
    assert.ok(stopped.distance<7.3+portrait*3.3-1.5);
    const fast=chaseFraming(aspect,26);
    approx(fast.distance,7.3+portrait*3.3);
    approx(fast.height,3.5+portrait*1.5);
    approx(fast.lookAhead,3.5-portrait*1.2);
    approx(fast.fov,64+portrait*7);
    let previous=stopped;
    for(let i=1;i<=260;i++){
      const framing=chaseFraming(aspect,i/10);
      assert.ok(framing.distance>previous.distance);
      assert.ok(framing.height>previous.height);
      assert.ok(framing.distance-previous.distance<.025);
      previous=framing;
    }
    assert.deepEqual(chaseFraming(aspect,-10),chaseFraming(aspect,10));
  }
});
