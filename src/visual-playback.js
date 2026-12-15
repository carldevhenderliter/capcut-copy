import vocal from '../electron/vocal.cjs';
import {audioEngine} from './audio.js';
import {MediaPlayback} from './playback.js';
import {mediaUrl} from './proxy.js';

// Use transition-adjusted intervals so both sides of a dissolve stay live.
// Separate lookahead budgets prevent image overlays from displacing video.
export function visualWindow(clips,time){
  const active=[],video=[],image=[];
  for(const c of clips){
    if(c.disabled||!['video','image'].includes(c.type)||c.start+c.duration<=time)continue;
    if(c.start<=time)active.push(c);
    else if(c.start<=time+4)(c.type==='video'?video:image).push(c);
  }
  const next=list=>list.sort((a,b)=>a.start-b.start).slice(0,2);
  return [...active,...next(video),...next(image)];
}

function createRecord(asset,src,vocalUrl){
  const image=asset.type==='image';
  const element=image?new Image():document.createElement('video');
  const record={element,src,vocalUrl};
  // Only surface errors when the clip reaches the playhead.
  const fail=error=>{record.error=error;};
  if(image)element.onerror=()=>fail(new Error('Image could not be loaded.'));
  else{
    element.preload='auto';
    element.playsInline=true;
    record.playback=new MediaPlayback(element,fail);
    if(asset.hasAudio!==false)record.audio=audioEngine().attach(element);
  }
  element.crossOrigin='anonymous';
  element.src=src;
  if(vocalUrl){
    const audio=document.createElement('audio');
    audio.preload='auto';
    audio.crossOrigin='anonymous';
    record.vocalPlayback=new MediaPlayback(audio,fail);
    record.vocalAudio=audioEngine().attach(audio);
    audio.src=vocalUrl;
  }
  return record;
}

function release(r){
  if(!r.playback){r.element.onerror=null;r.element.removeAttribute('src');}
  r.playback?.dispose();
  r.audio?.dispose();
  r.vocalPlayback?.dispose();
  r.vocalAudio?.dispose();
}

export class VisualPlayback {
  records=new Map();
  update(project,clips,time,report){
    const wanted=visualWindow(clips,time);
    const ids=new Set(wanted.map(c=>c.id));
    for(const [id,r] of this.records){
      if(ids.has(id))continue;
      release(r);
      this.records.delete(id);
    }
    for(const c of wanted){
      const asset=project.assets.find(a=>a.id===c.assetId);
      const src=mediaUrl(asset,project);
      const vocalUrl=c.type==='video'?vocal.activeRender(c,asset)?.url:null;
      let record=this.records.get(c.id);
      if(record&&(record.src!==src||record.vocalUrl!==vocalUrl)){
        release(record);
        this.records.delete(c.id);
        record=null;
      }
      if(!src)continue;
      if(!record){
        record=createRecord(asset,src,vocalUrl);
        this.records.set(c.id,record);
      }
      if(c.start>time){
        // Pre-seek trimmed sources without playing or blocking the current frame.
        const options={playing:false,speed:c.speed,volume:0};
        record.playback?.sync(Math.max(0,c.in),options);
        record.vocalPlayback?.sync(Math.max(0,c.in),options);
      }else if(record.error){
        report?.('Cannot play '+asset.name+': '+record.error.message);
        record.error=null;
      }else if(vocal.needsRender(c,asset)){
        if(!record.warned)report?.('Cannot play '+asset.name+': Vocal filters need to be reapplied or bypassed.');
        record.warned=true;
      }else record.warned=false;
    }
  }
  dispose(){for(const r of this.records.values())release(r);this.records.clear();}
}
