import React,{useRef,useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import Preview from '../src/Preview.jsx';
import {blankProject,makeClip,splitClip} from '../src/model.js';
import {audioEngine} from '../src/audio.js';
const media=[],create=document.createElement.bind(document);
const connect=AudioNode.prototype.connect;
AudioNode.prototype.connect=function(dest,...args){
 if(dest===this.context.destination){
  const mute=this.context.createGain();mute.gain.value=0;
  connect.call(mute,dest);return connect.call(this,mute,...args);
 }
 return connect.call(this,dest,...args);
};
document.createElement=(tag,...args)=>{const el=create(tag,...args);if(tag==='audio')media.push(el);return el;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function Test({asset}){
 const [project,setProject]=useState(()=>({...blankProject(),assets:[asset],clips:Array.from({length:20},(_,i)=>({...makeClip(asset,i*.3,0),in:1.17+i*6.735,duration:i===19?295:.3}))}));
 const [time,setTime]=useState(0),[playing,setPlaying]=useState(false),[revision,setRevision]=useState(0);
 const canvas=useRef(),errors=useRef([]),clock=useRef(0);
 useEffect(()=>{(async()=>{
  const engine=audioEngine();
  const seek=t=>{setTime(t);setRevision(n=>n+1);};
  let maxDecoders=0,bufferingMs=0,peak=0,longestHold=0,lateSeek=false;
  await wait(400);
  const start=performance.now();let last=start,advanced=start,previous=0;
  setPlaying(true);
  while(clock.current<6.25&&performance.now()-start<11000){
   await wait(15);const now=performance.now();
   maxDecoders=Math.max(maxDecoders,media.filter(el=>el.hasAttribute('src')).length);
   if(document.querySelector('.playback-status'))bufferingMs+=now-last;
   last=now;peak=Math.max(peak,...engine.levels());
   if(clock.current>previous){previous=clock.current;advanced=now;}
   longestHold=Math.max(longestHold,now-advanced);
  }
  const elapsed=performance.now()-start,throughCuts=clock.current;
  setPlaying(false);await wait(80);
  setProject(p=>({...p,clips:p.clips.flatMap(c=>c.duration>100?splitClip(c,76.5,p.fps):[c])}));
  for(const at of [161,92,217,76.35]){seek(at);await wait(35);}
  setPlaying(true);await wait(1300);
  lateSeek=clock.current>77&&clock.current<78.2&&Math.max(...engine.levels())>.02;
  setPlaying(false);
  // A seven-frame cut and a later 13-second source jump, both at 30 fps.
  const edits=[[1657,28,90.30556],[1685,7,92.07222],[1692,31,92.47222],[1723,131,100.40556],[1854,150,109.40556],[2004,955,127.57222],[2959,7200,159.40556]];
  setProject(p=>({...p,clips:edits.map(([start,length,offset])=>({...makeClip(asset,start/30,0),in:offset,duration:length/30}))}));
  const boundaries=[];
  for(const at of [55.8,66.3,98.2]){
   seek(at);await wait(250);
   setPlaying(true);await wait(1150);
   boundaries.push({at,reached:clock.current,level:Math.max(...engine.levels())});
   setPlaying(false);await wait(65);
  }
  const passedCuts=boundaries.every(({at,reached,level})=>reached>at+.85&&reached<at+1.4&&level>.02);
  const result={throughCuts,elapsed,bufferingMs,longestHold,maxDecoders,peak,lateSeek,boundaries,errors:errors.current};
  window.testBridge.finish({...result,pass:!errors.current.length&&throughCuts>=6.25&&elapsed<7200&&bufferingMs<120&&longestHold<350&&maxDecoders<=4&&peak>.02&&lateSeek&&passedCuts});
 })();},[]);
 return <Preview project={project} time={time} seekRevision={revision} playing={playing} onTime={t=>{clock.current=t;setTime(t);}} onEnd={()=>setPlaying(false)} onError={error=>errors.current.push(error)} canvasRef={canvas}/>;
}
window.testBridge.config().then(asset=>createRoot(document.getElementById('root')).render(<Test asset={asset}/>));
