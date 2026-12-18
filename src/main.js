import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { createCar } from './car.js';
import { createInput } from './input.js';
import { createVehicleState, stepVehicle, modelYawFromHeading, MAX_FORWARD_SPEED, FIXED_STEP } from './driving.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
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

// Plano reciclado ao redor do veículo. A grade mantém o alinhamento no mundo.
// A neblina esconde suas bordas: o terreno não impõe limites de exploração.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800),
  new THREE.MeshLambertMaterial({ color: '#7a9780' }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(800, 160, '#617c6d', '#617c6d');
grid.position.y = .008;
grid.material.transparent = true;
grid.material.opacity = .28;
scene.add(grid);

let player = createVehicleState();
const input = createInput($('touch'));
let cameraMode = 0;
let yawOrbit = 0, pitchOrbit = .15;
let accumulator = 0;
let last = performance.now();
let pointer = null;
const desired = new THREE.Vector3();
const target = new THREE.Vector3();

function updateScene(dt, ctrl) {
  car.position.set(player.x, 0, player.z);
  car.rotation.y = modelYawFromHeading(player.yaw);
  const lean = THREE.MathUtils.clamp(-ctrl.steer * Math.abs(player.speed) * .003, -.055, .055);
  car.userData.shell.rotation.z = THREE.MathUtils.lerp(car.userData.shell.rotation.z, lean, Math.min(dt * 6, 1));
  const anchorX = Math.round(player.x / 20) * 20;
  const anchorZ = Math.round(player.z / 20) * 20;
  ground.position.set(anchorX, 0, anchorZ);
  grid.position.set(anchorX, .008, anchorZ);
  sun.position.set(anchorX - 12, 22, anchorZ + 12);
  sun.target.position.set(anchorX, 0, anchorZ);
}

function updateCamera(dt, instant = false) {
  const angle = player.yaw + yawOrbit;
  const fx = Math.sin(angle), fz = -Math.cos(angle);
  if (cameraMode === 0) {
    desired.set(player.x - fx * 6.8, 2.9 + pitchOrbit * 2, player.z - fz * 6.8);
    target.set(player.x + fx * 5.2, 1.3 + pitchOrbit, player.z + fz * 5.2);
    car.visible = true;
  } else {
    desired.set(player.x + Math.sin(player.yaw), 1.84, player.z - Math.cos(player.yaw));
    target.set(desired.x + fx * 20, desired.y + pitchOrbit * 3, desired.z + fz * 20);
    car.visible = false;
  }
  camera.position.lerp(desired, instant ? 1 : 1 - Math.exp(-dt * (cameraMode === 0 ? 4.5 : 8)));
  camera.lookAt(target);
}

function hud() {
  const kph = Math.round(Math.abs(player.speed) * 3.6);
  $('speed').textContent = String(kph).padStart(2, '0');
  $('gear').textContent = player.speed < -.05 ? 'R' : player.speed > .05 ? 'D' : 'N';
  $('speed-bar').style.width = Math.min(100, kph / (MAX_FORWARD_SPEED * 3.6) * 100) + '%';
}
function reset() {
  player = createVehicleState();
  accumulator = 0;
  yawOrbit = 0;
  pitchOrbit = .15;
  input.releaseAll();
  car.userData.shell.rotation.z = 0;
  updateScene(0, { steer: 0 });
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
  if (event.repeat) return;
  if (event.code === 'KeyR') reset();
  if (event.code === 'KeyC') toggleCamera();
});
canvas.addEventListener('pointerdown', event => {
  if (pointer || (event.pointerType === 'mouse' && event.button !== 0)) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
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
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
reset();

function frame(now) {
  const dt = Math.max(0, Math.min((now - last) / 1000, .1));
  last = now;
  const ctrl = input.read();
  yawOrbit = THREE.MathUtils.clamp(yawOrbit - ctrl.orbit * 1.92 * dt, -2.2, 2.2);
  // Passos fixos desacoplam a dirigibilidade da taxa de quadros.
  accumulator += dt;
  while (accumulator >= FIXED_STEP) {
    stepVehicle(player, ctrl, FIXED_STEP);
    accumulator -= FIXED_STEP;
  }
  updateScene(dt, ctrl);
  updateCamera(dt);
  hud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
renderer.render(scene, camera);
$('status').hidden = true;
requestAnimationFrame(frame);
