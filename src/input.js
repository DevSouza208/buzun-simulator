import { createWheelState, normalizeControls, pointerAngle } from './wheel.js?v=0.0.12';
const clamp = value => Math.max(-1, Math.min(1, value));

export function createInput(root, canDrive = () => true, initialControls) {
  const keys = new Set();
  const pointers = new Map();
  const buttons = [...root.querySelectorAll('[data-drive]')];
  const arrows = root.querySelector('#steering-arrows');
  const wheelControl = root.querySelector('#steering-wheel');
  const wheelArt = root.querySelector('#wheel-art');
  const wheelReadout = root.querySelector('#wheel-readout');
  let options=normalizeControls(initialControls);
  const wheel=createWheelState(options.rotation);
  let wheelPointer=null, wheelBounds=null, lastDegrees=null;
  let shiftLeftHeld=false,shiftRightHeld=false;
  const drivingKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

  function syncWheel() {
    const degrees=Math.round(wheel.angle);
    if (wheelArt) wheelArt.style.transform='rotate('+wheel.angle.toFixed(2)+'deg)';
    if (degrees!==lastDegrees && wheelControl) {
      wheelControl.setAttribute('aria-valuenow',String(degrees));
      wheelControl.setAttribute('aria-valuetext',degrees===0?'Centralizado':Math.abs(degrees)+' graus à '+(degrees>0?'direita':'esquerda'));
      if (wheelReadout) wheelReadout.textContent=degrees+'°';
      lastDegrees=degrees;
    }
    wheelControl?.classList.toggle('dragging', wheel.active);
  }
  function sync() {
    const active = new Set(pointers.values());
    for (const button of buttons) {
      button.classList.toggle('pressed', active.has(button.dataset.drive));
      button.setAttribute('aria-pressed', String(active.has(button.dataset.drive)));
    }
  }
  function releaseAll() {
    keys.clear();
    pointers.clear();
    wheelPointer=null;
    wheelBounds=null;
    wheel.reset();
    sync();
    syncWheel();
  }
  function setControls(value) {
    releaseAll();
    options=normalizeControls(value);
    wheel.setRotation(options.rotation);
    if(arrows) arrows.hidden=options.mode!=='arrows';
    if(wheelControl) {
      wheelControl.hidden=options.mode!=='wheel';
      wheelControl.setAttribute('aria-valuemin',String(-options.rotation/2));
      wheelControl.setAttribute('aria-valuemax',String(options.rotation/2));
    }
    lastDegrees=null;
    syncWheel();
  }
  setControls(options);

  window.addEventListener('keydown', event => {
    if (!canDrive() || !drivingKeys.has(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', releaseAll);
  window.addEventListener('resize', () => {
    if(wheelPointer!==null && wheelControl) {
      wheelBounds=wheelControl.getBoundingClientRect();
      wheel.begin(null);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll();
  });
  for (const button of buttons) {
    // O toque prolongado não deve selecionar o rótulo nem abrir a lupa do iOS.
    button.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
    button.addEventListener('touchmove', event => event.preventDefault(), { passive: false });
    button.addEventListener('pointerdown', event => {
      if (!canDrive() || (event.pointerType === 'mouse' && event.button !== 0)) return;
      if (options.mode!=='arrows' && ['left','right'].includes(button.dataset.drive)) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, button.dataset.drive);
      sync();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => {
        if (pointers.delete(event.pointerId)) sync();
      });
    }
    button.addEventListener('contextmenu', event => event.preventDefault());
  }

  if (wheelControl) {
    wheelControl.addEventListener('touchstart',event=>event.preventDefault(),{passive:false});
    wheelControl.addEventListener('touchmove',event=>event.preventDefault(),{passive:false});
    wheelControl.addEventListener('contextmenu',event=>event.preventDefault());
    wheelControl.addEventListener('pointerdown',event=>{
      if (!canDrive() || options.mode!=='wheel' || wheelPointer!==null ||
          (event.pointerType==='mouse' && event.button!==0)) return;
      event.preventDefault();
      wheelPointer=event.pointerId;
      wheelControl.setPointerCapture(event.pointerId);
      wheelBounds=wheelControl.getBoundingClientRect();
      wheel.begin(pointerAngle(event.clientX,event.clientY,wheelBounds));
      syncWheel();
    });
    wheelControl.addEventListener('pointermove',event=>{
      if (event.pointerId!==wheelPointer || !canDrive()) return;
      event.preventDefault();
      wheel.move(pointerAngle(event.clientX,event.clientY,wheelBounds));
      syncWheel();
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      wheelControl.addEventListener(type,event=>{
        if(event.pointerId!==wheelPointer) return;
        wheelPointer=null;
        wheelBounds=null;
        wheel.release();
        syncWheel();
      });
    }
    // Controle acessível quando o volante for focado com teclado;
    // os comandos WASD/setas normais continuam funcionando no cenário.
    const wheelKeys=['ArrowLeft','ArrowRight','Home','End'];
    wheelControl.addEventListener('keydown',event=>{
      if(!wheelKeys.includes(event.code) || !canDrive() || wheelPointer!==null) return;
      event.preventDefault();
      event.stopPropagation();
      if(event.code==='Home' || event.code==='End') wheel.setAngle((event.code==='Home'?-1:1)*wheel.total/2);
      else wheel.setAngle(wheel.angle+(event.code==='ArrowLeft'?-1:1)*wheel.total/18);
      syncWheel();
    });
    wheelControl.addEventListener('keyup',event=>{
      if(!wheelKeys.includes(event.code) || wheelPointer!==null) return;
      wheel.release();
    });
    wheelControl.addEventListener('blur',()=>{if(wheelPointer===null)wheel.release();});
  }

  function read(dt=0) {
    if (!canDrive() || document.hidden || !document.hasFocus()) return { throttle: 0, brake: 0, steer: 0, orbit: 0 };
    const active = new Set(pointers.values());
    const held = (action, ...codes) => active.has(action) || codes.some(code => keys.has(code));
    let throttle = Number(held('accelerate', 'KeyW', 'ArrowUp'));
    let brake = Number(held('brake', 'KeyS', 'ArrowDown'));
    const keyboard = Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    const previousWheelAngle=wheel.angle;
    wheel.tick(dt);
    if(wheel.angle!==previousWheelAngle) syncWheel();
    let steer = options.mode==='arrows' ?
      Number(held('right','KeyD','ArrowRight'))-Number(held('left','KeyA','ArrowLeft')) :
      (keyboard || wheel.steer);
    let orbit = 0, gearStep=0;
    const pad = navigator.getGamepads ? Array.from(navigator.getGamepads()).find(Boolean) : null;
    if (pad) {
      const axis = Math.abs(pad.axes[0] || 0) > .15 ? pad.axes[0] : 0;
      if (Math.abs(axis) > Math.abs(steer)) steer = axis;
      throttle = Math.max(throttle, pad.buttons[7]?.value || (pad.buttons[0]?.pressed ? 1 : 0));
      brake = Math.max(brake, pad.buttons[6]?.value || 0);
      orbit = Math.abs(pad.axes[2] || 0) > .18 ? pad.axes[2] : 0;
      const left=!!pad.buttons[4]?.pressed,right=!!pad.buttons[5]?.pressed;
      gearStep=Number(right&&!shiftRightHeld)-Number(left&&!shiftLeftHeld);
      shiftLeftHeld=left;shiftRightHeld=right;
    }
    else { shiftLeftHeld=false;shiftRightHeld=false; }
    return { throttle, brake, steer: clamp(steer), orbit, gearStep };
  }
  return { read, releaseAll, setControls };
}
