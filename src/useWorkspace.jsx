import React,{useEffect,useState,useRef} from 'react';
import {defaultWorkspace,workspaceSizes,resizeWorkspace} from './workspace.js';
const key='capcut-copy.workspace.v1';
export function useWorkspace(theater=false){
 const [theaterHeight,setTheaterHeight]=useState(null);
 const [layout,setLayout]=useState(()=>{try{return {...defaultWorkspace,...JSON.parse(localStorage.getItem(key)||'{}')};}catch{return defaultWorkspace;}});
 const [size,setSize]=useState({width:innerWidth,height:innerHeight}),stopRef=useRef();
 useEffect(()=>{const resize=()=>setSize({width:innerWidth,height:innerHeight});window.addEventListener('resize',resize);return()=>{window.removeEventListener('resize',resize);stopRef.current?.();};},[]);
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(layout));}catch{}},[layout]);
 const dimensions=workspaceSizes(layout,size.width,size.height);
 const clampRow=n=>Math.max(196,Math.min(dimensions.height-280,n));
 if(theater)dimensions.timeline=clampRow(theaterHeight===null?Math.max(250,.31*dimensions.height):theaterHeight*dimensions.height);
 const reset=()=>theater?setTheaterHeight(null):setLayout(defaultWorkspace);

 const separator=(axis,label)=>{
  const resize=delta=>{
    if(theater&&axis==='timeline')setTheaterHeight(clampRow(dimensions.timeline-delta)/dimensions.height);
    else setLayout(resizeWorkspace(layout,axis,delta,size.width,size.height));
  };
  const vertical=axis!=='timeline',style=vertical?axis==='media'?{left:dimensions.media}:{right:dimensions.inspector}:{};
  return <div role="separator" aria-label={label} aria-orientation={vertical?'vertical':'horizontal'} aria-valuenow={Math.round(dimensions[axis])} tabIndex={0} className={`panel-divider ${vertical?'vertical':'horizontal'}`} style={style} title="Drag to resize · Double-click to reset layout" onDoubleClick={reset} onKeyDown={e=>{if(e.key==='Home'){e.preventDefault();reset();return;}const delta=['ArrowLeft','ArrowUp'].includes(e.key)?-20:['ArrowRight','ArrowDown'].includes(e.key)?20:0;if(delta){e.preventDefault();e.stopPropagation();resize(delta);}}} onPointerDown={e=>{
   if(e.button!==0)return;e.preventDefault();e.stopPropagation();stopRef.current?.();const origin=vertical?e.clientX:e.clientY;
   document.body.classList.add(vertical?'resizing-columns':'resizing-rows');
   const move=ev=>resize((vertical?ev.clientX:ev.clientY)-origin);
   const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);window.removeEventListener('pointercancel',stop);document.body.classList.remove('resizing-columns','resizing-rows');stopRef.current=null;};
   stopRef.current=stop;window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop);window.addEventListener('pointercancel',stop);
  }}/>;
 };
 return {dimensions,separator,reset};
}
