const types=['dissolve','fade-black'];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function transitions(project){
 const result=[];
 for(const to of project.clips){const setting=to.transition;if(!setting||!types.includes(setting.type))continue;const from=project.clips.find(c=>c.id===setting.from);
  if(!from||from.disabled||to.disabled||from.type==='audio'||to.type==='audio'||from.track!==to.track||Math.abs(from.start+from.duration-to.start)>.5/project.fps)continue;
  const duration=clamp(Number(setting.duration)||.5,1/project.fps,Math.min(5,from.duration,to.duration));
  result.push({from:from.id,to:to.id,type:setting.type,duration,cut:to.start,start:to.start-duration/2,end:to.start+duration/2,track:to.track});
 }
 return result;
}
function setTransition(project,fromId,toId,type,duration=.5){
 const from=project.clips.find(c=>c.id===fromId),to=project.clips.find(c=>c.id===toId);
 if(!from||!to||from.type==='audio'||to.type==='audio'||from.track!==to.track||Math.abs(from.start+from.duration-to.start)>.5/project.fps)return project;
 const links=new Set([from.linkId,to.linkId].filter(Boolean));if(project.clips.some(c=>(c.id===fromId||c.id===toId||links.has(c.linkId))&&project.tracks?.[c.track]?.locked))return project;
 if(type!==null&&!types.includes(type))return project;
 const value=type?{from:fromId,type,duration:clamp(duration,1/project.fps,Math.min(5,from.duration,to.duration))}:null;
 return {...project,clips:project.clips.map(c=>c.id===toId?{...c,transition:value}:c)};
}
function preparedClips(project){
 const incoming=new Map(),outgoing=new Map();
 for(const t of transitions(project)){
  const from=project.clips.find(c=>c.id===t.from),to=project.clips.find(c=>c.id===t.to);
  for(const c of project.clips){
   if(c.id===to.id||(to.linkId&&c.linkId===to.linkId&&c.type==='audio'))incoming.set(c.id,t);
   if(c.id===from.id||(from.linkId&&c.linkId===from.linkId&&c.type==='audio'))outgoing.set(c.id,t);
  }
 }
 return project.clips.filter(c=>!c.disabled).map(c=>{const input=incoming.get(c.id),output=outgoing.get(c.id);if(!input&&!output)return c;const before=input?input.duration/2:0,after=output?output.duration/2:0;
  return {...c,start:c.start-before,duration:c.duration+before+after,in:c.in-before*c.speed,keyframeOffset:(c.keyframeOffset||0)-before,_transitionIn:input,_transitionOut:output,_originalStart:c.start};
 });
}
function transitionGain(clip,time,audio=false){
 let value=1;
 for(const [direction,t]of [['in',clip._transitionIn],['out',clip._transitionOut]]){if(!t)continue;
  if(t.type==='fade-black')value*=direction==='in'?clamp((time-t.cut)/(t.end-t.cut),0,1):clamp((t.cut-time)/(t.cut-t.start),0,1);
  else if(direction==='in')value*=clamp((time-t.start)/t.duration,0,1);
  else if(audio)value*=1-clamp((time-t.start)/t.duration,0,1);
 }
 return value;
}
function transitionExpression(clip,audio=false,variable='t'){
 const time=`(${variable}+${clip.start})`,parts=[];
 for(const [direction,t]of [['in',clip._transitionIn],['out',clip._transitionOut]]){if(!t)continue;
  if(t.type==='fade-black')parts.push(direction==='in'?`clip((${time}-${t.cut})/${t.end-t.cut},0,1)`:`clip((${t.cut}-${time})/${t.cut-t.start},0,1)`);
  else if(direction==='in')parts.push(`clip((${time}-${t.start})/${t.duration},0,1)`);
  else if(audio)parts.push(`(1-clip((${time}-${t.start})/${t.duration},0,1))`);
 }
 return parts.length?parts.join('*'):'1';
}
module.exports={types,transitions,setTransition,preparedClips,transitionGain,transitionExpression};
