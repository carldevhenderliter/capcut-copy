import {uid,duration} from './model.js';
import {tracksFor,mainTrack,clipboardClips,pasteClips} from './editing.js';

// Keep the active sequence in the original fields for playback and rendering.
// Only inactive tabs carry a snapshot. Assets and project settings stay shared.
const main={id:'main',name:'Timeline 01'};
export const timelineList=p=>p.timelines??[main];
export const activeId=p=>p.activeTimelineId??main.id;
export const activeTab=p=>timelineList(p).find(t=>t.id===activeId(p));
function content({clips,tracks,markers,editMode,magneticMain,linkedSelection,includeCaptions,highlightWords,highlightColor}){
  return {clips,tracks,markers,editMode,magneticMain,linkedSelection,includeCaptions,highlightWords,highlightColor};
}
export function switchTimeline(p,id){
  if(id===activeId(p))return p;
  const target=timelineList(p).find(t=>t.id===id);
  if(!target)throw new Error('Timeline not found.');
  const timelines=timelineList(p).map(t=>t===target?{id,name:t.name}:t.id===activeId(p)?{...t,...content(p)}:t);
  return {...p,...content(target),activeTimelineId:id,timelines};
}
export function addTimeline(p,duplicate=false){
  const tabs=timelineList(p),id=uid();
  const used=new Set(tabs.map(t=>t.name.toLowerCase()));
  const base=activeTab(p).name.slice(0,48);
  let name;
  for(let i=1;!name||used.has(name.toLowerCase());i++){
    name=duplicate?base+' copy'+(i===1?'':' '+i):'Timeline '+String(i).padStart(2,'0');
  }
  const data=duplicate?structuredClone(content(p)):{clips:[],markers:[]};
  return switchTimeline({...p,timelines:[...tabs,{id,name,...data}]},id);
}
export function renameTimeline(p,name){
  name=name.trim();
  if(!name||name.length>64)throw new Error('Enter a name between 1 and 64 characters.');
  if(name===activeTab(p).name)return p;
  if(timelineList(p).some(t=>t.id!==activeId(p)&&t.name.toLowerCase()===name.toLowerCase()))throw new Error('That timeline name is already in use.');
  return {...p,activeTimelineId:activeId(p),timelines:timelineList(p).map(t=>t.id===activeId(p)?{...t,name}:t)};
}
export function removeTimeline(p){
  const tabs=timelineList(p),i=tabs.indexOf(activeTab(p));
  if(tabs.length===1)throw new Error('Keep at least one timeline.');
  const next=switchTimeline(p,tabs[i-1]?.id??tabs[i+1].id);
  return {...next,timelines:next.timelines.filter(t=>t.id!==activeId(p))};
}
export function copySelection(p,ids){
  const data=clipboardClips(p,ids);
  return data&&{...data,from:activeId(p)};
}
export function pasteSelection(p,data,time,append=false){
  if(!data||data.from===activeId(p)||data.from==null)return pasteClips(p,data,time);
  if(p.clips.length+data.clips.length>2000)throw new Error('This would exceed the 2,000 clip limit.');
  // Remap different layouts without dropping clips on locked or wrong-kind tracks.
  const tracks=[...tracksFor(p)],map=new Map(),taken=new Set();
  const mainIndex=mainTrack(p);
  const tail=Math.max(0,...p.clips.filter(c=>c.track===mainIndex).map(c=>c.start+c.duration));
  const sourceTracks=[...new Set(data.clips.map(c=>c.track))].sort((a,b)=>a-b);
  for(const index of sourceTracks){
    const src=data.tracks[index];
    const row=data.clips.filter(c=>c.track===index).sort((a,b)=>a.start-b.start);
    const continuous=row.every((c,i)=>Math.abs(c.start+time-(i?time+row[i-1].start+row[i-1].duration:tail))<1e-6);
    const usable=(t,i)=>!taken.has(i)&&!t.locked&&!t.hidden&&!t.muted&&t.kind===src.kind&&!!t.captions===!!src.captions&&
      (!append||!p.magneticMain||i!==mainIndex||continuous);
    let dest=tracks.findIndex((t,i)=>usable(t,i)&&t.name===src.name);
    if(dest<0&&tracks[index]&&usable(tracks[index],index))dest=index;
    if(dest<0)dest=tracks.findIndex(usable);
    if(dest<0){
      if(tracks.length>=64)throw new Error('There is no available track. Unlock a matching track first.');
      dest=tracks.push({...src,main:false,locked:false,muted:false,hidden:false})-1;
    }
    map.set(index,dest);taken.add(dest);
  }
  const clips=data.clips.map(c=>({...c,track:map.get(c.track)}));
  const result=pasteClips({...p,tracks,magneticMain:append?false:p.magneticMain},{...data,clips},time);
  const inserted=result.project.clips.filter(c=>result.ids.includes(c.id));
  if(inserted.length!==clips.length||result.project.clips.length>2000)throw new Error('Could not place the entire selection. Check the destination tracks.');
  return {...result,project:{...result.project,magneticMain:p.magneticMain}};
}
export function appendSelection(p,ids,to){
  const data=copySelection(p,ids);
  if(!data)throw new Error('Select clips to copy.');
  const dest=to?switchTimeline(p,to):addTimeline(p);
  const time=duration(dest);
  return {...pasteSelection(dest,data,time,true),time};
}
