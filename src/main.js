import {attachWalks} from './walk-network.js?v=0.0.43';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { createKitCar, disposeCar } from './kit-car.js?v=0.0.43';
import { DEFAULT_VEHICLE, PROTOTYPE_VEHICLE } from './vehicle-catalog.js?v=0.0.43';
import { bindGarage } from './garage.js?v=0.0.43';
import { createCar } from './car.js?v=0.0.43';
import { createInput } from './input.js?v=0.0.65';
import { createTerrain } from './terrain.js?v=0.0.43';
import { createTrafficLayout } from './traffic.js?v=0.0.43';
import { createCityLayout, indexCity, stopAtBuilding, cityGroundHeight, collidesWithCity } from './city-layout.js?v=0.0.43';
import { createCity } from './city.js?v=0.0.43';
import { createRoads } from './roads.js?v=0.0.43';
import { SPAWN as TEST_SPAWN, elevation as testElevation, terrainHeight as testTerrainHeight, drivingHeight as testDrivingHeight } from './world.js?v=0.0.43';
import { sampleVehicleGround } from './vehicle-ground.js?v=0.0.43';
import { CHUNK_SIZE,chunkAt,pumpChunkStreams } from './chunks.js?v=0.0.43';
import { bindSettings, getRenderDistance, getControls, getAudioSettings, getInvertCameraX } from './settings.js?v=0.0.56';
import { createVehicleState, stepVehicle, MAX_FORWARD_SPEED, forwardSpeedLimit, reverseSpeedLimit, FIXED_STEP, worldKphToGameKph, gameKphToWorldKph, selectGear, GEARS } from './driving.js?v=0.0.43';
import { getBindings,bindingLabel,findBinding,activeGamepad,actionValue,gamepadValue } from './bindings.js?v=0.0.65';
import { bindGearSelector } from './gear-controls.js?v=0.0.43';
import { createEngineAudio } from './engine-audio.js?v=0.0.65';
import { createFixedClock, createFrameMeter, chaseFraming, createTravelMeter } from './frame-timing.js?v=0.0.65';

import { SEA_LEVEL, officialColorAt, readMapSelection } from './official-map.js?v=0.0.43';
import { getOfficialNetwork, getRoadMapSpawn, canDriveRoadMap, stopAtRoadMapBoundary } from './official-roads.js?v=0.0.43';
import {createEdits,readEdits,emptyEdits,storageKey} from './map-edits.js?v=0.0.43';
import {bindEditor} from './editor.js?v=0.0.43';
import {decodeOfficialLots,officialCityElevation,officialCityTerrainHeight} from './official-city-layout.js?v=0.0.43';
import {LOT_PARTS} from './official-lots-data.js?v=0.0.43';
import { createOfficialRoadRender } from './official-road-render.js?v=0.0.44';
import { bindNavigationMap } from './navigation-map.js?v=0.0.43';
import { bindMapPicker } from './map-picker.js?v=0.0.43';
import { createDayClock } from './day-night.js?v=0.0.43';
import { createSkyRenderer } from './sky-render.js?v=0.0.43';
import { bindDebugTerminal } from './debug-terminal.js?v=0.0.43';

const selection=readMapSelection(location.search);
const official=selection.id==='official';
const officialNetwork=official?getOfficialNetwork():null;
const SPAWN=official?getRoadMapSpawn(selection.spawn,officialNetwork):TEST_SPAWN;
let stored=emptyEdits(),editor=null;
if(official)try{const raw=localStorage.getItem(storageKey);if(raw)stored=readEdits(raw);}catch(e){console.warn('Edições locais indisponíveis',e);}
const edits=official?createEdits(decodeOfficialLots(LOT_PARTS.join(''),officialNetwork),officialNetwork,stored):null;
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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(60, 1, .1, 400);
const dayClock=createDayClock();
// One non-shadow-casting spotlight simulates the pair of headlights.
// All streetlight meshes reuse the existing emissive lamp material.
const headlight=new THREE.SpotLight('#fff0ca',0,65,Math.PI/5,.45,2);
scene.add(headlight,headlight.target);
let nightAmount=0;
let vehicle=DEFAULT_VEHICLE,car;
try{car=await createKitCar(vehicle);}
catch(error){
  console.warn('Buzun: veículo padrão indisponível, usando protótipo',error);
  vehicle=PROTOTYPE_VEHICLE;car=createCar();
}
scene.add(car);

