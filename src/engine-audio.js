// Som de motor procedural do Buzun (Web Audio, sem arquivos de áudio).
//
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

// Afinação artística por veículo, não fichas técnicas de modelos reais.
// Peso de cada pulso no ciclo, ressonância do escape (Hz), aspereza,
// admissão, resposta ao acelerador (s) e assobio de sobrealimentação.
const voices = {
  sedan:           [[1,.96,1,.93],         175,.18,.14,.16,0],
  taxi:            [[1,.86,.95,.91],       148,.31,.12,.19,0],
  suv:             [[1,.94,.83,.95],       126,.27,.15,.21,0],
  'suv-luxury':    [[1,.98,.96,1,.97,.98],135,.11,.10,.18,0],
  'sedan-sports':  [[1,.76,.91,.98,.8,.9],245,.47,.26,.10,0],
  'hatchback-sports':[[1,.8,.94,.76],     275,.56,.30,.09,.048],
  truck:           [[1,.8,.95,.73,.96,.81],110,.43,.20,.21,0],
  'truck-flat':    [[1,.74,.9,.7,.96,.86], 98,.51,.18,.23,0],
  van:             [[1,.87,.98,.82],       138,.36,.18,.20,0],
  delivery:        [[1,.91,.8,.95,.88,.79],106,.56,.19,.26,.039],
  'delivery-flat': [[1,.88,.78,.96,.8,.9],119,.62,.22,.24,.043],
  'garbage-truck': [[1,.81,.86,.97,.73,.9],88,.72,.17,.31,.027],
  ambulance:       [[1,.95,.91,1,.94,.9], 165,.24,.19,.15,0],
  police:          [[1,.48,.94,.97,.49,.98,.45,.53],128,.62,.29,.12,0],
  firetruck:       [[1,.77,.98,.86,.93,.74,1,.85],95,.66,.22,.30,.032],
  tractor:         [[1,.68,.94,.74],        91,.88,.15,.34,0],
  'tractor-shovel':[[1,.64,.88,.72],        85,.94,.18,.36,0],
  'tractor-police':[[1,.77,.89,.82],       112,.76,.21,.27,0],
  race:            [[1,.74,1,.73,.98,.76,1,.77,.95,.74],480,.57,.35,.065,0],
  'race-future':   [[1,.84,.97,.86,1,.87,.96,.84],620,.21,.24,.06,.06],
  'kart-oobi':     [[1],360,.72,.27,.085,0],
  'kart-oodi':     [[1],410,.79,.29,.080,0],
  'kart-ooli':     [[1],445,.84,.31,.076,0],
  'kart-oopi':     [[1],385,.75,.25,.087,0],
  'kart-oozi':     [[1],485,.91,.32,.070,0],
};
const tuning=new Map(Object.entries(voices).map(([id,values])=>[PROFILES[id],values]));
function voiceFor(p) {
  const [pulses,resonance,edge,air,response,boost]=tuning.get(p)??voices.sedan;
  return {pulses,resonance,edge,air,response,boost};
}

// Uma volta da onda representa o ciclo completo (720° ou 360° no kart).
// Somamos os pulsos em fase no domínio da frequência só ao trocar de carro.
// O navegador faz a reprodução contínua e a limitação de banda.
export function cycleWave(p) {
  const {pulses,edge}=voiceFor(p);
  const n=pulses.length;
  const real=new Float32Array(161),imag=new Float32Array(161);
  for(let h=1;h<real.length;h++){
    const order=h/n;
    const rolloff=1/(1+Math.pow(order/(1.45+edge*4),1.45));
    const weight=rolloff*Math.min(1,order*2);
    for(let i=0;i<n;i++){
      const phase=2*Math.PI*order*i;
      real[h]+=weight*pulses[i]*Math.cos(phase)/n;
      imag[h]+=weight*pulses[i]*Math.sin(phase)/n;
    }
  }
  return {real,imag};
}

// Velocidade no limite de giro de cada relação / máxima do veículo.
// A última marcha é de cruzeiro. Só afeta o áudio, não a tração.
const ratios={
  1:[1],
  4:[.42,.71,1.02,1.28],
  5:[.36,.60,.82,1.04,1.29],
  6:[.30,.49,.68,.86,1.04,1.26],
  7:[.26,.43,.58,.73,.87,1.03,1.18]
};

