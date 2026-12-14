const {sin,PI,tanh,exp}=Math;
const smooth=(a,b,t)=>{
  t=Math.min(1,Math.max(0,(t-a)/(b-a)));return t*t*(3-2*t);
};

// Reuse Tides' existing speaker switch, gain and underwater low-pass filter.
// The ambience hook supplies a live context only when sound is enabled.
export function soundEffects(audio){
  const steps=new Map(),noise=()=>2*Math.random()-1;
  let context,master;
  function play(sample,volume,speed){
    const src=context.createBufferSource(),gain=context.createGain();
    src.buffer=sample;src.playbackRate.value=speed;
    gain.gain.value=volume;
    src.connect(gain);gain.connect(master);
    src.start();
  }
  // A falling resonance gives the foot its weight. Small irregular bursts
  // follow the impact as the toes compress sand, brush grass or tap stone.
  function stepSample(surface){
    const rock=surface==='rock',grass=surface==='grass';
    const rate=24000,sample=context.createBuffer(1,rate*.61,rate);
    const data=sample.getChannelData(0);
    let phase=0,low=0,mid=0,bright=0,grit=0;
    for(let i=0;i<data.length;i++){
      const t=i/rate,n=noise();
      low+=.032*(n-low);
      mid+=.18*(n-mid);
      bright+=.58*(n-bright);
      grit=Math.random()<.008?Math.random():grit*.989;
      phase+=2*PI*((rock?52:43)+49*exp(-28*t))/rate;
      const body=.155*sin(phase)+.084*sin(1.91*phase)+.41*low;
      const crush=rock?.31*exp(-38*t)*(mid+.34*sin(4.87*phase)):
        (grass?.082:.15)*exp(-(grass?9:14)*t)*(mid-low);
      const grain=(bright-mid)*(.32+grit)*exp(-(grass?8:15)*t)*(grass?.102:.073);
      // Weight settles into the pad just after the claws strike. Keep the
      // pulse short, with enough upper harmonics for small speakers.
      const load=smooth(.012,.046,t)*exp(-17*Math.max(0,t-.046));
      const press=load*(.098*sin(phase)+.055*sin(1.91*phase)
        +.051*sin(3.43*phase)+.23*low+.10*(mid-low));
      const envelope=smooth(0,rock?.004:.010,t)*(1-smooth(.43,.60,t));
      data[i]=envelope*(body*exp(-9*t)+crush+grain+press);
    }
    return sample;
  }

  function footstep(surface='sand',force=1,pace=0,side=0){
    if(!steps.has(surface))steps.set(surface,stepSample(surface));
    const strength=Math.max(.3,Math.min(1,force));
    const volume=strength*(.91+.14*pace+.045*noise()+.024*side);
    const rate=1.04-.08*strength-.095*pace+.039*noise()-.018*side;
    play(steps.get(surface),volume,rate);
  }

  // Make a short, pitched impulse and a moving band of wind from the same
  // noise source. The brittle crack of rock and the deeper note on landing
  // stay distinct even on a small speaker.
  const samples=new Map(),lastPlay=new Map();
  const lengths={crash:.68,land:.78};
  function actionSample(type){
    const rate=24000, life=lengths[type],sample=context.createBuffer(1,Math.ceil(rate*life),rate);
    const d=sample.getChannelData(0);
    let low=0,mid=0,high=0,phase=0,rattle=0;
    for(let i=0;i<d.length;i++){
      const t=i/rate,u=t/life,n=noise();
      low+=.032*(n-low);
      mid+=(.12+.19*sin(PI*u))*(n-mid);
      high+=.73*(n-high);
      const wind=mid-low,crackle=high-mid;
      const pitch=43+72*exp(-23*t);
      phase+=2*PI*pitch/rate;
      const body=.65*sin(phase)+.38*sin(phase*1.94)+.16*sin(phase*3.13)+1.2*low;
      let s=0;
      if(type==='crash'){
        rattle=Math.random()<.0026?Math.random():rattle*.995;
        s=.41*body*exp(-8*t)+.64*wind*exp(-21*t)+.40*rattle*crackle*exp(-5*t);
      }else{
        s=.46*body*exp(-7.3*t)+.44*wind*exp(-16*t)+.1*crackle*exp(-7*t);
      }
      d[i]=tanh(s)*smooth(0,.002,t)*(1-smooth(.79,1,u));
    }
    return sample;
  }

  function impact(type,strength=1){
    if(!Object.hasOwn(lengths,type))return;
    // Several contacts can belong to one collision.
    const now=context.currentTime;
    if(now-(lastPlay.get(type)??-1)<.065)return;
    lastPlay.set(type,now);
    if(!samples.has(type))samples.set(type,actionSample(type));
    const k=Math.max(.1,Math.min(1,strength));
    play(samples.get(type),.18+.8*k,1.08-.12*k+.046*noise());
  }
  const whenAudible=play=>(...args)=>audio?.roar((ctx,out)=>{
    context=ctx;master=out;play(...args);
  });
  return {footstep:whenAudible(footstep),impact:whenAudible(impact)};
}