// Cockpit simples da câmera interna: painel, volante que gira com a direção,
// colunas e retrovisor. Os modelos não têm interior, então ele é montado aqui
// e acompanha o carro (x = direita, y = cima, z = para trás).
const cockpit = new THREE.Group();
const cockpitWheel = new THREE.Group();
const mirrorTargets = [0,1,2].map(() => new THREE.WebGLRenderTarget(256, 128));
const mirrorCamera = new THREE.PerspectiveCamera(55, 2, .1, 220);
let cockpitNeedle = null;
const dashCanvas = document.createElement('canvas'); dashCanvas.width = 256; dashCanvas.height = 96;
const dashTexture = new THREE.CanvasTexture(dashCanvas);
const gpsCanvas = document.createElement('canvas'); gpsCanvas.width = 320; gpsCanvas.height = 200;
const gpsTexture = new THREE.CanvasTexture(gpsCanvas);
let dashLastUpdate = 0;
function drawDashDisplays(kph, gear) {
  const now = performance.now();
  if (now - dashLastUpdate < 120) return;
  dashLastUpdate = now;
  const d = dashCanvas.getContext('2d');
  d.fillStyle = '#0a0f14'; d.fillRect(0,0,256,96);
  d.fillStyle = '#7ee2a8'; d.font = 'bold 56px monospace'; d.textAlign = 'center';
  d.fillText(String(Math.round(kph)).padStart(2,'0'), 105, 66);
  d.font = 'bold 20px monospace'; d.fillStyle = '#9fb4c0';
  d.fillText('km/h', 185, 66);
  d.fillStyle = '#ffb347'; d.font = 'bold 34px monospace';
  d.fillText(gear, 232, 40);
  dashTexture.needsUpdate = true;
  const g = gpsCanvas.getContext('2d');
  g.fillStyle = '#dce8d8'; g.fillRect(0,0,320,200);
  g.strokeStyle = '#ffffff'; g.lineWidth = 16; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-10,150); g.lineTo(120,110); g.lineTo(200,120); g.lineTo(330,60); g.stroke();
  g.beginPath(); g.moveTo(120,210); g.lineTo(120,110); g.lineTo(150,-10); g.stroke();
  g.beginPath(); g.moveTo(230,210); g.lineTo(200,120); g.stroke();
  g.strokeStyle = '#b9c8b4'; g.lineWidth = 2;
  for (let i=0;i<7;i++){ g.strokeRect(15+i*44, 15+(i%3)*55, 30, 22); }
  g.fillStyle = '#2a7ac8';
  g.beginPath(); g.moveTo(160,88); g.lineTo(176,118); g.lineTo(160,110); g.lineTo(144,118); g.closePath(); g.fill();
  g.fillStyle = '#234'; g.font = 'bold 17px sans-serif'; g.textAlign = 'left';
  g.fillText('GPS Buzun', 12, 24);
  gpsTexture.needsUpdate = true;
}
{
  const dark = new THREE.MeshStandardMaterial({ color: 0x26282f, roughness: .8 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x3a3e47, roughness: .55 });
  const fabric = new THREE.MeshStandardMaterial({ color: 0x343945, roughness: .95 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: .4, emissive: 0x903c00, emissiveIntensity: .35 });
  const dial = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: .3, emissive: 0x1b2a3a, emissiveIntensity: .6 });
  const cabinLight = new THREE.PointLight(0xfff1dd, 2.2, 3.2, 1.6);
  cabinLight.position.set(0, 1.35, .25); cockpit.add(cabinLight);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9db8c8, roughness: .15, metalness: .4 });
  const box = (w,h,d,x,y,z,mat=dark,rx=0,rz=0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
    mesh.position.set(x,y,z); mesh.rotation.x = rx; mesh.rotation.z = rz;
    cockpit.add(mesh); return mesh;
  };
  box(1.7,.3,.55, 0,.58,-.82);                  // painel
  box(1.7,.06,.62, 0,.75,-.84, trim, -.14);     // topo do painel
  box(.54,.22,.08, -.38,.88,-.62, trim, -.25);  // quadro de instrumentos
  box(.48,.3,.04, .38,.66,-.6, trim, -.1);       // moldura da tela
  const gpsScreen = new THREE.Mesh(new THREE.PlaneGeometry(.44,.26),
    new THREE.MeshBasicMaterial({ map: gpsTexture }));
  gpsScreen.position.set(.38,.66,-.575); gpsScreen.rotation.x = -.1; cockpit.add(gpsScreen);
  const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(.3,.11),
    new THREE.MeshBasicMaterial({ map: dashTexture }));
  dashScreen.position.set(-.38,.9,-.585); dashScreen.rotation.x = -.25; cockpit.add(dashScreen);
  box(.5,.34,.5, 0,.42,-.35);                   // console central
  box(.3,.11,.03, .05,1.38,-.6);                // carcaça do retrovisor interno
  const mirrorPlane = (w,h,x,y,z,ry,target) => {
    const tex = target.texture; tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({ map: tex }));
    p.position.set(x,y,z); p.rotation.y = ry; cockpit.add(p); return p;
  };
  mirrorPlane(.27,.09, .05,1.38,-.58, 0, mirrorTargets[0]);       // interno
  box(.05,.16,.24, -.95,1.05,-.62);                              // carcaça esq.
  box(.05,.16,.24,  .95,1.05,-.62);                              // carcaça dir.
  mirrorPlane(.2,.13, -.92,1.05,-.62, Math.PI/2-.5, mirrorTargets[1]);
  mirrorPlane(.2,.13,  .92,1.05,-.62, -Math.PI/2+.5, mirrorTargets[2]);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.165,.024,10,32), dark);
  cockpitWheel.add(rim);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(.4,.045,.03), trim);
  cockpitWheel.add(spoke);
  const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(.045,.2,.03), trim);
  spoke2.position.y = -.1; cockpitWheel.add(spoke2);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.05,20), trim);
  hub.rotation.x = Math.PI/2; cockpitWheel.add(hub);
  cockpitWheel.position.set(-.38,.8,-.52);
  cockpitWheel.rotation.x = -.32;
  cockpit.add(cockpitWheel);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.3,10), dark);
  column.position.set(-.38,.8,-.62); column.rotation.x = Math.PI/2-.32;
  cockpit.add(column);
  box(.08,.85,1.9, -.86,.62,-.1);               // porta esquerda
  box(.08,.85,1.9,  .86,.62,-.1);               // porta direita
  box(.06,.18,.5, -.8,.78,-.25, trim);          // apoio de braço esquerdo
  box(.06,.18,.5,  .8,.78,-.25, trim);          // apoio de braço direito
  box(1.72,.06,2.2, 0,.16,-.05);                // chão
  box(.55,.5,.14, .4,.62,.52, trim, -.18);      // encosto do banco do passageiro
  box(.55,.14,.55, .4,.38,.28, trim);           // assento do passageiro
  box(1.66,.1,1.1, 0,.72,-1.55, trim, .06);     // capô visto pelo para-brisa
  box(1.66,.025,.03, 0,.72,-.56, accent);        // faixa decorativa do painel
  for (const vx of [-.7,-.02,.24,.7])         // saídas de ar
    box(.17,.06,.03, vx,.76,-.56, dark);
  for (let i=0;i<5;i++)                          // botões do console
    box(.045,.045,.02, -.14+i*.07,.72,-.58, i===2?accent:trim);
  box(.07,.2,.03, 0,.55,-.3, trim, -.4);         // alavanca de câmbio
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.045,16,12), dark);
  knob.position.set(0,.66,-.34); cockpit.add(knob);
  for (const gx of [-.5,-.26]) {                 // mostradores
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.062,.01,8,28), trim);
    ring.position.set(gx,.93,-.6); ring.rotation.x = -.25; cockpit.add(ring);
    const face = new THREE.Mesh(new THREE.CircleGeometry(.06,28), dial);
    face.position.set(gx,.93,-.605); face.rotation.x = -.25; cockpit.add(face);
  }
  cockpitNeedle = new THREE.Mesh(new THREE.BoxGeometry(.008,.06,.005), accent);
  cockpitNeedle.geometry.translate(0,.025,0);
  cockpitNeedle.position.set(-.52,.93,-.595); cockpitNeedle.rotation.x = -.25;
  cockpit.add(cockpitNeedle);
  box(.5,.34,.12, -.4,.62,.55, fabric, -.18);    // encosto do motorista (atrás da câmera)
  box(.55,.5,.14, .4,.62,.52, fabric, -.18);     // banco passageiro tecido
  box(.2,.03,.05, -.8,.92,-.1, trim);            // maçaneta esquerda
  box(.2,.03,.05,  .8,.92,-.1, trim);            // maçaneta direita
  box(.5,.02,.7, -.38,.2,-.45, fabric);          // tapete motorista
  box(.5,.02,.7,  .38,.2,-.45, fabric);          // tapete passageiro
  box(.62,.3,.05, .5,.52,-.58, trim);           // porta-luvas
  box(1.7,.18,.4, 0,.42,-.7, fabric);           // parte inferior do painel
  cockpit.visible = false;
}
scene.add(cockpit);

