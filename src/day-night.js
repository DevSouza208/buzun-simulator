// Pure simulation clock; 24 game hours in 24 real minutes of active play.
export const DAY_MINUTES=1440;
export const INITIAL_MINUTES=9*60;
const wrap=minutes=>((minutes%DAY_MINUTES)+DAY_MINUTES)%DAY_MINUTES;
export function formatClock(minutes){
  const whole=Math.floor(wrap(minutes));
  return String(Math.floor(whole/60)).padStart(2,'0')+':'+String(whole%60).padStart(2,'0');
}
export function parseClock(value){
  const match=/^(\d{1,2})(?::(\d{2}))?$/.exec(String(value).trim());
  if(!match)return null;
  const h=Number(match[1]),m=Number(match[2]??0);
  return h<24&&m<60?h*60+m:null;
}
export function createDayClock(initial=INITIAL_MINUTES){
  let minutes=Number.isFinite(initial)?wrap(initial):INITIAL_MINUTES,running=true;
  return {
    get minutes(){return minutes;},get running(){return running;},
    get text(){return formatClock(minutes);},
    set(value){if(!Number.isFinite(value))return false;minutes=wrap(value);return true;},
    setRunning(value){running=!!value;},
    advance(seconds){if(running&&Number.isFinite(seconds)&&seconds>0)minutes=wrap(minutes+seconds);return minutes;}
  };
}
// Weights ordered day, dawn/dusk, night. Smooth at every boundary,
// including midnight, and independent from the rate of the simulation.
const anchors=[
  [0,0,0,1],[4.5,0,0,1],[6,0,1,0],[8,1,0,0],
  [16.5,1,0,0],[18,0,1,0],[20,0,0,1],[24,0,0,1]
];
const ease=t=>t*t*(3-2*t);
export function skyState(minutes){
  const hour=wrap(minutes)/60;
  const index=anchors.findIndex((point,i)=>i>0&&hour<=point[0]);
  const a=anchors[index-1],b=anchors[index],t=ease((hour-a[0])/(b[0]-a[0]));
  const [day,twilight,night]=[1,2,3].map(i=>a[i]+(b[i]-a[i])*t);
  const angle=(hour-6)*Math.PI/12;
  const lightDirection=[-Math.cos(angle),Math.max(.18,Math.abs(Math.sin(angle))),.38];
  const phase=night>.55?'Noite':twilight>.45?(hour<12?'Amanhecer':'Entardecer'):'Dia';
  return {day,twilight,night,lightDirection,phase};
}

const presets={
  dia:12*60,day:12*60,noite:0,night:0,
  amanhecer:6*60,morning:6*60,entardecer:18*60,sunset:18*60
};
export const COMMAND_HELP=[
  'hora HH:MM  — define o horário (ex.: hora 18:30)',
  'dia / noite / amanhecer / entardecer',
  'tempo pausar / tempo continuar  — congela ou retoma o relógio',
  'hora  — consulta o horário',
  'ajuda  — lista os comandos',
  'limpar  — limpa o histórico'
];
export function executeTimeCommand(raw,clock){
  const normalized=String(raw).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/^\//,'').replace(/\s+/g,' ');
  if(!normalized)return {ok:true,lines:[]};
  const command=normalized.replace(/^definir /,'').replace(/^time set /,'hora ');
  if(['ajuda','help','?'].includes(command))return {ok:true,lines:COMMAND_HELP};
  if(['limpar','clear'].includes(command))return {ok:true,clear:true,lines:[]};
  if(command==='hora'||command==='time')return {ok:true,lines:['Horário: '+clock.text+(clock.running?'':' (congelado)')]};
  if(['tempo pausar','time pause','pausar'].includes(command)){clock.setRunning(false);return {ok:true,lines:['Relógio congelado em '+clock.text+'.']};}
  if(['tempo continuar','time resume','continuar'].includes(command)){clock.setRunning(true);return {ok:true,lines:['Ciclo retomado.']};}
  const value=Object.hasOwn(presets,command)?presets[command]:/^(hora|time) /.test(command)?parseClock(command.slice(command.indexOf(' ')+1)):null;
  if(value!==null&&value!==undefined){clock.set(value);return {ok:true,lines:['Horário definido: '+clock.text+'.']};}
  return {ok:false,lines:['Comando inválido. Digite ajuda.']};
}
