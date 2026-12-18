import { normalizeRenderDistance, DEFAULT_RENDER_DISTANCE, CHUNK_SIZE, chunkCount } from './chunks.js';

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
export function bindSettings({ initial, onChange, onOpen, onClose }) {
  const dialog = document.getElementById('settings-dialog');
  const openButton = document.getElementById('settings-button');
  const slider = document.getElementById('render-distance');
  const value = document.getElementById('render-value');
  const estimate = document.getElementById('render-estimate');
  const reset = document.getElementById('settings-default');
  let distance = normalizeRenderDistance(initial);
  function sync() {
    slider.value = String(distance);
    value.textContent = distance + ' chunks';
    estimate.textContent = (distance * CHUNK_SIZE) + ' m de alcance nominal · ' + chunkCount(distance) + ' chunks carregados';
  }
  function change(next) {
    distance = normalizeRenderDistance(next);
    try { saveRenderDistance(window.localStorage, distance); } catch { /* continua em memória */ }
    sync();
    onChange(distance);
  }
  sync();
  slider.addEventListener('input', () => change(slider.value));
  reset.addEventListener('click', () => change(DEFAULT_RENDER_DISTANCE));
  function open() {
    if (dialog.open) return;
    onOpen();
    dialog.showModal();
    slider.focus();
  }
  function close() { if (dialog.open) dialog.close(); }
  openButton.addEventListener('click', open);
  document.getElementById('settings-close').addEventListener('click', close);
  document.getElementById('settings-done').addEventListener('click', close);
  dialog.addEventListener('close', () => { onClose(); openButton.focus(); });
  return { open, close, get isOpen() { return dialog.open; } };
}
