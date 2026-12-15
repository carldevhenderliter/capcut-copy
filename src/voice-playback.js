import vocal from '../electron/vocal.cjs';
import {audioEngine} from './audio.js';
import {MediaPlayback} from './playback.js';
import {mediaUrl} from './proxy.js';

// A split changes the edit points, not the source recording. Keep only the
// audible region and the next two edits open, even for hundreds of cuts.
export class VoicePlayback {
  records=new Map();
  update(project, clips, time, report) {
    const active=[],upcoming=[];
    for(const c of clips){
      if(c.type!=='audio'||c.start+c.duration<=time)continue;
      if(c.start<=time)active.push(c);
      else if(c.start<=time+3)upcoming.push(c);
    }
    const next=upcoming.sort((a,b)=>a.start-b.start).slice(0,2);
    const wanted=[...active,...next].map(c=>{
      const asset=project.assets.find(a=>a.id===c.assetId);
      const url=vocal.activeRender(c,asset)?.url||mediaUrl(asset,project);
      return {c,asset,url};
    });
    const byId=new Map(wanted.map(item=>[item.c.id,item]));
    const spare=[];
    for(const [id,record] of this.records){
      if(byId.get(id)?.url===record.url)continue;
      this.records.delete(id);
      record.playback.pause();
      spare.push(record);
    }
    for(const {c,asset,url} of wanted){
      if(!asset||!url)continue;
      let record=this.records.get(c.id);
      if(!record){
        const index=spare.findIndex(r=>r.url===url&&!r.playback.failed);
        if(index>=0)record=spare.splice(index,1)[0];
        else{
          const element=document.createElement('audio');
          record={element,url};
          const owner=record;
          record.playback=new MediaPlayback(element,error=>{
            owner.error=error;
          });
          element.preload='auto';
          element.crossOrigin='anonymous';
          element.src=url;
          record.audio=audioEngine().attach(element);
        }
        this.records.set(c.id,record);
      }
      if(c.start>time){
        // Prepare the next source position silently. A pending seek or error
        // in a future clip must never hold up the one currently playing.
        record.playback.sync(Math.max(0,c.in),{playing:false,speed:c.speed,volume:0});
      }else if(record.error){
        report?.('Cannot play '+asset.name+': '+record.error.message);
        record.error=null;
      }else if(!record.reported&&vocal.needsRender(c,asset)){
        record.reported=true;
        report?.('Cannot play '+asset.name+': Reapply or bypass vocal filters.');
      }else if(!vocal.needsRender(c,asset)){
        record.reported=false;
      }
    }
    for(const r of spare)this.release(r);
  }
  release(record){record.playback.dispose();record.audio.dispose();}
  pause(){for(const r of this.records.values())r.playback.pause();}
  dispose(){for(const r of this.records.values())this.release(r);this.records.clear();}
}
