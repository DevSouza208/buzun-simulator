// Som de motor procedural do Buzun (Web Audio, sem arquivos de áudio).
//
// Receita simples (Web Audio): oscilador dente de serra na frequência de
// combustão freq = (rpm/60) * (cilindros/2) — os harmônicos da serra são a
// parte audível do ronco —, triângulo uma oitava abaixo encorpando, e ruído
// branco filtrado (aspiração/escape) abrindo com o acelerador. LFO lento dá
// a irregularidade mecânica da marcha lenta.
// Nada de sample repetido: a rotação acompanha acelerador, velocidade e
// marcha (D/N/R/P), com quedas de rotação simulando a troca de marchas.

const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const lerp = (a, b, t) => a + (b - a) * t;


// Áudio nunca pode derrubar o jogo: qualquer valor não finito vira o padrão.
const finite = (x, fallback) => Number.isFinite(x) ? x : fallback;
const safe = (x, min, max, fallback) => clamp(finite(x, fallback), min, max);

// cylinders: nº de cilindros (kart = 1, dois tempos).
// idle/max: rotação de marcha lenta e máxima (rpm fictício, só para o som).
// brightness: frequência base do filtro passa-baixas (timbre mais aberto/fechado).
// volume: ganho máximo do perfil. gears: marchas simuladas em D.
const PROFILES = {
  'sedan':            { cylinders: 4, idle: 800,  max: 5200,  brightness: 700,  volume: .050, gears: 5 },
  'sedan-sports':     { cylinders: 6, idle: 900,  max: 6800,  brightness: 1200, volume: .065, gears: 6 },
  'hatchback-sports': { cylinders: 4, idle: 900,  max: 6500,  brightness: 1150, volume: .062, gears: 6 },
  'suv':              { cylinders: 4, idle: 750,  max: 5000,  brightness: 650,  volume: .055, gears: 5 },
  'suv-luxury':       { cylinders: 6, idle: 700,  max: 5600,  brightness: 600,  volume: .048, gears: 6 },
  'taxi':             { cylinders: 4, idle: 800,  max: 5200,  brightness: 700,  volume: .050, gears: 5 },
  'truck':            { cylinders: 6, idle: 700,  max: 4600,  brightness: 600,  volume: .060, gears: 5 },
  'truck-flat':       { cylinders: 6, idle: 700,  max: 4400,  brightness: 580,  volume: .060, gears: 5 },
  'van':              { cylinders: 4, idle: 750,  max: 4800,  brightness: 620,  volume: .052, gears: 5 },
  'delivery':         { cylinders: 6, idle: 650,  max: 3400,  brightness: 480,  volume: .065, gears: 5, diesel: true },
  'delivery-flat':    { cylinders: 6, idle: 650,  max: 3600,  brightness: 500,  volume: .063, gears: 5, diesel: true },
  'garbage-truck':    { cylinders: 6, idle: 600,  max: 3000,  brightness: 420,  volume: .068, gears: 4, diesel: true },
  'ambulance':        { cylinders: 6, idle: 750,  max: 5200,  brightness: 750,  volume: .058, gears: 5 },
  'police':           { cylinders: 8, idle: 850,  max: 6500,  brightness: 1100, volume: .066, gears: 6 },
  'firetruck':        { cylinders: 8, idle: 600,  max: 3200,  brightness: 450,  volume: .070, gears: 5, diesel: true },
  'tractor':          { cylinders: 4, idle: 550,  max: 2400,  brightness: 380,  volume: .065, gears: 4, diesel: true },
  'tractor-shovel':   { cylinders: 4, idle: 550,  max: 2300,  brightness: 360,  volume: .065, gears: 4, diesel: true },
  'tractor-police':   { cylinders: 4, idle: 600,  max: 2700,  brightness: 450,  volume: .062, gears: 4, diesel: true },
  'race':             { cylinders: 10, idle: 1400, max: 12000, brightness: 2200, volume: .070, gears: 7 },
  'race-future':      { cylinders: 8, idle: 1200, max: 11000, brightness: 2600, volume: .062, gears: 7, future: true },
  'kart-oobi':        { cylinders: 1, idle: 1600, max: 9000,  brightness: 1600, volume: .055, gears: 1, twoStroke: true },
  'kart-oodi':        { cylinders: 1, idle: 1650, max: 9200,  brightness: 1650, volume: .055, gears: 1, twoStroke: true },
  'kart-ooli':        { cylinders: 1, idle: 1700, max: 9500,  brightness: 1700, volume: .056, gears: 1, twoStroke: true },
  'kart-oopi':        { cylinders: 1, idle: 1625, max: 9100,  brightness: 1625, volume: .055, gears: 1, twoStroke: true },
  'kart-oozi':        { cylinders: 1, idle: 1750, max: 9800,  brightness: 1800, volume: .057, gears: 1, twoStroke: true },
  'prototype':        { cylinders: 4, idle: 800,  max: 5200,  brightness: 700,  volume: .050, gears: 5 },
};

