const clamp = value => Math.max(-1, Math.min(1, value));

export function createInput(root, canDrive = () => true) {
  const keys = new Set();
  const pointers = new Map();
  const buttons = [...root.querySelectorAll('[data-drive]')];
  const drivingKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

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
    sync();
  }
  window.addEventListener('keydown', event => {
    if (!canDrive() || !drivingKeys.has(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll();
  });
  for (const button of buttons) {
    // O toque prolongado não deve selecionar o rótulo nem abrir a lupa do iOS.
    button.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
    button.addEventListener('touchmove', event => event.preventDefault(), { passive: false });
    button.addEventListener('pointerdown', event => {
      if (!canDrive() || (event.pointerType === 'mouse' && event.button !== 0)) return;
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

  function read() {
    if (!canDrive() || document.hidden || !document.hasFocus()) return { throttle: 0, brake: 0, steer: 0, orbit: 0 };
    const active = new Set(pointers.values());
    const held = (action, ...codes) => active.has(action) || codes.some(code => keys.has(code));
    let throttle = Number(held('accelerate', 'KeyW', 'ArrowUp'));
    let brake = Number(held('brake', 'KeyS', 'ArrowDown'));
    let steer = Number(held('right', 'KeyD', 'ArrowRight')) - Number(held('left', 'KeyA', 'ArrowLeft'));
    let orbit = 0;
    const pad = navigator.getGamepads ? Array.from(navigator.getGamepads()).find(Boolean) : null;
    if (pad) {
      const axis = Math.abs(pad.axes[0] || 0) > .15 ? pad.axes[0] : 0;
      if (Math.abs(axis) > Math.abs(steer)) steer = axis;
      throttle = Math.max(throttle, pad.buttons[7]?.value || (pad.buttons[0]?.pressed ? 1 : 0));
      brake = Math.max(brake, pad.buttons[6]?.value || 0);
      orbit = Math.abs(pad.axes[2] || 0) > .18 ? pad.axes[2] : 0;
    }
    return { throttle, brake, steer: clamp(steer), orbit };
  }
  return { read, releaseAll };
}
