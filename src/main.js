import {createNpcTraffic} from './npc-traffic-render.js?v=0.0.188';
import {resolveCameraArm} from './camera-collision.js?v=0.0.188';
import {contactShade} from './shading.js?v=0.0.188';
import { calmFraming, adjustCameraFraming, bodyMotion, bodyPivotOffset, chaseMotion, chaseVertical } from './comfort.js?v=0.0.188';
import {seafrontMaterials} from './seafront-materials.js?v=0.0.188';
import {createFrustumCulling} from './frustum-culling.js?v=0.0.188';
import {bindGraphics,createGraphics} from './graphics.js?v=0.0.188';
import {bindMainMenu} from './menu.js?v=0.0.188';
import {createEngineSmoke} from './engine-smoke.js?v=0.0.188';
import {createCondition,humpAtAxle,immobilize} from './vehicle-condition.js?v=0.0.188';
import {createImpactAudio} from './impact-audio.js?v=0.0.188';
import { attachVehicleLights } from './vehicle-lights.js?v=0.0.188';
import {attachWalks} from './walk-network.js?v=0.0.188';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { createKitCar, disposeCar } from './kit-car.js?v=0.0.188';
import { DEFAULT_VEHICLE, PROTOTYPE_VEHICLE } from './vehicle-catalog.js?v=0.0.188';
import { bindGarage } from './garage.js?v=0.0.188';
import { createCar } from './car.js?v=0.0.188';
import { createInput } from './input.js?v=0.0.188';
import { createTerrain } from './terrain.js?v=0.0.188';
import { createTrafficLayout } from './traffic.js?v=0.0.188';
import { createCityLayout, indexCity, stopAtBuilding, cityGroundHeight, collidesWithCity } from './city-layout.js?v=0.0.188';
import { createCity } from './city.js?v=0.0.188';
import { createRoads } from './roads.js?v=0.0.188';
import { SPAWN as TEST_SPAWN, elevation as testElevation, terrainHeight as testTerrainHeight, drivingHeight as testDrivingHeight } from './world.js?v=0.0.188';
import { sampleVehicleGround,wheelRollAngle } from './vehicle-ground.js?v=0.0.188';
import { CHUNK_SIZE,chunkAt,pumpChunkStreams } from './chunks.js?v=0.0.188';
import { bindSettings, getRenderDistance, getControls, getAudioSettings, getInvertCameraX, getCameraFraming } from './settings.js?v=0.0.188';
import { createVehicleState, steeringLimit, ackermannAngle, stepVehicle, MAX_FORWARD_SPEED, forwardSpeedLimit, reverseSpeedLimit, FIXED_STEP, gameKphToWorldKph, worldKphToGameKph, TRAVEL_SCALE, selectGear, GEARS } from './driving.js?v=0.0.188';
import { getBindings,bindingLabel,findBinding,activeGamepad,actionValue,gamepadValue } from './bindings.js?v=0.0.188';
import { bindGearSelector } from './gear-controls.js?v=0.0.188';
import { createEngineAudio } from './engine-audio.js?v=0.0.188';
import { createFixedClock, createFrameMeter, chaseFraming, createTravelMeter } from './frame-timing.js?v=0.0.188';

import { SEA_LEVEL, officialColorAt, readMapSelection } from './official-map.js?v=0.0.188';
import { getOfficialNetwork, getRoadMapSpawn, canDriveRoadMap, stopAtRoadMapBoundary } from './official-roads.js?v=0.0.188';
import {createEdits,readEdits,emptyEdits,storageKey} from './map-edits.js?v=0.0.188';
import {bindEditor} from './editor.js?v=0.0.188';
import {beachfrontLots,officialCityElevation,officialCityTerrainHeight} from './official-city-layout.js?v=0.0.188';
import { createOfficialRoadRender } from './official-road-render.js?v=0.0.188';
import { bindNavigationMap } from './navigation-map.js?v=0.0.188';
import { bindMapPicker } from './map-picker.js?v=0.0.188';
import { createDayClock } from './day-night.js?v=0.0.188';
import { createSkyRenderer } from './sky-render.js?v=0.0.188';
import { bindDebugTerminal } from './debug-terminal.js?v=0.0.188';

const selection=readMapSelection(location.search);
const official=selection.id==='official';
const officialNetwork=official?getOfficialNetwork():null;
const SPAWN=official?getRoadMapSpawn(selection.spawn,officialNetwork):TEST_SPAWN;
let stored=emptyEdits(),editor=null;
if(official)try{const raw=localStorage.getItem(storageKey);if(raw)stored=readEdits(raw);}catch(e){console.warn('Edições locais indisponíveis',e);}
const edits=official?createEdits(beachfrontLots(officialNetwork),officialNetwork,stored):null;
let cityIndex=edits?.index;
const elevation=official?((x,z)=>officialCityElevation(x,z,cityIndex,officialNetwork)):testElevation;
const terrainHeight=official?((x,z)=>officialCityTerrainHeight(x,z,cityIndex,officialNetwork)):testTerrainHeight;

if(official)attachWalks(officialNetwork,cityIndex,terrainHeight,elevation);
const $ = id => document.getElementById(id);
const canvas = $('game');
// Safari/iOS também usa seleção nativa e callout por toque longo.
document.addEventListener('selectstart', event => {if(!event.target.closest?.('#terminal-dialog input'))event.preventDefault();});
document.addEventListener('contextmenu', event => {
  if (event.target.closest?.('#game, .touch, .topbar')) event.preventDefault();
});
canvas.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
canvas.addEventListener('touchmove', event => event.preventDefault(), { passive: false });
const scene = new THREE.Scene();
const sky = '#b9d5dd';
scene.background = new THREE.Color(sky);
scene.fog = new THREE.Fog(sky, 120, 310);
const hemisphere=new THREE.HemisphereLight('#fff6e5', '#778a77', 2.3);
scene.add(hemisphere);

const sun = new THREE.DirectionalLight('#fff0d2', 2.1);
sun.position.set(-12, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 65 });
sun.shadow.bias = -.0002;
sun.shadow.normalBias = .025;
scene.add(sun, sun.target);

