import React,{useState,useRef,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import Preview from '../src/Preview.jsx';
import {blankProject,makeClip} from '../src/model.js';
const media=[];
const create=document.createElement.bind(document);
document.createElement=(tag,...args)=>{const el=create(tag,...args);if(tag==='video'||tag==='audio')media.push(el);return el;};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,label,timeout=12000){const start=performance.now();while(!check()){if(performance.now()-start>timeout)throw new Error(`Timed out: ${label}`);await wait(40);}return performance.now()-start;}
function TestPreview({asset}){
 const p={...blankProject(),assets:[asset],clips:[makeClip(asset)]};
 const [project]=useState(p),[time,setTime]=useState(0),[playing,setPlaying]=useState(false),[revision,setRevision]=useState(0),canvas=useRef(),errors=useRef([]);
 useEffect(()=>{(async()=>{
  try{
   await until(()=>media[0]?.readyState>=2,'initial frame');const el=media[0];const initialFrames=el.getVideoPlaybackQuality().totalVideoFrames;
   setPlaying(true);await until(()=>el.currentTime>2.5,'continuous playback');
   const initial={time:el.currentTime,frames:el.getVideoPlaybackQuality().totalVideoFrames-initialFrames,audioBytes:el.webkitAudioDecodedByteCount};
   if(initial.frames<10)throw new Error('Video frames did not advance');
   if(asset.hasAudio&&!initial.audioBytes)throw new Error('Audio was not decoded');
   setPlaying(false);await wait(80);
   const target=Math.min(asset.duration-2,Math.floor(asset.duration*.6));setTime(target);setRevision(n=>n+1);
   const seekMs=await until(()=>!el.seeking&&el.readyState>=2&&Math.abs(el.currentTime-target)<.05,'seek into recording');
   const before=el.getVideoPlaybackQuality().totalVideoFrames,audioBefore=el.webkitAudioDecodedByteCount;
   setPlaying(true);await until(()=>el.currentTime>target+1.2,'play after seek');
   const afterSeek={time:el.currentTime,frames:el.getVideoPlaybackQuality().totalVideoFrames-before,audioBytes:el.webkitAudioDecodedByteCount-audioBefore,seekMs};
   if(afterSeek.frames<10)throw new Error('Frames stalled after seeking');
   if(asset.hasAudio&&afterSeek.audioBytes<=0)throw new Error('Audio stalled after seeking');
   setPlaying(false);await wait(60);
   for(const fraction of [.2,.4,.75]){setTime(asset.duration*fraction);setRevision(n=>n+1);await wait(25);}
   const finalTarget=asset.duration*.75;await until(()=>!el.seeking&&el.readyState>=2&&Math.abs(el.currentTime-finalTarget)<.05,'rapid consecutive seeks');
   if(errors.current.length)throw new Error(errors.current.join('; '));
   window.testBridge.finish({pass:true,initial,afterSeek,rapidSeekTime:el.currentTime});
  }catch(error){window.testBridge.finish({pass:false,error:error.message,media:media.map(el=>({time:el.currentTime,seeking:el.seeking,ready:el.readyState,error:el.error?.message}))});}
 })();},[]);
 return <Preview project={project} time={time} seekRevision={revision} playing={playing} onTime={setTime} onEnd={()=>setPlaying(false)} onError={error=>errors.current.push(error)} onMove={()=>{}} canvasRef={canvas}/>;
}
window.testBridge.config().then(asset=>createRoot(document.getElementById('root')).render(<TestPreview asset={asset}/>));
