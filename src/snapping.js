import {constrainedTrim,expandSelection} from './editing.js';

const EPS=1e-8;
export const SNAP_PIXELS=8;

// Index the original edit once per gesture. A live insert or overwrite can
// shift or split clips under the pointer, but the target must stay put.
export function cutPoints(project,excluded=new Set(),playhead){
  const times=new Set([0]);
  for(const c of project.clips){
    if(excluded.has(c.id))continue;
    times.add(c.start);
    times.add(c.start+c.duration);
  }
  for(const marker of project.markers||[])times.add(marker.time);
  if(Number.isFinite(playhead))times.add(playhead);
  return [...times].sort((a,b)=>a-b);
}

function lowerBound(points,time){
  let lo=0,hi=points.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(points[mid]<time)lo=mid+1;
    else hi=mid;
  }
  return lo;
}

// Use the raw pointer distance before frame rounding. A target may itself be
// between frames (audio or the natural end of an imported source).
export function snapOffset(points,anchors,raw,zoom,min=0,max=Infinity){
  let best=null,distance=SNAP_PIXELS/zoom+EPS;
  const bounded=Math.max(min,Math.min(max,raw));
  for(const anchor of anchors){
    const i=lowerBound(points,anchor.time+bounded);
    for(let j=i-1;j<=i;j++){
      if(j<0||j>=points.length)continue;
      const target=points[j],delta=target-anchor.time;
      if(delta<min-EPS||delta>max+EPS)continue;
      const d=Math.abs(delta-raw);
      if(d>=distance)continue;
      best={delta,target,anchor};distance=d;
      if(d<EPS)return best;
    }
  }
  return best;
}

export function snapPosition(points,time,zoom,length=0,min=0,max=Infinity){
  const anchors=length?[{time:0},{time:length}]:[{time:0}];
  return snapOffset(points,anchors,time,zoom,min,max);
}

export function dragSnapper(project,dragged,moving,edge,playhead){
  const ids=edge?new Set(expandSelection(project,[dragged.id],{groups:false})):new Set(moving.map(c=>c.id));
  const points=cutPoints(project,ids,playhead);
  const anchors=[];
  let min=-Infinity,max=Infinity;
  // Prefer the grabbed clip in a tie. A group moves by a single offset,
  // whereas trimming affects only the grabbed clip and linked counterparts.
  const peers=edge?project.clips.filter(c=>ids.has(c.id)):moving;
  for(const c of [dragged,...peers.filter(c=>c.id!==dragged.id)]){
    if(edge!=='right')anchors.push({id:c.id,side:'left',time:c.start});
    if(edge!=='left')anchors.push({id:c.id,side:'right',time:c.start+c.duration});
    if(!edge){min=Math.max(min,-c.start);continue;}
    const length=c.type==='image'||c.type==='text'?Infinity:project.assets.find(a=>a.id===c.assetId)?.duration;
    const limit=d=>{
      const next=constrainedTrim(project,c,edge,d,length);
      return edge==='left'?next.start-c.start:next.duration-c.duration;
    };
    min=Math.max(min,limit(-Infinity));max=Math.min(max,limit(Infinity));
  }
  return (raw,zoom)=>snapOffset(points,anchors,raw,zoom,min,max);
}

export function alignedGuide(project,hit){
  if(!hit)return null;
  const c=project.clips.find(c=>c.id===hit.anchor.id);
  if(!c)return null;
  const at=c.start+(hit.anchor.side==='right'?c.duration:0);
  return Math.abs(at-hit.target)<EPS?hit.target:null;
}
