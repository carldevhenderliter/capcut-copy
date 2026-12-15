import React,{useEffect,useRef,useState} from 'react';
import {previewOnlyCaption} from './editing.js';
import {evaluatedClip} from './keyframes.js';
import {textLayout} from './text.js';
import {GuideBox} from './ClipGuide.jsx';
import {clipGeometry,containsPoint,resizeCorner,snapTranslation,guideTransform,centerGuide} from './geometry.js';
export default function TransformOverlay({guide,project,time,selected,canvasRef,onSelect,onMove,onCancel,onBegin}){
 const [view,setView]=useState(null),[guides,setGuides]=useState([]),cleanup=useRef();
 useEffect(()=>{const canvas=canvasRef.current;if(!canvas)return;const measure=()=>{const r=canvas.getBoundingClientRect(),p=canvas.parentElement.getBoundingClientRect();setView({left:r.left-p.left,top:r.top-p.top,width:r.width,height:r.height});};const observer=new ResizeObserver(measure);observer.observe(canvas);observer.observe(canvas.parentElement);measure();return()=>{observer.disconnect();cleanup.current?.();};},[project.width,project.height]);
 const end=Math.max(0,...project.clips.map(c=>c.start+c.duration)),at=Math.min(time,Math.max(0,end-1/project.fps));
 const clips=project.clips.filter(c=>!previewOnlyCaption(project,c)).map(c=>evaluatedClip(c,at)).filter(c=>!c.disabled&&c.type!=='audio'&&at>=c.start&&at<c.start+c.duration&&!project.tracks?.[c.track]?.hidden&&!project.tracks?.[c.track]?.locked&&c.opacity>0).reverse().sort((a,b)=>a.track-b.track);
 const geometry=c=>{let textSize;if(c.type==='text'){const ctx=canvasRef.current.getContext('2d');ctx.save();textSize=textLayout(ctx,c);ctx.restore();}return clipGeometry(c,project.assets.find(a=>a.id===c.assetId),project,textSize);};
 const chosen=clips.find(c=>c.id===selected),g=chosen&&geometry(chosen),unit=view?project.width/view.width:1;
 const marked=guide?.clip&&at>=guide.clip.start&&at<guide.clip.start+guide.clip.duration?
   evaluatedClip(guide.clip,at):null;
 const drawing=guide?.drawing&&marked;
 const [draft,setDraft]=useState(null);
 const origin=useRef(null);
 const projection=c=>guideTransform(c,project.assets.find(a=>a.id===c.assetId),project);
 const box=drawing?draft:guide?.visible&&marked?.framingGuide?projection(marked).projectBox(marked.framingGuide):null;
 useEffect(()=>{
   if(!drawing){setDraft(null);origin.current=null;return;}
   const cancel=guide.cancel;
   window.addEventListener('blur',cancel);
   return()=>window.removeEventListener('blur',cancel);
 },[drawing?.id]);
 function draw(e){
   e.stopPropagation();
   e.preventDefault();
   const r=canvasRef.current.getBoundingClientRect();
   const point={x:Math.max(0,Math.min(project.width,(e.clientX-r.left)*project.width/r.width)),
                y:Math.max(0,Math.min(project.height,(e.clientY-r.top)*project.height/r.height))};
   if(e.type==='pointerdown'){
     if(e.button!==0||!e.isPrimary)return;
     if(!containsPoint(geometry(marked),point)){guide.notify('Start inside the selected footage.');return;}
     e.currentTarget.setPointerCapture(e.pointerId);
     origin.current={point,id:e.pointerId};
     return;
   }
   if(origin.current?.id!==e.pointerId)return;
   const mapping=projection(marked);
   const rect=mapping.rectangle(origin.current.point,point),area=mapping.projectBox(rect);
   if(e.type==='pointermove'){setDraft(area);return;}
   origin.current=null;setDraft(null);
   if(area.width<4*unit||area.height<4*unit){guide.notify('Drag a larger rectangle around the area to center.');return;}
   guide.save(rect);
 }
 const drag=(e,mode='move',index)=>{
  if(e.button!==0)return;e.preventDefault();e.stopPropagation();document.activeElement?.blur();
  const r=canvasRef.current.getBoundingClientRect(),point=ev=>({x:(ev.clientX-r.left)*project.width/r.width,y:(ev.clientY-r.top)*project.height/r.height}),start=point(e);
  const hit=box&&marked&&containsPoint(geometry(marked),start)?marked:clips.find(c=>containsPoint(geometry(c),start));
  const c=mode==='move'?hit:chosen;
  const anchor=guide?.visible&&c?.framingGuide?projection(c).projectBox(c.framingGuide).center:null;
  onSelect(c?.id||null);if(!c)return;const original=geometry(c);let changed=false;
  const targets={x:[0,project.width/2,project.width],y:[0,project.height/2,project.height]};
  for(const other of clips.filter(x=>x.id!==c.id)){const b=geometry(other);targets.x.push(b.left,b.center.x,b.right);targets.y.push(b.top,b.center.y,b.bottom);}
  const move=ev=>{const p=point(ev);if(!changed&&Math.hypot(p.x-start.x,p.y-start.y)<2*unit)return;let values;
   if(mode==='scale'){values=resizeCorner(c,original,index,p,project);}
   else if(mode==='rotate'){let rotation=c.rotation+(Math.atan2(p.y-original.center.y,p.x-original.center.x)-Math.atan2(start.y-original.center.y,start.x-original.center.x))*180/Math.PI;if(ev.shiftKey)rotation=Math.round(rotation/15)*15;values={rotation:((rotation+540)%360)-180};}
   else{let dx=p.x-start.x,dy=p.y-start.y;if(ev.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}values={x:c.x+dx,y:c.y+dy};
    const snapped=ev.altKey?{x:0,y:0,guides:[]}:anchor?
      centerGuide({x:anchor.x+dx,y:anchor.y+dy},project,8*unit):
      snapTranslation(geometry({...c,...values}),targets,6*unit);
    values.x+=snapped.x;values.y+=snapped.y;setGuides(snapped.guides);}
   // Double-clicking the picture for fullscreen should keep playback running.
   if(!changed)onBegin?.();
   changed=true;onMove(c.id,values,false);
  };
  const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);window.removeEventListener('blur',cancel);window.removeEventListener('keydown',escape,true);setGuides([]);cleanup.current=null;};
  const up=()=>{stop();if(changed)onMove(c.id,{},true);};
  const cancel=()=>{stop();if(changed)onCancel?.();};
  const escape=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();cancel();}};
  cleanup.current=stop;window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);window.addEventListener('keydown',escape,true);
 };
 if(!view)return null;
 const top=g&&{x:(g.points[0].x+g.points[1].x)/2,y:(g.points[0].y+g.points[1].y)/2};
 const rotationHandle=g&&{x:top.x+Math.sin(g.rotation)*26*unit,y:top.y-Math.cos(g.rotation)*26*unit};
 return <svg className={`transform-overlay ${drawing||box?'guide-active':''}`} aria-label="Preview transform controls" style={view} viewBox={`0 0 ${project.width} ${project.height}`}>
  <rect className="preview-hit-area" x="0" y="0" width={project.width} height={project.height} fill="transparent" onPointerDown={e=>drag(e)}/>
  {guides.map(({axis,position})=><line key={axis} className="alignment-guide" x1={axis==='x'?position:0} y1={axis==='y'?position:0} x2={axis==='x'?position:project.width} y2={axis==='y'?position:project.height} strokeWidth={unit}/ >)}
  {g&&!drawing&&<><polygon points={g.points.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke="#eee" strokeWidth={unit}/><line x1={top.x} y1={top.y} x2={rotationHandle.x} y2={rotationHandle.y} stroke="#eee" strokeWidth={unit}/>{g.points.map((p,i)=><rect key={i} className="transform-handle" aria-label={`Resize corner ${i+1}`} x={p.x-4*unit} y={p.y-4*unit} width={8*unit} height={8*unit} fill="#fff" stroke="#333" strokeWidth={unit} onPointerDown={e=>drag(e,'scale',i)}/>)}<circle className="rotation-handle" aria-label="Rotate selected layer" cx={rotationHandle.x} cy={rotationHandle.y} r={5*unit} fill="#fff" stroke="#333" strokeWidth={unit} onPointerDown={e=>drag(e,'rotate')}/></>}
  {box&&<svg width={project.width} height={project.height} overflow="hidden" pointerEvents="none"><GuideBox box={box} unit={unit}/></svg>}
  {drawing&&<rect className="guide-draw" width={project.width} height={project.height} fill="transparent"
    onPointerDown={draw} onPointerMove={draw} onPointerUp={draw} onPointerCancel={guide.cancel}/>}
 </svg>;
}
