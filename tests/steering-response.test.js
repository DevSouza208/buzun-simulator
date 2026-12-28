import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleState,stepVehicle,steeringLimit,steeringResponse,FIXED_STEP} from '../src/driving.js';
import {createFixedClock} from '../src/frame-timing.js';

const rad=Math.PI/180;
function constantSpeed(kph){
  const speed=kph/3.6,gear=kph===0?'P':kph<0?'R':'D';
  const limit=Math.max(1,Math.abs(kph));
  const vehicle={wheelbase:1.716,performance:{maxKph:limit,reverseKph:limit,acceleration:4,reverseAcceleration:4,braking:12}};
  const car=createVehicleState({speed,gear,vehicle});
  car.driveAcceleration=4*Math.sign(kph);
  return car;
}
function move(car,input,seconds,smooth=true){
  for(let i=0;i<Math.round(seconds/FIXED_STEP);i++)
    stepVehicle(car,{throttle:1,...input},FIXED_STEP,0,smooth);
  return car;
}

test('limite de esterço contínuo, simétrico e muito menor em velocidades rodoviárias',()=>{
  assert.ok(Math.abs(steeringLimit(0)/rad-33)<1e-8);
  assert.ok(steeringLimit(5/3.6)>30*rad);
  assert.ok(steeringLimit(20/3.6)>14*rad);
  assert.ok(steeringLimit(50/3.6)<5*rad);
  assert.ok(steeringLimit(100/3.6)<1.2*rad);
  let previous=steeringLimit(0);
  for(let k=1;k<=20000;k++){
    const speed=k/360;
    const angle=steeringLimit(speed);
    assert.ok(angle>0&&angle<previous&&previous-angle<.001);
    assert.equal(angle,steeringLimit(-speed));
    previous=angle;
  }
});

test('curva não linear é monotônica, simétrica e preserva todo o curso',()=>{
  for(const kph of [0,20,50,80,150]){
    let previous=0;
    for(let i=1;i<=100;i++){
      const p=i/100,x=steeringResponse(p,kph/3.6);
      assert.ok(x>previous&&x<=p+1e-12);
      assert.equal(x,-steeringResponse(-p,kph/3.6));
      previous=x;
    }
    assert.equal(steeringResponse(1,kph/3.6),1);
  }
  assert.equal(steeringResponse(.5,0),.5);
  assert.ok(steeringResponse(.2,100/3.6)<.14);
});

test('esterço de estacionamento continua completo sem mover o carro em P',()=>{
  for(const smooth of [true,false])for(const direction of [-1,1]){
    const car=move(constantSpeed(0),{steer:direction},2,smooth);
    assert.ok(Math.abs(car.steerAngle-direction*steeringLimit(0))<.001);
    assert.equal(car.distance,0);assert.equal(car.yaw,0);
  }
});

test('correções pequenas em alta velocidade não viram o carro bruscamente',()=>{
  for(const smooth of [true,false]){
    const small=move(constantSpeed(94),{steer:.2},1,smooth);
    const full=move(constantSpeed(94),{steer:1},1,smooth);
    assert.ok(small.yaw>0&&small.yaw<.07);
    assert.ok(full.yaw>small.yaw&&full.yaw<.36);
    assert.ok(Math.abs(small.steerAngle)<.2*steeringLimit(small.speed));
  }
});

test('assistência do controle suaviza o começo sem roubar o batente em alta',()=>{
  for(const kph of [5,50,100]){
    const manual=move(constantSpeed(kph),{steer:1},.05);
    const assisted=move(constantSpeed(kph),{steer:1,padAssist:1},.05);
    assert.ok(assisted.steerAngle>0&&assisted.steerAngle<manual.steerAngle);
    move(assisted,{steer:1,padAssist:1},2);
    assert.ok(Math.abs(assisted.steerAngle-steeringLimit(assisted.speed))<.0001);
  }
});

test('ao soltar o volante, retorno contínuo sem ultrapassar o centro',()=>{
  for(const kph of [0,20,94,-15])for(const smooth of [true,false])for(const padAssist of [0,.5]){
    const car=move(constantSpeed(kph),{steer:.8,padAssist},2,smooth);
    let previous=car.steerAngle;
    for(let i=0;i<120;i++){
      move(car,{},FIXED_STEP,smooth);
      assert.ok(car.steerAngle>=-1e-10&&car.steerAngle<=previous+1e-10);
      previous=car.steerAngle;
    }
    assert.ok(car.steerAngle<.0001);
  }
});

test('frear amplia o limite de direção sem aumentar instantaneamente o esterço',()=>{
  const car=move(constantSpeed(70),{steer:.8},2);
  const previous=car.steerAngle;
  car.speed=5/3.6;
  move(car,{steer:.8,brake:1},FIXED_STEP);
  assert.ok(car.steerAngle>previous&&car.steerAngle-previous<.005);
  assert.ok(car.steerAngle<steeringLimit(car.speed));
});

test('direção em ré inverte a rotação do veículo, não a do volante',()=>{
  const forward=move(constantSpeed(15),{steer:.4},.5);
  const reverse=move(constantSpeed(-15),{steer:.4},.5);
  assert.ok(forward.yaw>0&&reverse.yaw<0);
  assert.equal(forward.steerAngle,reverse.steerAngle);
  assert.ok(Math.abs(forward.yaw+reverse.yaw)<1e-12);
});

test('mesma direção e trajetória a 5, 30, 60 e 144 FPS',()=>{
  const results=[5,30,60,144].map(fps=>{
    const car=constantSpeed(50),clock=createFixedClock(FIXED_STEP);
    for(const steer of [.2,0,-.35,0])for(let i=0;i<fps;i++)
      clock.advance(1/fps,dt=>stepVehicle(car,{throttle:1,steer,padAssist:.5},dt,0,true));
    return car;
  });
  assert.ok(results[0].distance>50&&Math.abs(results[0].x)>.1);
  for(const car of results)for(const key of ['x','z','yaw','steerAngle','distance'])assert.equal(car[key],results[0][key]);
});
