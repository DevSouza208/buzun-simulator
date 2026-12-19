import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundGearbox,engineProfileFor,cycleWave,createEngineAudio} from '../src/engine-audio.js';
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
    tick({gear:'D',speedKph:0,health:100});
    const clean=gains[0].gain.value;
    tick({gear:'D',speedKph:0,health:12});
    assert(gains[0].gain.value<clean*.5);
    tick({gear:'D',speedKph:0,health:100});
    assert(gains[0].gain.value>clean*.75);
    tick({health:0});assert.equal(gains[0].gain.value,0);
    tick({paused:true});assert.equal(gains[0].gain.value,0);
    assert(params.every(p=>Number.isFinite(p.value)));
    assert.equal(params.length,count);
  }
});

test('câmbio não caça marchas perto dos limites nem troca ao aliviar o pé',()=>{
  const box=createSoundGearbox(engineProfileFor({id:'sedan'}));
  const drive=(v,pedal=1)=>box.step(v/94,pedal,0,.04);
  drive(0);
  for(let i=0;i<120;i++)assert.equal(drive(i%2?31:28),0);
  for(let i=0;i<30;i++)drive(32);
  assert.equal(box.index,1);
  for(let i=0;i<160;i++)assert.equal(drive(i%2?24:26),0);
  for(let i=0;i<60;i++)assert.equal(drive(35,0),0);
  for(let i=0;i<30;i++)drive(7,0);
  assert.equal(box.index,0);
  box.reset();
  assert.equal(drive(83),0);
  assert.equal(box.index,3);
});

test('troca mais tarde com carga e subida, sem duplicar marchas',()=>{
  function shifts(pedal,grade){
    const box=createSoundGearbox(engineProfileFor({id:'sedan'}));
    const result=[];
    for(let i=0;i<=470;i++){
      const v=i/5;
      if(box.step(v/94,pedal,grade,.04))result.push(v);
    }
    return result;
  }
  const gentle=shifts(.25,0),full=shifts(1,0),hill=shifts(1,.08);
  for(const events of [gentle,full,hill])assert.equal(events.length,4);
  assert(full.every((v,i)=>v>gentle[i]&&v<hill[i]));
});
