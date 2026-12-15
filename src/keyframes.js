export const animatedProperties={x:{label:'Position X',min:-9999,max:9999,initial:0},y:{label:'Position Y',min:-9999,max:9999,initial:0},scale:{label:'Scale',min:1,max:300,initial:100},rotation:{label:'Rotation',min:-360,max:360,initial:0},opacity:{label:'Opacity',min:0,max:100,initial:100},volume:{label:'Volume',min:0,max:100,initial:100}};
Object.assign(animatedProperties,{maskX:{label:'Mask X',min:-100,max:200,initial:50},maskY:{label:'Mask Y',min:-100,max:200,initial:50},maskWidth:{label:'Mask width',min:1,max:200,initial:60},maskHeight:{label:'Mask height',min:1,max:200,initial:60},maskRotation:{label:'Mask rotation',min:-360,max:360,initial:0},maskFeather:{label:'Mask feather',min:0,max:100,initial:0}});
export const easings=['linear','ease-in','ease-out','ease-in-out','hold'];
export function ease(t,mode){return mode==='hold'?0:mode==='ease-in'?t*t:mode==='ease-out'?1-(1-t)*(1-t):mode==='ease-in-out'?t*t*(3-2*t):t;}
export function keyframeValue(clip,key,local){const points=clip.keyframes?.[key];if(!points?.length)return clip[key]??animatedProperties[key]?.initial;const t=local+(clip.keyframeOffset||0);if(t<=points[0].time)return points[0].value;for(let i=1;i<points.length;i++){const b=points[i],a=points[i-1];if(t<b.time)return a.value+(b.value-a.value)*ease((t-a.time)/(b.time-a.time),a.easing);}return points.at(-1).value;}
export function evaluatedClip(clip,absoluteTime){if(!clip.keyframes)return clip;return {...clip,...Object.fromEntries(Object.keys(animatedProperties).filter(k=>clip.keyframes[k]?.length).map(k=>[k,keyframeValue(clip,k,absoluteTime-clip.start)]))};}
export function setKeyframe(clip,key,local,value,fps=30,easing){
 const property=animatedProperties[key];if(!property||!Number.isFinite(value))return clip;
 const time=Math.round((Math.max(0,Math.min(clip.duration,local))+(clip.keyframeOffset||0))*fps)/fps,points=[...(clip.keyframes?.[key]||[])];
 const index=points.findIndex(p=>Math.abs(p.time-time)<.5/fps),prior=points.filter(p=>p.time<=time).at(-1);
 const point={time,value:Math.max(property.min,Math.min(property.max,value)),easing:easing||points[index]?.easing||prior?.easing||'linear'};
 if(index>=0)points[index]=point;else points.push(point);points.sort((a,b)=>a.time-b.time);
 return {...clip,keyframes:{...clip.keyframes,[key]:points}};
}
export function animatedPatch(clip,values,absoluteTime,fps){let next=clip,plain={};for(const [key,value]of Object.entries(values)){if(animatedProperties[key]&&clip.keyframes?.[key]?.length)next=setKeyframe(next,key,absoluteTime-clip.start,value,fps);else plain[key]=value;}return {...next,...plain};}
export function removeKeyframe(clip,key,time){const points=(clip.keyframes?.[key]||[]).filter(p=>Math.abs(p.time-time)>1e-8);return {...clip,...(!points.length?{[key]:keyframeValue(clip,key,time-(clip.keyframeOffset||0))}:{}),keyframes:{...clip.keyframes,[key]:points}};}
export function validateAnimation(clip){
 if(clip.keyframeOffset!==undefined&&!Number.isFinite(clip.keyframeOffset))throw new Error('Invalid animation offset.');
 if(clip.keyframes===undefined)return;
 if(!clip.keyframes||typeof clip.keyframes!=='object'||Array.isArray(clip.keyframes))throw new Error('Invalid keyframes.');
 for(const [key,points] of Object.entries(clip.keyframes)){
  const p=animatedProperties[key];if(!p||!Array.isArray(points)||points.length>500)throw new Error('Invalid animation property.');
  let previous=-Infinity;for(const point of points){if(!point||!Number.isFinite(point.time)||point.time<=previous||!Number.isFinite(point.value)||point.value<p.min||point.value>p.max||!easings.includes(point.easing))throw new Error('Invalid animation point.');previous=point.time;}
 }
}