const mobile = matchMedia('(pointer: coarse)').matches;
const maxPixelRatio = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);
let renderScale = Math.min(maxPixelRatio, mobile ? 1.25 : maxPixelRatio);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(renderScale);
if (mobile) sun.shadow.mapSize.set(512,512);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.info.autoReset=false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(60, 1, .1, 400);
const hdr=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
const graphics=bindGraphics(mobile,hdr);
const dayClock=createDayClock();
let lightAmount=0,braking=false;
let nightAmount=0,manualLight=null;
const lightButton=document.querySelector('[data-vehicle="headlight"]');
function syncHeadlight(){
  lightAmount=(manualLight===null?nightAmount:Number(manualLight));
  lightButton.setAttribute('aria-pressed',String(lightAmount>0));
}
let vehicle=DEFAULT_VEHICLE,car;
try{car=await createKitCar(vehicle);}
catch(error){
  console.warn('Buzun: veículo padrão indisponível, usando protótipo',error);
  vehicle=PROTOTYPE_VEHICLE;car=createCar();
}
let updateLamps=attachVehicleLights(car,vehicle.id);
scene.add(car);

// Cockpit simples da câmera interna: painel, volante que gira com a direção,
// colunas e retrovisor. Os modelos não têm interior, então ele é montado aqui
// e acompanha o carro (x = direita, y = cima, z = para trás).

// O terreno 1 × 1 m agora é organizado em chunks reais e reciclado ao
// redor do jogador. O renderizador só recebe a janela de chunks ativos.
const shore=official?seafrontMaterials(graphics):null;
const terrain = createTerrain(scene,official?terrainHeight:elevation,official?{surface:shore.sand,colorAt:officialColorAt,waterLevel:SEA_LEVEL}:{});
let city=null,officialRoadRender=null,testRoadRender=null,water=null;
if(official){
  water=new THREE.Mesh(new THREE.PlaneGeometry(1,1),shore.sea);
  water.name='official-water';water.rotation.x=-Math.PI/2;water.position.y=SEA_LEVEL;
  scene.add(water);
  officialRoadRender=createOfficialRoadRender(scene,officialNetwork);
  officialRoadRender.lighting.apply(shore.building);
  city=createCity(scene,cityIndex,{shadows:()=>graphics.sun,heightAt:terrainHeight,network:officialNetwork,shore});
}else{
  const trafficLayout=createTrafficLayout();
  testRoadRender=createRoads(scene,trafficLayout);
  cityIndex=indexCity(createCityLayout());
  city=createCity(scene,cityIndex,{shadows:()=>graphics.sun});
}
const npcTraffic=official?createNpcTraffic(scene,officialNetwork,{mobile}):null;
const npcCollisionVehicle={width:1.78,length:3.8};
const npcPositionValid=pose=>canDriveRoadMap(pose,pose.vehicle??npcCollisionVehicle,officialNetwork)&&
  !collidesWithCity(cityIndex,pose.x,pose.z,pose.yaw,pose.vehicle??npcCollisionVehicle);
const skyRenderer=createSkyRenderer(scene,camera,hemisphere,sun,{
  onNight(amount){
    const previousNight=nightAmount;
    nightAmount=amount;
    if(nightAmount!==previousNight && manualLight===null)syncHeadlight();
    officialRoadRender?.setNight(amount);
  },
  onWaterColor(color){water?.material.color.copy(color);}
});
const updateShade=contactShade(scene,camera);
const culling=createFrustumCulling(renderer,scene,sun,{mobile});
const drawGraphics=createGraphics(renderer,scene,camera,sun,skyRenderer,graphics,hdr,officialRoadRender?.lighting,culling);
const streams=[officialRoadRender??testRoadRender,terrain,city].filter(Boolean);
const cityDrivingHeight=official?((x,z)=>officialRoadRender.ground(x,z,terrainHeight)):(x,z)=>cityGroundHeight(cityIndex,x,z,testDrivingHeight);
const cityTerrainHeight=official?cityDrivingHeight:(x,z)=>cityGroundHeight(cityIndex,x,z,testTerrainHeight);
let renderDistance = getRenderDistance();
let player = createVehicleState({...SPAWN,vehicle});
const updateSmoke=createEngineSmoke(scene,camera);
const conditions=new Map();
function conditionFor(model){
  if(!conditions.has(model.id))conditions.set(model.id,createCondition());
  return conditions.get(model.id);
}
let condition=conditionFor(vehicle);
const playImpact=createImpactAudio();
const engineAudio = createEngineAudio();
engineAudio.setVehicle(vehicle);
let audioSettings = getAudioSettings();
function applyAudioSettings(next) {
  audioSettings = next;
  engineAudio.setVolume(next.engine / 100);
  const radioVolume = document.getElementById('radio-volume');
  if (radioVolume && Number(radioVolume.value) !== next.music) {
    radioVolume.value = String(next.music);
    radioVolume.dispatchEvent(new Event('input'));
  }
}
applyAudioSettings(audioSettings);
let paused=false,loadingWorld=true,mapPadDown=false;
const gearQueue=[];
let gearFeedbackTimer;
const gearControls=bindGearSelector($('gear-selector'),requestGear);
const controls = getControls();
let bindings=getBindings();
const input = createInput($('touch'), () => !paused&&!loadingWorld, controls,{bindings,canvas,onAction:performAction});
let cameraMode = 0;
let yawOrbit = 0, pitchOrbit = .15;
let invertCameraX = getInvertCameraX();
let cameraFraming=getCameraFraming();
const clock = createFixedClock(FIXED_STEP);
const frameMeter = createFrameMeter();
const travelMeter = createTravelMeter();
let measuredKph = 0;
let fps = null, goodWindows = 0;
let last = performance.now();
let pointer = null;
const desired = new THREE.Vector3();
const target = new THREE.Vector3();
const wheelPosition = new THREE.Vector3();
const forward = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3();
const rotation = new THREE.Matrix4();
let groundPose = sampleVehicleGround(player, cityDrivingHeight);

