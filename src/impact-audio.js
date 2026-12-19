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
      function layer(delay,hz,q,gain,decay){
        const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain();
        src.buffer=noise;
        filter.type='bandpass';filter.frequency.value=hz*(.91+Math.random()*.18);filter.Q.value=q;
        const start=now+delay;
        amp.gain.setValueAtTime(0,start);
        amp.gain.linearRampToValueAtTime(gain*volume*(.12+.88*force),start+.002);
        amp.gain.exponentialRampToValueAtTime(.00001,start+decay);
        src.connect(filter);filter.connect(amp);amp.connect(ctx.destination);
        src.onended=()=>{src.disconnect();filter.disconnect();amp.disconnect();};
        src.start(start,Math.random()*.18,decay);
      }
      if(hump){
        layer(0,105,.85,1.65,.24);
        layer(Math.max(.065,7.2/kph),155,1.1,1.25,.2);
        return;
      }
      layer(0,115,.72,3.4,.32+.24*force);
      layer(0,940,.78,.93,.14+.1*force);
      layer(.018,295,1.3,1.35,.33+.24*force);
      layer(.044,2150,1.8,.52,.19+.24*force);
      if(kph>25){
        layer(.083,530,2.6,1.1,.48);
        layer(.137,3200,2.8,.36,.41);
        layer(.205,850,3.1,.48,.34);
      }
    }catch{/* An unavailable audio device must never interrupt physics. */}
  };
}
