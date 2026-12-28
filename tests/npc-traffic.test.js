import test from 'node:test';
import assert from 'node:assert/strict';
import {getOfficialNetwork} from '../src/official-roads.js';
import {buildTrafficGraph,createTrafficSimulation,lanePose,TRAFFIC_LIMITS} from '../src/npc-traffic.js';
import {lightAt} from '../src/traffic.js';
import {chunkAt,chunkKey} from '../src/chunks.js';
import {pointInConvex} from '../src/road-surface.js';
import {worldKphToGameKph} from '../src/driving.js';
const network=getOfficialNetwork(),graph=buildTrafficGraph(network);
const asphalt=(x,z)=>{const c=chunkAt(x,z);return (network.asphalt.get(chunkKey(c.x,c.z))??[]).some(e=>pointInConvex(e.polygon,x,z));};
const seedRandom=()=>{let seed=42;return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);};

test('faixas possuem sentidos, velocidades, conexões pavimentadas e alça conectada',()=>{
  assert.ok(graph.lanes.length>45&&graph.turns.length>40);
  for(const l of graph.lanes){
    for(const t of [0,l.length/2,l.length]){
      const p=lanePose(l,t);assert.ok(asphalt(p.x,p.z),l.id);
      assert.ok(Number.isFinite(p.yaw));
    }
    assert.ok(Math.abs(l.limit*3.6-TRAFFIC_LIMITS[l.road.kind])<.001);
  }
  for(const p of graph.turns){
    assert.ok(p.points.every(q=>[-.76,0,.76].every(d=>asphalt(q.x-q.tz*d,q.z+q.tx*d))));
    assert.ok(p.next.length);
  }
  const ramp=graph.lanes.find(l=>l.road.oneWay);
  assert.equal(ramp.dir,1);
  assert.ok(graph.lanes.some(l=>l.next.some(e=>e.to===ramp)));
  assert.equal(ramp.next[0].to.road.id,'road-2');
});

test('carro freia no vermelho, aguarda e avança no verde com seta na conversão',()=>{
  const lane=graph.lanes.find(l=>l.signal&&l.next.some(e=>e.to.kind==='turn'&&e.turn!==0)&&l.length>60);
  const edge=lane.next.find(e=>e.turn!==0),plan=lane.signal.plan,group=lane.signal.group;
  let red=0,green=0;while(lightAt(plan,group,red)!=='red')red++;while(lightAt(plan,group,green)!=='green')green++;
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(lane,lane.length-45,12);car.planned=edge;car.decision=1e6;car.prepared=true;
  let signaled=false;
  for(let i=0;i<160;i++){sim.step(.1,null,red);signaled||=car.signal===edge.turn;}
  assert.equal(car.lane,lane);
  assert.ok(car.speed<.2&&lane.length-car.t>=2);
  assert.ok(signaled);
  for(let i=0;i<250;i++)sim.step(.1,null,green);
  assert.notEqual(car.lane,lane);
});

test('motoristas preservam distância, freiam para lombada e não ultrapassam limite',()=>{
  const original=graph.lanes.find(l=>l.length>150&&l.next.length);
  const lane={...original,humps:[65]};
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(lane,12,0);car.decision=1e6;car.prepared=true;
  let slowed=false;for(let i=0;i<180;i++){sim.step(.1,null,0);if(car.lane===lane){
    assert.ok(car.speed<=lane.limit+.01);
    if(car.t>=62&&car.t<=68){slowed=true;assert.ok(worldKphToGameKph(car.speed*3.6)<15);}
  }}assert.ok(slowed);
  sim.clear();const lead=sim.addCar(lane,lane.length-6,0);lead.planned=null;lead.decision=1e6;lead.prepared=true;
  const follow=sim.addCar(lane,lane.length-50,10);follow.planned=null;follow.decision=1e6;follow.prepared=true;
  for(let i=0;i<180;i++)sim.step(.1,null,0);
  assert.ok(lead.t-follow.t>=3.8);
  assert.ok(follow.speed<.5&&lead.speed<.5);
});

