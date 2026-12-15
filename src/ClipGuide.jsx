import React,{useEffect,useState} from 'react';
import {SquareDashed,Crosshair,Eye,EyeOff,Trash2,X} from 'lucide-react';
import {guideTransform,centerGuide} from './geometry.js';
import {animatedPatch,evaluatedClip} from './keyframes.js';
import {duration} from './model.js';

export function useClipGuide({project,rawClip,time,setTime,setPlaying,setSelected,commitEdit,notify,fullscreen,playing}){
 const [drawingId,draw]=useState(null);
 const [visible,show]=useState(true);
 const at=Math.min(time,Math.max(0,duration(project)-1/project.fps));
 const visual=c=>c&&(c.type==='video'||c.type==='image')&&!c.disabled&&!project.tracks?.[c.track]?.hidden&&!project.tracks?.[c.track]?.locked;
 const active=c=>at>=c.start&&at<c.start+c.duration;
 const clip=rawClip?(visual(rawClip)?rawClip:null):project.clips.filter(c=>visual(c)&&active(c)).sort((a,b)=>a.track-b.track)[0];
 const drawing=!!clip&&drawingId===clip.id&&active(clip)&&!playing&&!fullscreen;
 useEffect(()=>{if(drawingId&&!drawing)draw(null);},[drawingId,drawing]);
 function focus(){
   setPlaying(false);
   if(!active(clip))setTime(clip.start);
   setSelected(clip.id);
 }
 function replace(next){
   // Changing a guide never repositions neighbors on a magnetic track.
   commitEdit({...project,clips:project.clips.map(c=>c.id===clip.id?next:c)});
 }
 function save(box){
   draw(null);
   if(box)show(true);
   const next={...clip};
   if(box)next.framingGuide=box;
   else delete next.framingGuide;
   replace(next);
 }
 function center(){
   focus();
   const frame=active(clip)?at:clip.start;
   const current=evaluatedClip(clip,frame);
   const asset=project.assets.find(a=>a.id===clip.assetId);
   const box=guideTransform(current,asset,project).projectBox(clip.framingGuide);
   const delta=centerGuide(box.center,project);
   if(Math.abs(delta.x)+Math.abs(delta.y)>1e-7){
     replace(animatedPatch(clip,{x:current.x+delta.x,y:current.y+delta.y},frame,project.fps));
   }
 }
 return {clip,visible,drawing,save,center,notify,
   begin:()=>{focus();draw(clip.id);},cancel:()=>draw(null),toggle:()=>show(!visible)};
}

export function GuideTools({guide}){
 const {clip,drawing,visible}=guide;
 if(!clip)return null;
 if(drawing)return <div className="guide-tools drawing"><span>Drag around an area</span>
   <button title="Cancel drawing (Esc)" aria-label="Cancel drawing" onClick={guide.cancel}><X size={14}/></button></div>;
 const has=!!clip.framingGuide,label=has?'Redraw guide':'Draw guide';
 return <div className="guide-tools" role="group" aria-label="Framing guide">
   <button className={has&&visible?'marked':''} aria-label={label} title={label+' on this clip'} onClick={guide.begin}><SquareDashed size={15}/>{has?'Redraw':'Draw guide'}</button>
   {has&&<>
     <button title="Center marked area horizontally and vertically" aria-label="Center marked area" onClick={guide.center}><Crosshair size={15}/></button>
     <button title={visible?'Hide guide and disable its snapping':'Show guide and enable its snapping'} aria-label={visible?'Hide guide':'Show guide'} onClick={guide.toggle}>{visible?<Eye size={15}/>:<EyeOff size={15}/>}</button>
     <button title="Remove guide" aria-label="Remove guide" onClick={()=>guide.save(null)}><Trash2 size={14}/></button>
   </>}
 </div>;
}

export function GuideBox({box,unit}){
 const points=box.points.map(p=>p.x+','+p.y).join(' ');
 const {x,y}=box.center,r=7*unit;
 return <g className="clip-guide" aria-label="Marked area" pointerEvents="none">
   <polygon points={points} fill="#3ef6e709" stroke="#071a20bb" strokeWidth={3*unit}/>
   <polygon points={points} fill="none" stroke="#51fff2" strokeWidth={1.6*unit} strokeDasharray={6*unit+' '+3*unit}/>
   <circle cx={x} cy={y} r={4*unit} fill="#112326" stroke="#51fff2" strokeWidth={unit}/>
   <path d={`M${x-r},${y}h${2*r}M${x},${y-r}v${2*r}`} stroke="#51fff2" strokeWidth={unit}/>
 </g>;
}
