// One reusable noise buffer. Short, staggered bands model the initial
// compression, crumpling metal and loose parts without a pitched sweep.
export function createImpactAudio(){
  let noise,last=-1;
  return function play(ctx,kph,volume,hump=false){
    if(!ctx||ctx.state!=='running'||volume<=0||kph<4)return;
    const now=ctx.currentTime;
    if(now-last<.16)return;
    last=now;
    try{
      if(!noise){
        noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      }
      const force=Math.min(1,kph/80);
      function layer(delay,hz,q,gain,decay,bus=ctx.destination){
        const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain();
        src.buffer=noise;
        filter.type='bandpass';filter.frequency.value=hz*(.91+Math.random()*.18);filter.Q.value=q;
        const start=now+delay;
        amp.gain.setValueAtTime(0,start);
        amp.gain.linearRampToValueAtTime(gain*volume*(.12+.88*force),start+.002);
        amp.gain.exponentialRampToValueAtTime(.00001,start+decay);
        src.connect(filter);filter.connect(amp);amp.connect(bus);
        src.onended=()=>{src.disconnect();filter.disconnect();amp.disconnect();};
        src.start(start,Math.random()*.18,decay);
      }
      if(hump){
        layer(0,105,.85,1.65,.24);
        layer(Math.max(.065,7.2/kph),155,1.1,1.25,.2);
        return;
      }
      // Mix simultaneous material layers, with a short dry transient.
      const mix=ctx.createGain(), limiter=ctx.createDynamicsCompressor();
      mix.gain.value=.85;
      limiter.threshold.value=-12;limiter.knee.value=8;limiter.ratio.value=5;
      limiter.attack.value=.001;limiter.release.value=.08;
      mix.connect(limiter);limiter.connect(ctx.destination);
      const hit=(delay,hz,q,gain,decay)=>layer(delay,hz,q,gain,decay,mix);
      hit(0,180,.8,.65,.075); // body impact, no long bass boom
      hit(0,850,.65,1.7,.055); // hard concrete strike
      hit(0,1900,.8,1.15,.045); // sharp contact
      hit(0,420,1.8,.9,.19); // panel deformation
      hit(0,1250,2.1,1.05,.24); // tearing metal
      hit(0,3800,1.1,.65,.095); // brittle plastic
      hit(0,620,4,.45,.28); // body resonance
      for(let i=0;i<Math.round(3+force*8);i++){
        const delay=.008+i*.013+Math.random()*.009;
        hit(delay,700+Math.random()*2900,1.2+Math.random()*3,.32+force*.4,.025+Math.random()*.055);
      }
      setTimeout(()=>{mix.disconnect();limiter.disconnect();},600);
    }catch{/* An unavailable audio device must never interrupt physics. */}
  };
}
