// Menu principal estilo blocos (v0.0.99): casinha no canto, tiles grandes,
// pausa a simulação e volta pra cá ao fechar um submenu.
export function bindMainMenu({onOpen,onClose,canOpen}){
  const overlay=document.getElementById('main-menu');
  const home=document.getElementById('mobile-menu');
  const tiles=[...overlay.querySelectorAll('[data-menu-action]')];
  const targets={maps:'map-button',garage:'garage-button',settings:'settings-button',
    editor:'edit-map',radio:'radio-button',reset:'reset'};
  let open=false,returnToMenu=false,confirmReset=false,padPrev=[];
  const visibleTiles=()=>tiles.filter(t=>!t.hidden);
  function sync(){
    const editorTile=tiles.find(t=>t.dataset.menuAction==='editor');
    editorTile.hidden=document.getElementById('edit-map').hidden;
    document.getElementById('menu-map-name').textContent=
      document.getElementById('map-current').textContent;
    document.getElementById('menu-clock').textContent=
      document.getElementById('game-clock').textContent;
    const resetTile=tiles.find(t=>t.dataset.menuAction==='reset');
    resetTile.querySelector('strong').textContent=confirmReset?'Confirmar reinício?':'Reiniciar';
    resetTile.classList.toggle('confirm',confirmReset);
  }
  function show(){
    if(open||!canOpen())return;
    open=true;confirmReset=false;sync();
    overlay.hidden=false;document.body.classList.add('menu-open');
    home.setAttribute('aria-expanded','true');
    onOpen();
    requestAnimationFrame(()=>visibleTiles()[0]?.focus());
  }
  function hide(resume=true){
    if(!open)return;
    open=false;confirmReset=false;
    overlay.hidden=true;document.body.classList.remove('menu-open');
    home.setAttribute('aria-expanded','false');
    if(resume)onClose();
  }
  function activate(action){
    if(action==='continue'){hide();return}
    if(action==='reset'){
      if(!confirmReset){confirmReset=true;sync();return}
      confirmReset=false;
      document.getElementById('reset').click();
      hide();return;
    }
    const target=document.getElementById(targets[action]);
    if(!target||target.hidden)return;
    returnToMenu=true;
    hide(false);
    target.click();
    // Se o submenu não abriu (ex.: editor indisponível), volta pro menu.
    setTimeout(()=>{
      if(returnToMenu&&!document.querySelector('dialog[open]')&&
         !document.querySelector('#urban-editor:not([hidden])')){
        returnToMenu=false;show();
      }
    },350);
  }
  for(const tile of tiles)tile.addEventListener('click',()=>activate(tile.dataset.menuAction));
  home.addEventListener('click',()=>open?hide():show());
  // Fechar um submenu aberto pelo menu volta pro menu principal, sem retomar.
  for(const id of ['settings-dialog','garage-dialog','map-dialog','radio-dialog']){
    document.getElementById(id)?.addEventListener('close',()=>{
      if(!returnToMenu)return;
      returnToMenu=false;
      setTimeout(show,0);
    });
  }
  function moveFocus(dx,dy){
    const list=visibleTiles(),current=document.activeElement;
    const i=Math.max(0,list.indexOf(current));
    const rects=list.map(t=>t.getBoundingClientRect());
    const cols=Math.max(1,rects.filter(r=>Math.abs(r.top-rects[0].top)<4).length);
    let next=i+dx+dy*cols;
    next=Math.max(0,Math.min(list.length-1,next));
    list[next]?.focus();
  }
  document.addEventListener('keydown',event=>{
    if(event.code==='Escape'){
      if(open){event.preventDefault();event.stopImmediatePropagation();hide()}
      else if(!document.querySelector('dialog[open]')&&canOpen()){
        event.preventDefault();event.stopImmediatePropagation();show();
      }
      return;
    }
    if(!open)return;
    const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(moves[event.code]){event.preventDefault();moveFocus(...moves[event.code])}
    else if(event.code==='Enter'&&document.activeElement?.dataset?.menuAction){
      event.preventDefault();activate(document.activeElement.dataset.menuAction);
    }
  },true);
  // Gamepad: Start abre/fecha, B volta, A confirma, D-pad/analógico navega.
  function pollPad(){
    const pad=[...(navigator.getGamepads?.()??[])].find(p=>p?.connected);
    if(pad){
      const pressed=i=>!!pad.buttons[i]?.pressed;
      const edge=i=>pressed(i)&&!padPrev[i];
      if(edge(9))open?hide():show();
      else if(open){
        if(edge(1))hide();
        else if(edge(0))activate(document.activeElement?.dataset?.menuAction??'continue');
        else if(edge(14))moveFocus(-1,0);
        else if(edge(15))moveFocus(1,0);
        else if(edge(12))moveFocus(0,-1);
        else if(edge(13))moveFocus(0,1);
        else{
          const ax=pad.axes[0]??0,ay=pad.axes[1]??0;
          if(Math.abs(ax)>.65&&!padPrev.ax)moveFocus(Math.sign(ax),0);
          if(Math.abs(ay)>.65&&!padPrev.ay)moveFocus(0,Math.sign(ay));
          padPrev.ax=Math.abs(ax)>.65;padPrev.ay=Math.abs(ay)>.65;
        }
      }
      for(let i=0;i<pad.buttons.length;i++)padPrev[i]=pressed(i);
    }
    requestAnimationFrame(pollPad);
  }
  requestAnimationFrame(pollPad);
  return {open:show,close:()=>hide(),get isOpen(){return open}};
}
