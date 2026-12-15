import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {timecode} from './model.js';
import {prepareSlip} from './slip.js';

export function useSlipEdit({projectRef,commitEdit,setSelected,setPlaying,notify,time,zoom}){
  const [preview,setPreview]=useState(null);
  const cancel=useRef(null);
  const slide=useRef(null);
  useEffect(()=>()=>cancel.current?.(),[]);

  function nudge(c,frames,quiet=false){
    if(cancel.current)return;
    const p=projectRef.current,edit=prepareSlip(p,c);
    if(edit.error)return notify(edit.error);
    const result=edit.at(frames);
    setPlaying(false);
    commitEdit(result.project);
    if(!quiet)notify(`Slip · In ${timecode(result.clip.in,p.fps)}${result.boundary?' · '+result.boundary:''}`);
  }

  function begin(e,c,toggle){
    if(cancel.current||e.button!==0)return;
    const slider=!toggle;
    if(!slider)e.preventDefault();
    const original=projectRef.current,edit=prepareSlip(original,c);
    const x=e.clientX,rect=slider?null:e.currentTarget.closest('[data-clip-id]').getBoundingClientRect();
    // Preview at the playhead if it crosses the clip, or at the grabbed frame.
    const at=time>=c.start&&time<c.start+c.duration?time:slider?c.start:
      c.start+Math.max(0,Math.min(c.duration-1/original.fps,(x-rect.left)/zoom));
    let dragging=false,result,lastFrames;
    const show=frames=>{
      if(lastFrames===frames)return;
      lastFrames=frames;
      result=edit.at(frames);
      setPreview({...result,time:at,x,y:rect?.top,slider,position:edit.position+frames});
    };
    if(slider){
      if(edit.error)return;
      setPlaying(false);
      slide.current=value=>show(value-edit.position);
      show(0);
    }
    const move=ev=>{
      if(ev.pointerId!==e.pointerId)return;
      const distance=ev.clientX-x;
      if(!dragging){
        if(Math.abs(distance)<3)return;
        dragging=true;
        if(edit.error){notify(edit.error);return;}
        setPlaying(false);
        document.body.classList.add('slipping');
      }
      if(edit.error)return;
      show(Math.round(distance*original.fps/zoom));
    };
    const finish=apply=>{
      window.removeEventListener('pointermove',move);
      window.removeEventListener('pointerup',up);
      window.removeEventListener('pointercancel',abort);
      window.removeEventListener('blur',abort);
      window.removeEventListener('keydown',key,true);
      document.body.classList.remove('slipping');
      cancel.current=null;
      slide.current=null;
      setPreview(null);
      if(!apply||original!==projectRef.current)return;
      if(!slider&&!dragging)return toggle();
      if(result){
        if(!slider)setSelected(c.id);
        commitEdit(result.project);
      }
    };
    const up=ev=>{if(ev.pointerId===e.pointerId)finish(true);};
    const abort=()=>finish(false);
    const key=ev=>{
      if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();abort();}
    };
    cancel.current=abort;
    if(!slider)window.addEventListener('pointermove',move);
    window.addEventListener('pointerup',up);
    window.addEventListener('pointercancel',abort);
    window.addEventListener('blur',abort);
    window.addEventListener('keydown',key,true);
  }
  return {preview,begin,nudge,cancel,slide};
}

export function SlipSlider({project,clip,slip}){
  const edit=useMemo(()=>prepareSlip(project,clip),[project,clip]);
  const preview=slip.preview?.clip.id===clip.id?slip.preview:null;
  const current=preview?.clip??clip;
  const start=timecode(current.in,project.fps);
  const end=timecode(current.in+current.duration*current.speed,project.fps);
  const max=edit.maximum??0;
  const value=preview?.slider?preview.position:Math.max(0,Math.min(max,(edit.position??0)+(preview?.frames??0)));
  const step=frames=>slip.nudge(clip,frames,true);
  function keyDown(e){
    if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
    const steps={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,Home:-value,End:max-value,PageUp:10,PageDown:-10};
    if(!Object.hasOwn(steps,e.key))return;
    e.preventDefault();
    e.stopPropagation();
    step(steps[e.key]);
  }
  return <div className="slip-control" role="group" aria-label="Slip selected clip">
    <div className="slip-label">
      <strong>Slip</strong>
      {edit.error?<span className="slip-limit" title={edit.error}>{edit.error}</span>:<>
        {preview&&<b>{preview.frames>0?'+':''}{preview.frames} fr</b>}
        <span>In <output>{start}</output></span>
        <span>Out <output>{end}</output></span>
      </>}
    </div>
    <div className="slip-track">
      <button aria-label="Slip left one frame" title="Move contents left one frame · Show later footage" disabled={!value} onClick={()=>step(-1)}><ChevronLeft size={16}/></button>
      <input type="range" min={0} max={max||1} step={1} value={value} disabled={!!edit.error}
        aria-label="Slip clip contents" aria-valuetext={edit.error||`Source in ${start}, out ${end}`}
        title={edit.error||'Slide left for later footage or right for earlier footage · Esc cancels'}
        onPointerDown={e=>slip.begin(e,clip)} onChange={e=>slip.slide.current?.(e.target.valueAsNumber)}
        onKeyDown={keyDown}/>
      <button aria-label="Slip right one frame" title="Move contents right one frame · Show earlier footage" disabled={value>=max} onClick={()=>step(1)}><ChevronRight size={16}/></button>
    </div>
  </div>;
}

export function SlipReadout({preview}){
  const {project:{fps},clip,frames,boundary,x,y}=preview;
  return <div className="slip-readout" role="status" style={{left:Math.max(148,Math.min(window.innerWidth-148,x)),top:Math.max(6,y-62)}}>
    <div><strong>Slip {frames>0?'+':''}{frames} fr</strong><span>{boundary||'Esc to cancel'}</span></div>
    <div>In {timecode(clip.in,fps)}<span>Out {timecode(clip.in+clip.duration*clip.speed,fps)}</span></div>
  </div>;
}
