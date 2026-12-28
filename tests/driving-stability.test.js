import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleState,stepVehicle,stableYawRate,MAX_LATERAL_ACCELERATION,FIXED_STEP} from '../src/driving.js';
import {createFixedClock} from '../src/frame-timing.js';

function moving(kph,wheelbase=1.716){
  const gear=kph===0?'P':kph<0?'R':'D',limit=Math.max(1,Math.abs(kph));
  const vehicle={wheelbase,performance:{maxKph:limit,reverseKph:limit,acceleration:4,reverseAcceleration:4,braking:12}};
  const car=createVehicleState({gear,speed:kph/3.6,vehicle});
  car.driveAcceleration=4*Math.sign(kph);
  return car;
}
function advance(car,control,seconds,smooth=true){
  for(let i=0;i<Math.round(seconds/FIXED_STEP);i++)
    stepVehicle(car,{throttle:1,...control},FIXED_STEP,0,smooth);
  return car;
}

test('o chassi reage progressivamente em alta e usa a geometria original em manobras lentas',()=>{
  assert.equal(stableYawRate(0,.4,1.5,FIXED_STEP),.4);
  assert.equal(stableYawRate(.6,0,0,FIXED_STEP),0);
  const first=stableYawRate(0,.2,25,FIXED_STEP);
  assert.ok(first>0&&first<.05);
  let rate=first;
  for(let i=0;i<120;i++){
    const next=stableYawRate(rate,.2,25,FIXED_STEP);
    assert.ok(next>=rate&&next<=.2);
    rate=next;
  }
  assert.ok(rate>.199);
});

test('limite de aderência lateral em curvas rápidas mesmo com entre-eixos curtos',()=>{
  for(const kph of [40,60,94,140,185])for(const wheelbase of [1.15,1.716,3.8])for(const smooth of [true,false]){
    const car=moving(kph,wheelbase);
    for(let i=0;i<240;i++){
      advance(car,{steer:1},FIXED_STEP,smooth);
      assert.ok(Math.abs(car.yawRate*car.speed)<=MAX_LATERAL_ACCELERATION+1e-9);
    }
    assert.ok(car.yawRate>0);
  }
});

test('reta permanece reta durante aceleração, inércia e frenagem',()=>{
  const car=createVehicleState({gear:'D',x:7,z:4,yaw:0});
  advance(car,{throttle:1},12);
  advance(car,{throttle:0},3);
  advance(car,{brake:.5},2);
  advance(car,{brake:1},3);
  assert.equal(car.x,7);
  assert.equal(car.yaw,0);
  assert.equal(car.yawRate,0);
  assert.ok(car.distance>30);
});

test('contraesterço muda o sentido da rotação rapidamente sem inverter o carro instantaneamente',()=>{
  for(const speed of [60,94,-25])for(const smooth of [true,false])for(const padAssist of [0,.5,1]){
    const car=advance(moving(speed),{steer:1,padAssist},2,smooth);
    const sign=Math.sign(car.yawRate),before=car.yawRate,heading=car.yaw;
    advance(car,{steer:-1,padAssist},FIXED_STEP,smooth);
    assert.ok(car.yawRate*sign>0);
    assert.ok(Math.abs(car.yawRate-before)<.15);
    assert.ok(Math.abs(Math.atan2(Math.sin(car.yaw-heading),Math.cos(car.yaw-heading)))<.02);
    let time=FIXED_STEP;
    while(car.yawRate*sign>0&&time<.3){
      advance(car,{steer:-1,padAssist},FIXED_STEP,smooth);
      time+=FIXED_STEP;
    }
    assert.ok(car.yawRate*sign<0,'sentido '+speed+' assist '+padAssist+' tempo '+time);
    assert.ok(time<.3);
  }
});

test('soltar direção dissipa a rotação sem voltar magicamente ao rumo anterior',()=>{
  const car=advance(moving(94),{steer:.7},1);
  const turned=car.yaw;
  let previous=car.yawRate;
  for(let i=0;i<240;i++){
    advance(car,{},FIXED_STEP);
    assert.ok(car.yawRate>=0&&car.yawRate<=previous+1e-12);
    previous=car.yawRate;
  }
  assert.ok(car.yawRate<.00001);
  assert.ok(car.yaw>turned&&car.yaw-turned<.15);
  const heading=car.yaw;
  advance(car,{},2);
  assert.ok(Math.abs(car.yaw-heading)<1e-5);
});

test('impacto lateral ainda desloca o carro, mas os pneus amortecem o deslizamento em movimento',()=>{
  const movingCar=moving(80),parked=moving(0);
  for(const car of [movingCar,parked])car.impactVx=2;
  advance(movingCar,{},.5);
  advance(parked,{},.5);
  assert.ok(movingCar.x>0&&movingCar.impactVx>0);
  assert.ok(movingCar.impactVx<parked.impactVx);
  assert.ok(movingCar.impactVx<.4);
  assert.ok(parked.x>0&&parked.speed===0);
});

test('contraesterço ajuda a amortecer o giro residual após batida sem apagar o impulso',()=>{
  const against=moving(80),withSpin=moving(80);
  for(const car of [against,withSpin]){car.impactSpin=1;car.impactVx=1.5;}
  advance(against,{steer:-1},FIXED_STEP);
  assert.ok(against.impactSpin>.9);
  advance(against,{steer:-1},.4-FIXED_STEP);
  advance(withSpin,{steer:1},.4);
  assert.ok(against.impactSpin>0&&against.impactSpin<withSpin.impactSpin*.7);
  assert.ok(Math.abs(against.yaw)<Math.abs(withSpin.yaw));
});

test('parar o carro zera a rotação de condução sem zerar o impulso de uma colisão',()=>{
  const car=advance(moving(30),{steer:1},1);
  car.speed=.04;car.impactSpin=.5;
  advance(car,{brake:1,steer:1},.1);
  assert.equal(car.speed,0);
  assert.equal(car.yawRate,0);
  assert.ok(car.impactSpin>0);
});

test('a mesma manobra evasiva e recuperação reproduzem a trajetória de 5 a 144 FPS',()=>{
  const results=[5,30,60,144].map(fps=>{
    const car=moving(90),clock=createFixedClock(FIXED_STEP);
    car.impactVx=1;car.impactSpin=.35;
    for(const [steer,brake] of [[.7,0],[-.7,.5],[0,0]])for(let i=0;i<fps;i++){
      clock.advance(1/fps,dt=>stepVehicle(car,{throttle:1,steer,brake,padAssist:.5},dt,0,true));
    }
    return car;
  });
  assert.ok(results[0].distance>40);
  for(const car of results)for(const key of ['x','z','yaw','yawRate','speed','distance','impactSpin','impactVx'])
    assert.equal(car[key],results[0][key]);
});
