import {animatedPatch} from './keyframes.js';
import {editableSelection,updateClipProperties} from './editing.js';
export function commonValue(clips,key,fallback=0){if(!clips.length)return fallback;const first=clips[0][key]??fallback;return clips.every(c=>(c[key]??fallback)===first)?first:null;}
export function batchProperties(project,ids,key,value,kind='all',playhead=0){
 const clips=editableSelection(project,ids).filter(c=>kind==='visual'?c.type!=='audio':kind==='audio'?c.type==='audio'||(c.type==='video'&&project.assets.find(a=>a.id===c.assetId)?.hasAudio):kind==='text'?c.type==='text':true);
 if(!clips.length)return project;
 let next=project;const processedLinks=new Set();
 for(const c of clips){
  if(key==='speed'&&c.linkId&&project.linkedSelection!==false){if(processedLinks.has(c.linkId))continue;processedLinks.add(c.linkId);}
  const bounded=['fadeIn','fadeOut','audioFadeIn','audioFadeOut'].includes(key)?Math.min(c.duration,value):value;
  const current=next.clips.find(x=>x.id===c.id);const changed=animatedPatch(current,{[key]:bounded},playhead,next.fps);
  next=updateClipProperties(next,c.id,{[key]:bounded,...(changed.keyframes?{keyframes:changed.keyframes}:{})});
 }
 return next;
}
