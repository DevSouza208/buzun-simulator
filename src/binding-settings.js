import { normalizeSticks, ACTIONS, SLOT_COUNT, supportsAction, normalizeBindings, assignBinding, bindingLabel, activeGamepad, padSnapshot, capturePadInput } from './bindings.js?v=0.0.176';

export function bindBindingSettings({dialog,initial,onChange,onSticksChange}){
  const $=id=>dialog.querySelector('#'+id);
  const stickKey='buzun.sticks';
  let savedSticks;
  try{savedSticks=JSON.parse(window.localStorage.getItem(stickKey))}catch{}
  let sticks=normalizeSticks(savedSticks);
  function syncSticks(save){
    for(const [name,value] of Object.entries(sticks)){
      const id='stick-'+name;
      $(id).value=String(value);
      $(id+'-value').textContent=value+'%';
      $(id).setAttribute('aria-valuetext',value+'%');
    }
    if(save)try{window.localStorage.setItem(stickKey,JSON.stringify(sticks))}catch{}
    onSticksChange?.({...sticks});
  }
  for(const name of Object.keys(sticks)){
    $('stick-'+name).addEventListener('input',event=>{
      sticks=normalizeSticks({...sticks,[name]:Number(event.target.value)});
      syncSticks(true);
    });
  }
  syncSticks(false);
  const deviceTabs=[...dialog.querySelectorAll('[data-control-device]')];
  const editor=$('binding-capture'),captureTitle=$('capture-title'),captureHelp=$('capture-help');
  const captureMessage=$('capture-message'),mouseZone=$('capture-mouse'),captureFocus=$('capture-focus');
  let device='touch',bindings=normalizeBindings(initial),capture=null,pollId=null;
  const rows=new Map();
  const updatePadStatus=()=>{
    const pad=activeGamepad();
    $('gamepad-status').textContent=pad?'Controle conectado: '+(pad.id||'Gamepad'):'Nenhum controle detectado. Conecte e pressione um botão.';
  };
  function stopCapture(focus=true){
    if(pollId!==null){cancelAnimationFrame(pollId);pollId=null;}
    const previous=capture;
    capture=null;editor.hidden=true;
    if(previous&&focus)previous.button.focus();
  }
  function sync(){
    for(const [kind,commands] of rows)for(const [id,buttons] of commands){
      buttons.forEach((button,i)=>{
        const token=bindings[kind][id][i];
        button.textContent=bindingLabel(token);
        const action=ACTIONS.find(a=>a.id===id);
        button.setAttribute('aria-label',action.label+', '+(i===0?'principal':'alternativo')+': '+(token?bindingLabel(token):'não atribuído'));
      });
    }
  }
  function commit(value){
    bindings=normalizeBindings(value);sync();onChange(bindings);
  }
  function apply(token){
    if(!capture)return;
    const {kind,id,slot}=capture;
    const result=assignBinding(bindings,kind,id,slot,token);
    if(!result.ok){
      captureMessage.textContent=result.reason==='conflict'
        ?'Já atribuído a '+ACTIONS.find(a=>a.id===result.action)?.label+' ('+(result.slot===0?'principal':'alternativo')+'). Remova a atribuição anterior ou escolha outro comando.'
        :'Esse comando não aceita a entrada selecionada.';
      return;
    }
    commit(result.bindings);stopCapture();
  }
  function pollPad(){
    if(!capture||capture.kind!=='gamepad')return;
    const pad=activeGamepad();
    if(!pad){
      capture.base=null;
      captureMessage.textContent='Conecte um controle e pressione qualquer botão.';
    }else{
      const now=padSnapshot(pad);
      if(!capture.base||capture.base.id!==now.id||capture.base.index!==now.index){
        capture.base=now;
        captureMessage.textContent='Controle detectado. Solte os botões e mova o comando desejado.';
      }else{
        const token=capturePadInput(capture.base,pad,capture.id);
        if(token){
          apply(token);
          if(!capture)return;
          // Após conflito, a próxima tentativa deve ser uma entrada nova.
          capture.base=now;
        }else{
          // Permite soltar um botão que estava pressionado ao abrir.
          capture.base.buttons=capture.base.buttons.map((v,i)=>Math.min(v,now.buttons[i]??v));
          // Atualiza a origem assim que um eixo regressa ao centro.
          capture.base.axes=capture.base.axes.map((v,i)=>Math.abs(now.axes[i]??v)<.2?(now.axes[i]??v):v);
        }
      }
    }
    pollId=requestAnimationFrame(pollPad);
  }
  function begin(kind,action,slot,button){
    stopCapture(false);
    capture={kind,id:action.id,slot,button,base:padSnapshot(activeGamepad())};
    captureTitle.textContent=action.label+' · '+(slot===0?'Principal':'Alternativo');
    captureHelp.textContent=kind==='gamepad'?'Pressione um botão, gatilho ou mova um analógico.':
      action.mouseOnly?'Clique na área abaixo com o botão do mouse desejado.':'Pressione uma tecla ou clique na área abaixo com um botão do mouse.';
    captureMessage.textContent='';
    mouseZone.hidden=kind!=='keyboard';
    editor.hidden=false;
    captureFocus.focus();
    if(kind==='gamepad')pollId=requestAnimationFrame(pollPad);
  }
  for(const kind of ['keyboard','gamepad']){
    const list=$(kind+'-bindings'),commands=new Map();rows.set(kind,commands);
    let group;
    for(const action of ACTIONS.filter(a=>supportsAction(kind,a))){
      if(action.group!==group){
        group=action.group;
        const head=document.createElement('h3');head.className='binding-group';head.textContent=group;list.append(head);
      }
      const row=document.createElement('div');row.className='binding-row';
      const label=document.createElement('span');label.textContent=action.label;row.append(label);
      const buttons=[];
      for(let slot=0;slot<SLOT_COUNT;slot++){
        const button=document.createElement('button');button.type='button';button.className='binding-slot';
        button.addEventListener('click',()=>begin(kind,action,slot,button));
        buttons.push(button);row.append(button);
      }
      commands.set(action.id,buttons);list.append(row);
    }
  }
  function selectDevice(id){
    stopCapture(false);device=id;
    for(const tab of deviceTabs){
      const selected=tab.dataset.controlDevice===device;
      tab.setAttribute('aria-pressed',String(selected));
      $(tab.getAttribute('aria-controls')).hidden=!selected;
    }
    if(device==='gamepad')updatePadStatus();
  }
  for(const tab of deviceTabs)tab.addEventListener('click',()=>selectDevice(tab.dataset.controlDevice));
  dialog.addEventListener('keydown',event=>{
    if(!capture)return;
    if(event.code==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();stopCapture();return;
    }
    if(event.code==='Tab'){
      event.preventDefault();event.stopImmediatePropagation();
      const targets=[$('capture-clear'),$('capture-cancel')],index=targets.indexOf(document.activeElement);
      const next=index<0?(event.shiftKey?1:0):(index+(event.shiftKey?-1:1)+2)%2;
      targets[next].focus();return;
    }
    if(capture.kind!=='keyboard')return;
    if((event.code==='Enter'||event.code==='Space')&&event.target?.closest?.('#capture-cancel, #capture-clear'))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!event.repeat)apply('key:'+event.code);
  },true);
  mouseZone.addEventListener('pointerdown',event=>{
    if(capture?.kind!=='keyboard'||event.pointerType!=='mouse')return;
    event.preventDefault();apply('mouse:'+event.button);
  });
  mouseZone.addEventListener('contextmenu',event=>event.preventDefault());
  $('capture-cancel').addEventListener('click',()=>stopCapture());
  $('capture-clear').addEventListener('click',()=>apply(null));
  editor.addEventListener('click',event=>{if(event.target===editor)stopCapture();});
  dialog.addEventListener('cancel',event=>{if(capture){event.preventDefault();stopCapture();}});
  dialog.addEventListener('close',()=>stopCapture(false));
  window.addEventListener('gamepadconnected',updatePadStatus);
  window.addEventListener('gamepaddisconnected',updatePadStatus);
  sync();selectDevice('touch');
  return {get device(){return device;},cancel:stopCapture,focus(){deviceTabs.find(tab=>tab.dataset.controlDevice===device)?.focus();},
    resetDevice(){
      if(device==='touch')return false;
      if(device==='gamepad'){sticks=normalizeSticks();syncSticks(true)}
      const next=normalizeBindings(bindings);next[device]=normalizeBindings()[device];
      stopCapture(false);commit(next);return true;
    }};
}