function applyRenderDistance() {
  // A borda mais próxima pode ficar a apenas raio × 32 m do carro, e
  // a câmera pode estar alguns metros atrás dele. O fog protege esse limite.
  // Em telas largas, o canto do frustum alcança mais longe que seu centro:
  // ajuste a neblina em profundidade para não expor as bordas laterais.
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const cornerRatio = 1 / Math.hypot(1, halfHeight, halfHeight * camera.aspect);
  const far = (renderDistance * CHUNK_SIZE - 16) * cornerRatio;
  scene.fog.near = far * .48;
  scene.fog.far = far;
  camera.far = far + 32;
  camera.updateProjectionMatrix();
}
applyRenderDistance();

const settings = bindSettings({
  initial: renderDistance,
  initialControls: controls,
  initialBindings: bindings,
  onSticksChange: input.setSticks,
  initialAudio: audioSettings,
  onAudioChange: applyAudioSettings,
  initialInvertCameraX: invertCameraX,
  initialCameraFraming: cameraFraming,
  onCameraFramingChange(next){cameraFraming=next;updateCamera(0,true);},
  onInvertCameraXChange: next => { invertCameraX = next; },
  onBindingsChange(next) {
    bindings=next;
    input.setBindings(next);
    syncBindingHints();
  },
  onControlsChange: next => input.setControls(next),
  onChange(distance) {
    renderDistance = distance;
    applyRenderDistance();
    updateWorld();
    if(streams.some(s=>s.remaining))beginLoading();
  },
  onOpen:pauseGame,
  onClose:resumeGame,
});

function pauseGame(){
  braking=false;paused=true;input.releaseAll();pointer=null;gearQueue.length=0;
  clock.reset();frameMeter.reset();travelMeter.reset();
}
function resumeGame(){
  input.releaseAll();last=performance.now();
  clock.reset();frameMeter.reset();travelMeter.reset();paused=false;
}
bindGarage({
  button:$('garage-button'),dialog:$('garage-dialog'),list:$('garage-list'),
  filter:$('garage-filter'),notice:$('garage-notice'),close:$('garage-close'),
  onOpen:pauseGame,onClose:resumeGame,getCurrent:()=>vehicle,
  async onSelect(next){
    const replacement=await createKitCar(next);
    const invalid=(official&&!canDriveRoadMap(player,next,officialNetwork))||collidesWithCity(cityIndex,player.x,player.z,player.yaw,next);
    const pose=invalid?SPAWN:player;
    const distance=player.distance;
    scene.remove(car);disposeCar(car);car=replacement;vehicle=next;engineAudio.setVehicle(vehicle);
    updateLamps=attachVehicleLights(car,vehicle.id);
    scene.add(car);
    player=createVehicleState({x:pose.x,z:pose.z,yaw:pose.yaw,vehicle,gear:'P'});
    condition=conditionFor(vehicle);
    if(condition.broken)immobilize(player);
    player.distance=distance;measuredKph=0;clock.reset();travelMeter.reset();
    yawOrbit=0;pitchOrbit=.15;updateScene(0);updateCamera(0,true);hud();
    if(streams.some(s=>s.remaining))beginLoading();
    navigationMap.drawMini(performance.now(),true);
  }
});

bindMapPicker({selection,onOpen:pauseGame,onClose:resumeGame});
const navigationMap=bindNavigationMap({official,network:officialNetwork,cityIndex,getPlayer:()=>player,
  validTeleport:pose=>(!official||canDriveRoadMap(pose,vehicle,officialNetwork))&&!collidesWithCity(cityIndex,pose.x,pose.z,pose.yaw,vehicle),
  onTeleport:teleport,onOpen(){pauseGame();mapPadDown=mapPadPressed();},onClose:resumeGame});
const mainMenu=bindMainMenu({onOpen:pauseGame,onClose:resumeGame,
  canOpen:()=>!loadingWorld&&!editor?.active});
const terminal=bindDebugTerminal({
  dialog:$('terminal-dialog'),button:$('clock-button'),clock:dayClock,readout:$('game-clock'),
  phase:$('time-phase'),picker:$('time-picker'),form:$('terminal-form'),entry:$('terminal-entry'),
  log:$('terminal-log'),close:$('terminal-close'),apply:$('time-apply'),
  canOpen:()=>!paused&&!document.querySelector('dialog[open]'),
  onOpen:pauseGame,onClose:resumeGame,onTimeChange:()=>updateLighting()
});
function mapPadPressed(){const pad=activeGamepad();return !!pad&&actionValue(bindings.gamepad,'map',token=>gamepadValue(pad,token))>.5;}

