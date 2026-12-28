import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBindings, assignBinding, findBinding, saveBindings, loadBindings, BINDINGS_STORAGE_KEY, bindingLabel, gamepadValue, padSnapshot, capturePadInput } from '../src/bindings.js';
import { createInput } from '../src/input.js';

test('padrões preservam controles anteriores e entradas alternativas',()=>{
  const b=normalizeBindings();
  assert.deepEqual(b.keyboard.accelerate,['key:KeyW','key:ArrowUp']);
  assert.deepEqual(b.keyboard.gearP,['key:KeyP','key:Digit4']);
  assert.deepEqual(b.keyboard.cameraDrag,['mouse:0',null]);
  assert.equal(b.gamepad.accelerate[0],'button:7');
  assert.equal(b.gamepad.left[0],'axis:0:-');
});
test('atribuição rejeita conflito sem apagar outra ação, aceita limpar e cadastrar',()=>{
  const b=normalizeBindings();
  assert.deepEqual(assignBinding(b,'keyboard','brake',0,'key:KeyW'),{ok:false,reason:'conflict',action:'accelerate',slot:0});
  assert.equal(assignBinding(b,'keyboard','cameraDrag',0,'key:KeyI').ok,false);
  assert.equal(assignBinding(b,'keyboard','brake',0,'key:Escape').ok,false);
  assert.equal(assignBinding(b,'gamepad','cameraDrag',0,'button:0').ok,false);
  const cleared=assignBinding(b,'keyboard','accelerate',0,null).bindings;
  const next=assignBinding(cleared,'keyboard','brake',0,'key:KeyW').bindings;
  assert.equal(findBinding(next.keyboard,'key:KeyW').action,'brake');
  assert.equal(next.keyboard.accelerate[0],null);
  assert.equal(b.keyboard.accelerate[0],'key:KeyW');
});
test('preferências separadas persistem inclusive comandos removidos',()=>{
  const store=new Map();
  const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  const b=assignBinding(normalizeBindings(),'keyboard','accelerate',0,'key:KeyI').bindings;
  const c=assignBinding(b,'gamepad','brake',0,null).bindings;
  saveBindings(storage,c);
  assert.deepEqual(loadBindings(storage),c);
  store.set(BINDINGS_STORAGE_KEY,'malformed json');
  assert.deepEqual(loadBindings(storage),normalizeBindings());
  assert.equal(bindingLabel('axis:0:-'),'Analógico E ←');
  assert.equal(bindingLabel('mouse:2'),'Mouse D');
});
test('analógicos, gatilhos e botões são capturados após movimento novo',()=>{
  const pad={id:'test',index:0,buttons:[{value:0,pressed:false},{value:1,pressed:true}],axes:[0,0,-1,0]};
  const base=padSnapshot(pad);
  assert.equal(capturePadInput(base,pad),null);
  pad.axes[0]=-.8;
  assert.equal(capturePadInput(base,pad),'axis:0:-');
  assert.equal(gamepadValue(pad,'axis:0:-'),.8);
  assert.equal(gamepadValue(pad,'axis:0:+'),0);
  pad.axes[0]=0;pad.axes[2]=.8;
  assert.equal(capturePadInput(base,pad),'axis:2:+');
  pad.buttons[0].value=.7;
  assert.equal(capturePadInput(base,pad),'button:0');
  assert.equal(gamepadValue(pad,'button:0'),.7);
});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
const pedal=level=>Math.max(0,(level-.02)/.98);
const stick=(value,dead=.15,gain=1)=>{const u=(value-dead)/(1-dead),x=gain*u/(1+(gain-1)*u);return x*(.825+.175*x*x);};
const fire=(target,type,props={})=>{
  const event=Object.assign(new Event(type,{cancelable:true}),props);
  target.dispatchEvent(event);return event;
};
function mockInput(run){
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true});
  const pad={id:'test',index:0,buttons:Array.from({length:18},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[pad]}});
  const canvas=new EventTarget(),root={querySelectorAll:()=>[],querySelector:()=>null};
  try{run({pad,canvas,root});}finally{
    globalThis.window=oldWindow;globalThis.document=oldDocument;
    if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;
  }
}
test('teclado remapeado controla os pedais, marchas e camera; atalhos antigos deixam de agir',()=>mockInput(({root,canvas})=>{
  let allowed=true;
  const actions=[];
  const b=normalizeBindings();
  b.keyboard.accelerate=['key:KeyI',null];b.keyboard.gearP=['key:KeyO',null];b.keyboard.camera=['key:KeyV',null];
  const input=createInput(root,()=>allowed,undefined,{bindings:b,canvas,onAction:action=>actions.push(action)});
  fire(window,'keydown',{code:'KeyW'});assert.equal(input.read().throttle,0);
  assert.equal(fire(window,'keydown',{code:'KeyI'}).defaultPrevented,true);assert.equal(input.read().throttle,1);
  fire(window,'keyup',{code:'KeyI'});assert.equal(input.read().throttle,0);
  fire(window,'keydown',{code:'KeyO'});fire(window,'keydown',{code:'KeyO',repeat:true});
  fire(window,'keydown',{code:'KeyV'});fire(window,'keydown',{code:'KeyP'});
  assert.deepEqual(actions,['gearP','camera']);
  allowed=false;fire(window,'keydown',{code:'KeyO'});assert.deepEqual(actions,['gearP','camera']);
  allowed=true;input.setBindings(normalizeBindings());
  fire(window,'keydown',{code:'KeyW'});assert.equal(input.read().throttle,1);
}));
test('botões de mouse remapeados acionam pedais e podem inverter o botão de arrastar câmera',()=>mockInput(({root,canvas})=>{
  const b=normalizeBindings();b.keyboard.cameraDrag=['mouse:2',null];b.keyboard.accelerate=['mouse:0',null];b.keyboard.brake=['mouse:1',null];
  const input=createInput(root,()=>true,undefined,{bindings:b,canvas});
  assert.equal(input.isCameraDrag({pointerType:'mouse',button:0}),false);
  assert.equal(input.isCameraDrag({pointerType:'mouse',button:2}),true);
  assert.equal(input.isCameraDrag({pointerType:'touch',button:0}),true);
  fire(canvas,'mousedown',{button:0});fire(canvas,'mousedown',{button:1});
  assert.equal(input.read().throttle,1);assert.equal(input.read().brake,1);
  fire(window,'mouseup',{button:0});assert.equal(input.read().throttle,0);assert.equal(input.read().brake,1);
  fire(window,'blur');assert.equal(input.read().brake,0);
}));
test('controle remapeado conserva intensidade do analógico e dispara marcha apenas uma vez',()=>mockInput(({root,pad})=>{
  const b=normalizeBindings();
  b.gamepad.accelerate=['button:10',null];b.gamepad.left=['axis:1:-',null];b.gamepad.gearP=['button:11',null];
  const input=createInput(root,()=>true,undefined,{bindings:b});
  pad.buttons[7].value=1;assert.equal(input.read().throttle,0);
  pad.buttons[10].value=.65;pad.axes[1]=-.8;pad.buttons[11].pressed=true;
  const ctrl=input.read();near(ctrl.throttle,pedal(.65));near(ctrl.steer,-stick(.8));assert.deepEqual(ctrl.actions,['gearP']);
  assert.deepEqual(input.read().actions,[]);
  input.releaseAll();assert.deepEqual(input.read().actions,[]);
  pad.buttons[11].pressed=false;input.read();
  pad.buttons[11].pressed=true;assert.deepEqual(input.read().actions,['gearP']);
}));

