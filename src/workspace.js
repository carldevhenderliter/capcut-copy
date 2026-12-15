export const defaultWorkspace={media:.34,inspector:.32,timeline:.44};
export function workspaceSizes(value,width,height){
 const w=Math.max(990,width-30),h=Math.max(510,height-54);
 const fraction=key=>Number.isFinite(value?.[key])?value[key]:defaultWorkspace[key];
 const inspector=Math.max(270,Math.min(w-590,w*fraction('inspector')));
 const media=Math.max(280,Math.min(w-inspector-310,w*fraction('media')));
 const timeline=Math.max(230,Math.min(h-280,h*fraction('timeline')));
 return {media,inspector,timeline,width:w,height:h};
}
export function resizeWorkspace(value,axis,delta,width,height){
 const s=workspaceSizes(value,width,height);
 const next={...value,[axis]:axis==='timeline'?(s.timeline-delta)/s.height:axis==='inspector'?(s.inspector-delta)/s.width:(s.media+delta)/s.width};
 const bounded=workspaceSizes(next,width,height);
 return {media:bounded.media/s.width,inspector:bounded.inspector/s.width,timeline:bounded.timeline/s.height};
}
