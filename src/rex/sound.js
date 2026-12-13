// Original creature call. The same envelope also drives the jaw and neck.
const {sin,PI,tanh,exp}=Math;
const smooth=(a,b,t)=>{
  t=Math.min(1,Math.max(0,(t-a)/(b-a)));return t*t*(3-2*t);
};
export const voice=t=>smooth(0,.27,t)*(1-smooth(1.09,2.14,t))*
  (.9+.062*sin(6.7*t)+.028*sin(14*t)+.012*sin(47*t));
let buffer;
export function playRoar(context,output){
  if(!buffer||buffer.sampleRate!==context.sampleRate){
    const rate=context.sampleRate;
    buffer=context.createBuffer(1,Math.floor(2.42*rate),rate);
    const d=buffer.getChannelData(0);
    let p=0,rumble=0,rasp=0,flutter=0,seed=116;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1;
    const resonator=(hz,width)=>{
      const r=exp(-PI*width/rate),a=2*r*Math.cos(2*PI*hz/rate);
      let one=0,two=0;
      return x=>{const y=x*(1-r)+a*one-r*r*two;two=one;one=y;return y};
    };
    const f1=resonator(177,70),f2=resonator(436,130),f3=resonator(1025,260);
    for(let i=0;i<d.length;i++){
      const t=i/rate,n=random();
      flutter+=.004*(n-flutter);
      const volume=voice(t);
      const hz=39+36*volume+7*sin(4*t)+3.6*sin(14*t)+1.4*sin(46*t)+74*flutter;
      p+=2*PI*hz/rate;
      rumble+=.028*(n-rumble);rasp+=.21*(n-rasp);
      const pulse=tanh(2.53*sin(p+.33*sin(.47*p)+.5*rumble)+.79*sin(.502*p));
      const breath=rasp*(.73+.39*sin(p)+.31*sin(.32*p));
      const signal=pulse+.48*sin(2*p)+1.67*rumble+.4*breath;
      const out=.41*pulse+.26*sin(p*.5)+.021*f1(signal)+.069*f2(signal)+.11*f3(signal)+.6*breath;
      const envelope=smooth(.045,.3,t)*(1-smooth(.97,2.12,t));
      const echo=i-Math.floor(rate*.112);
      d[i]=(.43*envelope*tanh(out)+.124*(echo>=0?d[echo]:0))*(1-smooth(2.25,2.4,t));
    }
  }
  const src=context.createBufferSource();src.buffer=buffer;src.connect(output);src.start();
}
