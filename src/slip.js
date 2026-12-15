import {expandSelection,locked} from './editing.js';

export const canSlip=c=>c?.type==='video'||c?.type==='audio';

// Positive motion slides the filmstrip right, so an earlier source frame
// lands under the stationary playhead. Linked media shares timeline time.
export function prepareSlip(p,clip){
  if(!canSlip(clip))return {error:'Select a video or audio clip to slip.'};
  const ids=new Set(expandSelection(p,[clip.id],{groups:false}));
  const limits=new Map();
  let left=-Infinity,right=Infinity;
  for(const c of p.clips){
    if(!ids.has(c.id)||!canSlip(c))continue;
    if(locked(p,c))return {error:'Unlock the clip and any linked tracks to slip.'};
    const asset=p.assets.find(a=>a.id===c.assetId);
    if(!asset||asset.missing||!(asset.duration>0))return {error:'Relink the source media to slip this clip.'};
    const lastIn=asset.duration-c.duration*c.speed;
    if(lastIn<c.in-1e-6)return {error:'Trim the clip to fit its source before slipping.'};
    limits.set(c.id,Math.max(0,lastIn));
    left=Math.max(left,(c.in-lastIn)/c.speed);
    right=Math.min(right,c.in/c.speed);
  }
  if(right-left<1e-7)return {error:limits.size>1?'No spare footage across linked clips. Trim first or turn off linked selection.':'No spare footage. Trim the clip first to make room to slip.'};
  // Include the final partial frame on either end. at() clamps that step
  // to the exact source boundary, even for variable-duration recordings.
  const position=Math.max(0,Math.ceil(-left*p.fps-1e-7));
  const maximum=position+Math.max(0,Math.ceil(right*p.fps-1e-7));
  return {position,maximum,at(frames){
    const seconds=Math.max(left,Math.min(right,frames/p.fps));
    const next=Math.abs(seconds)<1e-7||!frames?p:{...p,clips:p.clips.map(c=>limits.has(c.id)?
      {...c,in:Math.max(0,Math.min(limits.get(c.id),c.in-seconds*c.speed))}:c)};
    const current=next.clips.find(c=>c.id===clip.id);
    const boundary=seconds>=right-1e-7?'Source start':seconds<=left+1e-7?'Source end':'';
    return {project:next,clip:current,frames:Math.round(seconds*p.fps),boundary};
  }};
}