function updateWorld(center=player){
  let changed=false;
  const speed=official&&center===player?Math.abs(gameKphToWorldKph(player.speed*3.6))/3.6:0;
  const heading=speed>=1.5?player.yaw+(player.speed<0?Math.PI:0):null;
  for(const stream of streams)changed=stream.update(center.x,center.z,renderDistance,heading,speed)||changed;
  if(changed&&water){
    const c=chunkAt(center.x,center.z),side=(renderDistance*2+1)*CHUNK_SIZE;
    water.position.set((c.x+.5)*CHUNK_SIZE,SEA_LEVEL,(c.z+.5)*CHUNK_SIZE);water.scale.set(side,side,1);
  }
}
const loadingTips=[
  'Toda estrada tem uma história.',
  'Sem pressa. A cidade é sua para explorar.',
  'Ajuste a distância de renderização para equilibrar qualidade e desempenho.',
  'Explore a orla e descubra novos caminhos.',
  'Escolha sua trilha sonora na Sua Rádio.',
  'Use o mapa para conhecer outras regiões.'
];
let loadingStarted=performance.now(),loadingTipIndex=0;
function beginLoading(){
  loadingWorld=true;input.releaseAll();gearQueue.length=0;clock.reset();travelMeter.reset();frameMeter.reset();
  loadingStarted=performance.now();
  loadingTipIndex=(loadingTipIndex+1)%loadingTips.length;
  $('loading-tip').textContent=loadingTips[loadingTipIndex];
  $('loading-title').textContent='Carregando região...';
  $('loading-progress').removeAttribute('value');
  $('loading-percent').textContent='—';
  $('status').hidden=false;
}
function pumpWorld(){
  // An expensive road job must not starve the city and terrain queues.
  const moving=Math.abs(gameKphToWorldKph(player.speed*3.6))/3.6;
  // Use spare frame time to fill the travel corridor; keep a conservative
  // budget on a slow device and always let one job make progress.
  const budget=loadingWorld?8:fps!==null&&fps<28?2:moving>20?5:3;
  pumpChunkStreams(streams,budget,()=>performance.now(),loadingWorld?40:16);
  if(streams.length>1)streams.push(streams.shift());
  if(!loadingWorld)return;
  const remaining=streams.reduce((n,s)=>n+s.remaining,0),total=streams.reduce((n,s)=>n+s.targetSize,0);
  if(remaining){
    const percent=Math.max(0,Math.min(99,Math.round((1-remaining/Math.max(1,total))*100)));
    const progress=$('loading-progress'),text=percent+'%';
    if(!progress.hasAttribute('value')||progress.value!==percent)progress.value=percent;
    if($('loading-percent').textContent!==text)$('loading-percent').textContent=text;
    const tip=loadingTips[(loadingTipIndex+Math.floor((performance.now()-loadingStarted)/3600))%loadingTips.length];
    if($('loading-tip').textContent!==tip)$('loading-tip').textContent=tip;
  }else{
    npcTraffic?.update(0,player,renderDistance,officialRoadRender.signalTime,graphics.traffic,nightAmount,renderDistance*CHUNK_SIZE,true);
    loadingWorld=false;$('status').hidden=true;
    input.releaseAll();clock.reset();travelMeter.reset();frameMeter.reset();last=performance.now();
  }
}
function teleport(pose){
  npcTraffic?.clear();
  // Debug-only move: discard momentum, preserve odometer and current model.
  const distance=player.distance;
  player=createVehicleState({...pose,vehicle,gear:'P',speed:0});player.distance=distance;
  if(condition.broken)immobilize(player);
  clearTimeout(gearFeedbackTimer);$('gear-feedback').hidden=true;
  measuredKph=0;yawOrbit=0;pitchOrbit=.15;
  car.userData.shell.rotation.set(0,0,0);
  updateScene(0);updateCamera(0,true);hud();beginLoading();return true;
}

const suspension={roll:{},pitch:{},heave:{}};
let suspensionPose={roll:0,pitch:0,heave:0};
function updateScene(dt, rollDistance=0) {
  groundPose = sampleVehicleGround(player, cityDrivingHeight);
  const fx = Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  forward.set(fx, groundPose.grade, fz).normalize();
  right.set(Math.cos(player.yaw), groundPose.crossSlope, Math.sin(player.yaw)).normalize();
  up.copy(right).cross(forward).normalize();
  right.copy(forward).cross(up).normalize();
  back.copy(forward).negate();
  car.quaternion.setFromRotationMatrix(rotation.makeBasis(right, up, back));
  car.position.set(player.x, groundPose.height, player.z);
  // As rodas dianteiras acompanham o volante. A carroceria responde à
  // aceleração lateral, em vez de inclinar-se na hora em que a tecla é tocada.
  for(const wheel of car.userData.frontWheels){
    // O GLB pode estar rotacionado 180° dentro da montagem. Identifica o
    // lado em coordenadas do carro, não pelo nome ou X local do GLB.
    if(wheel.userData.steerSide==null){
      wheel.getWorldPosition(wheelPosition);
      car.worldToLocal(wheelPosition);
      wheel.userData.steerSide=Math.sign(wheelPosition.x);
    }
    wheel.rotation.y=-ackermannAngle(player.steerAngle,wheel.userData.steerSide,vehicle);
  }
  // Rodas GLB independentes: recebem o deslocamento longitudinal
  // acumulado nos passos físicos, não a velocidade final do quadro.
  for(const {object,radius} of car.userData.rollingWheels??[])
    object.rotation.x=wheelRollAngle(object.rotation.x,rollDistance,radius);
  // A física atualiza a massa suspensa a 120 Hz; a renderização apenas
  // aplica a pose. Uma pausa/teleporte reinicia o amortecimento.
  if(!dt)suspensionPose=bodyMotion(suspension,player,0,groundPose,graphics.suspension);
  const shell=car.userData.shell;
  shell.rotation.z=suspensionPose.roll;
  shell.rotation.x=suspensionPose.pitch;
  const wheels=car.userData.rollingWheels??[];
  const pivotHeight=wheels.length?wheels.reduce((sum,w)=>sum+w.radius,0)/wheels.length:.32;
  const offset=bodyPivotOffset(suspensionPose,pivotHeight);
  shell.position.set(offset.x,offset.y,offset.z);
  input.showSteering(graphics.smoothDrive ? player.steerAngle/steeringLimit(player.speed,vehicle) : null);
  updateWorld();
  updateLighting();
  updateSmoke(car,vehicle,condition.health,player.speed,dt,nightAmount,graphics.bloom);
}

function updateLighting(){
  const anchorX = Math.round(player.x / 20) * 20;
  const anchorZ = Math.round(player.z / 20) * 20;
  const anchorY = official?groundPose.height:terrainHeight(anchorX,anchorZ);
  const state=skyRenderer.apply(dayClock.minutes,anchorX,anchorY,anchorZ,graphics.sun);
  const icon=state.night>.55?'☾':state.twilight>.45?'◐':'☀';
  if($('clock-icon').textContent!==icon)$('clock-icon').textContent=icon;
  const clockTitle='Horário '+dayClock.text+' · '+state.phase+' · abrir terminal';
  if($('clock-button').title!==clockTitle)$('clock-button').title=clockTitle;
  updateLamps(lightAmount,braking,player.gear==='R',signalPhase?signalMode:null);
  terminal.sync();
}

