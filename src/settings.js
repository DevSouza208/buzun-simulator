import { normalizeRenderDistance, DEFAULT_RENDER_DISTANCE, CHUNK_SIZE, chunkCount } from './chunks.js?v=0.0.182';
import { bindBindingSettings } from './binding-settings.js?v=0.0.182';
import { getBindings,saveBindings } from './bindings.js?v=0.0.182';
import { normalizeControls, DEFAULT_CONTROLS } from './wheel.js?v=0.0.182';

import { normalizeCameraFraming, DEFAULT_CAMERA_FRAMING } from './comfort.js?v=0.0.182';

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
export const AUDIO_STORAGE_KEY = 'buzun.audio';
export const DEFAULT_AUDIO = { engine: 100, music: 50, car: 100, world: 100 };
export function normalizeAudio(value) {
  const out = { ...DEFAULT_AUDIO };
  for (const key of Object.keys(DEFAULT_AUDIO)) {
    const n = Number(value?.[key]);
    if (Number.isFinite(n)) out[key] = Math.max(0, Math.min(100, Math.round(n)));
  }
  return out;
}
export function loadAudio(storage) {
  try {
    const saved = storage.getItem(AUDIO_STORAGE_KEY);
    if (saved) return normalizeAudio(JSON.parse(saved));
    // Primeira vez: a música herda o volume que a rádio já tinha.
    return normalizeAudio({ music: Number(storage.getItem('buzun-radio-volume') ?? DEFAULT_AUDIO.music) });
  } catch { return { ...DEFAULT_AUDIO }; }
}
export function saveAudio(storage, value) {
  const audio = normalizeAudio(value);
  try { storage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(audio)); } catch {}
  return audio;
}
export function getAudioSettings() {
  try { return loadAudio(window.localStorage); }
  catch { return { ...DEFAULT_AUDIO }; }
}
export const CAMERA_STORAGE_KEY = 'buzun.invertCameraX';
export function getInvertCameraX() {
  try { return window.localStorage.getItem(CAMERA_STORAGE_KEY) === '1'; } catch { return false; }
}
export const CAMERA_FRAMING_STORAGE_KEY='buzun.cameraFraming';
export function loadCameraFraming(storage){
  try{return normalizeCameraFraming(JSON.parse(storage.getItem(CAMERA_FRAMING_STORAGE_KEY)||'{}'));}
  catch{return {...DEFAULT_CAMERA_FRAMING};}
}
export function saveCameraFraming(storage,value){
  const framing=normalizeCameraFraming(value);
  try{storage.setItem(CAMERA_FRAMING_STORAGE_KEY,JSON.stringify(framing));}catch{}
  return framing;
}
export function getCameraFraming(){
  try{return loadCameraFraming(window.localStorage);}
  catch{return {...DEFAULT_CAMERA_FRAMING};}
}
export function bindSettings({ initial, initialControls, initialBindings, onSticksChange, initialAudio, initialInvertCameraX, initialCameraFraming, onCameraFramingChange, onChange, onControlsChange, onBindingsChange, onAudioChange, onInvertCameraXChange, onOpen, onClose }) {
  const dialog = document.getElementById('settings-dialog');
  const openButton = document.getElementById('settings-button');
  const slider = document.getElementById('render-distance');
  const value = document.getElementById('render-value');
  const estimate = document.getElementById('render-estimate');
  const reset = document.getElementById('settings-default');
  let distance = normalizeRenderDistance(initial);
  let controls=normalizeControls(initialControls);
  let audio=normalizeAudio(initialAudio);
  let cameraFraming=normalizeCameraFraming(initialCameraFraming);
  const modes=[...dialog.querySelectorAll('input[name="steering-mode"]')];
  const rotations=[...dialog.querySelectorAll('input[name="steering-rotation"]')];
  const rotationGroup=document.getElementById('rotation-group');
  const bindingSettings=bindBindingSettings({dialog,onSticksChange,initial:initialBindings??getBindings(),onChange(next){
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
  const audioSliders=[...dialog.querySelectorAll('[data-audio-volume]')];
  function syncAudio(){
    for(const el of audioSliders){
      el.value=String(audio[el.dataset.audioVolume]);
      const out=document.getElementById(el.id+'-value');
      if(out) out.textContent=audio[el.dataset.audioVolume]+'%';
    }
  }
  function changeAudio(value){
    audio=normalizeAudio(value);
    try { saveAudio(window.localStorage,audio); } catch {}
    syncAudio();
    onAudioChange?.(audio);
  }
  for(const el of audioSliders) el.addEventListener('input',()=>changeAudio({...audio,[el.dataset.audioVolume]:Number(el.value)}));
  syncAudio();
  const cameraSliders=[...dialog.querySelectorAll('[data-camera-framing]')];
  function syncCameraFraming(){
    for(const el of cameraSliders){
      const amount=cameraFraming[el.dataset.cameraFraming];
      el.value=String(amount);
      const out=document.getElementById(el.id+'-value');
      if(out)out.textContent=amount+'%';
    }
  }
  function changeCameraFraming(next){
    cameraFraming=normalizeCameraFraming(next);
    try{saveCameraFraming(window.localStorage,cameraFraming);}catch{}
    syncCameraFraming();
    onCameraFramingChange?.(cameraFraming);
  }
  for(const el of cameraSliders)el.addEventListener('input',()=>changeCameraFraming({
    ...cameraFraming,[el.dataset.cameraFraming]:Number(el.value)
  }));
  syncCameraFraming();
  const invertCameraX=document.getElementById('invert-camera-x');
  if(invertCameraX){
    invertCameraX.checked=!!initialInvertCameraX;
    invertCameraX.addEventListener('change',()=>{
      try { window.localStorage.setItem(CAMERA_STORAGE_KEY, invertCameraX.checked?'1':'0'); } catch {}
      onInvertCameraXChange?.(invertCameraX.checked);
    });
  }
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
    else if (selectedTab==='audio-tab') changeAudio(DEFAULT_AUDIO);
    else {change(DEFAULT_RENDER_DISTANCE);changeCameraFraming(DEFAULT_CAMERA_FRAMING);}
  });
  function open() {
    if (dialog.open) return;
    onOpen();
    dialog.showModal();
    if(selectedTab==='controls-tab') bindingSettings.focus();
    else if(selectedTab==='audio-tab') audioSliders[0]?.focus();
    else slider.focus();
  }
  function close() { bindingSettings.cancel(false);if (dialog.open) dialog.close(); }
  openButton.addEventListener('click', open);
  document.getElementById('settings-close').addEventListener('click', close);
  document.getElementById('settings-done').addEventListener('click', close);
  document.getElementById('update-tab')?.addEventListener('click',()=>
    document.getElementById('check-update').click());
  dialog.addEventListener('close', () => { onClose(); openButton.focus(); });
  return { open, close, get isOpen() { return dialog.open; } };
}



