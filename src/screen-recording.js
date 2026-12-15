import {makeClip} from './model.js';
import {mainTrack,tracksFor} from './editing.js';

// Put the recording above the picture without cutting, shifting, or covering
// clips on the same track. Keep the original main track after inserting a row.
export function addScreenTake(project,asset,start){
  if(asset.type!=='video'||!Number.isFinite(asset.duration)||asset.duration<=0||!Number.isFinite(start)||start<0)throw Error('Invalid recording.');
  if(project.clips.length>=2000)throw Error('The timeline is full. Keep the take in Media instead.');
  const tracks=[...tracksFor(project)];
  const intersects=c=>c.start<start+asset.duration&&start<c.start+c.duration;
  const above=Math.min(tracks.length,...project.clips.filter(c=>c.type!=='audio'&&intersects(c)).map(c=>c.track));
  const main=mainTrack(project);
  let track=tracks.findIndex((row,i)=>i<above&&row.kind==='video'&&!row.locked&&!row.hidden&&!row.muted&&
    !(project.magneticMain&&i===main)&&!project.clips.some(c=>c.track===i&&intersects(c)));
  let clips=project.clips;
  if(track<0){
    if(tracks.length>=64)throw Error('No open video track. Keep the take in Media or make space first.');
    if(!tracks.some(t=>t.main))tracks[main]={...tracks[main],main:true};
    tracks.unshift({name:'Screen recording',kind:'video'});
    clips=clips.map(c=>({...c,track:c.track+1}));
    track=0;
  }
  const clip=makeClip(asset,start,track);
  return {clip,project:{...project,tracks,clips:[...clips,clip],assets:[...project.assets,asset]}};
}

export function recorderOptions(audio,fps){
  const suffix=audio?',opus':'';
  const mimeType=['vp9','vp8'].map(c=>'video/webm;codecs='+c+suffix).concat('video/webm').find(t=>MediaRecorder.isTypeSupported(t));
  if(!mimeType)throw Error('WebM recording is unavailable.');
  return {mimeType,videoBitsPerSecond:fps===60?16000000:10000000,...(audio?{audioBitsPerSecond:192000}:{})};
}

// Convert and write blobs in event order. Restrict the backlog on a slow or full disk.
export function screenWriter(api,id,onError){
  let pending=Promise.resolve(),queued=0,error=null;
  function fail(e){if(!error){error=e;onError(e);}}
  return {
    push(blob){
      if(!blob.size||error)return;
      queued+=blob.size;
      if(queued>96*1024*1024){fail(Error('The disk could not keep up. Recording stopped.'));return;}
      pending=pending.then(async()=>{
        for(let offset=0;offset<blob.size;offset+=4*1024*1024){
          const bytes=new Uint8Array(await blob.slice(offset,offset+4*1024*1024).arrayBuffer());
          await api.writeScreen(id,bytes);
        }
      }).catch(fail).finally(()=>{queued-=blob.size;});
    },
    async finish(){await pending;return api.finishScreen(id);}
  };
}
