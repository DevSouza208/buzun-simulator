import {attachWalks} from './walk-network.js?v=0.0.43';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { createKitCar, disposeCar } from './kit-car.js?v=0.0.43';
import { DEFAULT_VEHICLE, PROTOTYPE_VEHICLE } from './vehicle-catalog.js?v=0.0.43';
import { bindGarage } from './garage.js?v=0.0.43';
import { createCar } from './car.js?v=0.0.43';
import { createInput } from './input.js?v=0.0.66';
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
import { getBindings,bindingLabel,findBinding,activeGamepad,actionValue,gamepadValue } from './bindings.js?v=0.0.66';
import { bindGearSelector } from './gear-controls.js?v=0.0.43';
import { createEngineAudio } from './engine-audio.js?v=0.0.66';
import { createFixedClock, createFrameMeter, chaseFraming, createTravelMeter } from './frame-timing.js?v=0.0.66';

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
  box(1.8,.9,.08, 0,.45,-.85); // chapa lisa do painel                  // painel
  box(1.7,.06,.62, 0,.75,-.84, trim, -.14);     // topo do painel
  box(.54,.22,.08, -.38,.88,-.62, trim, -.25);  // quadro de instrumentos
  box(.48,.3,.04, .38,.66,-.6, trim, -.1);       // moldura da tela
  const gpsScreen = new THREE.Mesh(new THREE.PlaneGeometry(.44,.26),
    new THREE.MeshBasicMaterial({ map: gpsTexture }));
  gpsScreen.position.set(.38,.66,-.575); gpsScreen.rotation.x = -.1; cockpit.add(gpsScreen);
  const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(.3,.11),
    new THREE.MeshBasicMaterial({ map: dashTexture }));
  dashScreen.position.set(-.38,.9,-.585); dashScreen.rotation.x = -.25; cockpit.add(dashScreen);
