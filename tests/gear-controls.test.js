import test from 'node:test';
import assert from 'node:assert/strict';
import { bindGearSelector } from '../src/gear-controls.js';
class Button extends EventTarget {
  constructor(gear){super();this.dataset={gear};this.attrs=new Map();}
  getAttribute(k){return this.attrs.get(k);}
  setAttribute(k,v){this.attrs.set(k,v);}
}
test('botões D/N/R/P disparam seleção que se mantém no painel',()=>{
  const buttons=['D','N','R','P'].map(gear=>new Button(gear));
  const calls=[];
  const controls=bindGearSelector({querySelectorAll:()=>buttons},gear=>calls.push(gear));
  controls.sync('D');assert.deepEqual(buttons.map(b=>b.getAttribute('aria-pressed')),['true','false','false','false']);
  buttons[2].dispatchEvent(new Event('click'));assert.deepEqual(calls,['R']);
  controls.sync('R');assert.deepEqual(buttons.map(b=>b.getAttribute('aria-pressed')),['false','false','true','false']);
  buttons[3].dispatchEvent(new Event('click'));controls.sync('P');
  assert.deepEqual(buttons.map(b=>b.getAttribute('aria-pressed')),['false','false','false','true']);
  assert.deepEqual(calls,['R','P']);
});
