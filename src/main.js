import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { createCar } from './car.js';
import { createInput } from './input.js';
import { createTerrain } from './terrain.js';
import { createRoads } from './roads.js';
import { SPAWN, elevation, terrainHeight, drivingHeight } from './world.js';
import { sampleVehicleGround } from './vehicle-ground.js';
import { CHUNK_SIZE } from './chunks.js';
import { bindSettings, getRenderDistance } from './settings.js';
import { createVehicleState, stepVehicle, MAX_FORWARD_SPEED, FIXED_STEP } from './driving.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
// Safari/iOS também usa seleção nativa e callout por toque longo.
document.addEventListener('selectstart', event => event.preventDefault());
document.addEventListener('contextmenu', event => {
  if (event.target.closest?.('#game, .touch, .topbar')) event.preventDefault();
});
canvas.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
canvas.addEventListener('touchmove', event => event.preventDefault(), { passive: false });
const scene = new THREE.Scene();
const sky = '#b9d5dd';
scene.background = new THREE.Color(sky);
scene.fog = new THREE.Fog(sky, 120, 310);
scene.add(new THREE.HemisphereLight('#fff6e5', '#778a77', 2.3));

const sun = new THREE.DirectionalLight('#fff0d2', 2.1);
sun.position.set(-12, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 65 });
sun.shadow.bias = -.0002;
sun.shadow.normalBias = .025;
scene.add(sun, sun.target);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(60, 1, .1, 400);
const car = createCar();
scene.add(car);

// O terreno 1 × 1 m agora é organizado em chunks reais e reciclado ao
// redor do jogador. O renderizador só recebe a janela de chunks ativos.
const terrain = createTerrain(scene, elevation);
createRoads(scene);
let renderDistance = getRenderDistance();
let player = createVehicleState(SPAWN);
let paused = false;
const input = createInput($('touch'), () => !paused);
let cameraMode = 0;
let yawOrbit = 0, pitchOrbit = .15;
let accumulator = 0;
let last = performance.now();
let pointer = null;
const desired = new THREE.Vector3();
const target = new THREE.Vector3();
const forward = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3();
const rotation = new THREE.Matrix4();
let groundPose = sampleVehicleGround(player, drivingHeight);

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
  onChange(distance) {
    renderDistance = distance;
    applyRenderDistance();
    terrain.update(player.x, player.z, renderDistance);
  },
  onOpen() {
    paused = true;
    input.releaseAll();
    pointer = null;
    accumulator = 0;
  },
  onClose() {
    input.releaseAll();
    last = performance.now();
    accumulator = 0;
    paused = false;
  },
});

function updateScene(dt) {
  groundPose = sampleVehicleGround(player, drivingHeight);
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
  const lean = THREE.MathUtils.clamp(player.speed * player.yawRate * .0045, -.075, .075);
  car.userData.shell.rotation.z = THREE.MathUtils.lerp(car.userData.shell.rotation.z, lean, 1-Math.exp(-dt * 5));
  const anchorX = Math.round(player.x / 20) * 20;
  const anchorZ = Math.round(player.z / 20) * 20;
  terrain.update(player.x, player.z, renderDistance);
  const anchorY = terrainHeight(anchorX,anchorZ);
  sun.position.set(anchorX - 12, anchorY + 22, anchorZ + 12);
  sun.target.position.set(anchorX, anchorY, anchorZ);
}

function updateCamera(dt, instant = false) {
  const angle = player.yaw + yawOrbit;
  const fx = Math.sin(angle), fz = -Math.cos(angle);
  if (cameraMode === 0) {
    desired.set(player.x - fx * 6.8, groundPose.height + 2.9 + pitchOrbit * 2, player.z - fz * 6.8);
    desired.y = Math.max(desired.y, terrainHeight(desired.x,desired.z)+1.8);
    const tx = player.x + fx * 5.2, tz = player.z + fz * 5.2;
    target.set(tx, terrainHeight(tx,tz) + 1.3 + pitchOrbit, tz);
    car.visible = true;
  } else {
    const cx = player.x + Math.sin(player.yaw), cz = player.z - Math.cos(player.yaw);
    desired.set(cx, drivingHeight(cx,cz)+1.84, cz);
    target.set(desired.x + fx * 20, desired.y + pitchOrbit * 3, desired.z + fz * 20);
    car.visible = false;
  }
  camera.position.lerp(desired, instant ? 1 : 1 - Math.exp(-dt * (cameraMode === 0 ? 4.5 : 8)));
  camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x,camera.position.z)+1.1);
  camera.lookAt(target);
}

function hud() {
  const kph = Math.round(Math.abs(player.speed) * 3.6);
  $('speed').textContent = String(kph).padStart(2, '0');
  $('gear').textContent = player.speed < -.05 ? 'R' : player.speed > .05 ? 'D' : 'N';
  $('speed-bar').style.width = Math.min(100, kph / (MAX_FORWARD_SPEED * 3.6) * 100) + '%';
}
function reset() {
  player = createVehicleState(SPAWN);
  accumulator = 0;
  yawOrbit = 0;
  pitchOrbit = .15;
  input.releaseAll();
  car.userData.shell.rotation.z = 0;
  updateScene(0);
  updateCamera(0, true);
  hud();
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
  if (event.repeat || paused) return;
  if (event.code === 'Escape') { event.preventDefault(); settings.open(); return; }
  if (event.code === 'KeyR') reset();
  if (event.code === 'KeyC') toggleCamera();
});
canvas.addEventListener('pointerdown', event => {
  if (paused || pointer || (event.pointerType === 'mouse' && event.button !== 0)) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (paused || pointer?.id !== event.pointerId) return;
  yawOrbit = THREE.MathUtils.clamp(yawOrbit - (event.clientX - pointer.x) * .006, -2.2, 2.2);
  pitchOrbit = THREE.MathUtils.clamp(pitchOrbit + (event.clientY - pointer.y) * .004, -.33, .65);
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if (pointer?.id === event.pointerId) pointer = null;
  });
}
window.addEventListener('blur', () => { pointer = null; });
document.addEventListener('visibilitychange', () => {
  accumulator = 0;
  last = performance.now();
});

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / Math.max(1, innerHeight);
  applyRenderDistance();
}
window.addEventListener('resize', resize);
resize();
reset();

function frame(now) {
  const dt = Math.max(0, Math.min((now - last) / 1000, .1));
  last = now;
  if (paused) {
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
    return;
  }
  const ctrl = input.read();
  yawOrbit = THREE.MathUtils.clamp(yawOrbit - ctrl.orbit * 1.92 * dt, -2.2, 2.2);
  // Passos fixos desacoplam a dirigibilidade da taxa de quadros.
  accumulator += dt;
  while (accumulator >= FIXED_STEP) {
    const grade = sampleVehicleGround(player,terrainHeight).grade;
    stepVehicle(player, ctrl, FIXED_STEP, grade);
    accumulator -= FIXED_STEP;
  }
  updateScene(dt);
  updateCamera(dt);
  hud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
renderer.render(scene, camera);
$('status').hidden = true;
requestAnimationFrame(frame);
