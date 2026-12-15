import {uid,splitClip,trimClip} from './model.js';
export const defaultTracks = [
  {name:'Overlay',kind:'video'}, {name:'Video',kind:'video',main:true},
  {name:'Audio 1',kind:'audio'}, {name:'Audio 2',kind:'audio'},
];
export const tracksFor = p => p.tracks || defaultTracks;
export const previewOnlyCaption=(p,c)=>p.includeCaptions===false&&c.type==='text'&&c.caption===true;
export const locked = (p,c) => !!tracksFor(p)[c.track]?.locked;
export function editableSelection(p,ids) {
  const selected=new Set();
  for(const id of ids){const component=expandSelection(p,[id]);if(component.some(id=>locked(p,p.clips.find(c=>c.id===id))))continue;component.forEach(id=>selected.add(id));}
  return p.clips.filter(c=>selected.has(c.id));
}
export function deleteClips(p,ids,ripple=false) {
  const removed=editableSelection(p,ids), remove=new Set(removed.map(c=>c.id));
  if(!removed.length)return p;
  // Only collapse time occupied exclusively by deleted clips. Overlapping
  // material on the same track remains intact; other tracks keep their timing.
  const gaps=new Map();
  if(ripple)for(const track of new Set(removed.map(c=>c.track))){
    const candidates=removed.filter(c=>c.track===track).map(c=>[c.start,c.start+c.duration]).sort((a,b)=>a[0]-b[0]);
    const merged=[];
    for(const range of candidates){const last=merged.at(-1);if(last&&range[0]<=last[1])last[1]=Math.max(last[1],range[1]);else merged.push([...range]);}
    let free=merged;
    for(const c of p.clips.filter(c=>c.track===track&&!remove.has(c.id))){
      const a=c.start,b=c.start+c.duration;
      free=free.flatMap(([l,r])=>b<=l||a>=r?[[l,r]]:[[l,Math.min(r,a)],[Math.max(l,b),r]].filter(([x,y])=>y>x));
    }
    gaps.set(track,free);
  }
  return syncLinkedMotions(p,{...p,clips:p.clips.filter(c=>!remove.has(c.id)).map(c=>({...c,start:c.start-(gaps.get(c.track)||[]).reduce((sum,[a,b])=>sum+(b<=c.start+1e-8?b-a:0),0)}))});
}
export function splitSelection(p,ids,time){
  const selected=new Set(editableSelection(p,ids).map(c=>c.id));let changed=false;const nextIds=[];
  const rightRelationships={linkId:new Map(),groupId:new Map()};
  const clips=p.clips.flatMap(c=>{
    if(!selected.has(c.id))return[c];
    const parts=splitClip(c,time,p.fps);changed ||= parts.length>1;nextIds.push(parts.at(-1).id);
    return parts.map(part=>{if(part.start<time-1e-8)return part;const next={...part};for(const key of ['linkId','groupId'])if(next[key]){if(!rightRelationships[key].has(next[key]))rightRelationships[key].set(next[key],uid());next[key]=rightRelationships[key].get(next[key]);}return next;});
  });
  return {project:changed?{...p,clips}:p,ids:nextIds};
}
export function trimSelection(p,ids,time,edge){
  const selected=new Set(editableSelection(p,ids).map(c=>c.id));let changed=false;
  const clips=p.clips.map(c=>{if(!selected.has(c.id)||time<=c.start||time>=c.start+c.duration)return c;changed=true;return trimClip(c,edge,edge==='left'?time-c.start:time-c.start-c.duration,Infinity,p.fps);});
  return changed?{...p,clips}:p;
}
export function clipboardClips(p,ids){
  const expanded=expandSelection(p,ids),clips=p.clips.filter(c=>expanded.includes(c.id));if(!clips.length)return null;
  const origin=Math.min(...clips.map(c=>c.start));
  return {tracks:tracksFor(p).map(t=>({...t,locked:false})),clips:clips.map(c=>({...c,start:c.start-origin})),assets:p.assets.filter(a=>clips.some(c=>c.assetId===a.id))};
}
export function pasteClips(p,clipboard,time){
  if(!clipboard)return {project:p,ids:[]};
  const relationships={groupId:new Map(),linkId:new Map()};
  const selected=editableSelection({...p,clips:clipboard.clips},clipboard.clips.map(c=>c.id));
  const ids=new Map(selected.map(c=>[c.id,uid()]));
  const clips=selected.map(c=>{
    const copy={...c,id:ids.get(c.id),start:Math.max(0,time)+c.start};
    if(c.transition){
      const from=ids.get(c.transition.from);
      if(from)copy.transition={...c.transition,from};
      else delete copy.transition;
    }
    for(const key of ['groupId','linkId'])if(copy[key]){if(!relationships[key].has(copy[key]))relationships[key].set(copy[key],uid());copy[key]=relationships[key].get(copy[key]);}
    return copy;
  });
  if(!clips.length)return {project:p,ids:[]};
  const tracks=tracksFor(p).map(t=>({...t}));
  for(let i=tracks.length;i<=Math.max(...clips.map(c=>c.track));i++)tracks.push({...clipboard.tracks?.[i]||{name:'Video',kind:'video'},locked:false,main:false});
  return {project:insertClips({...p,tracks,assets:[...p.assets,...clipboard.assets.filter(a=>!p.assets.some(old=>old.id===a.id))]},clips),ids:clips.map(c=>c.id)};
}
export function closeGaps(p,ids){
  const tracks=new Set(editableSelection(p,ids).map(c=>c.track));if(!tracks.size)return p;
  const replacements=new Map();let changed=false;
  for(const track of tracks){let end=0,shift=0;for(const c of p.clips.filter(c=>c.track===track&&!previewOnlyCaption(p,c)).sort((a,b)=>a.start-b.start)){
    shift+=Math.max(0,c.start-shift-end);const start=c.start-shift;changed ||= start!==c.start;replacements.set(c.id,{...c,start});end=Math.max(end,start+c.duration);
  }}
  return changed?syncLinkedMotions(p,{...p,clips:p.clips.map(c=>replacements.get(c.id)||c)}):p;
}
export function separateAudio(p,ids){
  const chosen=editableSelection(p,ids).filter(c=>c.type==='video'&&(!c.audioSeparated||!p.clips.some(a=>a.type==='audio'&&a.assetId===c.assetId&&Math.abs(a.start-c.start)<1/p.fps&&Math.abs(a.in-c.in)<1/p.fps))&&p.assets.find(a=>a.id===c.assetId)?.hasAudio);
  if(!chosen.length)return {project:p,ids:[]};
  const tracks=tracksFor(p).map(t=>({...t}));
  let track=tracks.findIndex((t,i)=>t.kind==='audio'&&!t.locked&&!p.clips.some(c=>c.track===i&&chosen.some(v=>c.start<v.start+v.duration&&c.start+c.duration>v.start)));
  if(track<0){if(tracks.length>=64)return {project:p,ids:[]};track=tracks.length;tracks.push({name:'Audio',kind:'audio'});}
  const links=new Map(chosen.map(c=>[c.id,c.linkId||uid()]));
  const added=chosen.map(c=>({...c,id:uid(),type:'audio',muted:false,audioSeparated:false,name:`${c.name} · Audio`,track,linkId:links.get(c.id)}));
  return {project:{...p,tracks,clips:[...p.clips.map(c=>chosen.includes(c)?{...c,muted:true,audioSeparated:true,linkId:links.get(c.id)}:c),...added]},ids:added.map(c=>c.id)};
}