const arm={}, collisionArm={};
let cameraReverse=false;
function advanceCamera(dt,instant=false){
  const calm=graphics.calmCamera;
  const framing=calm ? calmFraming(camera.aspect,player.speed)
    : chaseFraming(camera.aspect,player.speed,Math.max(MAX_FORWARD_SPEED,forwardSpeedLimit(vehicle)));
  return chaseMotion(arm,player,adjustCameraFraming(framing,cameraFraming),dt,calm,instant);
}
function updateCamera(dt, instant = false) {
  const reverse=player.gear==='R';
  if(reverse!==cameraReverse){
    cameraReverse=reverse;
    yawOrbit=0;
    pitchOrbit=.15;
    instant=true;
  }
  const motion=advanceCamera(0,instant);
  const angle=motion.heading+yawOrbit+(reverse?Math.PI:0);
  const fx=Math.sin(angle),fz=-Math.cos(angle);
  const rx=Math.cos(angle),rz=Math.sin(angle);
  if(Math.abs(camera.fov-motion.fov)>.06||instant){
    camera.fov=motion.fov;
    applyRenderDistance();
  }
  // O comprimento e a altura do veículo continuam determinando a folga.
  const extraDistance=Math.max(0,vehicle.length-3.66)*.65;
  const extraHeight=Math.max(0,vehicle.height-1.61)*.72;
  const distance=cameraMode===0?motion.distance+extraDistance:motion.distance*.55;
  const height=cameraMode===0?motion.height+extraHeight:motion.height*.7;
  const armLength=distance+motion.surge;
  desired.set(player.x-fx*armLength+rx*motion.sway,
    groundPose.height+height+pitchOrbit*2+motion.lift,
    player.z-fz*armLength+rz*motion.sway);
  // Mira um pouco à frente do eixo atrasado da câmera, acompanhando a curva;
  // o comando manual de órbita continua diretamente sob controle do jogador.
  const aimAngle=angle+motion.aimCorrection;
  const tx=player.x+Math.sin(aimAngle)*motion.lookAhead;
  const tz=player.z-Math.cos(aimAngle)*motion.lookAhead;
  const aheadGround=official?cityTerrainHeight(tx,tz):terrainHeight(tx,tz);
  const aimHeight=groundPose.height+.95+pitchOrbit+
    THREE.MathUtils.clamp(aheadGround-groundPose.height,-.75,.75);
  const terrainY=cityTerrainHeight(desired.x,desired.z);
  desired.y=Math.max(desired.y,terrainY+(cameraMode===0?1.8:1.4));
  const vertical=chaseVertical(arm,desired.y,aimHeight,terrainY,dt,instant);
  desired.y=vertical.height;
  target.set(tx,vertical.aim,tz);
  car.visible=true;
  // Testa o braço desde o teto do carro, não desde a mira (que pode
  // apontar para dentro de uma construção). O raio protege o near plane.
  const halfFov=Math.tan(camera.fov*Math.PI/360);
  const radius=Math.max(.25,camera.near*Math.hypot(1,halfFov,halfFov*camera.aspect)+.10);
  const safe=resolveCameraArm(collisionArm,
    {x:player.x,y:groundPose.height+vehicle.height+.30,z:player.z},
    desired,cityIndex,cityTerrainHeight,dt,instant,radius);
  camera.position.set(safe.x,safe.y,safe.z);
  camera.lookAt(target);
}

