import test from 'node:test';
import assert from 'node:assert/strict';
import { createFixedClock, createFrameMeter, createTravelMeter, chaseFraming } from '../src/frame-timing.js';
import { createVehicleState, stepVehicle, FIXED_STEP, gameKphToWorldKph, worldKphToGameKph } from '../src/driving.js';
const approx = (a,b,eps=1e-8) => assert.ok(Math.abs(a-b)<eps,a+' != '+b);

test('cinco FPS e sessenta FPS percorrem a mesma distância em cinco segundos reais',()=>{
  const results=[];
  for(const fps of [5,10,30,60,144]){
    const clock=createFixedClock(FIXED_STEP);
    const car=createVehicleState();
    for(let i=0;i<fps*5;i++)clock.advance(1/fps,dt=>stepVehicle(car,{throttle:1},dt));
    results.push(car);
  }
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


test('calibração progressiva: odômetro real e velocímetro de jogo coincidem em 5 e 60 FPS',()=>{
  for(const fps of [5,60]){
    const clock=createFixedClock(FIXED_STEP);
    const car=createVehicleState({speed:25/3.6});
    const meter=createTravelMeter(.99);
    let kph=null;
    // Uma força infinitesimal mantém a marcha constante sem acionar
    // a resistência específica dos pedais soltos.
    for(let i=0;i<fps;i++){
      const before=car.distance;
      clock.advance(1/fps,dt=>stepVehicle(car,{throttle:1e-10},dt));
      kph=meter.sample(1/fps,car.distance-before);
    }
    approx(car.distance,32.5/3.6,1e-6);
    approx(-car.z,32.5/3.6,1e-6);
    approx(kph,32.5,1e-6);
    approx(worldKphToGameKph(kph),25,1e-6);
  }
});


test('deslocamento 1,5× até 20, transição até 40 e 1× a partir de 40, inclusive em ré',()=>{
  for(const [gameKph,expectedKph] of [[-30,-35],[-20,-30],[0,0],[10,15],[20,30],[25,32.5],[30,35],[35,37.5],[40,40],[50,50],[93.6,93.6]]){
    const clock=createFixedClock(FIXED_STEP);
    const car=createVehicleState({speed:gameKph/3.6});
    const meter=createTravelMeter(.99);
    let kph;
    for(let i=0;i<60;i++){
      const before=car.distance;
      clock.advance(1/60,dt=>stepVehicle(car,gameKph<0?{brake:1e-12}:{throttle:1e-12},dt));
      kph=meter.sample(1/60,car.distance-before);
    }
    approx(car.distance,Math.abs(expectedKph)/3.6,1e-6);
    approx(-car.z,expectedKph/3.6,1e-6);
    approx(worldKphToGameKph(kph),Math.abs(gameKph),1e-6);
  }
});

test('transição não apresenta salto nem desaceleração do deslocamento ao ganhar velocidade',()=>{
  let previous=gameKphToWorldKph(0);
  for(let i=1;i<=9400;i++){
    const indicated=i/100;
    const actual=gameKphToWorldKph(indicated);
    assert.ok(actual>previous && actual-previous<=.01500001);
    approx(worldKphToGameKph(actual),indicated);
    approx(worldKphToGameKph(-actual),-indicated);
    previous=actual;
  }
});