export const mainTrack = p => Math.max(0,Math.min(tracksFor(p).length-1,tracksFor(p).findIndex(t=>t.main)===-1?1:tracksFor(p).findIndex(t=>t.main)));
function packMain(p,ordered) {
  let cursor=0,changed=false;const positions=new Map(),linkDeltas=new Map();
  for(const c of ordered){
    const mates=p.linkedSelection!==false&&c.linkId?p.clips.filter(x=>x.linkId===c.linkId&&x.track!==c.track):[];
    // Preserve any linked audio pre-roll instead of moving it before time zero.
    cursor=Math.max(cursor,c.start-Math.min(c.start,...mates.map(x=>x.start)));
    const delta=cursor-c.start;if(Math.abs(delta)>1e-8&&mates.some(x=>locked(p,x)))return null;
    positions.set(c.id,cursor);if(c.linkId&&p.linkedSelection!==false)linkDeltas.set(c.linkId,delta);
    changed ||= Math.abs(delta)>1e-8;cursor+=c.duration;
  }
  return changed?{...p,clips:p.clips.map(c=>positions.has(c.id)?{...c,start:positions.get(c.id)}:linkDeltas.has(c.linkId)?{...c,start:c.start+linkDeltas.get(c.linkId)}:c)}:p;
}
export function applyMagnetic(p) {
  const track=mainTrack(p);
  if(!p.magneticMain||tracksFor(p)[track]?.locked)return p;
  return packMain(p,p.clips.filter(c=>c.track===track).sort((a,b)=>a.start-b.start))||p;
}
export function placeMagnetic(p,clips) {
  const track=mainTrack(p),ids=new Set(clips.map(c=>c.id));
  const base=p.clips.filter(c=>!ids.has(c.id)),incoming=clips.filter(c=>c.track===track).sort((a,b)=>a.start-b.start);
  const ordered=base.filter(c=>c.track===track).sort((a,b)=>a.start-b.start);
  if(incoming.length){
    const at=incoming[0].start;
    let index=ordered.findIndex(c=>at<c.start+c.duration/2);if(index<0)index=ordered.length;
    ordered.splice(index,0,...incoming);
  }
  return packMain({...p,clips:[...base,...clips]},ordered)||p;
}
export function insertClips(p,clips) {
  if(!clips.length)return p;
  return insertOrMove(p,clips);
}
export function moveClips(p,ids,delta,trackDelta=0) {
  const selected=editableSelection(p,ids);if(!selected.length)return p;
  delta=Math.max(delta,-Math.min(...selected.map(c=>c.start)));
  trackDelta=Math.max(-Math.min(...selected.map(c=>c.track)),Math.min(tracksFor(p).length-1-Math.max(...selected.map(c=>c.track)),trackDelta));
  if(selected.some(c=>tracksFor(p)[c.track+trackDelta]?.locked))return p;
  const moving=selected.map(c=>({...c,start:c.start+delta,track:c.track+trackDelta}));
  return insertOrMove(p,moving,moving.map(c=>c.id));
}

