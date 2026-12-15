import React,{useEffect,useRef,useState} from 'react';
import {thumbnailTiles,waveformColumns} from './timeline-media.js';
export function useTimelineViewport(ref) {
  const [viewport,setViewport]=useState({left:0,width:1600});
  useEffect(()=>{
    const el=ref.current;if(!el)return;let raf;
    const update=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>setViewport({left:el.scrollLeft,width:el.clientWidth}));};
    const observer=new ResizeObserver(update);observer.observe(el);el.addEventListener('scroll',update,{passive:true});update();
    return()=>{cancelAnimationFrame(raf);observer.disconnect();el.removeEventListener('scroll',update);};
  },[ref]);
  return viewport;
}
export function TimelineThumbnails({clip,asset,zoom,viewport,height=35}) {
  const tiles=thumbnailTiles(clip,zoom,viewport,asset,Math.max(64,Math.round(height*16/9))),key=tiles.map(t=>t.time).join(',');
  const [frames,setFrames]=useState({}),[error,setError]=useState('');
  const cache=useRef(new Map());
  useEffect(()=>{
    if(cache.current.assetId!==`${asset.id}|${asset.url}|${asset.revision||0}`){cache.current.clear();cache.current.assetId=`${asset.id}|${asset.url}|${asset.revision||0}`;setFrames({});}
    let cancelled=false;const missing=tiles.map(t=>t.time).filter((t,i,a)=>a.indexOf(t)===i&&!cache.current.has(t));
    setError('');
    if(asset.type==='image')return;
    if(!window.desktop?.thumbnails||!missing.length)return;
    // While dragging or zooming, request only the final visible sample set.
    const timer=setTimeout(()=>window.desktop.thumbnails(asset.id,{times:missing,width:128}).then(result=>{
      for(const f of result)cache.current.set(f.time,f.url);
      while(cache.current.size>256)cache.current.delete(cache.current.keys().next().value);
      if(!cancelled)setFrames(Object.fromEntries(cache.current));
    }).catch(e=>{if(!cancelled)setError(e.message);}),100);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[asset.id,asset.url,asset.revision,key]);
  if(asset.type==='image')return <div className="clip-filmstrip" style={{height,backgroundImage:`url("${asset.thumbnail||asset.url}")`}}/>;
  return <div className="clip-filmstrip sampled-filmstrip" style={{height}} title={error||'Frames sampled from source footage'} data-thumbnail-state={error?'error':tiles.every(t=>(frames[t.time]||cache.current.get(t.time)))?'ready':'loading'}>
    {tiles.map(t=><div className="filmstrip-tile" key={`${t.x}:${t.time}`} style={{left:t.x,width:t.width}} data-source-time={t.time}>{(frames[t.time]||cache.current.get(t.time))?<img src={(frames[t.time]||cache.current.get(t.time))} draggable={false} alt=""/>:<span/>}</div>)}
  </div>;
}

const waveforms=new Map();
export function TimelineWaveform({clip,asset,zoom,viewport,muted=false,heightMode='normal',clipHeight=50}) {
  const [data,setData]=useState(null),[error,setError]=useState(''),canvas=useRef();
  const left=80+clip.start*zoom,width=clip.duration*zoom;
  const start=Math.max(0,viewport.left-left),end=Math.min(width,viewport.left+viewport.width-left);
  const visible=Math.max(0,end-start);
  const height=heightMode==='100'?clipHeight:heightMode==='50'?Math.round(clipHeight/2):Math.min(clipHeight,clip.type==='audio'?32:14);
  const inView=visible>0;
  useEffect(()=>{
    if(!window.desktop?.waveform||!inView)return;
    let live=true;setData(null);setError('');
    const key=asset.id+':'+asset.path;
    if(!waveforms.has(key))waveforms.set(key,window.desktop.waveform(asset.id));
    waveforms.get(key).then(value=>{if(live)setData(value);while(waveforms.size>64)waveforms.delete(waveforms.keys().next().value);}).catch(e=>{waveforms.delete(key);if(live)setError(e.message);});
    return()=>{live=false;};
  },[asset.id,asset.url,asset.revision,asset.path,inView]);
  useEffect(()=>{
    const el=canvas.current;if(!el||!data||!visible)return;
    const dpr=window.devicePixelRatio||1,w=Math.ceil(visible);el.width=Math.ceil(w*dpr);el.height=height*dpr;
    const ctx=el.getContext('2d');ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,height);
    const columns=waveformColumns(clip,zoom,start,w,data);
    ctx.strokeStyle=muted?'#608578':'#80d7b8';ctx.fillStyle=muted?'#608578':'#80d7b8';
    ctx.globalAlpha=muted?.45:1;ctx.beginPath();ctx.moveTo(0,height/2);ctx.lineTo(w,height/2);ctx.stroke();
    for(let x=0;x<columns.length;x++){const amplitude=columns[x]*(height-2)/2;if(amplitude>.15)ctx.fillRect(x,height/2-amplitude,1,Math.max(1,amplitude*2));}
  },[data,clip,zoom,start,visible,height,muted]);
  return <div className={`timeline-waveform ${clip.type==='video'?'on-video':''}`} style={{left:start,width:visible,height,bottom:heightMode==='normal'?1:0}} title={error||'Source audio waveform'} data-waveform-state={error?'error':data?'ready':'loading'}>
    {data?<canvas ref={canvas} style={{width:visible,height}}/>:<span className="waveform-status">{error?'Waveform unavailable':'Analyzing audio…'}</span>}
  </div>;
}
