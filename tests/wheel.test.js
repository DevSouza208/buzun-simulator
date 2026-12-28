import test from 'node:test';
import assert from 'node:assert/strict';
import { createWheelState, normalizeControls, pointerAngle, signedAngleDelta } from '../src/wheel.js';
import { loadControls, saveControls, CONTROLS_STORAGE_KEY } from '../src/settings.js';
import { createInput } from '../src/input.js';

const approx=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);

test('rotação total corresponde a limites simétricos e normalização proporcional',()=>{
  for(const total of [270,540,900]){
    const wheel=createWheelState(total);
    wheel.begin(-90);
    wheel.move(0);
    approx(wheel.angle,90);
    approx(wheel.steer,90/(total/2));
    wheel.setAngle(1000);
    assert.equal(wheel.angle,total/2);
    assert.equal(wheel.steer,1);
    wheel.setAngle(-1000);
    assert.equal(wheel.angle,-total/2);
    assert.equal(wheel.steer,-1);
  }
});
test('giro acumula voltas ao cruzar 180 graus e para nos batentes sem salto',()=>{
  const wheel=createWheelState(900);
  const wrap=a=>((a+180)%360+360)%360-180;
  wheel.begin(0);
  for(let a=45;a<=540;a+=45)wheel.move(wrap(a));
  assert.equal(wheel.angle,450);
  wheel.move(wrap(495));
  assert.equal(wheel.angle,405);
  wheel.setAngle(0);
  wheel.begin(0);
  for(let a=-45;a>=-540;a-=45)wheel.move(wrap(a));
  assert.equal(wheel.angle,-450);
  assert.equal(wheel.steer,-1);
  assert.equal(signedAngleDelta(179,-179),2);
  assert.equal(signedAngleDelta(-179,179),-2);
});
test('tocar não salta de ângulo; deslizar pelo centro ignora a região instável',()=>{
  const wheel=createWheelState(270);
  wheel.begin(170);
  assert.equal(wheel.angle,0);
  wheel.move(-170);
  assert.equal(wheel.angle,20);
  wheel.move(null);
  wheel.move(45);
  assert.equal(wheel.angle,20);
  wheel.move(65);
  assert.equal(wheel.angle,40);
  assert.equal(pointerAngle(50,50,{left:0,top:0,width:100,height:100}),null);
  approx(pointerAngle(50,0,{left:0,top:0,width:100,height:100}),-90);
});
test('ao soltar o volante volta suavemente ao centro, e trocar rotação reinicia estado',()=>{
  const wheel=createWheelState(540);
  wheel.setAngle(180);
  wheel.tick(1);
  assert.equal(wheel.angle,180);
  wheel.release();
  wheel.tick(.1);
  assert.ok(wheel.angle>0&&wheel.angle<180);
  for(let i=0;i<20;i++)wheel.tick(.1);
  assert.equal(wheel.angle,0);
  wheel.setAngle(-100);
  wheel.setRotation(900);
  assert.equal(wheel.angle,0);
  assert.equal(wheel.active,false);
  assert.equal(wheel.total,900);
});
test('preferência de controle valida e conserva opções no armazenamento',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
  assert.deepEqual(loadControls(storage),{mode:'wheel',rotation:270});
  assert.deepEqual(saveControls(storage,{mode:'arrows',rotation:900}),{mode:'arrows',rotation:900});
  assert.deepEqual(loadControls(storage),{mode:'arrows',rotation:900});
  assert.deepEqual(normalizeControls({mode:'broken',rotation:123}),{mode:'wheel',rotation:270});
  data.set(CONTROLS_STORAGE_KEY,'bad JSON');
  assert.deepEqual(loadControls(storage),{mode:'wheel',rotation:270});
  assert.deepEqual(saveControls({setItem(){throw Error('disabled');}},{mode:'wheel',rotation:'540'}),{mode:'wheel',rotation:540});
});