function clipSlice(c,start,end,newId=false) {
  return {...c,id:newId?uid():c.id,start,duration:end-start,...((c.keyframes||c.effects?.length)?{keyframeOffset:(c.keyframeOffset||0)+start-c.start}:{}),in:c.in+(start-c.start)*c.speed,...(c.audioFadeIn!==undefined?{audioFadeIn:start>c.start+1e-8?0:c.audioFadeIn}:{}),...(c.audioFadeOut!==undefined?{audioFadeOut:end<c.start+c.duration-1e-8?0:c.audioFadeOut}:{}),fadeIn:start>c.start+1e-8?0:c.fadeIn,fadeOut:end<c.start+c.duration-1e-8?0:c.fadeOut};
}
// A placement is a single edit. Insert preserves source material; overwrite
// removes only the covered interval and keeps both surviving source tails.
export function resolvePlacement(p,incoming,replaceIds=[]) {
  const excluded=new Set(replaceIds);let base=p.clips.filter(c=>!excluded.has(c.id));
  const placements=new Map();
  for(const track of new Set(incoming.map(c=>c.track))){
    if(tracksFor(p)[track]?.locked)continue;
    const row=incoming.filter(c=>c.track===track).sort((a,b)=>a.start-b.start);let end=0;
    for(const input of row){
      const c={...input,start:Math.max(end,input.start)};end=c.start+c.duration;placements.set(c.id,c);
      const overlaps=b=>!previewOnlyCaption(p,b)&&b.start<end-1e-8&&b.start+b.duration>c.start+1e-8;
      if(!base.some(b=>b.track===track&&overlaps(b)))continue;
      const affected=new Set([track]);
      if(p.linkedSelection!==false){let grow=true;while(grow){grow=false;
        const ids=new Set(base.filter(b=>affected.has(b.track)&&(p.editMode==='overwrite'?overlaps(b):b.start+b.duration>c.start+1e-8)).map(b=>b.linkId).filter(Boolean));
        for(const b of base)if(ids.has(b.linkId)&&!affected.has(b.track)){affected.add(b.track);grow=true;}
      }}
      if([...affected].some(t=>tracksFor(p)[t]?.locked))return p;
      const rightLinks=new Map();
      const rightLink=b=>{if(b.linkId){if(!rightLinks.has(b.linkId))rightLinks.set(b.linkId,uid());b.linkId=rightLinks.get(b.linkId);}return b;};
      if(p.editMode==='overwrite'){
        base=base.flatMap(b=>{
          const bEnd=b.start+b.duration;if(!affected.has(b.track)||!overlaps(b))return[b];
          const pieces=[];
          if(b.start<c.start-1e-8)pieces.push(clipSlice(b,b.start,c.start));
          if(bEnd>end+1e-8)pieces.push(rightLink(clipSlice(b,end,bEnd,pieces.length>0)));
          return pieces;
        });
      }else{
        base=base.flatMap(b=>{
          if(previewOnlyCaption(p,b)||!affected.has(b.track)||b.start+b.duration<=c.start+1e-8)return[b];
          if(b.start>=c.start-1e-8)return[{...b,start:b.start+c.duration}];
          const right=rightLink(clipSlice(b,c.start,b.start+b.duration,true));right.start+=c.duration;
          return [clipSlice(b,b.start,c.start),right];
        });
      }
      base=base.map(b=>rightLinks.has(b.linkId)&&b.start>=end-1e-8?{...b,linkId:rightLinks.get(b.linkId)}:b);
    }
  }
  return {...p,clips:[...base,...incoming.filter(c=>placements.has(c.id)).map(c=>placements.get(c.id))]};
}
export function constrainedTrim(p,c,edge,delta,sourceDuration=Infinity) {
  const next=trimClip(c,edge,delta,sourceDuration,p.fps);
  if(p.magneticMain&&c.track===mainTrack(p))return next;
  const others=p.clips.filter(x=>x.id!==c.id&&x.track===c.track);
  if(edge==='right'){
    const boundary=Math.min(Infinity,...others.filter(x=>x.start>=c.start+c.duration-1e-8).map(x=>x.start));
    next.duration=Math.min(next.duration,boundary-next.start);
  }else{
    const boundary=Math.max(0,...others.filter(x=>x.start+x.duration<=c.start+1e-8).map(x=>x.start+x.duration));
    if(next.start<boundary){const d=boundary-next.start;next.start+=d;next.in+=d*next.speed;next.duration-=d;if(next.keyframes||next.effects?.length)next.keyframeOffset=(next.keyframeOffset||0)+d;}
  }
  return next;
}
export function updateClipProperties(p,id,values) {
  const c=p.clips.find(c=>c.id===id);if(!c||locked(p,c))return p;
  if(values.start!==undefined&&values.start!==c.start)return moveClips(p,[id],values.start-c.start);
  const timing=['duration','in','speed'].some(k=>values[k]!==undefined);
  const peers=timing?expandSelection(p,[id],{groups:false}):[id];
  if(peers.some(id=>locked(p,p.clips.find(c=>c.id===id))))return p;
  let durationDelta=values.duration===undefined?0:values.duration-c.duration;
  if(values.speed===undefined&&values.duration!==undefined){
    for(const peer of p.clips.filter(x=>peers.includes(x.id))){
      const a=p.assets.find(a=>a.id===peer.assetId),available=peer.type==='text'||peer.type==='image'?Infinity:(a?.duration??Infinity)-peer.in;
      durationDelta=Math.min(durationDelta,available/peer.speed-peer.duration);
      durationDelta=Math.max(durationDelta,1/p.fps-peer.duration);
      if(!p.magneticMain){const boundary=Math.min(Infinity,...p.clips.filter(x=>x.id!==peer.id&&x.track===peer.track&&x.start>=peer.start+peer.duration-1e-8).map(x=>x.start));durationDelta=Math.min(durationDelta,boundary-peer.start-peer.duration);}
    }
  }
  const result={...p,clips:p.clips.map(peer=>{
    if(!peers.includes(peer.id))return peer;
    const next=peer.id===id?{...peer,...values}:{...peer};
    if(values.speed!==undefined){next.speed=values.speed;next.duration=peer.duration*peer.speed/values.speed;}
    else if(values.duration!==undefined)next.duration=peer.duration+durationDelta;
    if(values.in!==undefined)next.in=peer.in+values.in-c.in;
    return next;
  })};
  return values.speed!==undefined?settleResize(p,result,peers):result;
}
function insertOrMove(p,clips,replaceIds=[]) {
  if(p.magneticMain&&!tracksFor(p)[mainTrack(p)]?.locked){
    const main=clips.filter(c=>c.track===mainTrack(p)),other=clips.filter(c=>c.track!==mainTrack(p));
    const base={...p,clips:p.clips.filter(c=>!replaceIds.includes(c.id))};
    const resolved=resolvePlacement(base,other);
    if(other.length&&resolved===base)return p;
    if(main.length){const placed=placeMagnetic(resolved,main);return placed===resolved?p:placed;}
    return packMain(resolved,resolved.clips.filter(c=>c.track===mainTrack(p)).sort((a,b)=>a.start-b.start))||p;
  }
  return resolvePlacement(p,clips,replaceIds);
}

