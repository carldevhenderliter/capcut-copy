import React,{useState} from 'react';
import tools from '../electron/transitions.cjs';
export {tools as transitionTools};
export function TransitionLibrary({project,selected,onChange,NumberField}){
 const current=project.clips.find(c=>c.id===selected),next=current&&project.clips.find(c=>c.track===current.track&&c.id!==current.id&&Math.abs(c.start-current.start-current.duration)<.5/project.fps),previous=current&&project.clips.find(c=>c.track===current.track&&c.id!==current.id&&Math.abs(c.start+c.duration-current.start)<.5/project.fps);
 const existing=tools.transitions(project).find(t=>t.to===selected),from=existing?project.clips.find(c=>c.id===existing.from):next?current:previous,to=existing?current:next||current;
 const eligible=from&&to&&from.type!=='audio'&&to.type!=='audio',active=eligible&&tools.transitions(project).find(t=>t.from===from.id&&t.to===to.id);
 const apply=(type,duration=.5)=>onChange(p=>tools.setTransition(p,from.id,to.id,type,duration));
 return <div className="transition-library"><h3>Transitions</h3><p className="muted">{eligible?`${from.name} → ${to.name}`:'Select a video or image beside another clip on the same track.'}</p><div className="preset-grid">{[['dissolve','Dissolve'],['fade-black','Fade through black']].map(([type,label])=><button key={type} disabled={!eligible} aria-label={label} className={active?.type===type?'active':''} onClick={()=>apply(type,active?.duration||.5)}><div className={`transition-swatch ${type}`}/><span>{label}</span></button>)}</div>{active&&<section><NumberField label="Transition duration" suffix="s" value={active.duration} min={1/project.fps} max={Math.min(5,from.duration,to.duration)} step={1/project.fps} onChange={v=>apply(active.type,v)}/><button className="secondary" onClick={()=>apply(null)}>Remove transition</button><p className="muted">Drag either edge of the transition in the timeline to change its duration.</p></section>}</div>;
}
export function TimelineTransition({transition,zoom,project,onChange,onSelect}){
 const [draft,setDraft]=useState(null),t=transition,d=draft??t.duration;
 const drag=(e,side)=>{e.preventDefault();e.stopPropagation();const x=e.clientX,initial=t.duration,element=e.currentTarget;let value=initial;const max=Math.min(5,...project.clips.filter(c=>c.id===t.from||c.id===t.to).map(c=>c.duration));element.setPointerCapture(e.pointerId);
  const move=event=>{value=Math.max(1/project.fps,Math.min(max,Math.round((initial+(event.clientX-x)/zoom*2*side)*project.fps)/project.fps));setDraft(value);};
  const end=event=>{element.removeEventListener('pointermove',move);element.removeEventListener('pointerup',end);element.removeEventListener('pointercancel',cancel);document.removeEventListener('keydown',escape,true);setDraft(null);if(event.type!=='pointercancel'&&value!==initial)onChange(p=>tools.setTransition(p,t.from,t.to,t.type,value));};
  const cancel=()=>end({type:'pointercancel'}),escape=event=>{if(event.key==='Escape'){event.stopPropagation();cancel();}};
  element.addEventListener('pointermove',move);element.addEventListener('pointerup',end);element.addEventListener('pointercancel',cancel);document.addEventListener('keydown',escape,true);
 };
 return <div className="timeline-transition" data-transition-to={t.to} style={{left:80+(t.cut-d/2)*zoom,width:Math.max(14,d*zoom)}} onPointerDown={e=>e.stopPropagation()} onClick={()=>onSelect(t.to)} title={`${t.type==='dissolve'?'Dissolve':'Fade through black'} · ${d.toFixed(2)}s`}><span className="transition-edge" aria-label="Transition left duration handle" onPointerDown={e=>drag(e,-1)}/><span className="transition-symbol">⋈</span><span className="transition-edge" aria-label="Transition right duration handle" onPointerDown={e=>drag(e,1)}/></div>;
}
