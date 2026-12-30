import {executeTimeCommand} from './day-night.js?v=0.0.179';
export function bindDebugTerminal({dialog,button,clock,readout,phase,picker,form,entry,log,close,apply,onOpen,onClose,onTimeChange,canOpen=()=>true}){
  const history=[];let cursor=0;
  function sync(){
    if(readout.textContent!==clock.text)readout.textContent=clock.text;
    if(dialog.open){picker.value=clock.text;phase.textContent=clock.running?'Ciclo ativo':'Tempo congelado';}
  }
  function append(lines,error=false){
    for(const line of lines){
      const row=document.createElement('div');row.textContent=line;if(error)row.className='terminal-error';
      log.append(row);
    }
    while(log.childElementCount>80)log.firstElementChild.remove();
    log.scrollTop=log.scrollHeight;
  }
  function run(raw){
    const value=raw.trim();if(!value)return;
    history.push(value);if(history.length>60)history.shift();cursor=history.length;
    append(['> '+value]);
    const result=executeTimeCommand(value,clock);
    if(result.clear)log.replaceChildren();
    append(result.lines,!result.ok);sync();
    if(result.ok)onTimeChange?.();
  }
  function open(){
    if(dialog.open||!canOpen())return;
    dialog.showModal();onOpen?.();sync();
    if(!matchMedia('(pointer: coarse)').matches)entry.focus();
    else close.focus();
  }
  function dismiss(){if(dialog.open)dialog.close();}
  button.addEventListener('click',open);
  close.addEventListener('click',dismiss);
  dialog.addEventListener('close',()=>{entry.value='';sync();onClose?.();button.blur();});
  form.addEventListener('submit',event=>{event.preventDefault();run(entry.value);entry.value='';});
  apply.addEventListener('click',()=>{if(picker.value)run('hora '+picker.value);});
  for(const control of dialog.querySelectorAll('[data-time-command]'))control.addEventListener('click',()=>run(control.dataset.timeCommand));
  entry.addEventListener('keydown',event=>{
    if(event.key==='ArrowUp'||event.key==='ArrowDown'){
      event.preventDefault();cursor=Math.max(0,Math.min(history.length,cursor+(event.key==='ArrowUp'?-1:1)));
      entry.value=history[cursor]??'';
    }
  });
  sync();append(['Buzun · console de testes','Digite ajuda para listar os comandos.']);
  return {open,close:dismiss,sync,get isOpen(){return dialog.open;}};
}