function hud() {
  if($('damage-notice').hidden===condition.broken)$('damage-notice').hidden=!condition.broken;
  const kph = Math.round(measuredKph);
  const speedText=String(kph).padStart(2,'0');
  if ($('speed').textContent!==speedText) $('speed').textContent=speedText;
  if ($('gear').textContent!==player.gear) $('gear').textContent=player.gear;
  gearControls.sync(player.gear);
  const distance = player.distance>=1000 ? (player.distance/1000).toFixed(2).replace('.',',')+' km' : Math.floor(player.distance)+' m';
  const distanceText=distance;
  if ($('odometer').textContent!==distanceText) $('odometer').textContent=distanceText;
  const fpsText=fps==null?'— FPS':Math.round(fps)+' FPS';
  if ($('fps').textContent!==fpsText) $('fps').textContent=fpsText;
  const speedLimit=(player.speed<0?reverseSpeedLimit(vehicle):forwardSpeedLimit(vehicle))*3.6;
  $('speed-bar').style.width=Math.min(100,kph/speedLimit*100)+'%';
  $('speed-bar').parentElement.title='Máxima: '+Math.round(speedLimit)+' km/h';
}
let pendingTouchGear=null;
function enqueueGear(command){
  gearQueue.push(command);
  // A amostra do gamepad pode ter o timestamp do RAF, ligeiramente
  // anterior ao de um clique já recebido; mantém a ordem cronológica.
  gearQueue.sort((a,b)=>a.at-b.at);
}
function requestGear(gear,requireBrake=true,at=performance.now()) {
  if(paused||loadingWorld||condition.broken)return false;
  enqueueGear({gear,requireBrake,brakePressed:input.brakeHeld(),at,player});
  return true;
}
function applyGear(gear,requireBrake=true,brakePressed=input.brakeHeld()) {
  if(paused||loadingWorld||condition.broken)return false;
  const feedback=$('gear-feedback');
  clearTimeout(gearFeedbackTimer);
  if(requireBrake&&gear!==player.gear&&!brakePressed){
    feedback.textContent='Pressione o freio para trocar de marcha.';
    feedback.hidden=false;
    gearFeedbackTimer=setTimeout(()=>{feedback.hidden=true;},2500);
    return false;
  }
  pendingTouchGear=null;
  if(!requireBrake&&(gear==='D'||gear==='R'||gear==='P')&&gear!==player.gear&&Math.abs(player.speed)>.15){
    pendingTouchGear={gear,vehicleState:player};
    feedback.textContent='Freando para engatar '+gear+'…';
    feedback.hidden=false;
    return true;
  }
  if(!selectGear(player,gear)){
    feedback.textContent=gear==='P'?'Pare o veículo para estacionar.':gear==='R'?'Pare o veículo para engatar a ré.':'Pare o veículo para engatar D.';
    feedback.hidden=false;
    gearFeedbackTimer=setTimeout(()=>{feedback.hidden=true;},2500);
  }else{
    feedback.hidden=true;
    if(gear==='P'){ measuredKph=0;travelMeter.reset(); }
    hud();
  }
  return true;
}
function shiftGear(step,at=performance.now()){
  if(paused||loadingWorld||condition.broken)return;
  enqueueGear({step,requireBrake:true,brakePressed:input.brakeHeld(),at,player});
}
function applyQueuedGears(at){
  while(gearQueue.length&&gearQueue[0].at<=at+1e-6){
    const command=gearQueue.shift();
    if(command.player!==player)continue;
    const gear=command.gear??GEARS[Math.max(0,Math.min(GEARS.length-1,GEARS.indexOf(player.gear)+command.step))];
    applyGear(gear,command.requireBrake,command.brakePressed);
  }
}
let signalMode=null,signalAudio=null,signalNext=0,signalPhase=false;
const signals=document.querySelectorAll('.vehicle-panel [data-vehicle]:not([data-vehicle=headlight])');
function syncSignals(){
  for(const button of signals){
    const action=button.dataset.vehicle;
    const active=action===signalMode;
    button.setAttribute('aria-pressed',String(active));
    button.classList.toggle('lit',action!=='hazard' && signalPhase && (active || signalMode==='hazard'));
  }
}
// Secondary fingers may not generate a click while a pedal is held.
function bindPanelButton(button,activate){
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    event.preventDefault();
    activate();
  });
  button.addEventListener('click',event=>{if(event.detail===0)activate();});
}
for(const button of signals)bindPanelButton(button,()=>performAction(button.dataset.vehicle));
bindPanelButton(lightButton,()=>{
  if(paused||loadingWorld)return;
  manualLight=lightAmount===0;
  syncHeadlight();
});
$('touch').querySelector('[data-drive=horn]').addEventListener('pointerdown',event=>{
  if(!paused&&!loadingWorld && event.button===0)setHorn(true);
});
function toggleSignal(action){
  signalMode=signalMode===action?null:action;
  signalNext=0;signalPhase=false;syncSignals();
  if(signalMode){
    try{signalAudio??=new (window.AudioContext||window.webkitAudioContext)();signalAudio.resume().catch(()=>{});}catch{}
  }
}
function tickSignal(){
  if(!signalMode)return;
  const now=performance.now()/1000;
  if(now<signalNext)return;
  signalNext=now+.38;signalPhase=!signalPhase;
  syncSignals();
  if(signalAudio?.state!=='running')return;
  const t=signalAudio.currentTime;
  const osc=signalAudio.createOscillator(),gain=signalAudio.createGain();
  osc.type='triangle';osc.frequency.setValueAtTime(signalPhase?1150:760,t);
  osc.frequency.exponentialRampToValueAtTime(signalPhase?280:190,t+.022);
  gain.gain.setValueAtTime(Math.max(.0001,.09*audioSettings.car/100),t);gain.gain.exponentialRampToValueAtTime(.0001,t+.025);
  osc.connect(gain);gain.connect(signalAudio.destination);osc.start(t);osc.stop(t+.028);
  osc.onended=()=>{osc.disconnect();gain.disconnect();};
}
let hornVoice=null;
function setHorn(active){
  if(!active){
    if(!hornVoice)return;
    const {g,osc}=hornVoice;hornVoice=null;
    const t=signalAudio.currentTime;
    g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(.0001,t,.012);
    for(const o of osc)o.stop(t+.08);
    osc[0].onended=()=>{for(const o of osc)o.disconnect();g.disconnect();};
    return;
  }
  if(hornVoice)return;
  try{
    signalAudio??=new (window.AudioContext||window.webkitAudioContext)();
    signalAudio.resume().catch(()=>{});
    const t=signalAudio.currentTime,g=signalAudio.createGain();
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0001,.16*audioSettings.car/100),t+.015);
    g.connect(signalAudio.destination);
    const filter=signalAudio.createBiquadFilter();filter.type='bandpass';filter.frequency.value=950;filter.Q.value=2.2;filter.connect(g);const osc=[400,500].map(f=>{const o=signalAudio.createOscillator();o.type='sawtooth';o.frequency.value=f;o.connect(filter);o.start(t);return o;});
    hornVoice={g,osc};
  }catch{}
}
window.addEventListener('blur',()=>setHorn(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)setHorn(false);});
function performAction(action,at=performance.now()){
  if(paused||loadingWorld)return;
  if(['signalLeft','signalRight','hazard'].includes(action))toggleSignal(action);
  else if(action==='camera')toggleCamera();
  else if(action==='reset')reset();
  else if(action==='settings')settings.open();
  else if(action==='map')navigationMap.open();
  else if(action==='terminal')terminal.open();
  else if(action==='gearPrevious')shiftGear(-1,at);
  else if(action==='gearNext')shiftGear(1,at);
  else if(/^gear[DNPR]$/.test(action))requestGear(action.at(-1),true,at);
}
function syncBindingHints(){
  const hint=id=>bindings.keyboard[id]?.filter(Boolean).map(bindingLabel).join('/')||'—';
  $('minimap-button').title='Abrir mapa ('+hint('map')+')';
  $('minimap-key').textContent=hint('map');
  $('clock-button').setAttribute('aria-label','Horário do jogo · abrir terminal ('+hint('terminal')+')');
  $('reset').title='Reparar e reposicionar ('+hint('reset')+')';
  for(const button of document.querySelectorAll('[data-gear]')){
    const name={D:'Avanço',N:'Neutro',R:'Ré',P:'Estacionamento'}[button.dataset.gear];
    const label=name+' ('+hint('gear'+button.dataset.gear)+')';
    button.title=label;button.setAttribute('aria-label',label);
  }
}
function reset() {
  conditions.delete(vehicle.id);
  condition=conditionFor(vehicle);
  signalMode=null;syncSignals();setHorn(false);
  braking=false;manualLight=null;syncHeadlight();
  player = createVehicleState({...SPAWN,vehicle});
  clearTimeout(gearFeedbackTimer);
  $('gear-feedback').hidden=true;
  clock.reset();
  frameMeter.reset();
  travelMeter.reset();
  measuredKph=0;
  last=performance.now();
  yawOrbit = 0;
  pitchOrbit = .15;
  input.releaseAll();
  car.userData.shell.rotation.z = 0;
  car.userData.shell.rotation.x = 0;
  updateScene(0);
  updateCamera(0, true);
  hud();beginLoading();navigationMap.drawMini(performance.now(),true);
}
function toggleCamera() { /* troca de câmera removida por enquanto */ }
$('repair').addEventListener('click',reset);
$('reset').addEventListener('click', reset);
window.addEventListener('keydown', event => {
  if(event.repeat||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return;
  if(terminal.isOpen){
    // Quote/backquote can toggle the console when its command line is empty.
    if(!$('terminal-entry').value&&['Quote','Backquote'].includes(event.code)&&findBinding(bindings.keyboard,'key:'+event.code)?.action==='terminal'){
      event.preventDefault();terminal.close();
    }
    return;
  }
  if(navigationMap.isOpen){
    if(findBinding(bindings.keyboard,'key:'+event.code)?.action==='map'){event.preventDefault();navigationMap.close();}
    return;
  }
  if(paused||loadingWorld)return;
});
canvas.addEventListener('pointerdown', event => {
  if (paused || loadingWorld || pointer || !input.isCameraDrag(event)) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, type:event.pointerType, button:event.button };
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (paused || pointer?.id !== event.pointerId) return;
  yawOrbit = THREE.MathUtils.clamp(yawOrbit + (invertCameraX ? 1 : -1) * (event.clientX - pointer.x) * .006, -2.2, 2.2);
  pitchOrbit = THREE.MathUtils.clamp(pitchOrbit + (event.clientY - pointer.y) * .004, -.33, .65);
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if (pointer?.id === event.pointerId) pointer = null;
  });
}
window.addEventListener('mouseup',event=>{if(pointer?.type==='mouse'&&pointer.button===event.button)pointer=null;});
window.addEventListener('blur', () => { pointer = null; gearQueue.length=0; });
document.addEventListener('visibilitychange', () => {
  gearQueue.length=0;
  clock.reset();
  frameMeter.reset();
  travelMeter.reset();
  last = performance.now();
});

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / Math.max(1, innerHeight);
  updateCamera(0,true);
  applyRenderDistance();
}
window.addEventListener('resize', resize);
resize();
syncBindingHints();
reset();

