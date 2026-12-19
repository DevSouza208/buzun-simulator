// Simulação em segundos reais, independente de quantos quadros o GPU desenha.
// Uma suspensão da aba é tratada pelo chamador; um travamento excepcional
// é limitado a 1 segundo para evitar um salto gigante do veículo.
export function createFixedClock(step, maxFrameGap = 1) {
  let remainder = 0;
  return {
    advance(elapsed, simulate) {
      const dt = Number.isFinite(elapsed) ? Math.max(0, Math.min(elapsed, maxFrameGap)) : 0;
      remainder += dt;
      const steps = Math.floor((remainder + 1e-10) / step);
      for (let i=0; i<steps; i++) simulate(step);
      remainder = Math.max(0, remainder - steps*step);
      return steps;
    },
    reset() { remainder=0; },
  };
}

// Mede quadros no tempo real, não na quantidade de passos da simulação.
export function createFrameMeter(windowSeconds = 1) {
  let time=0, frames=0;
  return {
    sample(elapsed) {
      if (!Number.isFinite(elapsed) || elapsed<=0 || elapsed>1) return null;
      time+=elapsed;
      frames++;
      if (time<windowSeconds) return null;
      const fps=frames/time;
      time=0; frames=0;
      return fps;
    },
    reset() { time=0; frames=0; },
  };
}

// Enquadramento dependente da tela, não da escala física de carro e ruas.
export function chaseFraming(aspect, speed, maxSpeed = 26) {
  const portrait=Math.max(0,Math.min(1,(1-aspect)/.5));
  // Câmera travada perto do carro até ~40 km/h no velocímetro: a sensação
  // de velocidade só abre (afasta + FOV) depois disso, até a máxima.
  const kph=Math.abs(speed)*3.6, maxKph=Math.max(90,maxSpeed*3.6);
  const velocity=Math.max(0,Math.min(1,(kph-40)/(maxKph-40)));
  const zoom=velocity*velocity*(3-2*velocity);
  return {
    fov:60+portrait*7+zoom*4,
    distance:5.5+portrait*2.8+zoom*(1.8+portrait*.5),
    height:2.8+portrait*1.2+zoom*(.7+portrait*.3),
    lookAhead:2.5-portrait*.7+zoom*(1-portrait*.5),
  };
}

// Velocímetro de aferição: distância realmente deslocada dividida pelo
// tempo real entre quadros. O pequeno intervalo evita oscilar com a sobra
// do passo fixo. Uma queda de FPS não infla a velocidade mostrada.
export function createTravelMeter(windowSeconds = .15) {
  let time=0, meters=0;
  return {
    sample(elapsed, traveledMeters) {
      if (!Number.isFinite(elapsed) || elapsed<=0 ||
          !Number.isFinite(traveledMeters) || traveledMeters<0) return null;
      time+=elapsed;
      meters+=traveledMeters;
      if (time<windowSeconds) return null;
      const kph=meters/time*3.6;
      time=0; meters=0;
      return kph;
    },
    reset() { time=0; meters=0; },
  };
}
