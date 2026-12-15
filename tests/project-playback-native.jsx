import React,{useRef,useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import Preview from '../src/Preview.jsx';
import {audioEngine} from '../src/audio.js';
const media=[],create=document.createElement.bind(document);
document.createElement=(tag,...args)=>{const el=create(tag,...args);if(tag==='audio'||tag==='video')media.push(el);return el;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let current=0,frames;
const draw=CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
 if(frames&&source instanceof HTMLVideoElement){
  const count=source.getVideoPlaybackQuality().totalVideoFrames;
  const stats=frames.get(source)??{first:count,last:count};
  stats.last=count;
  frames.set(source,stats);
 }
 return draw.call(this,source,...args);
};
function Test({project}){
 const [time,setTime]=useState(0),[playing,setPlaying]=useState(false),[revision,setRevision]=useState(0);
 const canvas=useRef(),errors=useRef([]);
 useEffect(()=>{(async()=>{
  const engine=audioEngine(),passes=[];
  for(const seconds of [12,7.5]){
   current=0;setTime(0);setRevision(n=>n+1);await wait(350);
   const waits=new Set();let maxVideos=0,bufferingMs=0,peak=0,longestHold=0,previous=0;
   const start=performance.now();let last=start,advanced=start;
   frames=new Map();setPlaying(true);
   while(current<seconds&&performance.now()-start<(seconds+3)*1000){
    await wait(10);const now=performance.now();
    maxVideos=Math.max(maxVideos,media.filter(el=>el.tagName==='VIDEO'&&el.hasAttribute('src')).length);
    if(document.querySelector('.playback-status')){bufferingMs+=now-last;waits.add(current.toFixed(2));}
    last=now;peak=Math.max(peak,...engine.levels());
    longestHold=Math.max(longestHold,now-advanced);
    if(current>previous){previous=current;advanced=now;}
   }
   const drawn=[...frames.values()].map(f=>f.last-f.first);
   passes.push({drawn,waits:[...waits],seconds,reached:current,elapsed:performance.now()-start,maxVideos,bufferingMs,longestHold,peak});
   frames=null;setPlaying(false);await wait(100);
  }
  window.testBridge.finish({passes,errors:errors.current,pass:!errors.current.length&&passes.every(p=>p.drawn.filter(count=>count>=10).length>=3&&p.reached>=p.seconds&&p.bufferingMs<120&&p.longestHold<250&&p.elapsed<p.seconds*1000+500&&p.peak>.01)});
 })();},[]);
 return <Preview project={project} time={time} seekRevision={revision} playing={playing} onTime={t=>{current=t;setTime(t);}} onEnd={()=>setPlaying(false)} onError={error=>errors.current.push(error)} canvasRef={canvas}/>;
}
window.testBridge.config().then(project=>createRoot(document.getElementById('root')).render(<Test project={project}/>));