test('simulação limitada, determinística e capaz de atravessar a praça sem acumular carros',()=>{
  const sim=createTrafficSimulation(graph,{maxCars:16,random:seedRandom()});
  const player={x:10,z:-555,yaw:0,speed:0};let turns=0,changes=0;sim.prime(player,140);
  for(let i=0;i<1800;i++){
    sim.update(.1,player,140,i*.1);
    assert.ok(sim.cars.length<=16);
    for(const c of sim.cars){
      assert.ok([c.x,c.z,c.yaw,c.speed].every(Number.isFinite));
      if(c.lane.kind==='turn'&&c.speed>1)turns++;
      if(c.change)changes++;
    }
  }
  assert.ok(turns>100&&changes>10);
  const before=sim.cars.map(c=>c.id);
  sim.update(.1,{x:750,z:0,yaw:0,speed:0},140,181);
  assert.ok(sim.cars.every(c=>!before.includes(c.id)));
  sim.clear();assert.equal(sim.cars.length,0);
});

test('alça da praça tem lombada física, placa PARE e espera obrigatória antes de entrar',async()=>{
  const {officialRoadBase,officialRoadSurfaceHeight,pointAtRoad,prepareOfficialRoadChunk,buildOfficialRoadChunk}=await import('../src/official-roads.js');
  const lane=graph.lanes.find(l=>l.road.oneWay),road=lane.road;
  assert.ok(Number.isFinite(road.stopS)&&Number.isFinite(road.humpS));
  assert.ok(road.humpS+8<road.stopS&&road.stopS<road.length-8);
  const p=pointAtRoad(road,road.humpS),rise=officialRoadSurfaceHeight(p.x,p.z,network)-officialRoadBase(p.x,p.z,network);
  assert.ok(rise>.12&&rise<.18);
  const signs=[...network.stopIndex.values()].flat();assert.equal(signs.length,1);assert.equal(signs[0].roadId,road.id);
  assert.equal(asphalt(signs[0].x,signs[0].z),false);
  const c=chunkAt(signs[0].x,signs[0].z),g=buildOfficialRoadChunk(prepareOfficialRoadChunk(c.x,c.z,network));
  assert.equal(g.stops.length,1);
  const sim=createTrafficSimulation(graph,{random:()=>.2}),car=sim.addCar(lane,15,8);car.decision=1e6;car.prepared=true;
  let waiting=0,passed=false;
  for(let i=0;i<300;i++){
    sim.step(.1,null,100);
    if(car.lane===lane&&car.t>=lane.stopAt-2.8&&car.t<=lane.stopAt-2.4&&car.speed<.15)waiting++;
    if(car.lane!==lane){passed=true;break;}
  }
  assert.ok(waiting>=9&&passed);
});

test('streaming de tráfego antecipa geração fora da neblina, inclusive acelerando',()=>{
  const sim=createTrafficSimulation(graph,{maxCars:16,random:seedRandom()});
  const visible=85;
  for(const kph of [0,40,90,140]){
    sim.clear();
    const player={x:-250,z:0,yaw:Math.PI/2,speed:kph/3.6};
    sim.update(0,player,140,0,visible);
    assert.ok(sim.cars.length>0);
    for(const car of sim.cars){
      const d=Math.hypot(car.x-player.x,car.z-player.z);
      assert.ok(d>visible+24);
      if(kph>40){assert.ok(car.x>player.x);assert.ok(d>visible+24+Math.min(160,kph/3.6*2));}
    }
  }
  sim.clear();const player={x:0,z:0,yaw:Math.PI/2,speed:0};
  sim.prime(player,140,visible);
  assert.ok(sim.cars.length>0&&sim.cars.some(c=>Math.hypot(c.x-player.x,c.z-player.z)<visible));
});

