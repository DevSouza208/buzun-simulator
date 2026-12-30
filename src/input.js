import { createDriveTimeline } from './frame-timing.js?v=0.0.174';
import { createWheelState, normalizeControls, pointerAngle } from './wheel.js?v=0.0.174';
import { normalizeSticks, ACTIONS, normalizeBindings, findBinding, gamepadValue, actionValue, activeGamepad, analogPedal } from './bindings.js?v=0.0.174';
const heldActions=new Set(ACTIONS.filter(action=>action.held).map(action=>action.id));
const tapActions=ACTIONS.filter(action=>!action.held);
const clamp = value => Math.max(-1, Math.min(1, value));

// Curso vertical: acelerador linear e freio com zona superior de força máxima.
export function touchPedal(x,y,rect,action='accelerate') {
  if(!rect||![x,y,rect.top,rect.width,rect.height].every(Number.isFinite)||rect.width<=0||rect.height<=0)return 0;
  const level=Math.max(0,Math.min(1,(rect.top+rect.height-y)/rect.height));
  return analogPedal(action==='brake'?level/.7:level);
}

export function createInput(root, canDrive = () => true, initialControls, {bindings,canvas,onAction,now=()=>performance.now()}={}) {
  const keys = new Set();
  const pointers = new Map();
  const pedalTouches=new Map();
  function pressure(action){
    let value=0;
    for(const [id,level] of pedalTouches){
      if(pointers.get(id)===action)value=Math.max(value,level);
    }
    return value;
  }
  const buttons = [...root.querySelectorAll('[data-drive]')];
  const arrows = root.querySelector('#steering-arrows');
  const wheelControl = root.querySelector('#steering-wheel');
  const wheelArt = root.querySelector('#wheel-art');
  const wheelReadout = root.querySelector('#wheel-readout');
  let sticks=normalizeSticks();
  function setSticks(value){sticks=normalizeSticks(value)}
  let options=normalizeControls(initialControls);
  const wheel=createWheelState(options.rotation);
  let wheelPointer=null, wheelBounds=null, lastDegrees=null;
  let mappings=normalizeBindings(bindings);
  const pressedPadActions=new Set();
  const mousePointers=new Map();
  const keyboardAction=token=>findBinding(mappings.keyboard,token)?.action;
  const localTimeline=createDriveTimeline({throttle:0,brake:0,digitalSteer:0,digitalConflict:false,wheelSteer:0,orbit:0,horn:false});
  const padTimeline=createDriveTimeline({throttle:0,brake:0,gamepadSteer:0,gamepadAssist:0,orbit:0,horn:false});
  function localControls(){
    const active=new Set(pointers.values());
    const digital=action=>actionValue(mappings.keyboard,action,token=>Number(keys.has(token)));
    const left=digital('left')||(options.mode==='arrows'&&active.has('left'));
    const right=digital('right')||(options.mode==='arrows'&&active.has('right'));
    return {
      throttle:Math.max(pressure('accelerate'),digital('accelerate')),
      brake:Math.max(pressure('brake'),digital('brake')),
      digitalSteer:Number(!!right)-Number(!!left),digitalConflict:!!left&&!!right,
      wheelSteer:options.mode==='wheel'&&wheel.active?wheel.steer:0,
      orbit:digital('orbitRight')-digital('orbitLeft'),
      horn:active.has('horn')||digital('horn')>.5
    };
  }
  function captureLocal(event){
    // timeStamp e RAF usam a mesma origem monotônica. Safari antigo pode
    // retornar epoch; nesse caso, utiliza o horário de recebimento.
    const time=now(),stamp=event?.timeStamp;
    localTimeline.record(Number.isFinite(stamp)&&stamp>=0&&stamp<=time&&time-stamp<1000?stamp:time,localControls());
  }
  function combine(local,pad){
    const axis=pad.gamepadSteer||0;
    const wheelValue=local.wheelSteer||0;
    const analogWins=Math.abs(axis)>Math.abs(wheelValue);
    return {...local,...pad,
      throttle:Math.max(local.throttle||0,pad.throttle||0),
      brake:Math.max(local.brake||0,pad.brake||0),
      orbit:Math.abs(pad.orbit)>Math.abs(local.orbit)?pad.orbit:local.orbit,
      steer:analogWins?axis:wheelValue,padAssist:analogWins?(pad.gamepadAssist||0):0,
      horn:local.horn||pad.horn};
  }
  function driveAt(at,dt){
    if(!canDrive()||document.hidden||!document.hasFocus())return {throttle:0,brake:0,steer:0,orbit:0,inactive:true};
    return {...combine(localTimeline.sample(at,dt*1000),padTimeline.sample(at,dt*1000)),timed:true};
  }
  function setBindings(value){
    mappings=normalizeBindings(value);
    releaseAll();
  }
  function isCameraDrag(event){
    return event.pointerType!=='mouse'||keyboardAction('mouse:'+event.button)==='cameraDrag';
  }

  let displayedSteer=null;
  function showSteering(value){
    if(value===displayedSteer&&value!==null)return;
    displayedSteer=value;
    syncWheel();
  }
  function syncWheel() {
    const angle=wheel.active||displayedSteer==null ? wheel.angle : clamp(displayedSteer)*wheel.total/2;
    const degrees=Math.round(angle);
    if (wheelArt) wheelArt.style.transform='rotate('+angle.toFixed(2)+'deg)';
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
      const action=button.dataset.drive;
      if(action==='accelerate'||action==='brake'){
        const level=pressure(action);
        button.style.setProperty('--pressure',Math.round(100*level)+'%');
        if(!level)active.delete(action);
      }
      button.classList.toggle('pressed', active.has(button.dataset.drive));
      button.setAttribute('aria-pressed', String(active.has(button.dataset.drive)));
    }
  }
  // Memoriza até um toque que começou e terminou entre dois quadros.
  let pendingTurn=0,heldTurn=0,turnSeconds=0,tapRemaining=0,tapDirection=0;
  function rememberTurn(action){
    if(action==='left'||action==='right'){
      pendingTurn=action==='left'?-1:1;
    }
  }
  function progressiveTurn(direction,dt,speed){
    if(direction!==heldTurn)turnSeconds=0;
    heldTurn=direction;
    if(!direction)return 0;
    // Manobras lentas precisam de esterço mais rápido; no asfalto rápido,
    // uma tecla não deve comandar o batente de uma vez.
    const high=Math.min(1,Math.abs(speed)/25);
    const duration=.28+.20*high;
    const initial=.20-.04*high;
    turnSeconds+=dt;
    const t=Math.min(1,turnSeconds/duration);
    return direction*(initial+(1-initial)*t*t*(3-2*t));
  }
  function advanceSteering(ctrl,dt,speed=0){
    if(ctrl.inactive){
      pendingTurn=heldTurn=turnSeconds=tapRemaining=tapDirection=0;
      return {steer:0,padAssist:0};
    }
    let direction=ctrl.digitalSteer||0;
    if(ctrl.timed||ctrl.digitalConflict||direction){
      pendingTurn=tapRemaining=tapDirection=0;
    }else{
      // Um toque curto continua válido mesmo se nenhum passo físico
      // ocorreu entre pressionar e soltar. Dura o mesmo em qualquer FPS.
      if(pendingTurn){tapDirection=pendingTurn;tapRemaining=.065;pendingTurn=0;}
      if(tapRemaining>0){
        direction=tapDirection;
        tapRemaining=Math.max(0,tapRemaining-dt);
      }
    }
    wheel.tick(dt);
    let steer=progressiveTurn(direction,dt,speed),padAssist=0;
    const wheelValue=ctrl.timed?(ctrl.wheelSteer||0):options.mode==='wheel'&&wheel.active?wheel.steer:0;
    if(Math.abs(wheelValue)>Math.abs(steer))steer=wheelValue;
    if(Math.abs(ctrl.gamepadSteer||0)>Math.abs(steer)){
      steer=ctrl.gamepadSteer;padAssist=ctrl.gamepadAssist;
    }
    return {steer:clamp(steer),padAssist};
  }
  function releaseAll() {
    pendingTurn=heldTurn=turnSeconds=tapRemaining=tapDirection=0;
    displayedSteer=null;
    keys.clear();
    mousePointers.clear();
    // Ao fechar ajustes, botões que ainda estão pressionados não
    // disparam ações pontuais até serem soltos e pressionados de novo.
    const pad=activeGamepad();
    pressedPadActions.clear();
    if(pad)for(const action of tapActions){
      if(actionValue(mappings.gamepad,action.id,token=>gamepadValue(pad,token))>.5)pressedPadActions.add(action.id);
    }
    pointers.clear();
    pedalTouches.clear();
    wheelPointer=null;
    wheelBounds=null;
    wheel.reset();
    localTimeline.reset();padTimeline.reset();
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
    if (!canDrive()||event.ctrlKey||event.metaKey||event.altKey) return;
    const token='key:'+event.code,action=keyboardAction(token);
    if(!action)return;
    event.preventDefault();
    if(!event.repeat)rememberTurn(action);
    if(heldActions.has(action)){keys.add(token);captureLocal(event);}
    else if(!event.repeat)onAction?.(action);
  });
  window.addEventListener('keyup', event => {if(keys.delete('key:'+event.code))captureLocal(event);});
  canvas?.addEventListener('mousedown',event=>{
    if(!canDrive())return;
    const token='mouse:'+event.button,action=keyboardAction(token);
    if(!action||action==='cameraDrag')return;
    event.preventDefault();
    if(heldActions.has(action)){
      // Cada botão do mouse é mantido separadamente.
      if(!keys.has(token))rememberTurn(action);
      mousePointers.set(token,true);
      keys.add(token);captureLocal(event);
    }else onAction?.(action);
  });
  window.addEventListener('mouseup',event=>{
    const token='mouse:'+event.button;
    if(mousePointers.delete(token)){keys.delete(token);captureLocal(event);}
  });
  canvas?.addEventListener('pointercancel',event=>{for(const token of mousePointers.keys())keys.delete(token);mousePointers.clear();captureLocal(event);});
  canvas?.addEventListener('auxclick',event=>{
    if(keyboardAction('mouse:'+event.button))event.preventDefault();
  });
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
    const pedal=['accelerate','brake'].includes(button.dataset.drive);
    function measure(event){
      pedalTouches.set(event.pointerId,touchPedal(event.clientX,event.clientY,button.getBoundingClientRect(),button.dataset.drive));
    }
    if(pedal)button.addEventListener('pointermove',event=>{
      if(pointers.get(event.pointerId)!==button.dataset.drive)return;
      measure(event);
      captureLocal(event);sync();
    });
    // O toque prolongado não deve selecionar o rótulo nem abrir a lupa do iOS.
    button.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
    button.addEventListener('touchmove', event => event.preventDefault(), { passive: false });
    button.addEventListener('pointerdown', event => {
      if (!canDrive() || (event.pointerType === 'mouse' && event.button !== 0)) return;
      if (options.mode!=='arrows' && ['left','right'].includes(button.dataset.drive)) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      rememberTurn(button.dataset.drive);
      pointers.set(event.pointerId, button.dataset.drive);
      if(pedal)measure(event);
      captureLocal(event);sync();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => {
        pedalTouches.delete(event.pointerId);
        if (pointers.delete(event.pointerId)){captureLocal(event);sync();}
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
      if(displayedSteer!==null)wheel.setAngle(clamp(displayedSteer)*wheel.total/2);
      wheel.begin(pointerAngle(event.clientX,event.clientY,wheelBounds));
      captureLocal(event);syncWheel();
    });
    wheelControl.addEventListener('pointermove',event=>{
      if (event.pointerId!==wheelPointer || !canDrive()) return;
      event.preventDefault();
      wheel.move(pointerAngle(event.clientX,event.clientY,wheelBounds));
      captureLocal(event);syncWheel();
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      wheelControl.addEventListener(type,event=>{
        if(event.pointerId!==wheelPointer) return;
        wheelPointer=null;
        wheelBounds=null;
        wheel.release();
        captureLocal(event);syncWheel();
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
      captureLocal(event);syncWheel();
    });
    wheelControl.addEventListener('keyup',event=>{
      if(!wheelKeys.includes(event.code) || wheelPointer!==null) return;
      wheel.release();captureLocal(event);
    });
    wheelControl.addEventListener('blur',event=>{if(wheelPointer===null){wheel.release();captureLocal(event);}});
  }

  function read(dt=0,sampleTime=now()) {
    if (!canDrive() || document.hidden || !document.hasFocus()) return { throttle: 0, brake: 0, steer: 0, orbit: 0, inactive:true };
    const local=localControls();
    let gearStep=0;
    const actions=[];
    const pad=activeGamepad();
    const padValue=action=>actionValue(mappings.gamepad,action,token=>gamepadValue(pad,token,action,sticks));
    const padCtrl={throttle:0,brake:0,gamepadSteer:0,gamepadAssist:0,orbit:0,horn:false};
    if(pad){
      const axis=padValue('right')-padValue('left');
      padCtrl.gamepadSteer=axis;
      if(axis){
        const action=axis>0?'right':'left';
        const stick=actionValue(mappings.gamepad,action,token=>
          token.startsWith('axis:')?gamepadValue(pad,token,action,sticks):0);
        if(stick===padValue(action))padCtrl.gamepadAssist=sticks.assist/100;
      }
      padCtrl.throttle=padValue('accelerate');
      padCtrl.brake=padValue('brake');
      padCtrl.orbit=padValue('orbitRight')-padValue('orbitLeft');
      padCtrl.horn=padValue('horn')>.5;
      for(const action of tapActions){
        const pressed=padValue(action.id)>.5;
        if(pressed&&!pressedPadActions.has(action.id)){
          if(action.id==='gearPrevious')gearStep--;
          else if(action.id==='gearNext')gearStep++;
          else actions.push(action.id);
        }
        if(pressed)pressedPadActions.add(action.id);else pressedPadActions.delete(action.id);
      }
    }else pressedPadActions.clear();
    // Gamepad não emite eventos de eixo: conserva a última amostra conhecida
    // até a nova consulta, sem aplicá-la retroativamente a todo o quadro.
    padTimeline.record(sampleTime,padCtrl);
    return {...combine(local,padCtrl),gearStep,actions};
  }
  function brakeHeld(){
    const keyboard=actionValue(mappings.keyboard,'brake',token=>Number(keys.has(token)));
    const pad=activeGamepad();
    const gamepad=pad?actionValue(mappings.gamepad,'brake',token=>gamepadValue(pad,token,'brake')):0;
    return Math.max(keyboard,gamepad,pressure('brake'))>.02;
  }
  return { read, driveAt, advanceSteering, showSteering, setSticks, releaseAll, setControls, setBindings, isCameraDrag, brakeHeld };
}



