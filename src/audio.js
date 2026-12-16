// Synthesized surf, breeze, distant calls and footsteps. All sources stay local.
const impacts={
  bush:   {duration:.42,range:32,level:.64,gap:.105},
  trunk:  {duration:.48,range:54,level:.61,gap:.145},
  landing:{duration:.72,range:58,level:.67,gap:.18},
  herd:   {duration:.23,range:31,level:.16,gap:.09}
};

// Filter the breeze's noise into leaf hiss, twigs and a low thump. Generate
// each clip only once. Playback speed varies with size and individual hits.
function impactSample(ctx,noise,kind){
  const {min,sin,PI,exp,tanh,random}=Math;
  const rate=24000,sample=ctx.createBuffer(1,Math.ceil(rate*impacts[kind].duration),rate);
  const data=sample.getChannelData(0),start=Math.floor(random()*(noise.length-data.length));
  const trunk=kind==='trunk',bush=kind==='bush',step=kind==='herd';
  let low=0,mid=0,high=0,phase=0,crackle=0;
  for(let i=0;i<data.length;i++){
    const t=i/rate,n=noise[start+i];
    low+=.032*(n-low);mid+=.19*(n-mid);high+=.64*(n-high);
    crackle=random()<.0035?random():crackle*.991;
    const rustle=(.24+crackle)*(.62*(mid-low)+.49*(high-mid));
    let s;
    if(bush){
      s=rustle*(.74+.28*sin(59*t))*min(1,t/.038)*exp(-5*t);
    }else if(trunk){
      // Stagger the sharp snaps of fibres breaking over a deeper creak.
      const snap=exp(-92*t)+.64*exp(-136*Math.abs(t-.034))+.91*exp(-74*Math.abs(t-.082));
      s=snap*(1.22*mid+.48*(high-mid)+.23*sin(2*PI*363*t))
        +(.97*low+.17*sin(2*PI*137*t))*exp(-9*t)+rustle*exp(-6*t);
    }else{
      phase+=2*PI*((step?82:42)+(step?74:58)*exp(-27*t))/rate;
      const body=.45*sin(phase)+.22*sin(phase*1.93)+.9*low;
      s=body*exp(-(step?21:7)*t)+.64*(mid-low)*exp(-24*t)+rustle*exp(-9*t);
    }
    data[i]=tanh(s)*min(1,t/.003,(data.length-1-i)/(.046*rate));
  }
  return sample;
}

