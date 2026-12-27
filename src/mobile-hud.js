// Reuse the existing controls and listeners, including the active audio player.
const mobile=matchMedia('(pointer: coarse), (max-width: 760px)');
const toggle=document.querySelector('#mobile-menu');
const actions=document.querySelector('.actions');
const dashboard=document.querySelector('.dashboard');
const telemetry=document.querySelector('.telemetry');
const radio=document.querySelector('#radio-mini');
document.querySelector('#mobile-version').textContent='v'+document.querySelector('.brand small').textContent.split('/').pop().trim();
function openMenu(open){
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'Fechar menu':'Abrir menu');
  actions.classList.toggle('expanded',open);
}
function layout(){
  openMenu(false);
  if(mobile.matches)actions.append(telemetry,radio);
  else{
    dashboard.insertBefore(telemetry,document.querySelector('#gear-selector'));
    dashboard.append(radio);
  }
}
actions.addEventListener('click',event=>{
  if(event.target.closest('button')&&!event.target.closest('.radio-mini-controls'))openMenu(false);
});
document.addEventListener('pointerdown',event=>{
  if(actions.classList.contains('expanded')&&!event.target.closest('.topbar'))openMenu(false);
},true);
mobile.addEventListener('change',layout);
layout();
