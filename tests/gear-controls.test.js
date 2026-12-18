import test from 'node:test';
import assert from 'node:assert/strict';
import { bindGearSelector, gearFromKey } from '../src/gear-controls.js';
class Button extends EventTarget {
  constructor(gear){super();this.dataset={gear};this.attrs=new Map();}
  getAttribute(k){return this.attrs.get(k);}
  setAttribute(k,v){this.attrs.set(k,v);}
}
function fire(target,type,values={}){
  const event=Object.assign(new Event(type,{cancelable:true}),values);
  target.dispatchEvent(event);return event;
}
test('botões D/N/R/P e atalhos disparam uma seleção que se mantém no painel',()=>{
  const buttons=['D','N','R','P'].map(gear=>new Button(gear)),keys=new EventTarget();
  const calls=[];
  const controls=bindGearSelector({querySelectorAll:()=>buttons},gear=>{calls.push(gear);return true;},keys);
  controls.sync('D');assert.deepEqual(buttons.map(b=>b.getAttribute('aria-pressed')),['true','false','false','false']);
  fire(buttons[2],'click');assert.deepEqual(calls,['R']);
  controls.sync('R');assert.deepEqual(buttons.map(b=>b.getAttribute('aria-pressed')),['false','false','true','false']);
  const key=fire(keys,'keydown',{code:'Digit2'});assert.equal(key.defaultPrevented,true);
  fire(keys,'keydown',{code:'Digit2',repeat:true});
  fire(keys,'keydown',{code:'Digit1',ctrlKey:true});
  fire(keys,'keydown',{code:'Numpad1'});
  fire(buttons[3],'click');controls.sync('P');
  assert.deepEqual(buttons.map(b=>b.getAttribute('aria-pressed')),['false','false','false','true']);
  fire(keys,'keydown',{code:'KeyP'});fire(keys,'keydown',{code:'Digit4'});
  assert.deepEqual(calls,['R','N','D','P','P','P']);
  assert.equal(gearFromKey('KeyR'),null);
});
test('teclado não intercepta marcha quando controles estão pausados',()=>{
  const keys=new EventTarget();
  bindGearSelector({querySelectorAll:()=>[]},()=>false,keys);
  assert.equal(fire(keys,'keydown',{code:'Digit3'}).defaultPrevented,false);
});