test('NPC sinaliza antes de ultrapassar obstáculo parado e volta à direita sem colidir',()=>{
  const outer=graph.lanes.find(l=>l.id==='road-0:1:1:1'),inner=outer.adjacent[0];
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(outer,100,15),player={...lanePose(outer,145),speed:0};
  car.decision=0;
  let leadTicks=0,started=false,passed=false,returned=false;
  for(let i=0;i<160;i++){
    sim.step(.1,player,0);
    if(!started&&car.signal===-1&&!car.change)leadTicks++;
    if(car.change?.to===inner)started=true;
    if(car.lane===inner&&car.t>150)passed=true;
    if(passed&&car.lane===outer)returned=true;
    assert.ok(Math.hypot(car.x-player.x,car.z-player.z)>1.7);
  }
  assert.ok(leadTicks>=8&&started&&passed&&returned);
});

test('NPC espera carro rápido passar antes de trocar de faixa, inclusive se precisar parar',()=>{
  const outer=graph.lanes.find(l=>l.id==='road-0:1:1:1'),inner=outer.adjacent[0];
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(outer,100,14),rear=sim.addCar(inner,65,32),player={...lanePose(outer,140),speed:0};
  car.decision=0;rear.decision=1e6;rear.prepared=true;
  let changed=false,waited=false;
  for(let i=0;i<110;i++){
    sim.step(.1,player,0);
    if(car.intent&&rear.t<=car.t+5)waited=true;
    if(!changed&&car.change){assert.ok(rear.t>car.t+5);changed=true;}
  }
  assert.ok(waited&&changed&&car.t>145);
});

test('NPC escolhe manobra local e mantém a conversão escolhida após alinhar a faixa',()=>{
  const outer=graph.lanes.find(l=>l.id==='road-0:1:1:1'),inner=outer.adjacent[0];
  const sim=createTrafficSimulation(graph,{random:()=>.2}),car=sim.addCar(outer,outer.length-115,13);
  car.decision=0;
  let chosen=null;
  for(let i=0;i<60;i++){
    sim.step(.1,null,0);
    if(car.intent)chosen=car.intent.edge;
    if(car.lane===inner)break;
  }
  assert.ok(chosen&&chosen.turn===-1);
  assert.equal(car.lane,inner);
  assert.equal(car.planned,chosen);
});

test('cruzamento sem semáforo dá passagem ao primeiro e impede movimentos conflitantes simultâneos',()=>{
  const a=graph.lanes.find(l=>l.next.some(e=>e.to.kind==='turn'&&e.to.conflicts.size));
  const ea=a.next.find(e=>e.to.kind==='turn'&&e.to.conflicts.size);
  const b=graph.lanes.find(l=>l.road!==a.road&&l.next.some(e=>ea.to.conflicts.has(e.to.id)));
  assert.ok(b);
  const eb=b.next.find(e=>ea.to.conflicts.has(e.to.id)),la={...a,signal:null},lb={...b,signal:null};
  const sim=createTrafficSimulation(graph,{random:()=>.2}),first=sim.addCar(la,la.length-3,0);
  first.planned=ea;first.decision=1e6;first.prepared=true;
  sim.step(.1,null,0);
  const second=sim.addCar(lb,lb.length-3,0);second.planned=eb;second.decision=1e6;second.prepared=true;
  let firstEntry=false,secondEntry=false;
  for(let i=0;i<200;i++){
    sim.step(.1,null,0);
    if(first.lane===ea.to)firstEntry=true;
    if(second.lane===eb.to){assert.ok(firstEntry);secondEntry=true;}
    assert.ok(!(first.lane===ea.to&&second.lane===eb.to));
  }
  assert.ok(firstEntry&&secondEntry);
});

test('duas pontas de avenida e dois retornos centrais completam todas as faixas da malha',()=>{
  assert.equal(network.turnarounds.length,2);
  assert.equal(network.medianTurnarounds.length,2);
  assert.equal(graph.turns.filter(p=>p.uturn&&!p.median).length,4);
  assert.equal(graph.turns.filter(p=>p.median).length,4);
  assert.ok(graph.lanes.every(l=>l.next.length));
  // Include legal adjacent-lane changes: every direction can eventually
  // reach every other direction via the existing street network.
  for(const root of graph.lanes){
    const visited=new Set([root]),queue=[root];
    for(const l of queue)for(const next of [...l.next.map(e=>e.to),...l.adjacent??[]])
      if(!visited.has(next)){visited.add(next);queue.push(next);}
    assert.ok(graph.lanes.every(l=>visited.has(l)),root.id);
  }
});

