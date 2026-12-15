import {makeClip,uid,splitClip} from './model.js';import {tracksFor,locked,mainTrack} from './editing.js';
export function subtitleTime(text){const m=/^(?:(\d+):)?(\d{2}):(\d{2})[,.](\d{3})$/.exec(text.trim());if(!m||+m[2]>59||+m[3]>59)throw new Error(`Invalid subtitle time: ${text}`);return (+m[1]||0)*3600+ +m[2]*60+ +m[3]+ +m[4]/1000;}
function readCues(text,generated=false){
 const cues=[];
 for(const block of text.replace(/^\uFEFF/,'').replace(/\r/g,'').trim().split(/\n\s*\n/)){
   if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(block))continue;
   const lines=block.split('\n'),index=lines.findIndex(l=>l.includes('-->'));
   if(index<0)continue;
   const match=/^\s*(\S+)\s+-->\s+(\S+)/.exec(lines[index]);
   if(!match)throw new Error('Invalid subtitle timing.');
   const start=subtitleTime(match[1]),end=subtitleTime(match[2]);
   const value=lines.slice(index+1).join('\n').replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>').trim();
   if(!Number.isFinite(start)||!Number.isFinite(end)||(!generated&&end<=start))throw new Error('A subtitle ends before it begins.');
   if(value)cues.push({start,end,text:value});
 }
 if(!cues.length&&!generated)throw new Error('No timed captions found in this file.');
 if(cues.length>2000)throw new Error('Import at most 2,000 captions at a time.');
 return cues;
}
export function parseSubtitles(text){
 return readCues(text).sort((a,b)=>a.start-b.start);
}

// The speech engine may assign a word no time at a segment boundary.
// Preserve its position in the transcript without creating overlapping clips.
export function parseTranscript(text,length,fps){
 const cues=[],frame=1/fps;
 let pending=[];
 for(const cue of readCues(text,true)){
   if(cue.start>length+.000001)continue;
   const end=Math.min(length,cue.end);
   if(end-cue.start<frame-1e-8){
     pending.push(cue);
     continue;
   }
   if(pending.length){
     const prior=cues.at(-1);
     const words=pending.map(c=>c.text).join(' ');
     if(prior&&pending[0].start-prior.end<cue.start-pending.at(-1).start)prior.text+=' '+words;
     else cue.text=words+' '+cue.text;
     pending=[];
   }
   cues.push({...cue,end});
 }
 if(pending.length){
   const words=pending.map(c=>c.text).join(' ');
   if(cues.length)cues.at(-1).text+=' '+words;
   else if(length>=frame){
     const start=Math.min(pending[0].start,length-frame);
     cues.push({start,end:Math.min(length,start+1),text:words});
   }
 }
 return cues;
}
const stamp=(seconds,vtt)=>{const ms=Math.max(0,Math.round(seconds*1000)),s=Math.floor(ms/1000);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':')+(vtt?'.':',')+String(ms%1000).padStart(3,'0');};
export function exportSubtitles(captions,format='srt'){const vtt=format==='vtt';return(vtt?'WEBVTT\n\n':'')+captions.slice().sort((a,b)=>a.start-b.start).map((c,i)=>`${vtt?'':i+1+'\n'}${stamp(c.start,vtt)} --> ${stamp(c.start+c.duration,vtt)}\n${c.text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}`).join('\n\n')+'\n';}
export function addCaptions(project,cues,offset=0){if(project.clips.length+cues.length>2000)throw new Error('This project has reached the 2,000 clip limit.');let tracks=tracksFor(project),track=tracks.findIndex(t=>t.captions&&!t.locked),p=project;if(track<0){if(tracks.length>=64)throw new Error('No room for another caption track.');tracks=[{name:'Captions',kind:'video',captions:true},...tracks.map((t,i)=>({...t,main:i===mainTrack(project)}))];p={...project,tracks,clips:project.clips.map(c=>({...c,track:c.track+1}))};track=0;}
 const clips=cues.map(cue=>({...makeClip({type:'text',name:'Caption'},Math.max(0,offset+cue.start),track),id:uid(),duration:Math.max(1/p.fps,cue.end-cue.start),caption:true,...(cue.wordStarts?{wordStarts:cue.wordStarts}:{}),text:cue.text,fontSize:Math.round(p.height*.052),bold:true,color:'#ffffff',textOutline:true,outlineColor:'#000000',outlineWidth:Math.max(1,p.height*.002),textBackground:true,backgroundOpacity:60,textPadding:Math.max(4,p.height*.009),y:Math.round(p.height*.35)}));return {...p,includeCaptions:burnCaptions(project),clips:[...p.clips,...clips]};}