function monitorRendering(elapsed) {
  const sample = frameMeter.sample(elapsed);
  if (sample==null) return;
  fps=sample;
  const roads=officialRoadRender??testRoadRender;
  $('fps').title='Quadros por segundo · terreno: '+terrain.size+'/'+terrain.targetSize+' · vias: '+roads.size+'/'+roads.targetSize+' · cidade: '+city.size+'/'+city.targetSize+' · LOD cidade (0/1/2): '+city.lodCounts.join('/')+' · LOD terreno: '+terrain.lodCounts.join('/')+' · frustum: '+culling.main.culled+'/'+culling.main.tested+' ocultos · texturas mundo: '+(culling.textures.bytes/1048576).toFixed(1)+'/'+(culling.textures.fullBytes/1048576).toFixed(1)+' MiB estimados · fila: '+streams.reduce((n,s)=>n+s.remaining,0)+' · chamadas GPU: '+renderer.info.render.calls+' · triângulos: '+renderer.info.render.triangles;
  // Reduz apenas a resolução do desenho: nunca a escala do mundo ou a
  // velocidade da física. Aumenta devagar para não oscilar de qualidade.
  let next=renderScale;
  if (sample<25) {
    goodWindows=0;
    next=Math.max(Math.min(.75,maxPixelRatio),renderScale-.25);
  } else if (sample>48) {
    if (++goodWindows>=4) {
      goodWindows=0;
      next=Math.min(maxPixelRatio,renderScale+.25);
    }
  } else goodWindows=0;
  if (Math.abs(next-renderScale)>.01) {
    renderScale=next;
    renderer.setPixelRatio(renderScale);
  }
}

if(official)editor=bindEditor({canvas,scene,edits,player:()=>player,heightAt:terrainHeight,
  canOpen:()=>!paused&&!loadingWorld,
  pause(){pauseGame();scene.fog.near=800;scene.fog.far=900;},
  focus(x,z){updateWorld({x,z});},
  refresh(x,z){officialRoadRender.invalidate(x,z,32);terrain.invalidate(x,z,36);city.invalidate(x,z,46);},
  resume(){applyRenderDistance();updateWorld();updateScene(0);updateCamera(0,true);resumeGame();if(streams.some(s=>s.remaining))beginLoading();}
});
function renderScene(){
  if(loadingWorld)return; // The opaque overlay is visible; avoid drawing incomplete geometry.
  renderer.info.reset();
  culling.prepareTextures(editor?.active?editor.camera:camera,performance.now());
  updateShade(car,vehicle,sun,nightAmount,graphics.shading);
  shore?.update(nightAmount,performance.now()*.001);
  if(editor?.active){renderer.toneMapping=graphics.aces?THREE.ACESFilmicToneMapping:THREE.NoToneMapping;scene.fog.near=800;scene.fog.far=900;culling.render(scene,editor.camera,'editor');return;}
  skyRenderer.followCamera();drawGraphics(car,paused||loadingWorld);
}

