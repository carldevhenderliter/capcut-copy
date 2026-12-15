function workspaceKey(p){
 const suffix=p.activeTimelineId&&p.activeTimelineId!=='main'?'.timeline.'+p.activeTimelineId:'';
 return 'capcut-copy.project.'+p.id+suffix;
}
export function workspaceState(p,value={}){const bounded=(v,a,b,f)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):f;const ids=new Set(p.clips.map(c=>c.id));return {zoom:bounded(value.zoom,.01,300,45),time:bounded(value.time,0,Math.max(0,...p.clips.map(c=>c.start+c.duration)),0),scrollLeft:bounded(value.scrollLeft,0,1e7,0),snap:value.snap!==false,previewCaptions:value.previewCaptions!==false,selection:Array.isArray(value.selection)?value.selection.filter(id=>ids.has(id)):[],tab:['Media','Devlog','Audio','Text','Stickers','Effects','Transitions','Captions','Filters','Adjustment'].includes(value.tab)?value.tab:'Media',sidebar:typeof value.sidebar==='string'?value.sidebar:'Import',inspector:['Basic','Text','Speed','Animation','Adjustment','Audio'].includes(value.inspector)?value.inspector:'Basic'};}
export function readWorkspace(p){try{return workspaceState(p,JSON.parse(localStorage.getItem(workspaceKey(p))||'{}'));}catch{return workspaceState(p);}}
export function writeWorkspace(p,value){try{localStorage.setItem(workspaceKey(p),JSON.stringify(workspaceState(p,value)));}catch{}}
