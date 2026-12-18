import { normalizeRenderDistance, DEFAULT_RENDER_DISTANCE, CHUNK_SIZE, chunkCount } from './chunks.js?v=0.0.24';
import { bindBindingSettings } from './binding-settings.js?v=0.0.24';
import { getBindings,saveBindings } from './bindings.js?v=0.0.24';
import { normalizeControls, DEFAULT_CONTROLS } from './wheel.js?v=0.0.24';

export const CONTROLS_STORAGE_KEY = 'buzun.controls';
export function loadControls(storage) {
  try { return normalizeControls(JSON.parse(storage.getItem(CONTROLS_STORAGE_KEY) || '{}')); }
  catch { return {...DEFAULT_CONTROLS}; }
}
export function saveControls(storage,value) {
  const settings=normalizeControls(value);
  try { storage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(settings)); } catch {}
  return settings;
}
export function getControls() {
  try { return loadControls(window.localStorage); }
  catch { return {...DEFAULT_CONTROLS}; }
}

export const VIDEO_STORAGE_KEY = 'buzun.renderDistance';

export function loadRenderDistance(storage) {
  try { return normalizeRenderDistance(storage.getItem(VIDEO_STORAGE_KEY)); }
  catch { return DEFAULT_RENDER_DISTANCE; }
}
export function saveRenderDistance(storage, value) {
  const distance = normalizeRenderDistance(value);
  try { storage.setItem(VIDEO_STORAGE_KEY, String(distance)); } catch { /* sessão privada ou armazenamento indisponível */ }
  return distance;
}
export function getRenderDistance() {
  try { return loadRenderDistance(window.localStorage); }
  catch { return DEFAULT_RENDER_DISTANCE; }
}
export function bindSettings({ initial, initialControls, initialBindings, onChange, onControlsChange, onBindingsChange, onOpen, onClose }) {
  const dialog = document.getElementById('settings-dialog');
  const openButton = document.getElementById('settings-button');
  const slider = document.getElementById('render-distance');
  const value = document.getElementById('render-value');
  const estimate = document.getElementById('render-estimate');
  const reset = document.getElementById('settings-default');
  let distance = normalizeRenderDistance(initial);
  let controls=normalizeControls(initialControls);
  const modes=[...dialog.querySelectorAll('input[name="steering-mode"]')];
  const rotations=[...dialog.querySelectorAll('input[name="steering-rotation"]')];
  const rotationGroup=document.getElementById('rotation-group');
  const bindingSettings=bindBindingSettings({dialog,initial:initialBindings??getBindings(),onChange(next){
    try{saveBindings(window.localStorage,next)}catch{}
    onBindingsChange?.(next);
  }});
  const tabs=[...dialog.querySelectorAll('[role="tab"]')];
  let selectedTab='video-tab';
  function selectTab(id, focus=false) {
    if(id!=='controls-tab')bindingSettings.cancel(false);
    selectedTab=id;
    for(const tab of tabs){
      const selected=tab.id===id;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex=selected?0:-1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden=!selected;
      if(selected && focus) tab.focus();
    }
  }
  for(const tab of tabs){
    tab.addEventListener('click',()=>selectTab(tab.id));
    tab.addEventListener('keydown',event=>{
      const index=tabs.indexOf(tab);
      let next;
      if(event.key==='ArrowLeft') next=(index+tabs.length-1)%tabs.length;
      else if(event.key==='ArrowRight') next=(index+1)%tabs.length;
      else if(event.key==='Home') next=0;
      else if(event.key==='End') next=tabs.length-1;
      else return;
      event.preventDefault();
      selectTab(tabs[next].id,true);
    });
  }
  function syncControls(){
    modes.forEach(el=>el.checked=el.value===controls.mode);
    rotations.forEach(el=>el.checked=Number(el.value)===controls.rotation);
    rotationGroup.disabled=controls.mode!=='wheel';
  }
  function changeControls(value){
    controls=normalizeControls(value);
    try { saveControls(window.localStorage,controls); } catch {}
    syncControls();
    onControlsChange?.(controls);
  }
  for(const el of modes) el.addEventListener('change',()=>{if(el.checked)changeControls({...controls,mode:el.value});});
  for(const el of rotations) el.addEventListener('change',()=>{if(el.checked)changeControls({...controls,rotation:Number(el.value)});});
  syncControls();
  selectTab(selectedTab);
  function sync() {
    slider.value = String(distance);
    value.textContent = distance + ' chunks';
    estimate.textContent = (distance * CHUNK_SIZE) + ' m de alcance nominal · ' + chunkCount(distance) + ' chunks na janela ativa';
  }
  function change(next) {
    distance = normalizeRenderDistance(next);
    try { saveRenderDistance(window.localStorage, distance); } catch { /* continua em memória */ }
    sync();
    onChange(distance);
  }
  sync();
  slider.addEventListener('input', () => change(slider.value));
  reset.addEventListener('click', () => {
    if (selectedTab==='controls-tab') { if(!bindingSettings.resetDevice())changeControls(DEFAULT_CONTROLS); }
    else change(DEFAULT_RENDER_DISTANCE);
  });
  function open() {
    if (dialog.open) return;
    onOpen();
    dialog.showModal();
    if(selectedTab==='controls-tab') bindingSettings.focus();
    else slider.focus();
  }
  function close() { bindingSettings.cancel(false);if (dialog.open) dialog.close(); }
  openButton.addEventListener('click', open);
  document.getElementById('settings-close').addEventListener('click', close);
  document.getElementById('settings-done').addEventListener('click', close);
  dialog.addEventListener('close', () => { onClose(); openButton.focus(); });
  return { open, close, get isOpen() { return dialog.open; } };
}