// O terreno 1 × 1 m agora é organizado em chunks reais e reciclado ao
// redor do jogador. O renderizador só recebe a janela de chunks ativos.
const terrain = createTerrain(scene,elevation,official?{colorAt:officialColorAt,waterLevel:SEA_LEVEL}:{});
let city=null,officialRoadRender=null,testRoadRender=null,water=null;
if(official){
  // Ocean and canal share sea level; land occludes the plane naturally.
  // Distinct authored city layout, with streamed GLB instances.
  water=new THREE.Mesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({color:'#639db9'}));
  water.name='official-water';water.rotation.x=-Math.PI/2;water.position.y=SEA_LEVEL;
  scene.add(water);
  officialRoadRender=createOfficialRoadRender(scene,officialNetwork);
  city=createCity(scene,cityIndex,{shadows:!mobile,heightAt:terrainHeight,network:officialNetwork});
}else{
  const trafficLayout=createTrafficLayout();
  testRoadRender=createRoads(scene,trafficLayout);
  cityIndex=indexCity(createCityLayout());
  city=createCity(scene,cityIndex,{shadows:!mobile});
}
const skyRenderer=createSkyRenderer(scene,camera,hemisphere,sun,{
  onNight(amount){
    nightAmount=amount;
    headlight.intensity=450*amount;
    officialRoadRender?.setNight(amount);
  },
  onWaterColor(color){water?.material.color.copy(color);}
});
const streams=[officialRoadRender??testRoadRender,terrain,city].filter(Boolean);
const cityDrivingHeight=official?((x,z)=>officialRoadRender.ground(x,z,terrainHeight)):(x,z)=>cityGroundHeight(cityIndex,x,z,testDrivingHeight);
const cityTerrainHeight=official?cityDrivingHeight:(x,z)=>cityGroundHeight(cityIndex,x,z,testTerrainHeight);
let renderDistance = getRenderDistance();
let player = createVehicleState({...SPAWN,vehicle});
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
let gearFeedbackTimer;
const gearControls=bindGearSelector($('gear-selector'),requestGear);
const controls = getControls();
let bindings=getBindings();
const input = createInput($('touch'), () => !paused&&!loadingWorld, controls,{bindings,canvas,onAction:performAction});
let cameraMode = 0;
let yawOrbit = 0, pitchOrbit = .15;
let invertCameraX = getInvertCameraX();
const clock = createFixedClock(FIXED_STEP);
const frameMeter = createFrameMeter();
const travelMeter = createTravelMeter();
let measuredKph = 0;
let fps = null, goodWindows = 0;
let last = performance.now();
let pointer = null;
const desired = new THREE.Vector3();
const target = new THREE.Vector3();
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
  initialAudio: audioSettings,
  onAudioChange: applyAudioSettings,
  initialInvertCameraX: invertCameraX,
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
  paused=true;input.releaseAll();pointer=null;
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
    scene.add(car);
    player=createVehicleState({x:pose.x,z:pose.z,yaw:pose.yaw,vehicle,gear:'D'});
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
  for(const stream of streams)changed=stream.update(center.x,center.z,renderDistance)||changed;
  if(changed&&water){
    const c=chunkAt(center.x,center.z),side=(renderDistance*2+1)*CHUNK_SIZE;
    water.position.set((c.x+.5)*CHUNK_SIZE,SEA_LEVEL,(c.z+.5)*CHUNK_SIZE);water.scale.set(side,side,1);
  }
}
function beginLoading(){
  loadingWorld=true;input.releaseAll();clock.reset();travelMeter.reset();frameMeter.reset();
  $('status').textContent='Carregando região...';$('status').hidden=false;
}
function pumpWorld(){
  pumpChunkStreams(streams,loadingWorld?7:3,()=>performance.now(),loadingWorld?40:12);
  if(!loadingWorld)return;
  const remaining=streams.reduce((n,s)=>n+s.remaining,0),total=streams.reduce((n,s)=>n+s.targetSize,0);
  if(remaining){
    const message='Carregando região... '+Math.round((1-remaining/Math.max(1,total))*100)+'%';
    if($('status').textContent!==message)$('status').textContent=message;
  }else{
    loadingWorld=false;$('status').hidden=true;
    input.releaseAll();clock.reset();travelMeter.reset();frameMeter.reset();last=performance.now();
  }
}
function teleport(pose){
  // Debug-only move: discard momentum, preserve odometer and current model.
  const distance=player.distance;
  player=createVehicleState({...pose,vehicle,gear:'D',speed:0});player.distance=distance;
  clearTimeout(gearFeedbackTimer);$('gear-feedback').hidden=true;
  measuredKph=0;yawOrbit=0;pitchOrbit=.15;
  car.userData.shell.rotation.set(0,0,0);
  updateScene(0);updateCamera(0,true);hud();beginLoading();return true;
}