test('NPC percorre cada retorno terminal sem desaparecer nem sair do asfalto',()=>{
  for(const lane of graph.lanes.filter(l=>l.next.some(e=>e.to.uturn&&!e.to.median))){
    const edge=lane.next.find(e=>e.to.uturn),sim=createTrafficSimulation(graph,{random:()=>.2}),car=sim.addCar(lane,lane.length-4,2);
    car.planned=edge;car.decision=1e6;car.prepared=true;
    let entered=false,exited=false;
    for(let i=0;i<250;i++){
      sim.step(.1,null,0);
      assert.equal(sim.cars[0],car);
      assert.ok(asphalt(car.x,car.z));
      if(car.lane===edge.to){entered=true;assert.equal(car.signal,-1);}
      if(car.lane===edge.to.next[0].to){exited=true;break;}
    }
    assert.ok(entered&&exited,lane.id);
  }
});

test('retorno no canteiro espera tráfego contrário passar e não cria bloqueio mútuo',()=>{
  const incoming=graph.lanes.find(l=>l.next.some(e=>e.to.node==='median-return-0'&&e.to.median)&&l.dir===1);
  const e=incoming.next.find(e=>e.to.median),exit=e.to.next[0].to;
  const opposing=graph.lanes.find(l=>l.next.some(e=>e.to===exit));
  const sim=createTrafficSimulation(graph,{random:()=>.2}),car=sim.addCar(incoming,incoming.length-3,0),other=sim.addCar(opposing,1,12);
  car.planned=e;car.decision=1e6;car.prepared=true;other.planned=opposing.next.find(e=>e.to===exit);other.decision=1e6;other.prepared=true;
  let passed=false,turned=false;
  for(let i=0;i<250;i++){
    sim.step(.1,null,0);
    if(other.lane===exit&&other.t>12)passed=true;
    if(car.lane===e.to){assert.ok(passed);turned=true;break;}
  }
  assert.ok(turned);
  // Vehicles from opposite directions that both want to turn must take
  // turns instead of blocking the opening indefinitely.
  const pair=graph.lanes.filter(l=>l.next.some(e=>e.to.node==='median-return-0'&&e.to.median));
  sim.clear();
  const cars=pair.map(l=>{const c=sim.addCar(l,l.length-5,0);c.planned=l.next.find(e=>e.to.median);c.decision=1e6;c.prepared=true;return c;});
  const entered=new Set();
  for(let i=0;i<300;i++){sim.step(.1,null,0);for(const c of cars)if(c.lane.median)entered.add(c.id);}
  assert.equal(entered.size,2);
});

test('Praça da Luz: fila no verde atravessa enquanto a alça aguarda no PARE e depois entra',()=>{
  const ramp=graph.lanes.find(l=>l.road.oneWay),exit=ramp.next[0].to;
  const main=graph.lanes.find(l=>l.signal&&l.road.id==='road-9'&&l.next.some(e=>e.to.next[0]?.to===exit));
  const edge=main.next.find(e=>e.to.next[0]?.to===exit);
  let green=0;while(lightAt(main.signal.plan,main.signal.group,green)!=='green')green++;
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const first=sim.addCar(main,main.length-3,0),second=sim.addCar(main,main.length-10,0);
  const entry=sim.addCar(ramp,ramp.stopAt-2.6,0);
  for(const c of [first,second]){c.planned=edge;c.decision=1e6;c.prepared=true;}entry.decision=1e6;entry.prepared=true;
  let firstPassed=false,secondPassed=false,rampPassed=false,halted=false;
  for(let i=0;i<260;i++){
    sim.step(.1,null,green);
    if(entry.lane===ramp&&entry.speed<.1&&entry.stopSatisfied)halted=true;
    if(first.lane===exit)firstPassed=true;
    if(second.lane===exit)secondPassed=true;
    if(entry.lane!==ramp){assert.ok(firstPassed&&secondPassed);rampPassed=true;break;}
  }
  assert.ok(halted&&rampPassed&&!sim.cars.some(c=>c.crash));
  assert.ok(edge.to.duration<12,'não aplicar velocidade da curva mais apertada à travessia toda');
});

