// Atribuições por ação, independentes do dispositivo e da renderização.
export const ACTIONS=Object.freeze([
  {id:'accelerate',label:'Acelerar',group:'Direção',held:true},
  {id:'brake',label:'Frear',group:'Direção',held:true},
  {id:'left',label:'Virar à esquerda',group:'Direção',held:true},
  {id:'right',label:'Virar à direita',group:'Direção',held:true},
  {id:'horn',label:'Buzina',group:'Direção',held:true},
  {id:'gearD',label:'Marcha D',group:'Marchas'},
  {id:'gearN',label:'Marcha N',group:'Marchas'},
  {id:'gearR',label:'Marcha R',group:'Marchas'},
  {id:'gearP',label:'Marcha P',group:'Marchas'},
  {id:'gearPrevious',label:'Marcha anterior',group:'Marchas'},
  {id:'gearNext',label:'Próxima marcha',group:'Marchas'},
  {id:'orbitLeft',label:'Girar câmera à esquerda',group:'Câmera',held:true},
  {id:'orbitRight',label:'Girar câmera à direita',group:'Câmera',held:true},
  {id:'cameraDrag',label:'Arrastar câmera com mouse',group:'Câmera',held:true,mouseOnly:true},
  {id:'camera',label:'Alternar câmera',group:'Câmera'},
  {id:'reset',label:'Reiniciar veículo',group:'Jogo'},
  {id:'settings',label:'Abrir ajustes',group:'Jogo'},
  {id:'map',label:'Abrir mapa',group:'Jogo'},
  {id:'signalLeft',label:'Seta esquerda',group:'Iluminação'},
  {id:'signalRight',label:'Seta direita',group:'Iluminação'},
  {id:'hazard',label:'Pisca-alerta',group:'Iluminação'},
  {id:'terminal',label:'Abrir terminal',group:'Jogo'},
]);
export const DEVICES=['keyboard','gamepad'];
export const SLOT_COUNT=2;
const key=(code)=>'key:'+code;
const mouse=(button)=>'mouse:'+button;
const button=(n)=>'button:'+n;
const axis=(n,sign)=>'axis:'+n+':'+sign;
const rawDefaults={
  keyboard:{
    accelerate:[key('KeyW'),key('ArrowUp')],brake:[key('KeyS'),key('ArrowDown')],
    left:[key('KeyA'),key('ArrowLeft')],right:[key('KeyD'),key('ArrowRight')],
    gearD:[key('Digit1'),key('Numpad1')],gearN:[key('Digit2'),key('Numpad2')],
    gearR:[key('Digit3'),key('Numpad3')],gearP:[key('KeyP'),key('Digit4')],
    horn:[key('KeyH')],signalLeft:[key('KeyZ')],signalRight:[key('KeyV')],hazard:[key('KeyX')],
    cameraDrag:[mouse(0)],camera:[key('KeyC')],reset:[key('KeyR')],map:[key('KeyM')],terminal:[key('Quote'),key('Backquote')],
  },
  gamepad:{
    horn:[button(10)],
    accelerate:[button(7),button(0)],brake:[button(6)],
    left:[axis(0,'-')],right:[axis(0,'+')],
    gearPrevious:[button(4)],gearNext:[button(5)],
    orbitLeft:[axis(2,'-')],orbitRight:[axis(2,'+')],
    camera:[button(3)],reset:[button(2)],settings:[button(9)],map:[button(8)],
  }
};
export function supportsAction(device,action){
  return DEVICES.includes(device)&&!(action.mouseOnly&&device!=='keyboard')&&!(action.gamepadOnly&&device!=='gamepad');
}
export function validToken(device,action,token){
  if(token===null)return true;
  if(typeof token!=='string')return false;
  if(device==='keyboard'){
    if(action.mouseOnly)return /^mouse:[0-4]$/.test(token);
    if(/^mouse:[0-4]$/.test(token))return true;
    if(!/^key:[A-Za-z0-9]+$/.test(token))return false;
    const code=token.slice(4);
    // Escape está sempre disponível para cancelar a captura/abrir ajustes.
    return !['Escape','Tab','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight','OSLeft','OSRight'].includes(code);
  }
  if(action.id==='accelerate'||action.id==='brake'){
    if(/^pedal:\d{1,2}:[+-]$/.test(token))return true;
  }
  return /^button:\d{1,2}$/.test(token)||/^axis:\d{1,2}:[+-]$/.test(token);
}
export function normalizeBindings(value={}){
  const result={};
  for(const device of DEVICES){
    const seen=new Set(), map={};
    for(const action of ACTIONS.filter(a=>supportsAction(device,a))){
      const raw=Array.isArray(value?.[device]?.[action.id])?value[device][action.id]:rawDefaults[device][action.id]??[];
      map[action.id]=Array.from({length:SLOT_COUNT},(_,i)=>{
        const token=raw[i]??null;
        if(!validToken(device,action,token)||seen.has(token))return null;
        if(token!==null)seen.add(token);
        return token;
      });
    }
    result[device]=map;
  }
  return result;
}
export const DEFAULT_BINDINGS=normalizeBindings();
export const BINDINGS_STORAGE_KEY='buzun.bindings.v1';
export function loadBindings(storage){
  try{return normalizeBindings(JSON.parse(storage.getItem(BINDINGS_STORAGE_KEY)||'{}'))}
  catch{return normalizeBindings()}
}
export function saveBindings(storage,value){
  const result=normalizeBindings(value);
  try{storage.setItem(BINDINGS_STORAGE_KEY,JSON.stringify(result))}catch{}
  return result;
}
export function getBindings(){
  try{return loadBindings(window.localStorage)}catch{return normalizeBindings()}
}
export function findBinding(map,token){
  for(const [action,slots] of Object.entries(map))if(slots.includes(token))return {action,slot:slots.indexOf(token)};
  return null;
}
export function assignBinding(value,device,actionId,slot,token){
  const next=normalizeBindings(value),action=ACTIONS.find(a=>a.id===actionId);
  if(!action||!supportsAction(device,action)||!Number.isInteger(slot)||slot<0||slot>=SLOT_COUNT||!validToken(device,action,token))return {ok:false,reason:'invalid'};
  const prior=token===null?null:findBinding(next[device],token);
  if(prior&&(prior.action!==actionId||prior.slot!==slot))return {ok:false,reason:'conflict',action:prior.action,slot:prior.slot};
  next[device][actionId][slot]=token;
  return {ok:true,bindings:next};
}
const keyLabels={Quote:"'",Backquote:'`',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Space:'Espaço',Backspace:'Backspace',Enter:'Enter',ShiftLeft:'Shift E',ShiftRight:'Shift D'};
const padLabels=['A / ×','B / ○','X / □','Y / △','LB / L1','RB / R1','LT / L2','RT / R2','Select','Start','L3','R3','D-pad ↑','D-pad ↓','D-pad ←','D-pad →','Home'];
export function bindingLabel(token){
  if(!token)return '—';
  const [type,n,sign]=token.split(':');
  if(type==='pedal')return 'Pedal '+n+(sign==='-'?' (invertido)':'');
  if(type==='key')return keyLabels[n]??n.replace(/^Key/,'').replace(/^Digit/,'').replace(/^Numpad/,'Num ');
  if(type==='mouse')return ['Mouse E','Mouse meio','Mouse D','Mouse 4','Mouse 5'][Number(n)]??'Mouse '+n;
  if(type==='button')return padLabels[Number(n)]??'Botão '+n;
  if(type==='axis'){
    const names=['Analógico E','Analógico E','Analógico D','Analógico D'];
    const direction=Number(n)%2===0?(sign==='-'?'←':'→'):(sign==='-'?'↑':'↓');
    return (names[Number(n)]??'Eixo '+n)+' '+direction;
  }
  return token;
}
export function normalizeSticks(raw){
  const pct=(value,min,max,fallback)=>Number.isFinite(value)?Math.max(min,Math.min(max,Math.round(value))):fallback;
  return {steer:pct(raw?.steer,50,200,100),assist:pct(raw?.assist,0,100,50),camera:pct(raw?.camera,25,200,100),dead:pct(raw?.dead,0,40,15)};
}
// Remove o ruído inicial sem criar um salto nem perder o batente.
export function analogPedal(value){
  if(!Number.isFinite(value))return 0;
  return Math.max(0,Math.min(1,(value-.02)/.98));
}
export function gamepadValue(pad,token,action,sticks){
  if(!pad||!token)return 0;
  const [type,index,sign]=token.split(':');
  const i=Number(index);
  const pedal=action==='accelerate'||action==='brake';
  const level=v=>pedal?analogPedal(v):Math.max(0,Math.min(1,v));
  if(type==='pedal'){
    const raw=pad.axes?.[i];
    if(!Number.isFinite(raw))return 0;
    const travel=(1+raw*(sign==='-'?-1:1))/2;
    return analogPedal(travel);
  }
  if(type==='button'){
    const b=pad.buttons?.[i];return level(b?.value||Number(!!b?.pressed));
  }
  if(type==='axis'){
    const value=(pad.axes?.[i]||0)*(sign==='-'?-1:1);
    if(pedal)return level(value);
    // Sensitivity follows the mapped action, even when sticks are swapped.
    if(sticks){
      const steering=action==='left'||action==='right';
      if(steering||action==='orbitLeft'||action==='orbitRight'){
        if(value<=sticks.dead/100)return 0;
        const tilt=Math.min(1,value);
        if(!steering)return tilt*sticks.camera/100;
        // Rebase at the dead zone. Sensitivity shifts the midpoint while
        // preserving both ends. The polynomial eases into full lock.
        const u=(tilt-sticks.dead/100)/(1-sticks.dead/100);
        const gain=sticks.steer/100;
        const x=gain*u/(1+(gain-1)*u);
        const progressive=x*(.65+.35*x*x);
        return x+(progressive-x)*((sticks.assist??50)/100);
      }
    }
    return value>.15?Math.min(value,1):0;
  }
  return 0;
}
export function actionValue(map,action,read){
  let value=0;
  for(const token of map[action]??[])if(token)value=Math.max(value,read(token));
  return value;
}
export function activeGamepad(){
  try{return typeof navigator!=='undefined'&&navigator.getGamepads?Array.from(navigator.getGamepads()).find(Boolean)??null:null;}catch{return null;}
}
// Captura só entradas que se moveram a partir da amostra inicial;
// evita cadastrar botão já pressionado ou eixo de gatilho em repouso.
export function padSnapshot(pad){
  if(!pad)return null;
  return {id:pad.id??'',index:pad.index??0,buttons:Array.from(pad.buttons??[],b=>b.value||Number(!!b.pressed)),axes:Array.from(pad.axes??[])};
}
export function capturePadInput(base,pad,action){
  const current=padSnapshot(pad);
  if(!base||!current||base.id!==current.id||base.index!==current.index)return null;
  for(let i=0;i<current.buttons.length;i++)
    if(current.buttons[i]>.5&&(base.buttons[i]??0)<.4)return button(i);
  for(let i=0;i<current.axes.length;i++){
    const v=current.axes[i],delta=v-(base.axes[i]??0);
    // Pedal separado com repouso em -1 ou +1 usa as duas metades do eixo.
    if((action==='accelerate'||action==='brake')&&Math.abs(base.axes[i])>.85&&Math.abs(delta)>.55){
      return 'pedal:'+i+':'+(delta>0?'+':'-');
    }
    if(v>.55&&delta>.45)return axis(i,'+');
    if(v<-.55&&delta<-.45)return axis(i,'-');
  }
  return null;
}
