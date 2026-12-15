import vocalTools from '../electron/vocal.cjs';
import React, {useEffect,useRef,useState} from 'react';
import {VisualPlayback} from './visual-playback.js';
import blendTools from '../electron/blend.cjs';
import transitionTools from '../electron/transitions.cjs';
import {evaluatedClip} from './keyframes.js';
import {sourceCrop} from './crop.js';
import TransformOverlay from './TransformOverlay.jsx';
import {MediaPlayback} from './playback.js';
import {VoicePlayback} from './voice-playback.js';
import {audioEngine,dbGain,audioFade} from './audio.js';
import {effectSource,effectText} from './effect-preview.js';
import {drawText,textLayout} from './text.js';
import {captionFrame,highlightEnabled,highlightColor,wordStarts} from './caption-words.js';
export {drawText} from './text.js';
export function textImage(c,w,h){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;drawText(canvas.getContext('2d'),c,w,h);return canvas.toDataURL('image/png');}
// A single compact PNG per cue keeps the FFmpeg input count independent
// of the number of words. Its rows are selected using clip-local time.
export function exportTextImage(c,p){
  const {width:w,height:h}=p;
  if(!c.caption||!highlightEnabled(p))return textImage(c,w,h);
  const starts=wordStarts(c),wordColor=highlightColor(p);
  if(starts.length<2)return textImage({...c,activeWord:0,wordColor},w,h);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const layout=textLayout(ctx,c);
  const rowHeight=Math.min(h,2*Math.ceil((layout.height+layout.fontSize*.5+20)/2));
  if(rowHeight*starts.length>32000||w*rowHeight*starts.length>64000000)throw new Error('Split the long caption at '+c.start.toFixed(2)+'s before exporting word highlights.');
  canvas.width=w;canvas.height=rowHeight*starts.length;
  for(let i=0;i<starts.length;i++){
    ctx.save();ctx.translate(0,i*rowHeight);
    drawText(ctx,{...c,activeWord:i,wordColor},w,rowHeight);
    ctx.restore();
  }
  const png=canvas.toDataURL('image/png');
  canvas.width=0;
  return {png,starts,rowHeight};
}
export default function Preview({guide,project,muted=false,time,seekRevision,playing,onTime,onEnd,onError,selected,onSelect,onMove,onCancel,onBegin,canvasRef}) {
  const state=useRef(),bufferingRef=useRef(false);
  const [buffering,setBuffering]=useState(false);
  state.current={project,muted,time,seekRevision,playing,onTime,onEnd,onError};
  useEffect(()=>{
    const voices=new VoicePlayback(),visuals=new VisualPlayback(),cache=visuals.records;
    let raf,last=performance.now(),clock=state.current.time,revision=state.current.seekRevision;
    function render(now){
      const s=state.current,p=s.project;
      const elapsed=Math.min(.1,(now-last)/1000);last=now;
      const sought=revision!==s.seekRevision;
      if(sought||!s.playing){clock=s.time;revision=s.seekRevision;}
      const end=Math.max(0,...p.clips.map(c=>c.start+c.duration));
      const renderTime=Math.max(0,Math.min(clock,end-1/p.fps));
      const prepared=transitionTools.preparedClips(p);
      voices.update(p,prepared,renderTime,s.onError);
      const active=prepared.filter(c=>renderTime>=c.start&&renderTime<c.start+c.duration).sort((a,b)=>b.track-a.track||a.start-b.start).map(c=>evaluatedClip(c,renderTime));
      visuals.update(p,prepared,renderTime,s.onError);
      let ready=true,master=null,canDraw=true;
      for(const c of active){
        const record=c.type==='audio'?voices.records.get(c.id):cache.get(c.id);
        if(c.type==='text')continue;
        if(!record){ready=false;canDraw=false;continue;}
        const el=record.element;
        if(record.playback){
          const fade=audioFade(c,renderTime-c.start);record.audio?.setGain(dbGain(c.audioGainDb));record.vocalAudio?.setGain(dbGain(c.audioGainDb));if(s.playing)audioEngine().resume();
          const source=(renderTime-c.start)*c.speed+c.in,sourceDuration=p.assets.find(a=>a.id===c.assetId)?.duration||Infinity;
          // Let a playing clip finish its last frame without a pause and backward seek.
          const within=source>=0&&source<sourceDuration;
          const sourceEnd=Math.max(0,sourceDuration-1/p.fps);
          const mediaReady=record.playback.sync(Math.max(0,Math.min(sourceEnd,source)),{playing:s.playing&&within,speed:c.speed,volume:(record.vocalPlayback||vocalTools.needsRender(c,p.assets.find(a=>a.id===c.assetId))||s.muted||c.muted||p.tracks?.[c.track]?.muted||!within?0:c.volume/100*fade*transitionTools.transitionGain(c,renderTime,true))});
          if(!mediaReady)ready=false;
          if(record.vocalPlayback){const audioReady=record.vocalPlayback.sync(Math.max(0,Math.min(sourceEnd,source)),{playing:s.playing&&within,speed:c.speed,volume:(s.muted||c.muted||p.tracks?.[c.track]?.muted||!within?0:c.volume/100*fade*transitionTools.transitionGain(c,renderTime,true))});if(!audioReady)ready=false;}
          if(within&&!el.ended&&(!master||c.type==='audio'))master={clip:c,element:el};
          if(c.type==='video'&&el.readyState<2)canDraw=false;
        }else if(!el.complete||!el.naturalWidth){ready=false;canDraw=false;}
      }
      const waiting=s.playing&&!ready;
      if(waiting!==bufferingRef.current){bufferingRef.current=waiting;setBuffering(waiting);}
      // Hold the last composed frame while decoding a seek, rather than
      // clearing the player to black. Actual timeline gaps still draw black.
      const canvas=canvasRef.current;
      if(canvas&&canDraw){
        if(canvas.width!==p.width)canvas.width=p.width;if(canvas.height!==p.height)canvas.height=p.height;
        const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,p.width,p.height);
        for(const c of active){
          if(c.type==='audio'||p.tracks?.[c.track]?.hidden)continue;
          const el=cache.get(c.id)?.element;
          const fade=Math.max(0,Math.min(1,c.fadeIn?(renderTime-c.start)/c.fadeIn:1,c.fadeOut?(c.start+c.duration-renderTime)/c.fadeOut:1));
          ctx.save();ctx.translate(p.width/2+c.x,p.height/2+c.y);ctx.rotate(c.rotation*Math.PI/180);ctx.scale(c.scale/100*(c.flipX?-1:1),c.scale/100*(c.flipY?-1:1));ctx.globalAlpha=c.opacity/100*fade*transitionTools.transitionGain(c,renderTime);ctx.filter='none';ctx.globalCompositeOperation=blendTools.modes[c.blendMode]&&c.blendMode!=='normal'?c.blendMode:'source-over';
          if(c.type==='text'){ctx.translate(-p.width/2,-p.height/2);const frame=captionFrame(p,c,renderTime-c.start);const effected=effectText(frame,p.width,p.height,renderTime-c.start,drawText);if(effected)ctx.drawImage(effected,0,0);else drawText(ctx,frame,p.width,p.height);}
          else if(el){const ew=el.videoWidth||el.naturalWidth,eh=el.videoHeight||el.naturalHeight;if(ew){const crop=sourceCrop(c.crop,ew,eh),fit=Math.min(p.width/crop.width,p.height/crop.height);const effected=effectSource(el,c,crop,renderTime-c.start);if(effected)ctx.drawImage(effected,-crop.width*fit/2,-crop.height*fit/2,crop.width*fit,crop.height*fit);else ctx.drawImage(el,crop.x,crop.y,crop.width,crop.height,-crop.width*fit/2,-crop.height*fit/2,crop.width*fit,crop.height*fit);}}
          ctx.restore();
        }
      }
      if(s.playing&&ready&&!sought){
        // The decoder is the clock whenever video/audio is active. Slow I/O
        // cannot cause the timeline to outrun playback and seek indefinitely.
        if(master){const c=master.clip;clock=Math.max(clock,c.start+(master.element.currentTime-c.in)/c.speed);}
        else clock+=elapsed;
        if(clock>=end){clock=end;voices.pause();for(const r of cache.values()){r.playback?.pause();r.vocalPlayback?.pause();}s.onEnd();}
        s.onTime(clock);
      }
      raf=requestAnimationFrame(render);
    }
    raf=requestAnimationFrame(render);
    return()=>{cancelAnimationFrame(raf);voices.dispose();visuals.dispose();};
  },[]);
  return <><canvas ref={canvasRef} className="preview-canvas" style={{aspectRatio:`${project.width}/${project.height}`}} aria-label="Video preview"/><TransformOverlay guide={guide} project={project} time={time} selected={selected} canvasRef={canvasRef} onSelect={onSelect} onMove={onMove} onCancel={onCancel} onBegin={onBegin}/>{buffering&&<span className="playback-status" role="status">Buffering…</span>}</>;
}
