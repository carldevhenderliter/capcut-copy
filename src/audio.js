export const dbGain=db=>Math.pow(10,Math.max(-60,Math.min(96,Number(db)||0))/20);
export function audioFade(c,local){const fadeIn=c.audioFadeIn??c.fadeIn??0,fadeOut=c.audioFadeOut??c.fadeOut??0;return Math.max(0,Math.min(1,fadeIn?local/fadeIn:1,fadeOut?(c.duration-local)/fadeOut:1));}
export function samplePeak(samples){let peak=0;for(const value of samples)peak=Math.max(peak,Math.abs(value));return peak;}
let engine;
export function audioEngine(){
 if(engine)return engine;const context=new AudioContext(),master=context.createGain(),split=context.createChannelSplitter(2),analysers=[context.createAnalyser(),context.createAnalyser()];master.channelCount=2;master.channelCountMode='explicit';master.connect(context.destination);master.connect(split);analysers.forEach((a,i)=>{a.fftSize=1024;split.connect(a,i);});const buffers=analysers.map(()=>new Float32Array(1024));
 engine={context,attach(element){const source=context.createMediaElementSource(element),gain=context.createGain();source.connect(gain);gain.connect(master);return {setGain(value){gain.gain.setTargetAtTime(value,context.currentTime,.005);},dispose(){source.disconnect();gain.disconnect();}};},resume(){if(context.state==='suspended')context.resume().catch(()=>{});},levels(){return analysers.map((a,i)=>{a.getFloatTimeDomainData(buffers[i]);return samplePeak(buffers[i]);});}};return engine;
}
export const meterLevels=()=>engine?.levels()||[0,0];
