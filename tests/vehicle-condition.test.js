import test from 'node:test';
import assert from 'node:assert/strict';
import {createCondition,immobilize,humpAtAxle} from '../src/vehicle-condition.js';
import {createImpactAudio} from '../src/impact-audio.js';

test('impacto depende da velocidade, acumula e imobiliza',()=>{
  const car=createCondition();
  car.impact(3);
  assert.equal(car.health,100);
  car.impact(20);
  const first=100-car.health;
  car.impact(80);
  assert(car.health<100-2*first && car.power<1);
  car.impact(80);
  assert(car.broken && car.health===0 && car.power===0);
  const player={speed:10,gear:'D'};
  immobilize(player);
  assert.equal(player.gear,'P');
  assert.equal(player.speed,0);
  assert.equal(createCondition().health,100);
});

test('eixo dianteiro e traseiro localizam a mesma lombada sem dano duplicado',()=>{
  const h={x:8,z:8,tx:0,tz:1,half:3,halfLength:2};
  const idx=new Map([['0,0',[h]]]);
  const p={x:8,z:11,yaw:0,speed:10,vehicle:{wheelbase:2.4}};
  assert.equal(humpAtAxle(p,idx),h);
  assert.equal(humpAtAxle({...p,x:12},idx),null);
  assert.equal(humpAtAxle({...p,z:5,speed:-10},idx),h);
  const car=createCondition();
  car.step(.01,20,false,h);
  assert.equal(car.health,100);
  car.step(1,20,false,null);
  for(let i=0;i<40;i++)car.step(.01,40,false,h);
  assert.equal(car.health,96);
  car.step(.5,40,false,null);
  car.step(.01,40,false,h);
  assert.equal(car.health,92);
});

test('máxima tem tolerância, resfriamento e desgaste independente do FPS',()=>{
  for(const hz of [30,60,120]){
    const car=createCondition();
    const run=(seconds,full)=>{for(let i=0;i<hz*seconds;i++)car.step(1/hz,94,full,null)};
    run(4,true);assert.equal(car.health,100);
    run(2,false);assert.equal(car.warning,'');
    run(7,true);assert(Math.abs(car.health-97)<.06);
    run(70,true);assert(car.broken);
  }
});

test('impacto e suspensão têm camadas diferentes, sem disparar a cada quadro',()=>{
  const play=createImpactAudio();
  let count=0;
  const ctx={state:'running',currentTime:1,sampleRate:44100,
    createBuffer:()=>({getChannelData:()=>new Float32Array(44100)}),
    createBufferSource:()=>({connect(){},start(){count++}}),
    createBiquadFilter:()=>({connect(){},frequency:{},Q:{}}),
    createGain:()=>({connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}})};
  play(ctx,75,1);play(ctx,75,1);assert.equal(count,7);
  ctx.currentTime+=1;play(ctx,30,1,true);assert.equal(count,9);
  ctx.currentTime+=1;play(ctx,60,0);assert.equal(count,9);
});
