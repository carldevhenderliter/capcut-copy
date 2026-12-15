import React,{useEffect,useState} from 'react';
import {commandsFor,eventChord,shortcutErrors,shortcutLabel} from './commands.js';
export default function ShortcutEditor({value,onSave,onClose}){
 const [draft,setDraft]=useState(value),[recording,setRecording]=useState(null),[query,setQuery]=useState('');
 const errors=shortcutErrors(draft),mac=navigator.platform.toUpperCase().includes('MAC');
 const assign=(id,chord)=>{setDraft(previous=>({...previous,[id]:chord}));setRecording(null);};
 useEffect(()=>{
  if(!recording)return;
  // Capture even if clicking the shortcut left focus in the search field.
  const capture=e=>{
   if(e.key==='Tab'){setRecording(null);return;}
   e.preventDefault();e.stopPropagation();
   if(e.key==='Escape'){setRecording(null);return;}
   const chord=eventChord(e);
   if(chord&&!e.repeat)assign(recording,chord);
  };
  window.addEventListener('keydown',capture,true);
  return()=>window.removeEventListener('keydown',capture,true);
 },[recording]);
 return <div className="modal-backdrop"><div className="modal shortcut-modal" role="dialog" aria-label="Keyboard shortcuts" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();recording?setRecording(null):onClose();}}}>
  <div className="modal-header"><h2>Keyboard shortcuts</h2><button aria-label="Close shortcuts" onClick={onClose}>×</button></div>
  <p className="muted">Click a shortcut and press the new keys. Changes apply to the editor and its menus.</p>
  <input className="shortcut-search" aria-label="Search shortcuts" placeholder="Search commands" value={query} onPointerDown={()=>setRecording(null)} onChange={e=>setQuery(e.target.value)}/>
  <div className="shortcut-list">{commandsFor(draft).filter(c=>`${c.label} ${c.menu}`.toLowerCase().includes(query.toLowerCase())).map(c=>
   <div className="shortcut-row" key={c.id}>
    <div><span>{c.label}</span>{errors[c.id]&&<small role="alert">{errors[c.id]}</small>}</div>
    {c.id==='split'&&c.key!=='S'&&<button className="shortcut-quick" aria-label="Use S for Split" onClick={()=>assign('split','S')}>Use S</button>}
    <button className={`shortcut-key ${recording===c.id?'recording':''}`} aria-label={`Shortcut for ${c.label}`} onClick={e=>{e.currentTarget.focus();setRecording(c.id);}}>{recording===c.id?'Press keys…':shortcutLabel(c.key,mac)||'Unassigned'}</button>
    <button className="shortcut-clear" aria-label={`Clear shortcut for ${c.label}`} onClick={()=>assign(c.id,null)}>×</button>
   </div>)}</div>
  <div className="modal-footer"><button className="secondary" onClick={()=>{setDraft({});setRecording(null);}}>Reset defaults</button><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={Object.keys(errors).length>0||!!recording} onClick={()=>onSave(draft)}>Save shortcuts</button></div>
 </div></div>;
}