export function createSoundGearbox(profile){
  const limits=ratios[profile.gears];
  let index=0,requested=0,held=0,lock=0,engaged=false;
  function reset(){
    index=requested=held=lock=0;
    engaged=false;
  }
  function step(speed,pedal,grade,dt){
    const hill=clamp(grade,0,.10);
    const up=.43+.30*pedal+.62*hill;
    const down=.28+.14*pedal+.35*hill;
    if(!engaged || speed<.015){
      reset();
      engaged=true;
      // Ao voltar de N em movimento, engatar direto a relação adequada.
      while(index<limits.length-1 && speed>limits[index]*up)index++;
    }
    lock=Math.max(0,lock-dt);
    const raise=index<limits.length-1 && pedal>.035 && speed>=limits[index]*up;
    const lower=index>0 && speed<limits[index-1]*down;
    const direction=raise?1:lower?-1:0;
    if(direction!==requested || lock>0)held=0;
    requested=direction;
    if(!direction || lock>0)return 0;
    held+=dt;
    if(held<(raise ? .16 : .21))return 0;
    index+=direction;
    // Freada forte pode pedir mais de uma redução de uma vez.
    while(direction<0 && index>0 && speed<limits[index-1]*down)index--;
    lock=profile.gears===7 ? .55 : .85;
    held=0;
    return direction;
  }
  return {step,reset,get index(){return index},get limit(){return limits[index]}};
}