function updateScene(dt) {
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
  for (const wheel of car.userData.frontWheels) wheel.rotation.y = -player.steerAngle;
  // Rodas GLB independentes: giram conforme o deslocamento calibrado.
  const rollDistance=gameKphToWorldKph(player.speed*3.6)/3.6*dt;
  for(const {object,radius} of car.userData.rollingWheels??[])
    object.rotation.x=(object.rotation.x+rollDistance/radius)%(Math.PI*2);
  const lean = THREE.MathUtils.clamp(player.speed * player.yawRate * .0045, -.075, .075);
  car.userData.shell.rotation.z = THREE.MathUtils.lerp(car.userData.shell.rotation.z, lean, 1-Math.exp(-dt * 5));
  const pitch=THREE.MathUtils.clamp(player.longitudinalAcceleration*.0028,-.032,.025);
  car.userData.shell.rotation.x=THREE.MathUtils.lerp(car.userData.shell.rotation.x,pitch,1-Math.exp(-dt*6));
  updateWorld();
  updateLighting();
}

function updateLighting(){
  const anchorX = Math.round(player.x / 20) * 20;
  const anchorZ = Math.round(player.z / 20) * 20;
  const anchorY = official?groundPose.height:terrainHeight(anchorX,anchorZ);
  const state=skyRenderer.apply(dayClock.minutes,anchorX,anchorY,anchorZ);
  const icon=state.night>.55?'☾':state.twilight>.45?'◐':'☀';
  if($('clock-icon').textContent!==icon)$('clock-icon').textContent=icon;
  const clockTitle='Horário '+dayClock.text+' · '+state.phase+' · abrir terminal';
  if($('clock-button').title!==clockTitle)$('clock-button').title=clockTitle;
  if(nightAmount>.001){
    const fx=Math.sin(player.yaw),fz=-Math.cos(player.yaw),frontDistance=vehicle.length/2;
    const y=groundPose.height+Math.max(.55,vehicle.height*.48);
    headlight.position.set(player.x+fx*frontDistance,y,player.z+fz*frontDistance);
    headlight.target.position.set(player.x+fx*27,groundPose.height+groundPose.grade*27+.2,player.z+fz*27);
  }
  terminal.sync();
}

