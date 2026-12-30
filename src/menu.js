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
    if(open||document.querySelector('dialog[open]')||!canOpen())return;
    open=true;confirmReset=false;sync();
    overlay.hidden=false;document.body.classList.add('menu-open');
    home.setAttribute('aria-expanded','true');
    onOpen();
    visibleTiles()[0]?.focus();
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
  const selector='button,input:not([type=hidden]):not([type=file]),select,textarea,[tabindex],[role=button],a[href]';
  const scope=()=>[...document.querySelectorAll('dialog[open]')].at(-1)||(open?overlay:document.querySelector('#urban-editor:not([hidden])'));
  const items=root=>root?[...root.querySelectorAll(selector)].filter(e=>!e.matches(':disabled,[aria-disabled=true]')&&!e.closest('[hidden],[inert]')&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible'): [];
  let marked=null;
  let garageCard=null;
  const garageCards=()=>items(document.getElementById('garage-list')).filter(e=>e.matches('.vehicle-card'));
  const garageTabs=()=>items(document.getElementById('garage-filter'));
  function focus(el){
    if(!el)return;
    if(marked)marked.style.removeProperty('outline');
    marked=el;el.focus({preventScroll:true});if(!el.closest('#main-menu,#garage-dialog'))el.style.outline='2px solid #d2f58c';
    el.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  for(const tile of tiles)tile.addEventListener('pointermove',()=>{if(open&&document.activeElement!==tile)focus(tile);});
  function moveFocus(dx,dy){
    const root=scope(),current=document.activeElement;
    let list=items(root);
    if(root?.id==='garage-dialog'){
      if(current.id==='garage-select')return;
      const cards=garageCards(),tabs=garageTabs();
      if(tabs.includes(current)){if(dy>0){focus(cards[0]);return}list=tabs;}
      else{list=cards;if(dy<0&&cards.includes(current)&&Math.abs(current.offsetTop-cards[0].offsetTop)<4){focus(tabs.find(t=>t.getAttribute('aria-pressed')==='true')||tabs[0]);return}}
    }
    if(!list.includes(current)){focus(list[0]);return}
    if(root===overlay){
      const routes={
        continue:{right:'maps',down:'garage'},
        maps:{left:'continue',down:'settings'},
        garage:{up:'continue',right:'radio',down:'editor'},
        radio:{up:'continue',left:'garage',right:'settings',down:'editor'},
        settings:{up:'maps',left:'radio',down:'reset'},
        editor:{up:'garage',right:'reset'},
        reset:{up:'settings',left:'editor'}
      };
      const direction=dy?(dy>0?'down':'up'):(dx>0?'right':'left');
      const target=routes[current.dataset.menuAction]?.[direction];
      const next=list.find(e=>e.dataset.menuAction===target);
      if(next){focus(next);return}
      if(target!=='editor')return;
      focus(list.find(e=>e.dataset.menuAction==='reset'));return;
    }
    const r=current.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    const candidates=list.filter(e=>e!==current).map(e=>{
      const b=e.getBoundingClientRect(),vx=b.left+b.width/2-x,vy=b.top+b.height/2-y;
      const along=vx*dx+vy*dy,cross=Math.abs(vx*dy-vy*dx);
      return {e,along,score:along+cross*3};
    }).filter(c=>c.along>4).sort((a,b)=>a.score-b.score);
    focus(candidates[0]?.e);
  }
  function back(root){
    if(root===overlay){hide();return}
    if(root?.tagName==='DIALOG'){
      const close=root.querySelector('[id$="-close"]');
      if(close)close.click();else root.close();
    }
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
  let previousScope=null,adjusting=null,lastDir='',nextMove=0,connected=false;
  function pollPad(now){
    const pad=[...(navigator.getGamepads?.()??[])].find(p=>p?.connected);
    if(pad){
      const pressed=i=>!!pad.buttons[i]?.pressed;
      const edge=i=>connected&&pressed(i)&&!padPrev[i];
      const root=scope();
      if(root!==previousScope){
        adjusting=null;lastDir='';previousScope=root;
        if(marked){marked.style.removeProperty('outline');marked=null}
        if(root){const list=items(root);if(root.id==='garage-dialog'){garageCard=null;focus(garageCards().find(c=>c.getAttribute('aria-pressed')==='true')||garageCards()[0]);}else focus(list.includes(document.activeElement)?document.activeElement:list[0]);}
      }else if(edge(9)){if(root)back(root);else show();}
      else if(root){
        const list=items(root);
        if(!list.includes(document.activeElement)||root.id==='garage-dialog'&&document.activeElement.id==='garage-close')focus(root.id==='garage-dialog'?garageCards()[0]:list[0]);
        const el=document.activeElement;
        if(edge(1)){if(root.id==='garage-dialog'&&el.id==='garage-select'&&garageCard){focus(garageCard);garageCard=null;}else if(adjusting)adjusting=null;else back(root);}
        else if(edge(0)&&list.includes(el)){
          if(root.id==='garage-dialog'&&el.matches('.vehicle-card')){garageCard=el;el.click();focus(document.getElementById('garage-select'));}
          else if(root.id==='garage-dialog'&&garageTabs().includes(el)){el.click();focus(garageCards()[0]);}
          else if(el.matches('input[type=range],select'))adjusting=adjusting===el?null:el;
          else if(el.matches('input:not([type=checkbox]):not([type=radio]),textarea'))el.focus();
          else el.click();
        }else if(edge(4)||edge(5)||(root.id==='garage-dialog'&&(edge(6)||edge(7)))){
          const tabs=root.id==='garage-dialog'?garageTabs():list.filter(e=>e.matches('[role=tab]'));
          if(tabs.length){const i=tabs.findIndex(e=>e.getAttribute(root.id==='garage-dialog'?'aria-pressed':'aria-selected')==='true');const t=tabs[(Math.max(0,i)+(edge(5)||edge(7)?1:-1)+tabs.length)%tabs.length];garageCard=null;t.click();focus(root.id==='garage-dialog'?garageCards()[0]:t);}
        }else{
          const ax=pad.axes[0]??0,ay=pad.axes[1]??0;
          const dx=pressed(14)?-1:pressed(15)?1:Math.abs(ax)>.65&&Math.abs(ax)>=Math.abs(ay)?Math.sign(ax):0;
          const dy=pressed(12)?-1:pressed(13)?1:!dx&&Math.abs(ay)>.65?Math.sign(ay):0;
          const dir=dx+','+dy;
          if((dx||dy)&&(dir!==lastDir||now>=nextMove)){
            nextMove=now+(dir!==lastDir?350:130);
            if(adjusting===el&&el.matches('input[type=range]')){
              if(dx){if(dx>0)el.stepUp();else el.stepDown();el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
            }else if(adjusting===el&&el.matches('select')){
              el.selectedIndex=Math.max(0,Math.min(el.options.length-1,el.selectedIndex+(dy||dx)));el.dispatchEvent(new Event('change',{bubbles:true}));
            }else moveFocus(dx,dy);
          }
          lastDir=dir;
        }
      }
      for(let i=0;i<pad.buttons.length;i++)padPrev[i]=pressed(i);
      connected=true;
    }else{connected=false;padPrev=[];lastDir='';}
    requestAnimationFrame(pollPad);
  }
  requestAnimationFrame(pollPad);
  return {open:show,close:()=>hide(),get isOpen(){return open}};
}
