import test from 'node:test';
import assert from 'node:assert/strict';
import {createFixedClock,createDriveTimeline,createTravelMeter} from '../src/frame-timing.js';
import {createInput} from '../src/input.js';
import {createVehicleState,stepVehicle,FIXED_STEP} from '../src/driving.js';
import {createCondition,immobilize} from '../src/vehicle-condition.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {buildTrafficGraph,createTrafficSimulation,lanePose} from '../src/npc-traffic.js';
const step=FIXED_STEP;
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
function mock(run){
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  globalThis.window=new EventTarget();globalThis.document=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true});
  const pad={axes:[0,0,0,0],buttons:Array.from({length:8},()=>({value:0,pressed:false}))};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[pad]}});
  let time=0;
  const input=createInput({querySelectorAll:()=>[],querySelector:()=>null},()=>true,undefined,{now:()=>time});
  function key(at,type,code){
    time=at;const e=Object.assign(new Event(type,{cancelable:true}),{code});
    Object.defineProperty(e,'timeStamp',{value:at});window.dispatchEvent(e);
  }
  try{return run({input,key,pad,setTime:t=>time=t});}
  finally{
    globalThis.window=oldWindow;globalThis.document=oldDocument;
    if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;
  }
}
function frames(fps,duration){
  const result=[];
  let t=0,i=0;
  while(t<duration-1e-9){
    const elapsed=fps==='irregular'?[.013,.191,.007,.083,.031,.004,.23,.016][i++%8]:1/fps;
    const next=Math.min(duration,t+elapsed);
    result.push({now:next*1000,elapsed:next-t});
    t=next;
  }
  return result;
}
test('eventos de pedal e direção não voltam no tempo em quadros lentos',()=>{
  const timeline=createDriveTimeline({throttle:0,brake:0,digitalSteer:0});
  timeline.record(150,{throttle:1,brake:0,digitalSteer:1});
  timeline.record(190,{throttle:0,brake:1,digitalSteer:0});
  assert.equal(timeline.sample(125,step*1000).throttle,0);
  assert.equal(timeline.sample(158,step*1000).throttle,1);
  assert.equal(timeline.sample(183,step*1000).digitalSteer,1);
  assert.equal(timeline.sample(192,step*1000).brake,1);
  assert.equal(timeline.sample(192,step*1000).throttle,0);
});
test('pulso menor que um passo é aplicado uma vez, inclusive freio',()=>{
  const timeline=createDriveTimeline({throttle:0,brake:0,digitalSteer:0,digitalConflict:false});
  timeline.record(2,{throttle:1,brake:.5,digitalSteer:-1,digitalConflict:false});
  timeline.record(5,{throttle:0,brake:0,digitalSteer:0,digitalConflict:false});
  const pulse=timeline.sample(step*1000,step*1000);
  assert.equal(pulse.throttle,1);assert.equal(pulse.brake,.5);assert.equal(pulse.digitalSteer,-1);
  const after=timeline.sample(step*2000,step*1000);
  assert.equal(after.throttle,0);assert.equal(after.brake,0);assert.equal(after.digitalSteer,0);
});
test('comandos reais entre quadros mantêm trajetória, frenagem e odômetro em FPS irregular',()=>{
  const events=[
    [30,'keydown','KeyW'],[135,'keydown','KeyD'],[749,'keyup','KeyD'],
    [827,'keydown','KeyA'],[981,'keyup','KeyA'],[1021,'keyup','KeyW'],
    [1104,'keydown','KeyS'],[1172,'keyup','KeyS'],[1390,'keydown','KeyW'],
    [1703,'keydown','KeyS'],[1930,'keyup','KeyW'],[2492,'keyup','KeyS'],
    [2821,'keydown','KeyW'],[2824,'keyup','KeyW'],
    [3001,'keydown','KeyD'],[3005,'keyup','KeyD']
  ];
  function simulate(fps){return mock(({input,key,setTime})=>{
    let index=0;const clock=createFixedClock(step),car=createVehicleState({gear:'D',speed:8});
    const samples=[];
    for(const {now,elapsed} of frames(fps,4)){
      while(index<events.length&&events[index][0]<=now+1e-7)key(...events[index++]);
      setTime(now);input.read(elapsed,now);
      clock.advance(elapsed,(dt,offset)=>{
        const ctrl=input.driveAt(now+offset*1000,dt);
        stepVehicle(car,{...ctrl,...input.advanceSteering(ctrl,dt,car.speed)},dt,.025,true);
        samples.push([ctrl.throttle,ctrl.brake,car.speed,car.x,car.z,car.yaw,car.distance,car.steerAngle]);
      });
    }
    return samples;
  });}
  const expected=simulate(60);
  assert.equal(expected.length,480);
  for(const fps of [5,10,30,144,'irregular'])assert.deepEqual(simulate(fps),expected);
});
test('gamepad só muda no instante da amostra e perder foco descarta eventos',()=>mock(({input,key,pad,setTime})=>{
  setTime(0);input.read(0,0);
  pad.buttons[7].value=1;pad.axes[0]=.8;setTime(200);input.read(.2,200);
  assert.equal(input.driveAt(150,step).throttle,0);
  assert.equal(input.driveAt(200,step).throttle,1);
  assert.ok(input.driveAt(200,step).gamepadSteer>0);
  key(205,'keydown','KeyS');
  pad.buttons[7].value=0;pad.axes[0]=0;
  window.dispatchEvent(new Event('blur'));
  assert.equal(input.driveAt(210,step).brake,0);
  assert.equal(input.driveAt(210,step).throttle,0);
}));
test('amostras breves do gamepad não anulam o teclado',()=>mock(({input,key,pad,setTime})=>{
  key(0,'keydown','KeyD');
  setTime(0);input.read(0,0);
  input.driveAt(0,step);
  pad.buttons[7].value=1;pad.axes[0]=-.8;
  setTime(2);input.read(.002,2);
  pad.buttons[7].value=0;pad.axes[0]=0;
  setTime(6);input.read(.004,6);
  const pulse=input.driveAt(8.333333,step);
  assert.equal(pulse.throttle,1);
  assert.equal(pulse.digitalSteer,1);
  assert.ok(pulse.gamepadSteer<0&&pulse.gamepadAssist>0);
  const after=input.driveAt(16.666666,step);
  assert.equal(after.digitalSteer,1);assert.equal(after.throttle,0);assert.equal(after.gamepadSteer,0);
}));
test('medição usa o tempo dos passos completos sem oscilar quando faltam passos no quadro',()=>{
  for(const fps of [5,30,60,144,'irregular']){
    const clock=createFixedClock(step),meter=createTravelMeter(.15);
    let position=0,n=0;
    for(const {elapsed} of frames(fps,3)){
      let time=0,before=position;
      clock.advance(elapsed,dt=>{time+=dt;position+=25/3.6*dt;});
      const kph=meter.sample(time,position-before);
      if(kph!==null){near(kph,25);n++;}
    }
    near(position,25/3.6*3);assert.ok(n>=10);
  }
});
const graph=buildTrafficGraph(getOfficialNetwork());
const lane=graph.lanes.find(l=>l.id==='road-0:1:1:1');
test('NPC, colisão, recuperação e perda de potência têm a mesma ordem física entre FPS',()=>{
  function simulate(fps){
    let seed=42;
    const sim=createTrafficSimulation(graph,{maxCars:2,random:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});
    const npc=sim.addCar(lane,100,0);
    npc.decision=1e6;npc.prepared=true;npc.planned=null;
    const car=createVehicleState({...lanePose(lane,93),gear:'D',speed:16});
    const condition=createCondition(),clock=createFixedClock(step);
    condition.impact(85);
    let tick=0,impacts=0;const samples=[];
    for(const {elapsed} of frames(fps,5)){
      clock.advance(elapsed,dt=>{
        tick++;
        const throttle=tick<80?1:0;
        stepVehicle(car,condition.broken?{}:{throttle:throttle*condition.power,brake:tick>80?1:0},dt,0,true);
        sim.update(dt,car,140,tick*dt,90);
        const impact=sim.physicsStep(car,dt);
        if(impact>=4){condition.impact(impact);impacts++;}
        if(condition.broken)immobilize(car);
        samples.push([car.x,car.z,car.yaw,car.speed,condition.health,condition.power,npc.x,npc.z,npc.speed,npc.health,sim.time]);
      });
    }
    assert.ok(impacts>0);
    assert.equal(tick,600);
    near(sim.time,5);
    return samples;
  }
  const expected=simulate(60);
  for(const fps of [5,30,144,'irregular'])assert.deepEqual(simulate(fps),expected);
});