function updateCamera(dt, instant = false) {
  const angle = player.yaw + yawOrbit;
  const fx = Math.sin(angle), fz = -Math.cos(angle);
  if (cameraMode === 0) {
    const framing = chaseFraming(camera.aspect,player.speed,Math.max(MAX_FORWARD_SPEED,forwardSpeedLimit(vehicle)));
    if (Math.abs(camera.fov-framing.fov)>.12 || instant) {
      camera.fov=framing.fov;
      applyRenderDistance();
    }
    const extraDistance=Math.max(0,vehicle.length-3.66)*.65;
    const extraHeight=Math.max(0,vehicle.height-1.61)*.72;
    desired.set(player.x-fx*(framing.distance+extraDistance),groundPose.height+framing.height+extraHeight+pitchOrbit*2,player.z-fz*(framing.distance+extraDistance));
    desired.y = Math.max(desired.y, cityTerrainHeight(desired.x,desired.z)+1.8);
    const tx = player.x+fx*framing.lookAhead, tz = player.z+fz*framing.lookAhead;
    target.set(tx, (official?cityTerrainHeight(tx,tz):terrainHeight(tx,tz))+.95+pitchOrbit, tz);
    car.visible = true;
  } else {
    // Câmera interna: sentado no banco do motorista, vendo painel e volante.
    if (camera.fov!==68) { camera.fov=68; applyRenderDistance(); }
    const rx = Math.cos(player.yaw), rz = Math.sin(player.yaw);
    const seatX = -.38, seatZ = .48, eyeY = Math.max(1.08, vehicle.height * .76);
    desired.set(
      player.x + rx * seatX - Math.sin(player.yaw) * seatZ,
      groundPose.height + eyeY,
      player.z + rz * seatX + Math.cos(player.yaw) * seatZ);
    target.set(desired.x + fx * 20, desired.y - .4 + pitchOrbit * 3, desired.z + fz * 20);
    // O carro é oco: mostra a carroceria por dentro (material dos dois lados)
    // e modela o interior encaixado nela, escalado pelo tamanho do veículo.
    car.visible = true;
    if (!car.userData.interiorReady) {
      car.traverse(o => { if (o.material) (Array.isArray(o.material)?o.material:[o.material])
        .forEach(mat => { mat.side = THREE.DoubleSide; }); });
      car.userData.interiorReady = true;
    }
    cockpit.scale.set(
      Math.max(.8, (vehicle.width || 1.8) / 1.8),
      Math.max(.8, (vehicle.height || 1.45) / 1.45),
      Math.max(.85, Math.min(1.6, (vehicle.length || 4.2) / 4.2)));
    cockpit.visible = true;
    cockpit.position.set(player.x, groundPose.height, player.z);
    cockpit.quaternion.copy(car.quaternion);
    cockpitWheel.rotation.z = -(player.steerAngle || 0) * 5;
    if (cockpitNeedle) cockpitNeedle.rotation.z = 2.2 - Math.min(1, Math.abs(player.speed) / 26) * 4.4;
    drawDashDisplays(measuredKph || 0, player.gear);
  }
  if (cameraMode === 0) cockpit.visible = false;
  if (cameraMode === 1) camera.position.copy(desired); // interna: rígida, senão o cockpit foge ao acelerar
  else camera.position.lerp(desired, instant ? 1 : 1 - Math.exp(-dt * 5.5));
  camera.position.y = Math.max(camera.position.y, cityTerrainHeight(camera.position.x,camera.position.z)+1.1);
  camera.lookAt(target);
}