export function editCaption(project,id,values){const c=project.clips.find(c=>c.id===id&&c.caption);if(!c||locked(project,c))return project;const next={...c,...values};
 if(c.wordStarts){
   if(next.text.match(/\S+/gu)?.length!==c.wordStarts.length)delete next.wordStarts;
   else if(next.duration!==c.duration)next.wordStarts=c.wordStarts.map(t=>t*next.duration/c.duration);
 }
 if(!Number.isFinite(next.start)||next.start<0||!Number.isFinite(next.duration)||next.duration<1/project.fps)return project;return {...project,clips:project.clips.map(c=>c.id===id?next:c)};}
export function splitCaption(project,id,index,time){const c=project.clips.find(c=>c.id===id&&c.caption);if(!c||locked(project,c)||index<=0||index>=c.text.length)return project;const left=c.text.slice(0,index).trim(),right=c.text.slice(index).trim();if(!left||!right)return project;const at=time>c.start&&time<c.start+c.duration?time:c.start+c.duration*index/c.text.length,parts=splitClip(c,Math.round(at*project.fps)/project.fps,project.fps);if(parts.length!==2)return project;parts[0].text=left;parts[1].text=right;
 if(c.wordStarts){
   const i=left.match(/\S+/gu).length,at=c.wordStarts[i];
   if(at&&i+right.match(/\S+/gu).length===c.wordStarts.length){
     parts[0].wordStarts=c.wordStarts.slice(0,i).map(t=>t*parts[0].duration/at);
     parts[1].wordStarts=c.wordStarts.slice(i).map(t=>(t-at)*parts[1].duration/(c.duration-at));
   }else for(const part of parts)delete part.wordStarts;
 }
 return {...project,clips:project.clips.flatMap(x=>x.id===id?parts:[x])};}
export function mergeCaption(project,id){const ordered=project.clips.filter(c=>c.caption).sort((a,b)=>a.start-b.start),index=ordered.findIndex(c=>c.id===id),a=ordered[index],b=ordered[index+1];if(!a||!b||a.track!==b.track||locked(project,a)||locked(project,b))return project;return {...project,clips:project.clips.filter(c=>c.id!==b.id).map(c=>c.id===id?{...c,text:a.text+' '+b.text,wordStarts:a.wordStarts&&b.wordStarts?[...a.wordStarts,...b.wordStarts.map(t=>b.start-a.start+t)]:undefined,duration:Math.max(a.start+a.duration,b.start+b.duration)-a.start}:c)};}

// Keep the original output of projects made before the export switch.
// The first captions added to a new timeline start in preview-only mode.
export const isCaption=c=>c.type==='text'&&c.caption===true;
export const burnCaptions=p=>p.includeCaptions??p.clips.some(isCaption);
export function captionPreview(project,show){
 if(show||!project.clips.some(isCaption))return project;
 // Keep the timeline clock and selection intact, including trailing cues.
 return {...project,clips:project.clips.map(c=>isCaption(c)?{...c,disabled:true}:c)};
}
export function captionVideo(project){
 if(burnCaptions(project)||!project.clips.some(isCaption))return project;
 // Exclude trailing cues from the duration and skip their text images too.
 return {...project,clips:project.clips.filter(c=>!isCaption(c))};
}

// Keep the original track indices for edits, even when a caption row has
// no height. A title or footage on a shared track must stay accessible.
export function timelineView(project,theater=false){
 const visible=captionVideo(project);
 const occupied=new Set(visible.clips.map(c=>c.track));
 const tracks=tracksFor(project).map((track,index)=>({
   ...track,
   height:theater?48:track.height,
   collapsed:project.includeCaptions===false&&!!track.captions&&!occupied.has(index)
 }));
 const rows=tracks.flatMap((track,index)=>track.collapsed?[]:[index]);
 return {...visible,tracks,rows};
}
