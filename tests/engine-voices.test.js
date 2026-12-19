import test from 'node:test';
import assert from 'node:assert/strict';
import {engineProfileFor,cycleWave,createEngineAudio} from '../src/engine-audio.js';
import {VEHICLE_CATALOG} from '../src/vehicle-catalog.js';

test('cada motor tem pulsos no ritmo do número de cilindros',()=>{
  for(const vehicle of VEHICLE_CATALOG){
    const p=engineProfileFor(vehicle);
    const {real,imag}=cycleWave(p);
    assert.equal(real[0],0);
    assert(real[p.cylinders]>.3,vehicle.id);
    assert([...real,...imag].every(Number.isFinite));
    assert(p.max>p.idle);
  }
});

test('troca de carro, rotação e pausa reutilizam o grafo',()=>{
  const params=[],osc=[],gains=[];
  const param=()=>{
    const p={value:0,setTargetAtTime(v){this.value=v},setValueAtTime(v){this.value=v},cancelScheduledValues(){}};
    params.push(p);return p;
  };
  const node=()=>({connect(){},start(){}});
  class Context{
    constructor(){this.sampleRate=44100;this.state='running';this.currentTime=1;Context.ctx=this}
    resume(){return Promise.resolve()}
    createGain(){const n={...node(),gain:param()};gains.push(n);return n}
    createDynamicsCompressor(){return {...node(),threshold:param(),ratio:param()}}
    createWaveShaper(){return node()}
    createBiquadFilter(){return {...node(),frequency:param(),gain:param(),Q:param()}}
    createOscillator(){const n={...node(),frequency:param(),detune:param(),setPeriodicWave(w){this.wave=w}};osc.push(n);return n}
    createPeriodicWave(real,imag){return {real,imag}}
    createBuffer(){return {getChannelData:()=>new Float32Array(44100)}}
    createBufferSource(){return node()}
  }
  globalThis.window={AudioContext:Context,addEventListener(){}};
  globalThis.document={hidden:false,addEventListener(){}};
  const engine=createEngineAudio();engine.unlock();
  const tick=state=>{Context.ctx.currentTime+=.04;engine.update(state)};
  const count=params.length;
  for(const vehicle of VEHICLE_CATALOG){
    engine.setVehicle(vehicle);
    const p=engine.profile,divisor=p.twoStroke?60:120;
    tick({gear:'D',speedKph:0});
    assert.equal(osc[0].frequency.value,p.idle/divisor);
    let drops=0,last=0;
    for(let i=0;i<=300;i++){
      tick({gear:'D',speedKph:vehicle.performance.maxKph*i/300,throttle:1});
      const hz=osc[0].frequency.value;
      if(hz<last) drops++;
      last=hz;
      assert(hz>=p.idle/divisor&&hz<=p.max/divisor);
      assert(gains[0].gain.value>0&&gains[0].gain.value<=.14);
    }
    assert(p.gears===1?drops===0:drops>=p.gears-1,vehicle.id);
    for(const gear of ['R','N','P','D'])tick({gear,throttle:.4,brake:.2,speedKph:15});
    tick({paused:true});assert.equal(gains[0].gain.value,0);
    assert(params.every(p=>Number.isFinite(p.value)));
    assert.equal(params.length,count);
  }
});
