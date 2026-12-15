import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {GripVertical,Pause,Play,Square,SlidersHorizontal,Mic,Volume2,MonitorSpeaker,Subtitles,RectangleHorizontal,EyeOff} from 'lucide-react';
import './recorder-panel.css';

const send=window.recorder.command;
function Switch({icon:Icon,name,label,value,disabled,hint,detail}){
  return <button className="switch" role="switch" aria-checked={value} disabled={disabled}
    onClick={()=>send(name)}><Icon size={16}/>{label}{(disabled||detail)&&<small title={disabled?hint:detail}>{disabled?hint:detail}</small>}<i/></button>;
}
function Panel(){
  const [state,setState]=useState(null),[expanded,setExpanded]=useState(false);
  useEffect(()=>window.recorder.subscribe(setState),[]);
  function expand(open){
    setExpanded(open);
    send(open?'expand':'collapse');
  }
  useEffect(()=>{
    const escape=e=>{if(e.key==='Escape')expand(false);};
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[]);
  if(!state)return null;
  const {phase,seconds,playing,canPlay,mic,system,sound,captions,hasCaptions,theater,fullscreen}=state;
  const paused=phase==='paused',waiting=phase==='countdown';
  const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  const recordAction=paused?'Resume':'Pause',playerAction=playing?'Pause edit':'Play edit';
  return <main className={phase}>
    <header>
      <div className="drag" title="Drag recording controls">
        <GripVertical size={16}/><i/>
        <div><b>{waiting?'Starting in':paused?'Paused':'Recording'}</b><time>{waiting?seconds+'s':time}</time></div>
      </div>
      <button className="pause" disabled={waiting} aria-label={recordAction+' recording'} onClick={()=>send(paused?'resume':'pause')}>
        {paused?<Play size={14} fill="currentColor"/>:<Pause size={14} fill="currentColor"/>}{recordAction}
      </button>
      <button className="stop" aria-label={waiting?'Cancel countdown':'Stop recording'} onClick={()=>send('stop')}><Square size={12} fill="currentColor"/>{waiting?'Cancel':'Stop'}</button>
      <button className="edit" aria-label={playerAction} disabled={!canPlay} onClick={()=>send('play')}>
        {playing?<Pause size={13}/>:<Play size={13}/>} {playerAction}
      </button>
      <button title="Recording settings" aria-label="Recording settings" aria-expanded={expanded} onClick={()=>expand(!expanded)}><SlidersHorizontal size={17}/></button>
    </header>
    {expanded&&<section>
      <Switch icon={Mic} name="mic" label="Microphone" detail={state.micLabel} value={mic} disabled={!state.hasMic} hint="Enable before recording"/>
      <Switch icon={MonitorSpeaker} name="system" label="System audio" value={system} disabled={!state.hasSystem} hint="Share before recording"/>
      <hr/>
      <Switch icon={Volume2} name="sound" label="Edit playback sound" value={sound} disabled={!canPlay} hint="Timeline empty"/>
      <Switch icon={Subtitles} name="captions" label="Preview captions" value={captions&&hasCaptions} disabled={!hasCaptions} hint="No captions"/>
      <Switch icon={RectangleHorizontal} name="theater" label="Theater mode" value={theater} disabled={fullscreen} hint="Exit fullscreen first"/>
      <footer><button onClick={()=>{expand(false);send('hide');}}><EyeOff size={15}/>Hide controls</button><small>Reopen from the editor’s title bar</small></footer>
    </section>}
  </main>;
}
createRoot(document.getElementById('root')).render(<Panel/>);
