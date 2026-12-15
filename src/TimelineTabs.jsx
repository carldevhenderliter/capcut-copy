import React,{useLayoutEffect,useRef,useState} from 'react';
import {Plus,CopyPlus,ArrowRightToLine,Pencil,Trash2,Check,X,Clapperboard} from 'lucide-react';
import {activeTab,timelineList} from './timelines.js';
import {duration,timecode} from './model.js';

export default function TimelineTabs({project,selected,disabled,onAction}){
 const tabs=timelineList(project),current=activeTab(project),active=useRef();
 const [name,setName]=useState(null),[confirm,setConfirm]=useState(false);
 useLayoutEffect(()=>{setName(null);setConfirm(false);active.current?.scrollIntoView({inline:'nearest',block:'nearest'});},[current.id]);
 const rename=()=>{if(onAction('rename',name))setName(null);};
 const button=(label,Icon,fn,off=false)=><button type="button" title={label} aria-label={label} disabled={disabled||off} onClick={fn}><Icon size={14}/></button>;
 return <div className="cut-bar">
   <div className="cut-tabs" role="tablist" aria-label="Project timelines" onKeyDown={e=>{
     if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
     e.preventDefault();e.stopPropagation();
     const next=tabs[(tabs.indexOf(current)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
     if(onAction('switch',next.id))requestAnimationFrame(()=>active.current?.focus());
   }}>
    {tabs.map(t=>{
      const isCurrent=t.id===current.id,seq=isCurrent?project:t;
      return <button key={t.id} role="tab" ref={isCurrent?active:null} aria-selected={isCurrent} tabIndex={isCurrent?0:-1}
       title={t.name+' · '+timecode(duration(seq),project.fps)+' · Double-click to rename'}
       disabled={disabled} onClick={()=>{if(!isCurrent){setName(null);onAction('switch',t.id);}}}
       onDoubleClick={()=>setName(t.name)}>
       <Clapperboard size={13}/><span>{t.name}</span>
      </button>;
    })}
   </div>
   {name!==null?<form className="cut-rename" onSubmit={e=>{e.preventDefault();rename();}} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setName(null);}}}>
     <input aria-label="Timeline name" autoFocus onFocus={e=>e.target.select()} maxLength={64} value={name} onChange={e=>setName(e.target.value)}/>
     {button('Save timeline name',Check,rename)}{button('Cancel rename',X,()=>setName(null))}
   </form>:<>
     {button('New timeline',Plus,()=>onAction('new'))}
     {button('Duplicate timeline',CopyPlus,()=>onAction('duplicate'))}
     {button('Rename timeline',Pencil,()=>setName(current.name))}
     {button('Delete timeline',Trash2,()=>setConfirm(true),tabs.length===1)}
   </>}
   <label className="cut-send" title={selected?'Copy selected clips to the end of another timeline':'Select clips to copy to another timeline'}>
    <ArrowRightToLine size={14}/>
    <select aria-label="Append selection to timeline" value="" disabled={disabled||!selected} onChange={e=>{onAction('append',e.target.value);e.currentTarget.blur();}}>
     <option disabled value="">Append to…</option>
     {tabs.filter(t=>t.id!==current.id).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
     <option value="__new__">New timeline</option>
    </select>
   </label>
   {confirm&&<dialog className="cut-dialog" ref={el=>{if(el&&!el.open)el.showModal();}} onCancel={()=>setConfirm(false)} onKeyDown={e=>e.stopPropagation()}>
    <h3>Delete “{current.name}”?</h3>
    <p>This removes the timeline and its {project.clips.length} clips. Media and other timelines stay in the project.</p>
    <div><button autoFocus onClick={()=>setConfirm(false)}>Cancel</button><button className="danger" onClick={()=>{setConfirm(false);onAction('delete');}}>Delete timeline</button></div>
   </dialog>}
 </div>;
}
