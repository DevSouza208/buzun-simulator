import test from 'node:test';
import assert from 'node:assert/strict';
import {collisionBody,resolveVehicleContact,contactBetween} from '../src/vehicle-collision.js';
import {getOfficialNetwork} from '../src/official-roads.js';
import {buildTrafficGraph,createTrafficSimulation,lanePose} from '../src/npc-traffic.js';
import {createVehicleState,stepVehicle} from '../src/driving.js';
const graph=buildTrafficGraph(getOfficialNetwork());
const lane=graph.lanes.find(l=>l.id==='road-0:1:1:1');
const make=(random=()=>.2)=>createTrafficSimulation(graph,{random});
const pose=(t)=>lanePose(lane,t);

test('impacto traseiro troca impulso entre massas e separa os carros',()=>{
  const a=collisionBody({x:0,z:0,yaw:0},0,-20),b=collisionBody({x:0,z:-3.7,yaw:0},0,0);
  const initial=a.mass*a.vz+b.mass*b.vz;
  const hit=resolveVehicleContact(a,b);
  assert.ok(hit.closing>19&&b.vz<-8&&a.vz<0&&a.vz>-20);
  assert.ok(Math.abs(initial-a.mass*a.vz-b.mass*b.vz)<1e-6);
  assert.equal(contactBetween(a,b),null);
});

test('batida lateral fora do centro gera rotação e não cria energia',()=>{
  const a=collisionBody({x:-2.5,z:-1.3,yaw:Math.PI/2},18,0);
  const b=collisionBody({x:0,z:0,yaw:0},0,0);
  const energy=o=>o.mass*(o.vx**2+o.vz**2)/2+o.omega**2/(2*o.invInertia);
  const before=energy(a)+energy(b),hit=resolveVehicleContact(a,b);
  assert.ok(hit&&hit.closing>10&&b.vx>0);
  assert.ok(Math.abs(b.omega)>.1);
  assert.ok(energy(a)+energy(b)<=before+1e-6);
  assert.equal(contactBetween(a,b),null);
});

test('jogador bate no NPC, que desliza, perde saúde e retoma a viagem se ainda funciona',()=>{
  const sim=make(),c=sim.addCar(lane,100,0),p=createVehicleState({...pose(96.4),gear:'D',speed:12});
  const x=c.x,z=c.z,impact=sim.physicsStep(p,1/120);
  assert.ok(impact>30&&p.speed>0&&p.speed<12&&c.speed>5&&c.crash);
  let recovering=false,resumed=false;
  for(let i=0;i<1400;i++){
    const old={x:c.x,z:c.z};
    stepVehicle(p,{brake:1},1/120);sim.physicsStep(p,1/120);
    assert.ok(Math.hypot(c.x-old.x,c.z-old.z)<.6,'sem teleporte na física');
    if(c.crash?.recovery)recovering=true;
    if(i%12===0)sim.step(.1,p,0);
    if(!c.crash&&c.speed>3){resumed=true;break;}
  }
  assert.ok(Math.hypot(c.x-x,c.z-z)>5&&c.health>0&&c.health<100&&recovering&&resumed);
});

test('carro com impulso empurra outro NPC e respeita obstáculo estático',()=>{
  const sim=make(),first=sim.addCar(lane,100,0),second=sim.addCar(lane,105,0);
  const player=createVehicleState({...pose(96.4),gear:'D',speed:15}),wall=pose(110).x;
  const valid=p=>p.x<=wall;
  sim.physicsStep(player,1/120,valid);
  for(let i=0;i<360;i++)sim.physicsStep(null,1/120,valid);
  assert.ok(first.health<100&&second.health<100);
  assert.ok(second.x>pose(105).x&&second.x<=wall+.001);
  assert.ok([first.x,first.z,first.yaw,second.x,second.z,second.yaw].every(Number.isFinite));
});

test('impacto lateral desloca e gira jogador estacionado, com atrito até parar',()=>{
  const sim=make(),c=sim.addCar(lane,100,15),point=pose(100);
  const player=createVehicleState({x:point.x+1.4,z:point.z+.7,yaw:0,gear:'P'});
  const original={x:player.x,z:player.z,yaw:player.yaw};
  assert.ok(sim.physicsStep(player,1/120)>0);
  assert.ok(c.crash&&Math.hypot(player.impactVx,player.impactVz)>0);
  for(let i=0;i<360;i++){stepVehicle(player,{},1/120);sim.physicsStep(player,1/120);}
  assert.ok(Math.hypot(player.x-original.x,player.z-original.z)>.5);
  assert.ok(Math.abs(player.yaw-original.yaw)>.03);
  assert.ok(Math.hypot(player.impactVx,player.impactVz)<.1);
});


test('batida lateral desloca o NPC, que manobra lentamente e retoma uma faixa',()=>{
  const sim=make(),c=sim.addCar(lane,100,0),q=pose(100);
  const p=createVehicleState({x:q.x-.9,z:q.z+2.6,yaw:0,gear:'D',speed:4});
  assert.ok(sim.physicsStep(p,1/120)>4&&c.crash&&!c.crash.severe);
  let turned=false,resumed=false;
  for(let i=0;i<2200;i++){
    stepVehicle(p,{brake:1},1/120);sim.physicsStep(p,1/120);
    if(c.crash?.recovery)turned=true;
    if(i%12===0)sim.step(.1,p,0);
    if(!c.crash&&c.speed>3){resumed=true;break;}
  }
  assert.ok(turned&&resumed&&c.health>0);
});
test('somente NPC sem saúde fica definitivamente imobilizado após colisão',()=>{
  const sim=make(),c=sim.addCar(lane,100,0),p=createVehicleState({...pose(96.4),gear:'D',speed:40});
  assert.ok(sim.physicsStep(p,1/120)>100);
  for(let i=0;i<1800;i++)sim.physicsStep(null,1/120);
  assert.equal(c.health,0);assert.ok(c.crash?.severe&&c.speed<.1&&!c.crash.recovery);
});