const CATEGORY_FALLBACK = {
  'Carros': PROFILES.sedan,
  'Utilitários': PROFILES.delivery,
  'Serviço': PROFILES.ambulance,
  'Especiais': PROFILES.tractor,
  'Esportivos': PROFILES.race,
  'Karts': PROFILES['kart-oobi'],
};

export function engineProfileFor(vehicle) {
  return PROFILES[vehicle?.id] ?? CATEGORY_FALLBACK[vehicle?.category] ?? PROFILES.sedan;
}

// Limites de velocidade (fração da máxima) de cada marcha simulada em D.
function gearBand(ratio, gears) {
  if (gears <= 1) return { index: 0, progress: clamp(ratio, 0, 1) };
  const edges = [0];
  for (let i = 1; i < gears; i++) edges.push(Math.pow(i / gears, 1.35) * .92);
  edges.push(1.01);
  let index = gears - 1;
  for (let i = 0; i < gears; i++) {
    if (ratio < edges[i + 1]) { index = i; break; }
  }
  const progress = clamp((ratio - edges[index]) / (edges[index + 1] - edges[index]), 0, 1);
  return { index, progress };
}

export function createEngineAudio() {
  let ctx = null, nodes = null, started = false;
  let vehicle = null, profile = PROFILES.sedan;
  let rpm = profile.idle, lastGearIndex = 0, lastUpdate = 0, muted = false, userVolume = 1;
  let lastUnlockTry = 0, broken = false;

  // Monta o grafo mas NÃO dá start: quem liga é o gesto do usuário (ligar),
  // igual ao exemplo: ctx.resume() + start() dentro do clique/tecla.
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ctx.destination);

    // Distorção leve (rasgado de escape) entre o filtro e o master.
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(1.6 * x); }
    shaper.curve = curve;
    shaper.connect(master);

    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass'; filtro.frequency.value = 320; filtro.Q.value = 3;
    filtro.connect(shaper);

    const idleHz = Math.max(18, (profile.idle / 60) * (profile.twoStroke ? 1 : profile.cylinders / 2));
    const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth'; osc1.frequency.value = idleHz;
    const osc2 = ctx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = Math.max(12, idleHz * .5);
    osc1.connect(filtro); osc2.connect(filtro);

    // Irregularidade mecânica: LFO lento modulando o detune.
    const lfo = ctx.createOscillator(); lfo.frequency.value = 6;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 6; // cents
    lfo.connect(lfoGain); lfoGain.connect(osc1.detune); lfoGain.connect(osc2.detune);

    const bufferRuido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const dados = bufferRuido.getChannelData(0);
    for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
    const ruido = ctx.createBufferSource();
    ruido.buffer = bufferRuido; ruido.loop = true;
    const ganhoRuido = ctx.createGain(); ganhoRuido.gain.value = .08;
    ruido.connect(ganhoRuido); ganhoRuido.connect(filtro);

    nodes = { master, filtro, osc1, osc2, lfo, ruido, ganhoRuido };
  }

  // ligar(): chamado dentro de clique/tecla (e tentado pelo gamepad).
  function unlock() {
    if (broken) return;
    try {
      if (!ctx) build();
      ctx.resume().catch(() => {});
      if (!started) {
        started = true;
        nodes.osc1.start(); nodes.osc2.start(); nodes.lfo.start(); nodes.ruido.start();
      }
    } catch { broken = true; silence(); }
  }

  function silence() {
    try {
      if (nodes && ctx) {
        nodes.master.gain.cancelScheduledValues(ctx.currentTime);
        nodes.master.gain.setValueAtTime(0, ctx.currentTime);
      }
    } catch { /* nada mais a fazer */ }
  }
  for (const event of ['pointerdown', 'pointerup', 'mousedown', 'click', 'keydown', 'touchstart']) {
    window.addEventListener(event, unlock, { passive: true });
  }

  // Gamepad não dispara clique/tecla: tenta ligar quando há botão/acelerador,
  // no máximo 2x/s. Se o navegador recusar, tenta de novo depois, sem spam.
  function tryUnlockFromInput(state) {
    if (started && ctx?.state === 'running') return;
    const nowMs = performance.now();
    if (nowMs - lastUnlockTry < 500) return;
    let active = finite(state.throttle, 0) > .05 || finite(state.brake, 0) > .05;
    if (!active) {
      try {
        for (const pad of navigator.getGamepads?.() ?? []) {
          if (pad?.buttons?.some(b => b.pressed || b.value > .25)) { active = true; break; }
        }
      } catch { /* sem gamepad: segue só com teclado/mouse */ }
    }
    if (!active) return;
    lastUnlockTry = nowMs;
    unlock();
  }
  document.addEventListener('visibilitychange', () => {
    if (!nodes) return;
    if (document.hidden) nodes.master.gain.setTargetAtTime(0, ctx.currentTime, .05);
  });

  function setVehicle(next) {
    vehicle = next ?? vehicle;
    profile = engineProfileFor(vehicle);
    rpm = clamp(rpm, profile.idle, profile.max);
    lastGearIndex = 0;
  }

  function update(state = {}) {
    if (broken) return;
    try { updateInner(state); }
    catch (error) {
      broken = true; silence();
      console.warn('Som de motor desativado por erro:', error);
    }
  }

  function updateInner(state = {}) {
    if (state.vehicle && state.vehicle !== vehicle) setVehicle(state.vehicle);
    tryUnlockFromInput(state);
    if (!started || !nodes || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastUpdate < .03) return;
    const dt = Math.min(.25, Math.max(.001, now - (lastUpdate || now - .033)));
    lastUpdate = now;

    const throttle = safe(state.throttle, 0, 1, 0);
    const brake = safe(state.brake, 0, 1, 0);
    const speedKph = Math.abs(finite(state.speedKph, 0));
    const maxKph = Math.max(20, finite(state.maxKph, 0) || finite(vehicle?.performance?.maxKph, 0) || 100);
    const ratio = clamp(speedKph / maxKph, 0, 1);
    const gear = state.gear || 'D';
    const p = profile;

    let targetRpm, load;
    if (gear === 'N' || gear === 'P') {
      targetRpm = lerp(p.idle, p.max * .78, Math.pow(throttle, 1.25));
      load = throttle * .8; lastGearIndex = 0;
    } else if (gear === 'R') {
      targetRpm = lerp(p.idle, p.max * .48, clamp(ratio * 1.6 + throttle * .45, 0, 1));
      load = Math.max(throttle, ratio * .6); lastGearIndex = 0;
    } else {
      const { index, progress } = gearBand(ratio, p.gears);
      const shiftedUp = index > lastGearIndex;
      lastGearIndex = index;
      if (speedKph < 2 && throttle > 0) targetRpm = lerp(p.idle, p.max * .55, throttle);
      else if (throttle > .05) targetRpm = p.idle + (p.max - p.idle) * (.30 + .62 * progress) * (.55 + .45 * throttle);
      else if (brake > .05) targetRpm = p.idle + (p.max - p.idle) * (.20 + .42 * progress);
      else targetRpm = p.idle + (p.max - p.idle) * (.14 + .34 * progress);
      load = Math.max(throttle, ratio * .45);
      if (shiftedUp && throttle > .05) rpm = Math.min(rpm, targetRpm);
    }
    const tau = targetRpm > rpm ? .13 : .28;
    rpm += (targetRpm - rpm) * (1 - Math.exp(-dt / tau));
    rpm = safe(rpm, p.idle * .92, p.max, p.idle);

    // atualizarMotor(rpm, acelerador, cilindros) da receita, com o perfil do veículo.
    const freq = p.twoStroke ? rpm / 60 : (rpm / 60) * (p.cylinders / 2);
    const bright = clamp(p.brightness / 700, .6, 2.2) * (p.diesel ? .8 : 1);
    nodes.osc1.frequency.setTargetAtTime(safe(freq, 18, 900, 30), now, .03);
    nodes.osc2.frequency.setTargetAtTime(safe(freq * .5, 12, 450, 15), now, .03);
    nodes.filtro.frequency.setTargetAtTime(safe((180 + rpm * .14 + load * 450) * bright, 90, 4500, 320), now, .04);
    nodes.ganhoRuido.gain.setTargetAtTime(safe(.04 + load * .14, 0, .25, .04), now, .04);
    // Corte de giro perto do limite, com o pé fundo.
    const limiter = rpm > p.max * .97 && throttle > .5 && Math.floor(now / .035) % 2 === 0;
    const volumeScale = clamp(p.volume / .05, .8, 1.4);
    const audible = state.paused || muted || limiter ? 0
      : Math.min(.14, (.12 + load * .2) * .4 * volumeScale * userVolume) // -60%: estava alto demais;
    nodes.master.gain.setTargetAtTime(audible, now, .04);
  }

  return {
    unlock, setVehicle, update,
    setMuted(value) { muted = !!value; },
    setVolume(value) { userVolume = clamp(value ?? 1, 0, 1); },
    get profile() { return profile; },
  };
}
