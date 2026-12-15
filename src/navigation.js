export function parseTimecode(value,fps=30){
 const text=value.trim();if(!/^\d+(?::\d+){0,3}(?:\.\d+)?$/.test(text))return null;
 const parts=text.split(':').map(Number);let seconds;
 if(parts.length===4){const [h,m,s,f]=parts;if(m>=60||s>=60||f>=fps||!parts.every(Number.isInteger))return null;seconds=h*3600+m*60+s+f/fps;}
 else {if(parts.slice(1).some(n=>n>=60))return null;seconds=parts.reduce((a,n)=>a*60+n,0);}
 return Math.round(seconds*fps)/fps;
}
export function zoomScrollLeft(scrollLeft,oldZoom,newZoom,anchor){return Math.max(0,(scrollLeft+anchor-80)/oldZoom*newZoom+80-anchor);}
export function edgeVelocity(position,min,max,margin=44){
 if(position<min+margin)return -Math.min(900,Math.max(0,(min+margin-position)/margin)*900);
 if(position>max-margin)return Math.min(900,Math.max(0,(position-max+margin)/margin)*900);
 return 0;
}
// Continue scrolling even while the held pointer is stationary.
export function edgeScroll(element,event,onScroll,{vertical=true}={}){
 let point={clientX:event.clientX,clientY:event.clientY,altKey:event.altKey},frame,last=performance.now(),stopped=false;
 const move=e=>{point={clientX:e.clientX,clientY:e.clientY,altKey:e.altKey};};
 const modifier=e=>{if(e.key==='Alt')point.altKey=e.altKey;};
 const tick=now=>{if(stopped)return;const dt=Math.min(40,now-last)/1000;last=now;const r=element.getBoundingClientRect(),x=element.scrollLeft,y=element.scrollTop;
 element.scrollLeft+=edgeVelocity(point.clientX,r.left+80,r.right)*dt;
 if(vertical)element.scrollTop+=edgeVelocity(point.clientY,r.top+35,r.bottom)*dt;
 if(x!==element.scrollLeft||y!==element.scrollTop)onScroll(point);
 frame=requestAnimationFrame(tick);};
 window.addEventListener('pointermove',move);
 window.addEventListener('keydown',modifier,true);window.addEventListener('keyup',modifier,true);
 frame=requestAnimationFrame(tick);
 return()=>{
   stopped=true;cancelAnimationFrame(frame);window.removeEventListener('pointermove',move);
   window.removeEventListener('keydown',modifier,true);window.removeEventListener('keyup',modifier,true);
 };
}
