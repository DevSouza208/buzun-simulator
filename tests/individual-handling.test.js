import test from 'node:test';
import assert from 'node:assert/strict';
import {VEHICLE_CATALOG,DEFAULT_VEHICLE,PROTOTYPE_VEHICLE} from '../src/vehicle-catalog.js';
import {vehicleHandling,DEFAULT_HANDLING} from '../src/vehicle-handling.js';
import {createVehicleState,stepVehicle,steeringLimit,steeringResponse,ackermannAngle,FIXED_STEP,forwardSpeedLimit,reverseSpeedLimit} from '../src/driving.js';
import {bodyMotion,BODY_TRAVEL_LIMIT} from '../src/comfort.js';
import {collisionBody,resolveVehicleContact} from '../src/vehicle-collision.js';
import {createFixedClock} from '../src/frame-timing.js';

const byId=id=>VEHICLE_CATALOG.find(v=>v.id===id);
const advance=(car,input,seconds,smooth=true)=>{
  for(let i=0;i<Math.round(seconds/FIXED_STEP);i++)stepVehicle(car,input,FIXED_STEP,0,smooth);
  return car;
};
const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
test('cada um dos 25 modelos tem calibração individual completa; protótipo e anônimos conservam o padrão',()=>{
  const signatures=new Set();
  for(const vehicle of VEHICLE_CATALOG){
    const h=vehicleHandling(vehicle);
    assert.notEqual(h,DEFAULT_HANDLING,vehicle.id);
    assert.ok(h.mass>=150&&h.mass<=6500);
    for(const [key,value] of Object.entries(h))assert.ok(Number.isFinite(value)&&value>0,vehicle.id+' '+key);
    assert.ok(h.lateralGrip>=3&&h.lateralGrip<=9);
    assert.ok(h.precision<1&&h.throttleLinear<=1&&h.brakeLinear<=1);
    signatures.add(JSON.stringify(h));
  }
  assert.equal(signatures.size,VEHICLE_CATALOG.length);
  assert.equal(vehicleHandling(PROTOTYPE_VEHICLE),DEFAULT_HANDLING);
  assert.equal(vehicleHandling(undefined),DEFAULT_HANDLING);
  for(const key of Object.keys(DEFAULT_HANDLING).filter(k=>k!=='mass'))
    assert.equal(vehicleHandling(DEFAULT_VEHICLE)[key],DEFAULT_HANDLING[key]);
});
test('esportivo, sedã, caminhão e kart possuem resposta de direção e força distintas',()=>{
  const [race,sedan,truck,kart]=['race','sedan','delivery','kart-oozi'].map(byId);
  for(const smooth of [true,false]){
    const fraction=[race,sedan,truck,kart].map(vehicle=>{
      const car=advance(createVehicleState({gear:'P',vehicle}),{steer:1},.12,smooth);
      return Math.abs(car.steerAngle/steeringLimit(0,vehicle));
    });
    assert.ok(fraction[0]>fraction[1]&&fraction[1]>fraction[2],fraction.join(','));
    assert.ok(fraction[3]>fraction[1]);
  }
  const acceleration=[race,sedan,truck].map(vehicle=>advance(createVehicleState({gear:'D',vehicle}),{throttle:1},2).speed);
  assert.ok(acceleration[0]>acceleration[1]&&acceleration[1]>acceleration[2]);
  const braking=[race,sedan,truck].map(vehicle=>advance(createVehicleState({gear:'D',speed:50/3.6,vehicle}),{brake:1},10).distance);
  assert.ok(braking[0]<braking[1]&&braking[1]<braking[2]);
  assert.ok(steeringLimit(40/3.6,race)>steeringLimit(40/3.6,truck));
});
test('Ackermann conserva simetria e centro instantâneo da curva para as geometrias do catálogo',()=>{
  for(const v of VEHICLE_CATALOG)for(const angle of [.01,.15,steeringLimit(0,v)]){
    const left=ackermannAngle(angle,-1,v),right=ackermannAngle(angle,1,v);
    assert.ok(right>angle&&angle>left, v.id);
    near(ackermannAngle(-angle,-1,v),-right);
    near(ackermannAngle(-angle,1,v),-left);
    near(v.wheelbase/Math.tan(left)-v.wheelbase/Math.tan(right),v.trackWidth,1e-8);
    assert.equal(ackermannAngle(0,1,v),0);
  }
});
test('todos mantêm curso, limite lateral, retorno e freio em avanço e ré',()=>{
  for(const vehicle of VEHICLE_CATALOG)for(const gear of ['D','R'])for(const smooth of [true,false]){
    const limit=gear==='D'?forwardSpeedLimit(vehicle):reverseSpeedLimit(vehicle);
    const sign=gear==='D'?1:-1;
    const car=createVehicleState({gear,speed:limit*sign,vehicle});
    for(let i=0;i<240;i++){
      stepVehicle(car,{steer:i<120?1:-1,throttle:1,padAssist:.5},FIXED_STEP,0,smooth);
      assert.ok(Math.abs(car.steerAngle)<=steeringLimit(car.speed,vehicle)+1e-10,vehicle.id);
      assert.ok(Math.abs(car.yawRate*car.speed)<=vehicleHandling(vehicle).lateralGrip+1e-10,vehicle.id);
      assert.ok(Math.abs(car.speed)<=limit);
    }
    advance(car,{steer:0,brake:1},20,smooth);
    assert.equal(car.speed,0);assert.equal(car.yawRate,0);
    assert.ok(Math.abs(car.steerAngle)<.00001,vehicle.id);
    assert.equal(steeringResponse(1,limit,vehicle),1);
  }
});
test('suspensão esportiva é mais firme que o sedã e caminhão sem exceder curso',()=>{
  const motions=['race','sedan','delivery','kart-oobi'].map(id=>{
    const vehicle=byId(id),rig={},player={vehicle,speed:8,yawRate:.18,longitudinalAcceleration:1.2};
    bodyMotion(rig,{vehicle,speed:0},0,{grade:0});
    let pose;
    for(let i=0;i<360;i++)pose=bodyMotion(rig,player,FIXED_STEP,{grade:0});
    assert.ok(Math.abs(pose.roll)*vehicle.trackWidth/2+Math.abs(pose.pitch)*vehicle.wheelbase/2+Math.abs(pose.heave)<=BODY_TRAVEL_LIMIT);
    return pose;
  });
  assert.ok(motions[0].roll<motions[1].roll&&motions[1].roll<motions[2].roll);
  assert.ok(motions[0].pitch<motions[1].pitch&&motions[1].pitch<motions[2].pitch);
  assert.ok(motions[3].roll<motions[1].roll);
});
test('massas individuais são usadas nos contatos, não multiplicam a aceleração anunciada',()=>{
  const impact=id=>{
    const vehicle=byId(id);
    const p=collisionBody({x:0,z:0,yaw:0,vehicle},0,-8);
    const other=collisionBody({x:0,z:-(vehicle.length+3.8)/2+.1,yaw:0},0,0);
    // Posiciona os centros explicitamente (alguns modelos têm balanços).
    other.z=p.z-(p.length+other.length)/2+.1;
    assert.equal(p.mass,vehicleHandling(vehicle).mass);
    const initial=p.mass*p.vz+other.mass*other.vz;
    assert.ok(resolveVehicleContact(p,other));
    near(p.mass*p.vz+other.mass*other.vz,initial,1e-6);
    return Math.abs(other.vz);
  };
  assert.ok(impact('delivery')>impact('sedan'));
  assert.ok(impact('sedan')>impact('kart-oobi'));
});
test('resposta de cada veículo determinística de 5 a 144 FPS, incluindo suspensão',()=>{
  for(const vehicle of VEHICLE_CATALOG){
    function simulate(fps){
      const car=createVehicleState({gear:'D',vehicle}),rig={},clock=createFixedClock(FIXED_STEP);
      let pose;
      for(const input of [{throttle:1,steer:.3},{throttle:.6,steer:-.7},{brake:1}]){
        for(let i=0;i<fps;i++)clock.advance(1/fps,dt=>{
          stepVehicle(car,input,dt,0,true);
          pose=bodyMotion(rig,car,dt,{grade:0});
        });
      }
      return [car.x,car.z,car.yaw,car.speed,car.distance,car.steerAngle,pose.roll,pose.pitch,pose.heave];
    }
    const expected=simulate(60);
    for(const fps of [5,30,144])assert.deepEqual(simulate(fps),expected,vehicle.id);
  }
});