test('gatilhos e pedais de curso completo nos dois sentidos',()=>mockInput(({root,pad})=>{
  const input=createInput(root);
  pad.buttons[7].value=.28;pad.buttons[6].value=.46;
  near(input.read().throttle,pedal(.28));
  near(input.read().brake,pedal(.46));
  pad.axes.push(-1,1);
  const base=padSnapshot(pad);
  pad.axes[4]=-.3;
  const accel=capturePadInput(base,pad,'accelerate');
  pad.axes[4]=-1;pad.axes[5]=.3;
  const brake=capturePadInput(base,pad,'brake');
  input.setBindings({gamepad:{accelerate:[accel],brake:[brake]}});
  for(const level of [0,.125,.5,1,0]){
    pad.axes[4]=2*level-1;pad.axes[5]=-pad.axes[4];
    near(input.read().throttle,pedal(level));
    near(input.read().brake,pedal(level));
  }
  pad.axes.length=4;
  assert.equal(input.read().throttle,0);
  assert.equal(input.read().brake,0);
}));

test('deslize, multitoque e cancelamento liberam os pedais',()=>mockInput(({root})=>{
  const buttons=['accelerate','brake'].map(drive=>Object.assign(new EventTarget(),{
    dataset:{drive},classList:{toggle(){}},style:{setProperty(){}},setAttribute(){},
    setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:60})
  }));
  root.querySelectorAll=()=>buttons;
  const input=createInput(root);
  const touch=(i,type,pointerId,clientY)=>buttons[i].dispatchEvent(Object.assign(new Event(type),{pointerId,clientX:50,clientY,pointerType:'touch'}));
  touch(0,'pointerdown',1,54);
  near(input.read().throttle,pedal(.1));
  touch(0,'pointermove',1,20);
  const partial=input.read().throttle;
  assert(partial>.1&&partial<1);
  touch(1,'pointerdown',2,15);
  assert.equal(input.read().brake,1);
  touch(0,'pointerdown',3,0);
  assert.equal(input.read().throttle,1);
  touch(0,'pointercancel',3,50);
  assert.equal(input.read().throttle,partial);
  touch(1,'lostpointercapture',2,50);
  assert.equal(input.read().brake,0);
  touch(0,'pointermove',1,105);
  assert.equal(input.read().throttle,0);
  touch(0,'pointermove',1,0);
  assert.equal(input.read().throttle,1);
  window.dispatchEvent(new Event('blur'));
  assert.equal(input.read().throttle,0);
}));

test('analógicos independentes preservam batente, gatilhos e comandos remapeados',()=>mockInput(({root,pad})=>{
  const input=createInput(root);
  pad.axes[0]=-.5;pad.axes[2]=.5;
  near(input.read().steer,-stick(.5));
  assert.equal(input.read().orbit,.5);
  input.setSticks({steer:50,camera:150,dead:25});
  near(input.read().steer,-stick(.5,.25,.5));
  assert.equal(input.read().orbit,.75);
  pad.axes[0]=1;pad.axes[2]=.2;pad.buttons[7].value=.12;
  assert.equal(input.read().steer,1);
  assert.equal(input.read().orbit,0);
  near(input.read().throttle,pedal(.12));
  input.setBindings({gamepad:{left:['axis:3:-'],orbitRight:['axis:1:+']}});
  pad.axes=[0,.5,0,-.5];
  near(input.read().steer,-stick(.5,.25,.5));
  assert.equal(input.read().orbit,.75);
}));