export function expandSelection(p,ids,{groups=true,links=p.linkedSelection!==false}={}) {
  const selected=new Set(ids);let changed=true;
  while(changed){changed=false;
    const chosen=p.clips.filter(c=>selected.has(c.id)),groupIds=new Set(groups?chosen.map(c=>c.groupId).filter(Boolean):[]),linkIds=new Set(links?chosen.map(c=>c.linkId).filter(Boolean):[]);
    for(const c of p.clips)if(!selected.has(c.id)&&!previewOnlyCaption(p,c)&&(groupIds.has(c.groupId)||linkIds.has(c.linkId))){selected.add(c.id);changed=true;}
  }
  return p.clips.filter(c=>selected.has(c.id)).map(c=>c.id);
}
export function setRelationship(p,ids,kind,remove=false) {
  const key=kind==='group'?'groupId':'linkId';
  let selected=new Set(expandSelection(p,ids,{groups:kind==='group',links:kind==='link'}));
  const clips=p.clips.filter(c=>selected.has(c.id));
  if(clips.some(c=>locked(p,c))||(!remove&&clips.length<2))return p;
  if(kind==='link'&&!remove&&new Set(clips.map(c=>c.track)).size!==clips.length)return p;
  if(remove&&!clips.some(c=>c[key]))return p;
  const id=uid();return {...p,clips:p.clips.map(c=>{if(!selected.has(c.id))return c;const next={...c};if(remove)delete next[key];else next[key]=id;return next;})};
}
export function trimLinkedClips(p,id,edge,delta,assets=p.assets) {
  const c=p.clips.find(c=>c.id===id);if(!c)return p;
  const ids=expandSelection(p,[id],{groups:false}),clips=p.clips.filter(c=>ids.includes(c.id));
  if(clips.some(c=>locked(p,c)))return p;
  const sourceDuration=c=>c.type==='text'||c.type==='image'?Infinity:assets.find(a=>a.id===c.assetId)?.duration;
  const limits=clips.map(c=>{const next=constrainedTrim(p,c,edge,delta,sourceDuration(c));return edge==='left'?next.start-c.start:next.duration-c.duration;});
  const d=delta>=0?Math.min(delta,...limits):Math.max(delta,...limits);
  const next=new Map(clips.map(c=>[c.id,constrainedTrim(p,c,edge,d,sourceDuration(c))]));
  return {...p,clips:p.clips.map(c=>next.get(c.id)||c)};
}