export function ambience() {
  let ctx,volume,filter,buffer,enabled=false,stepDistance=0;
  let breeze,surf,shower,patter,serial,ambienceTime=-1;
  const pending=[];
  const clips=new Map(),lastImpact=new Map();
  function impact(kind,distance=0,size=1){
    if(!enabled||document.hidden||!Object.hasOwn(impacts,kind))return;
    const {gap,range,level}=impacts[kind],now=ctx.currentTime;
    if(distance>=range||now-(lastImpact.get(kind)??-1)<gap)return;
    lastImpact.set(kind,now);
    if(!clips.has(kind))clips.set(kind,impactSample(ctx,buffer.getChannelData(0),kind));
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const scale=Math.max(.5,Math.min(1.6,size)),near=1-(distance/range)**2;
    source.buffer=clips.get(kind);
    source.playbackRate.value=1.13-.19*scale+.14*Math.random();
    gain.gain.value=level*(.65+.35*scale)*near*near;
    source.connect(gain).connect(volume);source.start();
  }
  function noise(hz,gain,duration) {
    const n=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),v=ctx.createGain();
    n.buffer=buffer; n.loop=true; tone.frequency.value=hz;
    n.connect(tone).connect(v).connect(volume); v.gain.value=gain;
    n.start(0,Math.random()*2);
    if(duration){v.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+duration);n.stop(ctx.currentTime+duration);}
    return v;
  }
  function call(){
    if(!enabled||document.hidden)return;
    const base=1170+Math.random()*740;
    for(let i=0;i<3;i++){
      const n=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime+i*.19;
      n.connect(v).connect(volume);n.frequency.setValueAtTime(base,t);
      n.frequency.exponentialRampToValueAtTime(base*(1.46-i*.15),t+.063);
      n.frequency.exponentialRampToValueAtTime(base*.92,t+.15);
      v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(.015,t+.04);v.gain.exponentialRampToValueAtTime(.0001,t+.17);n.start(t);n.stop(t+.18);
    }
  }
  // A short crack and two reflections give each strike a rolling tail.
  // The farther the listener, the less of the sharp attack survives.
  function thunder(distance,pan){
    const now=ctx.currentTime,near=1/(1+distance/480);
    const stereo=ctx.createStereoPanner();
    stereo.pan.value=Math.max(-.84,Math.min(.84,pan));stereo.connect(volume);
    for(const [delay,hz,level,attack,decay] of [
      [0,380+1450*near,.34*near*near,.012,.39],
      [.018,158,.95*near,.072,2.4],
      [.31+Math.random()*.25,102,.72*near,.24,3.8]
    ]){
      const source=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),v=ctx.createGain();
      const t=now+delay;
      source.buffer=buffer;source.loop=true;
      tone.type='lowpass';tone.frequency.value=hz;tone.Q.value=1.5;
      source.connect(tone).connect(v).connect(stereo);
      v.gain.setValueAtTime(0,t);
      v.gain.linearRampToValueAtTime(level,t+attack);
      v.gain.exponentialRampToValueAtTime(level*.28,t+decay*.38);
      v.gain.exponentialRampToValueAtTime(.0001,t+decay);
      source.start(t,Math.random()*4);source.stop(t+decay);
    }
  }
  function update(wx,camera){
    const newStrike=serial!==wx.strike;serial=wx.strike;
    if(!enabled||document.hidden)return;
    const now=ctx.currentTime;
    if(newStrike&&wx.flash>0)pending.push({at:now,position:wx.bolt.clone()});
    for(let i=pending.length-1;i>=0;i--){
      const {at,position}=pending[i];
      const d=camera.position.distanceTo(position);
      if((now-at)*343<d&&now-at<13)continue;
      pending.splice(i,1);
      if(d>4400)continue;
      const v=position.sub(camera.position),right=camera.matrixWorld.elements;
      thunder(d,(v.x*right[0]+v.z*right[2])/Math.max(1,d));
    }
    if(now-ambienceTime<.08)return;
    ambienceTime=now;
    filter.frequency.setTargetAtTime(wx.underwater?440:19000,now,.095);
    const gust=Math.min(1,wx.wind/19);
    breeze.gain.setTargetAtTime(.12+.24*gust,now,.45);
    surf.gain.setTargetAtTime(.074+.03*gust,now,.55);
    shower.gain.setTargetAtTime(.19*wx.rain,now,.23);
    patter.gain.setTargetAtTime(.073*wx.rain*wx.rain,now,.15);
  }
  function toggle() {
    if(!ctx){
      ctx=new AudioContext();volume=ctx.createGain();volume.gain.value=0;filter=ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=19000;volume.connect(filter).connect(ctx.destination);
      buffer=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      breeze=noise(260,.16);surf=noise(1170,.085);
      shower=noise(2500,0);patter=noise(7100,0);
      const swell=ctx.createOscillator(),gain=ctx.createGain();
      gain.gain.value=.052;swell.frequency.value=.146;swell.connect(gain).connect(surf.gain);swell.start();
      setInterval(call,8100);setTimeout(call,860);
      document.addEventListener('visibilitychange',()=>document.hidden?ctx.suspend():enabled&&ctx.resume());
    }
    enabled=!enabled;pending.length=0;ambienceTime=-1;
    if(enabled)ctx.resume();
    volume.gain.setTargetAtTime(enabled?.62:0,ctx.currentTime,.11);
    return enabled;
  }
  function step(distance,wet){
    if(enabled&&(stepDistance+=distance)>.999){noise(wet?1800:520,.23,.22);stepDistance=0;}
  }
  return {toggle,step,update,impact,roar(play){if(enabled)play(ctx,volume);}};
}
