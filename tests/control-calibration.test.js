import test from 'node:test';
import assert from 'node:assert/strict';
import {gamepadValue,normalizeSticks,analogPedal} from '../src/bindings.js';
import {createInput,touchPedal} from '../src/input.js';
import {createFixedClock} from '../src/frame-timing.js';
import {createVehicleState,stepVehicle} from '../src/driving.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
test('zona morta contínua, resposta monotônica e batente em toda a faixa de ajustes',()=>{
  const pad={axes:[0]};
  for(const dead of [0,15,40])for(const steer of [50,100,200])for(const assist of [0,50,100]){
    const cfg=normalizeSticks({dead,steer,assist});
    pad.axes[0]=dead/100;
    near(gamepadValue(pad,'axis:0:+','right',cfg),0);
    pad.axes[0]+=1e-6;
    assert.ok(gamepadValue(pad,'axis:0:+','right',cfg)<1e-5);
    let previous=0;
    for(let i=0;i<=100;i++){
      pad.axes[0]=i/100;
      const value=gamepadValue(pad,'axis:0:+','right',cfg);
      assert.ok(value>=previous&&value<=1);
      previous=value;
      pad.axes[0]*=-1;
      near(gamepadValue(pad,'axis:0:-','left',cfg),value);
    }
    near(previous,1);
  }
});
test('pedais analógicos sem salto inicial, com batente e toque inválido neutro',()=>{
  const rect={top:0,left:0,width:50,height:100};
  assert.equal(analogPedal(.02),0);
  assert.ok(analogPedal(.020001)<.000002);
  assert.equal(analogPedal(1),1);
  assert.equal(analogPedal(NaN),0);
  assert.equal(touchPedal(10,100,rect),0);
  assert.equal(touchPedal(10,0,rect),1);
  near(touchPedal(10,50,rect),analogPedal(.5));
  assert.equal(touchPedal(10,30,rect,'brake'),1);
  assert.equal(touchPedal(undefined,0,rect),0);
});
function withInput(run){
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true});
  const pad={axes:[0,0,0,0],buttons:[]};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[pad]}});
  const input=createInput({querySelectorAll:()=>[],querySelector:()=>null});
  const key=(type,code)=>window.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}));
  try{return run(input,key,pad);}finally{
    globalThis.window=oldWindow;globalThis.document=oldDocument;
    if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;
  }
}
test('teclado e trajetória equivalentes a 5, 30, 60 e 144 FPS',()=>{
  function simulate(fps){return withInput((input,key)=>{
    const clock=createFixedClock(1/120),player=createVehicleState({gear:'D',speed:15});
    const samples=[];
    for(let frame=0;frame<fps*3;frame++){
      if(frame===0)key('keydown','KeyD');
      if(frame===fps){key('keyup','KeyD');key('keydown','KeyA');}
      if(frame===fps*2)key('keyup','KeyA');
      const ctrl=input.read(1/fps);
      clock.advance(1/fps,dt=>{
        const steering=input.advanceSteering(ctrl,dt,player.speed);
        stepVehicle(player,{...ctrl,...steering},dt,0,true);
        samples.push([steering.steer,player.x,player.z,player.yaw]);
      });
    }
    return samples;
  });}
  const baseline=simulate(60);
  for(const fps of [5,30,144])assert.deepEqual(simulate(fps),baseline);
});
test('toque curto sobrevive a leituras sem física, e não é repetido depois',()=>withInput((input,key)=>{
  key('keydown','KeyD');key('keyup','KeyD');
  for(let i=0;i<3;i++)input.read();
  const values=Array.from({length:30},()=>input.advanceSteering(input.read(),1/120,10).steer);
  assert.equal(values.filter(v=>v>0).length,8);
  assert.ok(values.slice(8).every(v=>v===0));
  key('keydown','KeyD');key('keydown','KeyA');
  assert.equal(input.advanceSteering(input.read(),1/120).steer,0);
  window.dispatchEvent(new Event('blur'));
  assert.equal(input.advanceSteering(input.read(),1/120).steer,0);
}));
test('teclado manobra mais rápido devagar e assistência não vaza entre dispositivos',()=>withInput((input,key,pad)=>{
  key('keydown','KeyD');
  const slow=input.advanceSteering(input.read(),.15,0).steer;
  input.releaseAll();key('keydown','KeyD');
  const fast=input.advanceSteering(input.read(),.15,30).steer;
  assert.ok(slow>fast);
  pad.axes[0]=-.8;
  const mixed=input.advanceSteering(input.read(),1/120,30);
  assert.ok(mixed.steer<0&&mixed.padAssist>0);
  pad.axes[0]=0;
  assert.equal(input.advanceSteering(input.read(),1/120,30).padAssist,0);
}));