// Ripple operations may affect only one side of a link initially. Move its
// companions by the same amount, or reject the edit if a lock/collision stops it.
function syncLinkedMotions(before,after) {
  if(before.linkedSelection===false)return after;
  const groups=new Map();for(const c of before.clips)if(c.linkId){if(!groups.has(c.linkId))groups.set(c.linkId,[]);groups.get(c.linkId).push(c);}
  const replacements=new Map();
  for(const members of groups.values()){
    const surviving=members.filter(c=>after.clips.some(x=>x.id===c.id));
    const changed=surviving.filter(c=>Math.abs(after.clips.find(x=>x.id===c.id).start-c.start)>1e-8);
    if(!changed.length)continue;
    const anchor=changed.find(c=>c.type==='video')||changed[0],delta=after.clips.find(c=>c.id===anchor.id).start-anchor.start;
    for(const c of surviving){const current=after.clips.find(x=>x.id===c.id),start=c.start+delta;if(start<0||locked(before,c))return before;if(Math.abs(start-current.start)>1e-8)replacements.set(c.id,{...current,start});}
  }
  if(!replacements.size)return after;
  const clips=after.clips.map(c=>replacements.get(c.id)||c);
  for(const c of replacements.values())if(clips.some(x=>x.id!==c.id&&x.track===c.track&&x.start<c.start+c.duration-1e-8&&x.start+x.duration>c.start+1e-8))return before;
  return {...after,clips};
}
export function settleResize(before,after,ids) {
  const affected=new Set(after.clips.filter(c=>ids.includes(c.id)).map(c=>c.track)),moved=new Map();
  for(const track of affected){let cursor=0;for(const c of after.clips.filter(c=>c.track===track).sort((a,b)=>a.start-b.start)){
    const start=Math.max(cursor,c.start);if(start!==c.start)moved.set(c.id,{...c,start});cursor=start+c.duration;
  }}
  return syncLinkedMotions(before,{...after,clips:after.clips.map(c=>moved.get(c.id)||c)});
}