let lastImpactVibration=-Infinity;
function vibrateImpact(kph){
  if(kph<4)return;
  const now=performance.now();
  if(now-lastImpactVibration<180)return;
  lastImpactVibration=now;
  const strength=Math.min(1,Math.max(.12,kph/55));
  const duration=Math.round(70+strength*230);
  try{navigator.vibrate?.(duration);}catch{}
  try{
    for(const pad of navigator.getGamepads?.()??[]){
      const actuator=pad?.vibrationActuator;
      if(actuator?.playEffect)Promise.resolve(actuator.playEffect('dual-rumble',{
        duration,startDelay:0,strongMagnitude:strength,weakMagnitude:Math.min(1,strength*.75)
      })).catch(()=>{});
    }
  }catch{}
}
function frame(now) {
  const elapsed = Math.max(0,(now-last)/1000);
  last=now;
  const dt=Math.min(elapsed,1);
  if (document.hidden) {
    clock.reset();
    frameMeter.reset();
    travelMeter.reset();
    requestAnimationFrame(frame);
    return;
  }
  if (paused||loadingWorld) {
    setHorn(false);
    engineAudio.update({vehicle,gear:player.gear,speedKph:0,throttle:0,brake:0,paused:true});
    if(navigationMap.isOpen){const pressed=mapPadPressed();if(pressed&&!mapPadDown)navigationMap.close();mapPadDown=pressed;}
    pumpWorld();
    renderScene();
    requestAnimationFrame(frame);
    return;
  }
  const ctrl=input.read(dt,now);
  setHorn(!!ctrl.horn);
  if(ctrl.gearStep)shiftGear(ctrl.gearStep,now);
  for(const action of ctrl.actions??[])performAction(action,now);
  if(paused||loadingWorld){pumpWorld();renderScene();requestAnimationFrame(frame);return;}
  const distanceBefore=player.distance;
  let rollDistance=0,simulatedSeconds=0;
  const limit=forwardSpeedLimit(vehicle);
  const signalStart=officialRoadRender?.signalTime??0;
  const drive={...ctrl};
  clock.advance(elapsed,(step,offset)=>{
    simulatedSeconds+=step;
    const at=now+offset*1000;
    applyQueuedGears(at);
    const command=input.driveAt(at,step);
    let throttle=command.throttle,brake=command.brake;
    if(pendingTouchGear&&(pendingTouchGear.vehicleState!==player||condition.broken))pendingTouchGear=null;
    if(pendingTouchGear){
      if(Math.abs(player.speed)<=.15){
        const gear=pendingTouchGear.gear;
        pendingTouchGear=null;player.speed=0;
        applyGear(gear,false);
      }else{throttle=0;brake=1;}
    }
    const steering=input.advanceSteering(command,step,player.speed);
    drive.throttle=throttle*condition.power;
    drive.brake=brake;
    drive.steer=steering.steer;
    drive.padAssist=steering.padAssist;
    braking=brake>.02;
    yawOrbit=THREE.MathUtils.clamp(yawOrbit+(invertCameraX?1:-1)*command.orbit*1.92*step,-2.2,2.2);
    const trafficStep=()=>{
      npcTraffic?.advance(step,player,renderDistance,signalStart+simulatedSeconds,renderDistance*CHUNK_SIZE);
      return npcTraffic?.physicsStep(player,step,npcPositionValid)??0;
    };
    if(condition.broken){
      if(graphics.traffic){
        const previous={x:player.x,z:player.z,yaw:player.yaw,distance:player.distance};
        stepVehicle(player,{},step,0,false);
        if((official&&stopAtRoadMapBoundary(player,previous,officialNetwork))||stopAtBuilding(player,previous,cityIndex))
          player.impactVx=player.impactVz=player.impactSpin=0;
        trafficStep();
      }
      suspensionPose=bodyMotion(suspension,player,step,groundPose,graphics.suspension);
      advanceCamera(step);
      return;
    }
    const surface=sampleVehicleGround(player,cityTerrainHeight);
    const grade=surface.grade;
    const previous={x:player.x,z:player.z,yaw:player.yaw,distance:player.distance};
    stepVehicle(player,drive,step,grade,graphics.smoothDrive);
    const rollingSpeed=player.speed;
    const kph=Math.abs(rollingSpeed)*3.6;
    const staticHit=(official&&stopAtRoadMapBoundary(player,previous,officialNetwork))||
      stopAtBuilding(player,previous,cityIndex);
    if(staticHit)player.impactVx=player.impactVz=player.impactSpin=0;
    else rollDistance+=rollingSpeed*step*TRAVEL_SCALE;
    const npcImpact=graphics.traffic?trafficStep():0;
    const impact=Math.max(staticHit?kph:0,npcImpact);
    const hit=staticHit||npcImpact>0;
    if(impact>=4){
      condition.impact(impact);
      if(condition.broken&&impact>=55&&graphics.bloom)car.userData.fire=3;
      vibrateImpact(impact);
      playImpact(engineAudio.context,impact,audioSettings.car/100);
    }
    const pushing=player.gear==='D'&&player.speed>=limit*.985&&throttle>.85&&brake<.02;
    const hump=official&&!hit?humpAtAxle(player,officialNetwork.humpIndex):null;
    if(condition.step(step,kph,pushing,hump))playImpact(engineAudio.context,kph,audioSettings.car/100,true);
    if(condition.broken){
      // Motor and transmission stop, but impact momentum does not vanish.
      const residual=gameKphToWorldKph(player.speed*3.6)/3.6;
      player.impactVx=(player.impactVx??0)+Math.sin(player.yaw)*residual;
      player.impactVz=(player.impactVz??0)-Math.cos(player.yaw)*residual;
      immobilize(player);
      input.releaseAll();
      measuredKph=0;
      travelMeter.reset();
    }
    suspensionPose=bodyMotion(suspension,player,step,surface,graphics.suspension);
    advanceCamera(step);
  });
  const actualSpeed=travelMeter.sample(simulatedSeconds,Math.max(0,player.distance-distanceBefore));
  if (actualSpeed!=null) measuredKph=worldKphToGameKph(actualSpeed);
  if (Math.abs(player.speed)<.025&&Math.hypot(player.impactVx??0,player.impactVz??0)<.04) {
    measuredKph=0;
    travelMeter.reset();
  }
  testRoadRender?.tick(simulatedSeconds);
  officialRoadRender?.tick(simulatedSeconds);
  npcTraffic?.update(dt,player,renderDistance,officialRoadRender.signalTime,graphics.traffic,nightAmount,renderDistance*CHUNK_SIZE);
  tickSignal();
  engineAudio.update({vehicle,gear:player.gear,speedKph:Math.abs(player.speed*3.6),grade:groundPose.grade,maxKph:vehicle.performance?.maxKph,throttle:graphics.smoothDrive && (player.gear==="D"||player.gear==="R") ? (player.pedal??0) : drive.throttle,brake:drive.brake,health:condition.health,paused:condition.broken});
  dayClock.advance(elapsed);
  monitorRendering(elapsed);
  updateScene(dt,rollDistance);
  updateCamera(dt);
  pumpWorld();
  navigationMap.drawMini(now);
  hud();
  renderScene();
  requestAnimationFrame(frame);
}
renderScene();
requestAnimationFrame(frame);