test('verde decidido antes da faixa permite avançar no amarelo sem parar; amarelo inicial exige parada',()=>{
  const lane=graph.lanes.find(l=>l.id==='road-0:1:1:1');
  const edge=lane.next.find(e=>e.to.kind==='turn'&&!e.turn);
  const {plan,group}=lane.signal;
  const phaseStart=plan.groups.indexOf(group)*19-plan.offset;
  const green=phaseStart+14.8,yellow=phaseStart+15.1,red=phaseStart+18.1;
  assert.equal(lightAt(plan,group,green),'green');
  assert.equal(lightAt(plan,group,yellow),'yellow');
  const run=(initial)=>{
    const sim=createTrafficSimulation(graph,{random:()=>.2});
    const car=sim.addCar(lane,lane.length-18,lane.limit*.83);car.planned=edge;car.prepared=true;car.decision=1e6;
    sim.step(.1,null,initial);
    let minSpeed=car.speed;
    for(let i=0;i<27;i++){sim.step(.1,null,yellow);minSpeed=Math.min(minSpeed,car.speed);}
    return {sim,car,minSpeed};
  };
  const committed=run(green);
  assert.notEqual(committed.car.lane,lane);
  assert.ok(committed.minSpeed>8);
  const waiting=run(yellow);
  assert.equal(waiting.car.lane,lane);
  for(let i=0;i<30;i++)waiting.sim.step(.1,null,red);
  assert.equal(waiting.car.lane,lane);
  assert.ok(waiting.car.speed<.2&&lane.length-waiting.car.t>=2);
  for(let i=0;i<50;i++)waiting.sim.step(.1,null,green);
  assert.notEqual(waiting.car.lane,lane);
});

test('conversão escolhida e seta acionada antes de chegar ao cruzamento sem esperar timer aleatório',()=>{
  const outer=graph.lanes.find(l=>l.id==='road-0:1:1:1');
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(outer,outer.length-150,17);
  car.decision=10;
  const {plan,group}=outer.signal;
  const green=plan.groups.indexOf(group)*19-plan.offset+1;
  sim.step(.1,null,green);
  assert.ok(car.prepared&&car.intent?.edge.turn===-1);
  assert.equal(car.signal,-1);
  let arrived=false,indicated=false,minSpeed=Infinity;
  for(let i=0;i<150;i++){
    if(car.lane.kind==='lane'&&car.planned?.turn===-1&&car.signal===-1&&car.lane.length-car.t>30)indicated=true;
    sim.step(.1,null,green);
    minSpeed=Math.min(minSpeed,car.speed);
    if(car.lane.kind==='turn'){arrived=true;assert.equal(car.lane.turn,-1);break;}
  }
  assert.ok(arrived&&indicated&&minSpeed>1);
});

test('via livre no verde não exige parada nem quebra compromisso entrando no vermelho',()=>{
  const lane=graph.lanes.find(l=>l.id==='road-0:1:1:1');
  const edge=lane.next.find(e=>e.to.kind==='turn'&&!e.turn),{plan,group}=lane.signal;
  const start=plan.groups.indexOf(group)*19-plan.offset;
  const sim=createTrafficSimulation(graph,{random:()=>.2});
  const car=sim.addCar(lane,lane.length-65,lane.limit*.83);car.planned=edge;car.prepared=true;car.decision=1e6;
  let min=Infinity;
  for(let i=0;i<80&&car.lane===lane;i++){sim.step(.1,null,start+3);min=Math.min(min,car.speed);}
  assert.equal(car.lane,edge.to);assert.ok(min>8);
  sim.clear();
  const late=sim.addCar(lane,lane.length-18,lane.limit*.83);late.planned=edge;late.prepared=true;late.decision=1e6;
  sim.step(.1,null,start+14.9);assert.ok(late.signalCheck?.go);
  for(let i=0;i<70;i++)sim.step(.1,null,start+18.5);
  assert.equal(late.lane,lane);assert.ok(late.speed<.2);
});