function hud() {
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
function requestGear(gear) {
  if(paused||loadingWorld)return false;
  const feedback=$('gear-feedback');
  clearTimeout(gearFeedbackTimer);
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
function shiftGear(step){
  requestGear(GEARS[Math.max(0,Math.min(GEARS.length-1,GEARS.indexOf(player.gear)+step))]);
}
let signalMode=null,signalAudio=null,signalNext=0,signalPhase=false;
function toggleSignal(action){
  signalMode=signalMode===action?null:action;
  signalNext=0;signalPhase=false;
  if(signalMode){
    try{signalAudio??=new (window.AudioContext||window.webkitAudioContext)();signalAudio.resume().catch(()=>{});}catch{}
  }
}
function tickSignal(){
  if(!signalMode||!signalAudio||signalAudio.state!=='running')return;
  const now=signalAudio.currentTime;
  if(now<signalNext)return;
  signalNext=now+.38;signalPhase=!signalPhase;
  const osc=signalAudio.createOscillator(),gain=signalAudio.createGain();
  osc.type='triangle';osc.frequency.setValueAtTime(signalPhase?1150:760,now);
  osc.frequency.exponentialRampToValueAtTime(signalPhase?280:190,now+.022);
  gain.gain.setValueAtTime(Math.max(.0001,.09*audioSettings.car/100),now);gain.gain.exponentialRampToValueAtTime(.0001,now+.025);
  osc.connect(gain);gain.connect(signalAudio.destination);osc.start(now);osc.stop(now+.028);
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
let noiseBuffer=null,lastCollisionAt=0;
function playCollision(force){
  const nowMs=performance.now();
  if(nowMs-lastCollisionAt<120)return;
  lastCollisionAt=nowMs;
  try{
    signalAudio??=new (window.AudioContext||window.webkitAudioContext)();
    if(signalAudio.state!=='running')return;
    const ctx=signalAudio,t=ctx.currentTime;
    const intensity=Math.min(Math.max(force,.1),1),vol=audioSettings.car/100;
    const duration=.16+intensity*.28;
    const impact=ctx.createOscillator();impact.type='sine';
    impact.frequency.setValueAtTime(130,t);
    impact.frequency.exponentialRampToValueAtTime(32,t+.12);
    const ig=ctx.createGain();
    ig.gain.setValueAtTime(Math.max(.0001,.35*intensity*vol),t);
    ig.gain.exponentialRampToValueAtTime(.0001,t+.14);
    impact.connect(ig);ig.connect(ctx.destination);
    impact.start(t);impact.stop(t+.15);
    if(!noiseBuffer){
      noiseBuffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
      const data=noiseBuffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    const sheet=ctx.createBufferSource();sheet.buffer=noiseBuffer;
    const filter=ctx.createBiquadFilter();filter.type='bandpass';
    filter.frequency.value=600+intensity*900;filter.Q.value=.9;
    const sg=ctx.createGain();
    sg.gain.setValueAtTime(Math.max(.0001,.28*intensity*vol),t);
    sg.gain.exponentialRampToValueAtTime(.0001,t+duration);
    sheet.connect(filter);filter.connect(sg);sg.connect(ctx.destination);
    sheet.start(t);sheet.stop(t+duration+.02);
  }catch{}
}
window.addEventListener('blur',()=>setHorn(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)setHorn(false);});
function performAction(action){
  if(paused||loadingWorld)return;
  if(['signalLeft','signalRight','hazard'].includes(action))toggleSignal(action);
  else if(action==='camera')toggleCamera();
  else if(action==='reset')reset();
  else if(action==='settings')settings.open();
  else if(action==='map')navigationMap.open();
  else if(action==='terminal')terminal.open();
  else if(action==='gearPrevious')shiftGear(-1);
  else if(action==='gearNext')shiftGear(1);
  else if(/^gear[DNPR]$/.test(action))requestGear(action.at(-1));
}
function syncBindingHints(){
  const hint=id=>bindings.keyboard[id]?.filter(Boolean).map(bindingLabel).join('/')||'—';
  $('minimap-button').title='Abrir mapa ('+hint('map')+')';
  $('minimap-key').textContent=hint('map');
  $('clock-button').setAttribute('aria-label','Horário do jogo · abrir terminal ('+hint('terminal')+')');
  $('camera').title='Alternar câmera ('+hint('camera')+')';
  $('reset').title='Reposicionar ('+hint('reset')+')';
  for(const button of document.querySelectorAll('[data-gear]')){
    const name={D:'Avanço',N:'Neutro',R:'Ré',P:'Estacionamento'}[button.dataset.gear];
    const label=name+' ('+hint('gear'+button.dataset.gear)+')';
    button.title=label;button.setAttribute('aria-label',label);
  }
}
function reset() {
  signalMode=null;setHorn(false);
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
function toggleCamera() {
  cameraMode = (cameraMode + 1) % 2;
  yawOrbit = 0;
  pitchOrbit = .15;
  updateCamera(0, true);
  $('camera').setAttribute('aria-label', cameraMode === 0 ? 'Alternar para câmera próxima' : 'Alternar para câmera externa');
}
$('reset').addEventListener('click', reset);
$('camera').addEventListener('click', toggleCamera);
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
  if(event.code==='Escape'){event.preventDefault();settings.open();}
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
window.addEventListener('blur', () => { pointer = null; });
document.addEventListener('visibilitychange', () => {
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
  $('fps').title='Quadros por segundo · terreno: '+terrain.size+'/'+terrain.targetSize+' chunks · vias: '+(officialRoadRender??testRoadRender).size+'/'+(officialRoadRender??testRoadRender).targetSize;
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
  if(editor?.active){scene.fog.near=800;scene.fog.far=900;renderer.render(scene,editor.camera);return;}
  if (cameraMode === 1 && cockpit.visible) {
    // Retrovisores funcionais: renderiza a cena olhando para trás em cada espelho.
    cockpit.visible = false; car.visible = false;
    const backX = -Math.sin(player.yaw), backZ = Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw), rightZ = Math.sin(player.yaw);
    const views = [
      { x: 0, z: 0, look: 0 }, { x: -.95, z: -.62, look: -.5 }, { x: .95, z: -.62, look: .5 }];
    views.forEach((v, i) => {
      mirrorCamera.position.set(
        player.x + rightX * v.x + backX * v.z, groundPose.height + 1.35,
        player.z + rightZ * v.x + backZ * v.z);
      const a = player.yaw + Math.PI + v.look;
      mirrorCamera.lookAt(
        mirrorCamera.position.x + Math.sin(a) * 20, mirrorCamera.position.y - .5,
        mirrorCamera.position.z - Math.cos(a) * 20);
      renderer.setRenderTarget(mirrorTargets[i]);
      renderer.render(scene, mirrorCamera);
    });
    renderer.setRenderTarget(null);
    cockpit.visible = true;
  }
  skyRenderer.followCamera();renderer.render(scene,camera);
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
  const ctrl=input.read(dt);
  setHorn(!!ctrl.horn);
  if(ctrl.gearStep)shiftGear(ctrl.gearStep);
  for(const action of ctrl.actions??[])performAction(action);
  if(paused||loadingWorld){pumpWorld();renderScene();requestAnimationFrame(frame);return;}
  yawOrbit=THREE.MathUtils.clamp(yawOrbit+(invertCameraX?1:-1)*ctrl.orbit*1.92*dt,-2.2,2.2);
  // Mesmo a 5 FPS, cada quadro processa os 0,2 segundos de física.
  // Antes o teto de 0,1 s descartava parte do tempo real do jogador.
  const distanceBefore=player.distance;
  const speedBefore=player.speed;
  clock.advance(elapsed,step=>{
    const grade=sampleVehicleGround(player,cityTerrainHeight).grade;
    const previous={x:player.x,z:player.z,yaw:player.yaw,distance:player.distance};
    stepVehicle(player,ctrl,step,grade);
    if(!official||!stopAtRoadMapBoundary(player,previous,officialNetwork))stopAtBuilding(player,previous,cityIndex);
  });
  if(Math.abs(speedBefore)>2.5&&Math.abs(player.speed)<Math.abs(speedBefore)*.55)
    playCollision(Math.min(1,(Math.abs(speedBefore)-Math.abs(player.speed))/10));
  const actualSpeed=travelMeter.sample(elapsed,player.distance-distanceBefore);
  if (actualSpeed!=null) measuredKph=worldKphToGameKph(actualSpeed);
  if (Math.abs(player.speed)<.025) {
    measuredKph=0;
    travelMeter.reset();
  }
  testRoadRender?.tick(dt);
  officialRoadRender?.tick(dt);
  tickSignal();
  engineAudio.update({vehicle,gear:player.gear,speedKph:Math.abs(player.speed*3.6),maxKph:vehicle.performance?.maxKph,throttle:ctrl.throttle,brake:ctrl.brake});
  dayClock.advance(elapsed);
  monitorRendering(elapsed);
  updateScene(dt);
  updateCamera(dt);
  pumpWorld();
  navigationMap.drawMini(now);
  hud();
  renderScene();
  requestAnimationFrame(frame);
}
renderScene();
requestAnimationFrame(frame);
