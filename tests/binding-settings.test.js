import test from 'node:test';
import assert from 'node:assert/strict';
import { bindBindingSettings } from '../src/binding-settings.js';
import { normalizeBindings } from '../src/bindings.js';
class El extends EventTarget{
  constructor(){super();this.children=[];this.attrs=new Map();this.dataset={};this.hidden=false;this.textContent='';}
  append(...children){this.children.push(...children);}
  setAttribute(k,v){this.attrs.set(k,v);}
  getAttribute(k){return this.attrs.get(k);}
  focus(){document.activeElement=this;}
}
function fire(target,type,values={}){
  const event=Object.assign(new Event(type,{cancelable:true}),values);
  target.dispatchEvent(event);return event;
}
test('menu separa dispositivos e cadastra, recusa conflito, limpa e restaura por dispositivo',()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  globalThis.window=new EventTarget();
  globalThis.document={createElement:()=>new El(),activeElement:null};
  let raf;
  const oldRAF=globalThis.requestAnimationFrame,oldCancelRAF=globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame=callback=>{raf=callback;return 1;};
  globalThis.cancelAnimationFrame=()=>{raf=null;};
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const pad={id:'gamepad',index:0,buttons:Array.from({length:18},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[pad]}});
  try{
    const ids=['binding-capture','capture-title','capture-help','capture-message','capture-mouse','capture-focus','capture-clear','capture-cancel','gamepad-status','touch-controls','keyboard-controls','gamepad-controls','keyboard-bindings','gamepad-bindings'];
    const elements=Object.fromEntries(ids.map(id=>[id,new El()]));
    const tabs=['touch','gamepad','keyboard'].map(device=>{
      const e=new El();e.dataset.controlDevice=device;e.setAttribute('aria-controls',device+'-controls');return e;
    });
    const dialog=new El();
    dialog.querySelector=selector=>elements[selector.slice(1)];
    dialog.querySelectorAll=()=>tabs;
    let saved=normalizeBindings();
    const settings=bindBindingSettings({dialog,initial:saved,onChange:next=>saved=next});
    assert.equal(settings.device,'touch');
    assert.equal(elements['keyboard-controls'].hidden,true);
    fire(tabs[2],'click');
    assert.equal(elements['keyboard-controls'].hidden,false);
    assert.equal(elements['touch-controls'].hidden,true);
    const firstRow=elements['keyboard-bindings'].children.find(el=>el.children[0]?.textContent==='Acelerar');
    fire(firstRow.children[1],'click');
    assert.equal(elements['binding-capture'].hidden,false);
    fire(dialog,'keydown',{code:'KeyS'});
    assert.match(elements['capture-message'].textContent,/Já atribuído/);
    assert.equal(saved.keyboard.accelerate[0],'key:KeyW');
    fire(dialog,'keydown',{code:'KeyI'});
    assert.equal(saved.keyboard.accelerate[0],'key:KeyI');
    assert.equal(elements['binding-capture'].hidden,true);
    assert.equal(firstRow.children[1].textContent,'I');
    fire(firstRow.children[1],'click');fire(elements['capture-mouse'],'pointerdown',{pointerType:'mouse',button:2});
    assert.equal(saved.keyboard.accelerate[0],'mouse:2');
    fire(firstRow.children[1],'click');fire(elements['capture-clear'],'click');
    assert.equal(saved.keyboard.accelerate[0],null);
    fire(tabs[1],'click');
    const gamepadRow=elements['gamepad-bindings'].children.find(el=>el.children[0]?.textContent==='Acelerar');
    fire(gamepadRow.children[1],'click');assert.ok(raf);
    pad.buttons[10].value=1;raf();
    assert.equal(saved.gamepad.accelerate[0],'button:10');
    assert.equal(elements['binding-capture'].hidden,true);
    settings.resetDevice();
    assert.equal(saved.gamepad.accelerate[0],'button:7');
    assert.equal(saved.keyboard.accelerate[0],null);
    fire(tabs[2],'click');fire(firstRow.children[1],'click');
    fire(dialog,'keydown',{code:'Escape'});
    assert.equal(elements['binding-capture'].hidden,true);
    assert.equal(saved.keyboard.accelerate[0],null);
    assert.equal(settings.resetDevice(),true);
    assert.equal(saved.keyboard.accelerate[0],'key:KeyW');
    fire(tabs[0],'click');assert.equal(settings.resetDevice(),false);
  }finally{
    globalThis.window=oldWindow;globalThis.document=oldDocument;
    globalThis.requestAnimationFrame=oldRAF;globalThis.cancelAnimationFrame=oldCancelRAF;
    if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;
  }
});