export const trackHeight = track => track?.collapsed?0:Math.max(48,Math.min(180,track?.height||64));
export function clipBounds(p,c,zoom) {
  const tracks=tracksFor(p),height=trackHeight(tracks[c.track]);
  const top=35+tracks.slice(0,c.track).reduce((sum,t)=>sum+trackHeight(t),0);
  const inset=c.type==='text'?(height-36)/2:6;
  return {left:80+c.start*zoom,right:80+c.start*zoom+Math.max(8,c.duration*zoom),top:top+inset,bottom:top+(c.type==='text'?inset+36:height-5)};
}
export function marqueeSelection(p,box,zoom) {
  return p.clips.filter(c=>{
    if(locked(p,c))return false;const r=clipBounds(p,c,zoom);
    return r.left<box.left+box.width&&r.right>box.left&&r.top<box.top+box.height&&r.bottom>box.top;
  }).map(c=>c.id);
}

export function renameTrack(p,index,name) {
  name=name.trim().slice(0,60);if(!name||!tracksFor(p)[index])return p;
  return {...p,tracks:tracksFor(p).map((t,i)=>i===index?{...t,name}:t)};
}
export function reorderTrack(p,from,to) {
  const tracks=tracksFor(p).map((t,i)=>({...t,main:i===mainTrack(p)}));
  if(!tracks[from]||!tracks[to]||from===to)return p;
  const order=tracks.map((_,i)=>i),[index]=order.splice(from,1);order.splice(to,0,index);
  return {...p,tracks:order.map(i=>tracks[i]),clips:p.clips.map(c=>({...c,track:order.indexOf(c.track)}))};
}
export function deleteTrack(p,index) {
  const tracks=tracksFor(p);if(tracks.length<=1||!tracks[index]||tracks[index].locked)return p;
  const nextTracks=tracks.filter((_,i)=>i!==index).map(t=>({...t}));
  if(index===mainTrack(p)){const main=Math.max(0,nextTracks.findIndex(t=>t.kind==='video'));nextTracks.forEach((t,i)=>{t.main=i===main;});}
  else {const main=mainTrack(p)-(index<mainTrack(p)?1:0);nextTracks.forEach((t,i)=>{t.main=i===main;});}
  const clips=p.clips.filter(c=>c.track!==index).map(c=>({...c,track:c.track>index?c.track-1:c.track}));
  for(const key of ['linkId','groupId']){const counts=new Map();for(const c of clips)if(c[key])counts.set(c[key],(counts.get(c[key])||0)+1);for(const c of clips)if(c[key]&&counts.get(c[key])<2)delete c[key];}
  return {...p,tracks:nextTracks,clips};
}
export function trackAtPosition(p,y) {
  let top=35,last=-1;
  for(const [index,track] of tracksFor(p).entries()){
    if(track.collapsed)continue;
    last=index;
    top+=trackHeight(track);
    if(y<top)return index;
  }
  return last;
}

export function ensureMediaTrack(p,kind,overlay=false) {
  const tracks=tracksFor(p);
  const main=mainTrack(p);
  const suitable=t=>t.kind===kind&&!t.captions;
  let index=overlay?tracks.findIndex((t,i)=>suitable(t)&&i!==main):kind==='video'&&suitable(tracks[main])?main:tracks.findIndex(suitable);
  if(index>=0)return {project:p,index};
  if(tracks.length>=64)return {project:p,index:-1};
  if(overlay){
    const next=[{name:'Overlay',kind:'video'},...tracks.map((t,i)=>({...t,main:i===mainTrack(p)}))];
    return {project:{...p,tracks:next,clips:p.clips.map(c=>({...c,track:c.track+1}))},index:0};
  }
  const next=tracks.map((t,i)=>({...t,main:kind==='video'?false:i===mainTrack(p)}));
  next.push({name:kind==='audio'?'Audio':'Video',kind,main:kind==='video'});
  return {project:{...p,tracks:next},index:tracks.length};
}
