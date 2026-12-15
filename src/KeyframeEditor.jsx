import React,{useState} from 'react';
import {Diamond,Plus,Trash2,ChevronLeft,ChevronRight} from 'lucide-react';
import {animatedProperties,easings,keyframeValue,setKeyframe,removeKeyframe} from './keyframes.js';
import {timecode} from './model.js';
export default function KeyframeEditor({clip,time,fps,onChange,onSeek,NumberField}){
 const [property,setProperty]=useState(clip.type==='audio'?'volume':'x');
 const key=clip.type==='audio'?'volume':property,definition=animatedProperties[key],local=Math.max(0,Math.min(clip.duration,time-clip.start)),raw=local+(clip.keyframeOffset||0),points=clip.keyframes?.[key]||[],current=points.find(p=>Math.abs(p.time-raw)<.5/fps),visible=points.filter(p=>p.time>=(clip.keyframeOffset||0)-1e-8&&p.time<=(clip.keyframeOffset||0)+clip.duration+1e-8);
 const update=(value,easing)=>onChange(setKeyframe(clip,key,local,value,fps,easing));
 const seek=point=>point&&onSeek(clip.start+point.time-(clip.keyframeOffset||0));
 return <section className="keyframe-editor"><div className="section-title"><b>Keyframes</b><Diamond size={14}/></div><label className="number-field"><span>Property</span><select aria-label="Animated property" value={key} onChange={e=>setProperty(e.target.value)}>{Object.entries(animatedProperties).filter(([k])=>clip.type!=='audio'||k==='volume').map(([k,p])=><option key={k} value={k}>{p.label}</option>)}</select></label>
 <NumberField label="Keyframe value" value={keyframeValue(clip,key,local)} min={definition.min} max={definition.max} step={.1} onChange={v=>update(v)}/>
 {current&&<NumberField label="Keyframe time" value={current.time-(clip.keyframeOffset||0)} min={0} max={clip.duration} step={1/fps} suffix="s" onChange={value=>{onChange(setKeyframe(removeKeyframe(clip,key,current.time),key,value,current.value,fps,current.easing));onSeek(clip.start+value);}}/>}
 <div className="keyframe-actions"><button className="secondary" aria-label="Previous keyframe" disabled={!visible.some(p=>p.time<raw-.5/fps)} onClick={()=>seek(visible.filter(p=>p.time<raw-.5/fps).at(-1))}><ChevronLeft size={14}/></button><button className="secondary" onClick={()=>update(keyframeValue(clip,key,local))}><Plus size={13}/>{current?'Update keyframe':'Add keyframe'}</button><button className="secondary" aria-label="Next keyframe" disabled={!visible.some(p=>p.time>raw+.5/fps)} onClick={()=>seek(visible.find(p=>p.time>raw+.5/fps))}><ChevronRight size={14}/></button></div>
 <label className="number-field"><span>Interpolation</span><select aria-label="Keyframe interpolation" disabled={!current} value={current?.easing||'linear'} onChange={e=>update(current.value,e.target.value)}>{easings.map(e=><option key={e} value={e}>{e}</option>)}</select></label><p className="muted">Interpolation controls the motion to the next keyframe. Add points at different playhead positions.</p>
 <div className="keyframe-points">{visible.map(p=><div key={p.time} className={current===p?'active':''}><button onClick={()=>seek(p)}><Diamond size={11}/><span>{timecode(p.time-(clip.keyframeOffset||0),fps)}</span><b>{Number(p.value.toFixed(2))}</b></button><button aria-label={`Delete keyframe at ${timecode(p.time-(clip.keyframeOffset||0),fps)}`} onClick={()=>onChange(removeKeyframe(clip,key,p.time))}><Trash2 size={12}/></button></div>)}</div>
 </section>;
}
