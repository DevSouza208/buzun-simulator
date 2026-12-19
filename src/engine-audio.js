// Som de motor procedural do Buzun (Web Audio, sem arquivos de áudio).
//
// Um perfil de timbre para cada veículo do catálogo. O som é gerado por
// poucos osciladores filtrados: fundamental da explosão + virabrequim (peso)
// e uma pilha simples de harmônicos das explosões (2x/3x/4x/6x) — é neles,
// entre ~100 e 800 Hz, que o ouvido reconhece o motor; a fundamental sozinha
// (~27 Hz no sedã em marcha lenta) é subgrave inaudível em fone/caixa comum.
// Ruído de escape/rodagem bem baixo e separado.
// Nada de sample repetido: a rotação acompanha acelerador, velocidade e
// marcha (D/N/R/P), com quedas de rotação simulando a troca de marchas.

const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const lerp = (a, b, t) => a + (b - a) * t;

// Ganho geral: os volumes por perfil são baixos de propósito (timbre limpo),
// então o master multiplica tudo para o motor ser audível em caixa de PC e
// celular. O compressor na saída segura os picos.
const MASTER_GAIN = 3.2;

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
  let ctx = null, nodes = null, unlocked = false;
  let vehicle = null, profile = PROFILES.sedan;
  let rpm = profile.idle, lastGearIndex = 0, lastUpdate = 0, muted = false, userVolume = 1;
  let lastUnlockTry = 0, broken = false;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = profile.brightness * .4; filter.Q.value = .4;
    filter.connect(master);

    // Frequências iniciais seguras (marcha lenta do perfil), nunca o padrão
    // de 440 Hz do oscilador: se algo travar, não vira apito/alarme.
    const idleHz = Math.max(18, (profile.idle / 60) * (profile.twoStroke ? 1 : profile.cylinders / 2));
    // Fundamental das explosões: triângulo (ronco suave, sem a aspereza da serra).
    const firing = ctx.createOscillator(); firing.type = 'triangle'; firing.frequency.value = idleHz;
    const firingGain = ctx.createGain(); firingGain.gain.value = .30;
    firing.connect(firingGain); firingGain.connect(filter);
    // Giro do virabrequim (metade da frequência, seno macio = peso do motor).
    const crank = ctx.createOscillator(); crank.type = 'sine'; crank.frequency.value = Math.max(12, idleHz / 2);
    const crankGain = ctx.createGain(); crankGain.gain.value = .45;
    crank.connect(crankGain); crankGain.connect(filter);
    // Pilha de harmônicos das explosões (senos, ganhos decrescentes): é a
    // parte audível do ronco. Simples de propósito — sem serra, sem alarme.
    const harmonics = [[2, .45], [3, .34], [4, .24], [6, .12]].map(([mult, base]) => {
      const osc = ctx.createOscillator(); osc.type = 'sine';
      osc.frequency.value = Math.min(2400, idleHz * mult);
      const gain = ctx.createGain(); gain.gain.value = base * .65;
      osc.connect(gain); gain.connect(filter);
      return { osc, gain, mult, base };
    });

    // Leve oscilação da marcha lenta, para não soar como tom puro.
    const wobble = ctx.createOscillator(); wobble.frequency.value = 7;
    const wobbleGain = ctx.createGain(); wobbleGain.gain.value = 5; // cents
    wobble.connect(wobbleGain);
    wobbleGain.connect(firing.detune); wobbleGain.connect(crank.detune);
    for (const h of harmonics) wobbleGain.connect(h.osc.detune);

    // Ruído: escape (segue a rotação) e rodagem (segue a velocidade), baixos.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastSample = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      lastSample = (lastSample + .02 * white) / 1.02; // ruído marrom suave
      data[i] = lastSample * 1.6;
    }
    const makeNoise = (type, freq) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
      return { src, filter: f, gain: g };
    };
    const exhaust = makeNoise('bandpass', 300);
    const road = makeNoise('lowpass', 420);

    firing.start(); crank.start(); wobble.start();
    for (const h of harmonics) h.osc.start();
    nodes = { master, filter, firing, firingGain, crank, crankGain, harmonics, exhaust, road };
  }

  function unlock() {
    if (broken) return;
    try {
      if (!ctx) build();
      unlocked = true;
      ctx.resume().catch(() => {});
    } catch { broken = true; silence(); /* sem áudio: o jogo segue mudo, sem crash */ }
  }

  // Silencia o master na hora (usado se qualquer erro acontecer).
  function silence() {
    try {
      if (nodes && ctx) {
        nodes.master.gain.cancelScheduledValues(ctx.currentTime);
        nodes.master.gain.setValueAtTime(0, ctx.currentTime);
      }
    } catch { /* já era: nada mais a fazer */ }
  }
  // Política de autoplay: só liga depois de um gesto do usuário.
  for (const event of ['pointerdown', 'pointerup', 'mousedown', 'click', 'keydown', 'touchstart']) {
    window.addEventListener(event, unlock, { passive: true });
  }

  // Quem joga de gamepad não dispara pointerdown/keydown, então o contexto
  // pode ficar suspenso para sempre. Aqui tentamos destravar (resume) quando
  // há botão do controle apertado ou acelerador/freio acionados, no máximo
  // duas vezes por segundo. É só uma tentativa: se o navegador ainda exigir
  // um clique/tecla, ele recusa e tentamos de novo depois, sem spam.
  function tryUnlockFromInput(state) {
    if (unlocked && ctx?.state === 'running') return;
    const nowMs = performance.now();
    if (nowMs - lastUnlockTry < 500) return;
    let active = finite(state.throttle, 0) > .05 || finite(state.brake, 0) > .05;
    if (!active) {
      try {
        for (const pad of navigator.getGamepads?.() ?? []) {
          if (pad?.buttons?.some(button => button.pressed || button.value > .25)) { active = true; break; }
        }
      } catch { /* sem gamepad acessível: segue só com teclado/mouse */ }
    }
    if (!active) return;
    lastUnlockTry = nowMs;
    unlock();
  }
  document.addEventListener('visibilitychange', () => {
    if (!nodes) return;
    const t = ctx.currentTime;
    if (document.hidden) nodes.master.gain.setTargetAtTime(0, t, .05);
  });

  function setVehicle(next) {
    vehicle = next ?? vehicle;
    profile = engineProfileFor(vehicle);
    rpm = clamp(rpm, profile.idle, profile.max);
    lastGearIndex = 0;
  }

  // state: { vehicle, gear: 'D'|'N'|'R'|'P', speedKph, maxKph, throttle, brake, paused }
  function update(state = {}) {
    if (broken) return;
    try { updateInner(state); }
    catch (error) {
      // Qualquer erro de áudio desliga o motor em silêncio; o jogo continua.
      broken = true;
      silence();
      console.warn('Som de motor desativado por erro:', error);
    }
  }

  function updateInner(state = {}) {
    if (state.vehicle && state.vehicle !== vehicle) setVehicle(state.vehicle);
    tryUnlockFromInput(state);
    if (!unlocked || !nodes || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastUpdate < .03) return; // ~33 atualizações/s bastam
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
      // Parado/neutro: marcha lenta, mas responde ao acelerador (giro livre).
      targetRpm = lerp(p.idle, p.max * .78, Math.pow(throttle, 1.25));
      load = throttle * .8;
      lastGearIndex = 0;
    } else if (gear === 'R') {
      // Ré: rotação contida, sem trocas de marcha.
      targetRpm = lerp(p.idle, p.max * .48, clamp(ratio * 1.6 + throttle * .45, 0, 1));
      load = Math.max(throttle, ratio * .6);
      lastGearIndex = 0;
    } else {
      const { index, progress } = gearBand(ratio, p.gears);
      const shiftedUp = index > lastGearIndex;
      lastGearIndex = index;
      if (speedKph < 2 && throttle > 0) {
        // Arrancada: rotação sobe antes de o carro ganhar velocidade.
        targetRpm = lerp(p.idle, p.max * .55, throttle);
      } else if (throttle > .05) {
        targetRpm = p.idle + (p.max - p.idle) * (.30 + .62 * progress) * (.55 + .45 * throttle);
      } else if (brake > .05) {
        // Freio de motor: segura rotação um pouco acima do embalo e desce com a velocidade.
        targetRpm = p.idle + (p.max - p.idle) * (.20 + .42 * progress);
      } else {
        // Embalo (soltou o acelerador): rotação cai em direção à lenta.
        targetRpm = p.idle + (p.max - p.idle) * (.14 + .34 * progress);
      }
      load = Math.max(throttle, ratio * .45);
      if (shiftedUp && throttle > .05) rpm = Math.min(rpm, targetRpm); // queda da troca
    }

    // Suavização: sobe rápido, desce um pouco mais devagar.
    const tau = targetRpm > rpm ? .13 : .28;
    rpm += (targetRpm - rpm) * (1 - Math.exp(-dt / tau));
    rpm = safe(rpm, p.idle * .92, p.max, p.idle);

    const firingHz = p.twoStroke ? rpm / 60 : (rpm / 60) * (p.cylinders / 2);
    const rpmRatio = clamp((rpm - p.idle) / (p.max - p.idle), 0, 1);
    const t = now;
    nodes.firing.frequency.setTargetAtTime(safe(firingHz, 18, 600, 30), t, .04);
    nodes.crank.frequency.setTargetAtTime(safe(firingHz / 2, 12, 300, 15), t, .04);
    // Harmônicos sobem junto com a rotação e abrem um pouco com a carga;
    // diesel segura os mais altos, futurista realça. Ganhos conferidos em
    // medição offline: banda 80–1000 Hz presente já na marcha lenta, sem pico.
    for (const h of nodes.harmonics) {
      h.osc.frequency.setTargetAtTime(safe(firingHz * h.mult, 24, 2400, 60 * h.mult), t, .04);
      const tone = (p.future ? 1.2 : 1) * (p.diesel && h.mult >= 4 ? .75 : 1);
      h.gain.gain.setTargetAtTime(safe(h.base * (.65 + .55 * load) * tone, 0, .7, h.base * .65), t, .06);
    }
    nodes.filter.frequency.setTargetAtTime(safe(p.brightness * (.55 + rpmRatio * 1.0 + load * .35), 80, 4000, 300), t, .06);

    // Marcha lenta já audível (antes: volume * .38 ≈ .019 no sedã, sumia);
    // teto de .32 para não estourar nos perfis mais altos.
    const audible = state.paused || muted ? 0 : Math.min(.32,
      p.volume * MASTER_GAIN * userVolume * (.55 + .45 * Math.max(load, rpmRatio * .7)));
    nodes.master.gain.setTargetAtTime(audible, t, .07);
    nodes.exhaust.filter.frequency.setTargetAtTime(safe(140 + firingHz * 1.6, 80, 1200, 200), t, .06);
    nodes.exhaust.gain.setTargetAtTime(state.paused || muted ? 0 : safe(.012 + load * .045, 0, .08, 0), t, .07);
    nodes.road.gain.setTargetAtTime(state.paused || muted ? 0 : safe(Math.min(.04, ratio * .045), 0, .05, 0), t, .1);
  }

  return {
    unlock,
    setVehicle,
    update,
    setMuted(value) { muted = !!value; },
    setVolume(value) { userVolume = clamp(value ?? 1, 0, 1); },
    get profile() { return profile; },
  };
}
