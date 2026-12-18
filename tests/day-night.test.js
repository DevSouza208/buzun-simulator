import test from 'node:test';
import assert from 'node:assert/strict';
import {formatClock,parseClock,createDayClock,skyState,executeTimeCommand} from '../src/day-night.js';
test('relógio inicia às nove, avança um minuto por segundo e atravessa meia-noite',()=>{
  const clock=createDayClock();assert.equal(clock.text,'09:00');
  clock.advance(60);assert.equal(clock.text,'10:00');
  clock.set(1439.5);clock.advance(1);assert.equal(clock.text,'00:00');
  clock.setRunning(false);clock.advance(90);assert.equal(clock.text,'00:00');
  clock.setRunning(true);clock.advance(1);assert.equal(clock.text,'00:01');
  assert.equal(formatClock(-1),'23:59');
});
test('horários válidos e inválidos',()=>{
  assert.equal(parseClock('6:05'),365);
  assert.equal(parseClock('00:00'),0);
  assert.equal(parseClock('23:59'),1439);
  assert.equal(parseClock('12'),720);
  for(const invalid of ['24:00','5:60','-1','abc','12:3','12:00 x',''])assert.equal(parseClock(invalid),null);
});
test('as imagens e a iluminação têm pesos contínuos que somam um',()=>{
  for(let m=0;m<1440;m+=.25){
    const a=skyState(m),b=skyState(m+.25);
    assert.ok(Math.abs(a.day+a.twilight+a.night-1)<1e-8);
    for(const key of ['day','twilight','night']){
      assert.ok(a[key]>=0&&a[key]<=1);
      assert.ok(Math.abs(a[key]-b[key])<.01);
    }
    assert.ok(a.lightDirection.every(Number.isFinite));
  }
  assert.equal(skyState(0).night,1);assert.equal(skyState(720).day,1);
  assert.equal(skyState(360).twilight,1);assert.equal(skyState(1080).twilight,1);
});
test('comandos de horário, congelamento, retomada, consulta e ajuda não executam código',()=>{
  const clock=createDayClock();
  for(const [command,expected] of [['definir noite','00:00'],['dia','12:00'],['hora 18:30','18:30'],['/time set 07:15','07:15'],['amanhecer','06:00']]){
    assert.equal(executeTimeCommand(command,clock).ok,true);assert.equal(clock.text,expected);
  }
  for(const invalid of ['hora 24:00','hora 12 texto','constructor','alert(1)','hora -1']){
    assert.equal(executeTimeCommand(invalid,clock).ok,false);assert.equal(clock.text,'06:00');
  }
  assert.equal(executeTimeCommand('tempo pausar',clock).ok,true);assert.equal(clock.running,false);
  assert.equal(executeTimeCommand('tempo continuar',clock).ok,true);assert.equal(clock.running,true);
  assert.equal(executeTimeCommand('ajuda',clock).ok,true);assert.ok(executeTimeCommand('limpar',clock).clear);
});

test('terminal abre, pausa direção, executa atalhos e libera jogo ao fechar',async()=>{
  const {bindDebugTerminal}=await import('../src/debug-terminal.js');
  class El extends EventTarget{
    constructor(){super();this.children=[];this.value='';this.textContent='';this.dataset={};this.open=false;}
    append(row){this.children.push(row);}
    get childElementCount(){return this.children.length;}
    replaceChildren(){this.children=[];}
    get firstElementChild(){return {remove:()=>this.children.shift()};}
    showModal(){this.open=true;}
    close(){this.open=false;this.dispatchEvent(new Event('close'));}
    focus(){this.focused=true;}
    blur(){this.focused=false;}
    click(){this.dispatchEvent(new Event('click'));}
  }
  const previousDocument=globalThis.document,previousMM=globalThis.matchMedia;
  globalThis.document={createElement:()=>new El()};globalThis.matchMedia=()=>({matches:false});
  try{
    const elements=Object.fromEntries(['dialog','button','readout','phase','picker','form','entry','log','close','apply'].map(key=>[key,new El()]));
    const night=new El();night.dataset.timeCommand='noite';elements.dialog.querySelectorAll=()=>[night];
    const clock=createDayClock();let paused=false,changes=0;
    const terminal=bindDebugTerminal({...elements,clock,onOpen:()=>paused=true,onClose:()=>paused=false,onTimeChange:()=>changes++});
    assert.equal(elements.readout.textContent,'09:00');elements.button.click();
    assert.ok(terminal.isOpen&&paused&&elements.entry.focused);
    night.click();assert.equal(clock.text,'00:00');assert.equal(elements.readout.textContent,'00:00');
    elements.picker.value='17:30';elements.apply.click();assert.equal(clock.text,'17:30');
    elements.entry.value='tempo pausar';elements.form.dispatchEvent(new Event('submit',{cancelable:true}));
    assert.equal(clock.running,false);assert.equal(elements.phase.textContent,'Tempo congelado');
    elements.entry.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'ArrowUp'}));
    assert.equal(elements.entry.value,'tempo pausar');assert.equal(changes,3);
    elements.close.click();assert.equal(terminal.isOpen,false);assert.equal(paused,false);
  }finally{globalThis.document=previousDocument;globalThis.matchMedia=previousMM;}
});
