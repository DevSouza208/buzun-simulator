import test from 'node:test';
import assert from 'node:assert/strict';
import { ROAD, ROAD_WIDTH, ROAD_LIFT, SPAWN, elevation, terrainHeight, drivingHeight, distanceToRoad, isOnRoad,
  roadLength, pointOnSegment, pointOnRoad, sampleRoadRange } from '../src/world.js';
import { sampleVehicleGround } from '../src/vehicle-ground.js';
import { createVehicleState, stepVehicle, FIXED_STEP } from '../src/driving.js';
const close = (actual, expected, tolerance=1e-8) => assert.ok(Math.abs(actual-expected) <= tolerance, actual+' != '+expected);
test('quatro retas e quatro arcos têm juntas contínuas em posição e tangente', () => {
  assert.equal(ROAD.segments.filter(s => s.type==='line').length,4);
  assert.equal(ROAD.segments.filter(s => s.type==='arc').length,4);
  for (let i=0;i<ROAD.segments.length;i++) {
    const a=ROAD.segments[i], b=ROAD.segments[(i+1)%ROAD.segments.length];
    const p=pointOnSegment(a,a.length), q=pointOnSegment(b,0);
    for (const key of ['x','z','tx','tz']) close(p[key],q[key]);
  }
  close(roadLength(ROAD),288+24*Math.PI);
});
test('amostras do circuito seguem o eixo e retornam ao início', () => {
  const length=roadLength(ROAD);
  const samples=sampleRoadRange(ROAD,0,length);
  for (const p of samples) close(distanceToRoad(p.x,p.z),0);
  for (let i=1;i<samples.length;i++) {
    assert.ok(Math.hypot(samples[i].x-samples[i-1].x,samples[i].z-samples[i-1].z) <= .500001);
  }
  assert.deepEqual(pointOnRoad(ROAD,0),pointOnRoad(ROAD,length));
});
test('spawn está dentro da faixa da direita e as bordas mantêm a largura', () => {
  assert.ok(isOnRoad(SPAWN.x,SPAWN.z));
  assert.ok(SPAWN.x > -48);
  close(distanceToRoad(SPAWN.x,SPAWN.z), ROAD_WIDTH/4);
  assert.equal(isOnRoad(0,0),false);
  close(drivingHeight(SPAWN.x,SPAWN.z),terrainHeight(SPAWN.x,SPAWN.z)+ROAD_LIFT);
});
test('terreno sobe de zero a seis metros e retorna suavemente ao plano', () => {
  close(elevation(-48,35),0);
  close(elevation(-48,-40),6);
  close(elevation(-48,0),3);
  close(elevation(-48,-120),0);
  close(elevation(150,-48),0);
  for (let z=-40;z<35;z++) assert.ok(elevation(-48,z)>=elevation(-48,z+1));
});
test('consulta de altura usa os mesmos triângulos dos chunks', () => {
  close(terrainHeight(-48,0),elevation(-48,0));
  close(terrainHeight(-48.75,-.7),elevation(-49,-1)+.25*(elevation(-48,-1)-elevation(-49,-1))+.3*(elevation(-49,0)-elevation(-49,-1)));
  // Na faixa central, o relevo depende exclusivamente de Z, inclusive nas bordas.
  for(const z of [-32,-.7,0,3.5,32]) close(terrainHeight(-32-.000001,z),terrainHeight(-32+.000001,z));
});
test('plano das quatro rodas reconhece aclive, declive e inclinação lateral', () => {
  const slope=(x,z)=>.2*x-.1*z+5;
  const pose=sampleVehicleGround({x:0,z:0,yaw:0},slope);
  close(pose.height,5);close(pose.grade,.1);close(pose.crossSlope,.2);
  const reverse=sampleVehicleGround({x:0,z:0,yaw:Math.PI},slope);
  close(reverse.grade,-.1);close(reverse.crossSlope,-.2);
  assert.ok(sampleVehicleGround({x:-48,z:0,yaw:0},terrainHeight).grade>0);
  assert.ok(sampleVehicleGround({x:48,z:0,yaw:Math.PI},terrainHeight).grade<0);
});
test('gravidade resiste à subida, auxilia na descida, mantém retenção parado e não altera plano', () => {
  const states=[createVehicleState(),createVehicleState(),createVehicleState()];
  for(let i=0;i<120;i++){
    stepVehicle(states[0],{throttle:1},FIXED_STEP,.15);
    stepVehicle(states[1],{throttle:1},FIXED_STEP,0);
    stepVehicle(states[2],{throttle:1},FIXED_STEP,-.15);
  }
  assert.ok(states[0].speed<states[1].speed && states[1].speed<states[2].speed);
  const stopped=createVehicleState();
  for(let i=0;i<120;i++) stepVehicle(stopped,{},FIXED_STEP,-.15);
  assert.equal(stopped.speed,0);
  assert.equal(stopped.z,0);
});