export function createEngineAudio() {
  let ctx = null, nodes = null, started = false;
  let vehicle = null, profile = PROFILES.sedan;
  let voice=voiceFor(profile),shiftUntil=0;
  let nextMiss=0,missUntil=0;
  let gearbox=createSoundGearbox(profile);
  let rpm = profile.idle, lastUpdate = 0, muted = false, userVolume = 1;
  let lastUnlockTry = 0, broken = false;

  // Monta o grafo mas NÃO dá start: quem liga é o gesto do usuário (ligar),
  // igual ao exemplo: ctx.resume() + start() dentro do clique/tecla.
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    // A carroceria abafa o conjunto inteiro, inclusive admissão, turbo
    // e harmônicos criados depois do filtro do escape.
    const enclosure=ctx.createBiquadFilter();
    enclosure.type='highshelf';
    enclosure.frequency.value=480;
    enclosure.gain.value=-5;
    const muffler=ctx.createBiquadFilter();
    muffler.type='lowpass';
    muffler.Q.value=-3;
    master.connect(enclosure);
    enclosure.connect(muffler);
    muffler.connect(comp);
    comp.connect(ctx.destination);

    // Distorção leve (rasgado de escape) entre o filtro e o master.
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(1.22 * x); }
    shaper.curve = curve;
    shaper.connect(master);

    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass'; filtro.frequency.value = 320; filtro.Q.value = -3;
    filtro.connect(shaper);

    const cycle=ctx.createOscillator();
    const body=ctx.createOscillator();
    body.type='triangle';
    const low=ctx.createGain();
    body.connect(low);low.connect(filtro);
    const exhaust=ctx.createBiquadFilter();
    exhaust.type='peaking';exhaust.Q.value=1.15;
    cycle.connect(exhaust);exhaust.connect(filtro);

    // O mesmo pulso modula o ruído da combustão. No diesel a batida
    // mecânica é mais presente, mesmo com o escape mais abafado.
    const air=ctx.createBiquadFilter();air.type='bandpass';air.Q.value=.85;
    const pulse=ctx.createGain(),breath=ctx.createGain();
    pulse.gain.value=.25;
    cycle.connect(pulse.gain);
    air.connect(pulse);pulse.connect(breath);breath.connect(shaper);
    const turbo=ctx.createOscillator(),whistle=ctx.createGain();
    whistle.gain.value=0;turbo.connect(whistle);whistle.connect(master);
    const lfo=ctx.createOscillator(),wobble=ctx.createGain();
    lfo.connect(wobble);wobble.connect(cycle.detune);wobble.connect(body.detune);

    const bufferRuido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const dados = bufferRuido.getChannelData(0);
    for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
    const ruido = ctx.createBufferSource();
    ruido.buffer = bufferRuido; ruido.loop = true;
    ruido.connect(air);
    nodes={master,muffler,filtro,cycle,body,low,exhaust,lfo,wobble,ruido,air,breath,turbo,whistle};
    tune();
  }

  function tune(){
    const {real,imag}=cycleWave(profile);
    nodes.cycle.setPeriodicWave(ctx.createPeriodicWave(real,imag));
    // Mais espaço para a frequência de combustão dos motores de alto giro.
    nodes.muffler.frequency.value=profile.gears===7 ? 1250 : profile.diesel ? 720 : 850;
    nodes.exhaust.frequency.value=voice.resonance;
    nodes.exhaust.gain.value=profile.diesel?7:5;
    nodes.low.gain.value=profile.twoStroke ? .12:profile.future ? .18:.32;
    nodes.lfo.frequency.value=profile.diesel?3.7:4.8+voice.edge;
    nodes.whistle.gain.cancelScheduledValues(ctx.currentTime);
    nodes.whistle.gain.setValueAtTime(0,ctx.currentTime);
    const hz=profile.idle/(profile.twoStroke?60:120);
    nodes.cycle.frequency.setValueAtTime(hz,ctx.currentTime);
    nodes.body.frequency.setValueAtTime(hz*profile.cylinders,ctx.currentTime);
  }

  // ligar(): chamado dentro de clique/tecla (e tentado pelo gamepad).
  function unlock() {
    if (broken) return;
    try {
      if (!ctx) build();
      ctx.resume().catch(() => {});
      if (!started) {
        started = true;
        nodes.cycle.start(); nodes.body.start(); nodes.turbo.start(); nodes.lfo.start(); nodes.ruido.start();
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
    voice=voiceFor(profile);
    shiftUntil=nextMiss=missUntil=0;
    rpm=profile.idle;
    if(nodes&&!broken){
      try{tune();}catch{broken=true;silence();}
    }
    gearbox=createSoundGearbox(profile);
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

    let targetRpm,load;
    const revRange=p.max-p.idle;
    const pedal=throttle*(1-brake);
    if(gear!=='D'||state.paused){
      gearbox.reset();
      shiftUntil=0;
    }
    if(gear==='N'||gear==='P'){
      targetRpm=p.idle+revRange*.88*Math.pow(throttle,1.15);
      load=throttle*.63;
    }else if(gear==='R'){
      const reverseMax=safe(vehicle?.performance?.reverseKph,1,150,35);
      targetRpm=p.idle+revRange*Math.min(.68,speedKph/reverseMax*.55+pedal*.13);
      load=pedal*.85;
    }else{
      const change=state.paused?0:gearbox.step(ratio,pedal,safe(state.grade,-1,1,0),dt);
      if(change>0)shiftUntil=now+(p.diesel ? .21:.12);
      const coupled=p.max*ratio/gearbox.limit;
      const launch=p.idle+revRange*pedal*(p.twoStroke ? .31:.19);
      const slip=gearbox.index===0 ? launch*(1-coupled/p.max)**2*.76 : 0;
      targetRpm=clamp(coupled+slip,p.idle,p.max);
      load=pedal;
    }
    const shifting=gear==='D' && now<shiftUntil;
    const tau=shifting ? .058:voice.response*(targetRpm>rpm?1:1.45);
    rpm+=(targetRpm-rpm)*(1-Math.exp(-dt/tau));
    rpm=safe(rpm,p.idle,p.max,p.idle);
    const rev=(rpm-p.idle)/revRange;
    if(shifting)load*=.14;
    // Variação lenta de marcha lenta sem desafinar o motor em alta.
    const idleDrift=(1-rev)**4*(.004+voice.edge*.009)*(Math.sin(now*3.1)+.6*Math.sin(now*7.43));
    // Intermittent loss of combustion: a brief dip in pitch, level and
    // exhaust brightness. Reuse existing audio nodes, including at idle.
    const health=safe(state.health,0,100,100);
    const wear=Math.max(0,1-health/70);
    if(!wear||state.paused||!health){
      nextMiss=missUntil=0;
    }else if(now>=nextMiss){
      missUntil=now+.065+wear*(.055+Math.random()*.085);
      nextMiss=missUntil+(.19+3.7*(1-wear)**2)*(.65+Math.random()*.75);
    }
    const miss=now<missUntil?wear:0;
    const hz=rpm/(p.twoStroke?60:120)*(1-.16*miss);
    const fire=hz*p.cylinders;
    const bright=clamp(p.brightness/700,.55,2.6);
    const smooth=(param,value,t=.032)=>param.setTargetAtTime(value,now,t);
    smooth(nodes.cycle.frequency,hz);
    smooth(nodes.body.frequency,fire*(p.twoStroke?2:p.cylinders>=8 ? .5:1));
    smooth(nodes.cycle.detune,1200*Math.log2(1+idleDrift),.07);
    smooth(nodes.body.detune,1200*Math.log2(1+idleDrift),.07);
    smooth(nodes.wobble.gain,(4+voice.edge*16+wear*36)*(1-rev)+2);
    smooth(nodes.filtro.frequency,Math.min(1950,200+bright*(135+rev*600+load*290))*(1-.63*miss),.052);
    smooth(nodes.air.frequency,(p.diesel?1270:440)+rev*(p.twoStroke?2600:1250)+load*430);
    smooth(nodes.breath.gain,(p.diesel ? .22:.024)+voice.air*(load*1.15+rev*.45));
    if(voice.boost){
      smooth(nodes.turbo.frequency,(p.future?420:700)+rev*(p.future?2100:1250),.16);
      smooth(nodes.whistle.gain,voice.boost*rev*(.1+.52*load),.12);
    }
    const limiter=rev>.975&&throttle>.5&&Math.floor(now/.06)%2===0;
    const audible=state.paused||document.hidden||muted||health===0?0:
      p.volume*userVolume*(.88+.6*rev+(.70+.35*ratio)*load)*(limiter ? .38:shifting ? .62:1);
    smooth(nodes.master.gain,Math.min(.14,audible)*(1-.89*miss),miss ? .013 : .028);
  }

  return {
    unlock, setVehicle, update,
    setMuted(value) { muted = !!value; },
    setVolume(value) { userVolume = safe(value, 0, 1, 1); },
    get context() { return ctx; },
    get profile() { return profile; },
  };
}