class FakeElement extends EventTarget {
  constructor(dataset={}){
    super();
    this.dataset=dataset;
    this.style={setProperty(){}};
    this.attributes=new Map();
    this.classList={toggle(){}};
    this.hidden=false;
  }
  setAttribute(name,value){this.attributes.set(name,value);}
  getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
  setPointerCapture(){}
}
function fire(target,type,values){
  const event=new Event(type,{cancelable:true});
  Object.assign(event,values);
  target.dispatchEvent(event);
}
test('volante e pedais têm toques independentes; alternar para setas libera comandos',()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[]}});
  try {
    const left=new FakeElement({drive:'left'}),right=new FakeElement({drive:'right'});
    const accel=new FakeElement({drive:'accelerate'}),brake=new FakeElement({drive:'brake'});
    const elements={
      '#steering-arrows':new FakeElement(),
      '#steering-wheel':new FakeElement(),
      '#wheel-art':new FakeElement(),
      '#wheel-readout':new FakeElement(),
    };
    const wheel=elements['#steering-wheel'];
    const root={querySelectorAll:()=>[left,right,accel,brake],querySelector:id=>elements[id]};
    const input=createInput(root,()=>true,{mode:'wheel',rotation:270});
    assert.equal(elements['#steering-arrows'].hidden,true);
    assert.equal(wheel.hidden,false);
    fire(wheel,'pointerdown',{pointerType:'touch',pointerId:1,clientX:50,clientY:0});
    fire(accel,'pointerdown',{pointerType:'touch',pointerId:2,clientX:50,clientY:0});
    fire(wheel,'pointermove',{pointerType:'touch',pointerId:1,clientX:100,clientY:50});
    const read=input.read(0);
    assert.equal(read.throttle,1);
    approx(read.steer,2/3);
    // Cancelar somente o pedal não cancela o volante.
    fire(accel,'pointercancel',{pointerType:'touch',pointerId:2});
    assert.equal(input.read(0).throttle,0);
    approx(input.read(0).steer,2/3);
    // Depois de soltar, retorna ao centro.
    fire(wheel,'pointerup',{pointerType:'touch',pointerId:1});
    assert.equal(input.advanceSteering(input.read(),1/120).steer,0);
    input.showSteering(.4);
    assert.equal(elements['#wheel-art'].style.transform,'rotate(54.00deg)');
    fire(wheel,'pointerdown',{pointerType:'touch',pointerId:5,clientX:50,clientY:0});
    approx(input.read().steer,.4);
    fire(wheel,'pointermove',{pointerType:'touch',pointerId:5,clientX:100,clientY:50});
    input.showSteering(.2);
    assert.equal(elements['#wheel-art'].style.transform,'rotate(135.00deg)');
    fire(wheel,'pointerup',{pointerType:'touch',pointerId:5});
    assert.equal(input.read(0).steer,0);
    input.setControls({mode:'arrows',rotation:900});
    assert.equal(wheel.hidden,true);
    assert.equal(elements['#steering-arrows'].hidden,false);
    fire(right,'pointerdown',{pointerType:'touch',pointerId:3});
    fire(brake,'pointerdown',{pointerType:'touch',pointerId:4,clientX:50,clientY:0});
    const first=input.advanceSteering(input.read(),1/120);
    assert.ok(first.steer>0&&first.steer<.3);
    for(let i=0;i<60;i++)input.advanceSteering(input.read(),1/120);
    assert.equal(input.advanceSteering(input.read(),1/120).steer,1);
    assert.equal(input.brakeHeld(),true);
    assert.equal(input.read(0).brake,1);
    input.setControls({mode:'wheel',rotation:900});
    assert.equal(input.read(0).steer,0);
    assert.equal(input.read(0).brake,0);
    assert.equal(wheel.attributes.get('aria-valuemax'),'450');
  } finally {
    globalThis.window=oldWindow;
    globalThis.document=oldDocument;
    if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);
    else delete globalThis.navigator;
  }
});

test('botões superiores do gamepad pedem uma troca por pressionamento',()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true});
  const buttons=Array.from({length:8},()=>({pressed:false,value:0}));
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[{buttons,axes:[0,0,0]}]}});
  try{
    const input=createInput({querySelectorAll:()=>[],querySelector:()=>null});
    assert.equal(input.read().gearStep,0);
    buttons[5].pressed=true;
    assert.equal(input.read().gearStep,1);
    assert.equal(input.read().gearStep,0);
    buttons[5].pressed=false;input.read();
    buttons[4].pressed=true;
    assert.equal(input.read().gearStep,-1);
    assert.equal(input.read().gearStep,0);
  }finally{
    globalThis.window=oldWindow;globalThis.document=oldDocument;
    if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;
  }
});
