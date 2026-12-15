import React,{useEffect,useLayoutEffect,useImperativeHandle,useRef,useState} from 'react';
import {Monitor,Mic,Volume2,FolderOpen,X,Plus} from 'lucide-react';
import ScreenMicrophone from './ScreenMicrophone.jsx';
import {timecode} from './model.js';
import {recorderOptions,screenWriter} from './screen-recording.js';
const api=window.desktop;
const stopTracks=stream=>stream?.getTracks().forEach(t=>t.stop());
const stopKeys=navigator.platform.includes('Mac')?'⌘ ⇧ 2':'Ctrl Shift 2';
const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(n=>String(n).padStart(2,'0')).join(':');

export default function ScreenRecorder({start,fps,timeline,onKeep,onClose,controls,onLive,
  canPlay,playing,play,setPlaying,muted,setMuted,hasCaptions,captions,toggleCaptions,theater,toggleTheater,fullscreen}){
  const [phase,setPhase]=useState('setup'),[mic,setMic]=useState(false),[system,setSystem]=useState(false);
  const [rate,setRate]=useState(30),[minimize,setMinimize]=useState(false),[countdown,setCountdown]=useState(true);
  const [seconds,setSeconds]=useState(0),[autoplay,setAutoplay]=useState(false);
  const microphone=useRef(null),[micReady,setMicReady]=useState(false);
  const [micOn,setMicOn]=useState(false),[systemOn,setSystemOn]=useState(false);
  const live=['countdown','recording','paused'].includes(phase);
  const latest=useRef(null);
  const [asset,setAsset]=useState(null),[error,setError]=useState('');
  const ref=useRef({phase:'setup'}),dialog=useRef(null),video=useRef(null);
  const change=p=>{ref.current.phase=p;setPhase(p);};
  useImperativeHandle(controls,()=>({stop}));
  useLayoutEffect(()=>{
    const el=dialog.current;
    if(live){
      el.close();
      document.activeElement?.blur();
    }else if(!el.open)el.showModal();
    onLive(live);
  },[live]);
  useEffect(()=>{
    if(!live||phase==='countdown'&&!seconds)return;
    api.screenStatus(ref.current.id,{phase,seconds,playing,canPlay,hasMic:mic,hasSystem:system,micLabel:ref.current.mic?.getAudioTracks()[0]?.label,
      mic:micOn,system:systemOn,sound:!muted,hasCaptions,captions,theater,fullscreen});
  },[live,phase,seconds,playing,canPlay,mic,system,micOn,systemOn,muted,hasCaptions,captions,theater,fullscreen]);
  function pause(){
    const s=ref.current;
    if(s.phase!=='recording'||s.recorder.state!=='recording')return;
    s.recorder.pause();
    s.elapsed+=performance.now()-s.began;
    setSeconds(Math.floor(s.elapsed/1000));
    change('paused');
  }
  function resume(){
    const s=ref.current;
    if(s.phase!=='paused'||s.recorder.state!=='paused')return;
    s.recorder.resume();
    s.began=performance.now();
    change('recording');
  }
  function toggleTrack(stream,set){
    const tracks=stream?.getAudioTracks();
    if(!tracks?.length)return;
    const enabled=!tracks[0].enabled;
    for(const track of tracks)track.enabled=enabled;
    set(enabled);
  }
  latest.current={stop,play,playing,command(id,action){
    const s=ref.current;
    if(s.id!==id||!live)return;
    switch(action){
      case 'pause':pause();break;
      case 'resume':resume();break;
      case 'mic':if(mic)toggleTrack(s.mic,setMicOn);break;
      case 'system':if(system)toggleTrack(s.screen,setSystemOn);break;
      case 'play':play();break;
      case 'sound':setMuted(v=>!v);break;
      case 'captions':if(hasCaptions)toggleCaptions();break;
      case 'theater':if(!fullscreen)toggleTheater();break;
    }
  }};
  function release(){
    const s=ref.current;
    clearInterval(s.timer);clearTimeout(s.wait);
    setPlaying(false);setMuted(false);
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    stopTracks(s.screen);stopTracks(s.mic);stopTracks(s.mix);
    s.context?.close().catch(()=>{});
    s.screen=s.mic=s.mix=s.context=null;
  }
  async function abort(message){
    const s=ref.current;
    change('finishing');release();
    if(s.id){const id=s.id;s.id=null;try{await api.finishScreen(id,true);}catch(e){message=e.message;}}
    change('setup');setError(message||'');
  }
  function stop(){
    const s=ref.current;
    if(s.phase==='choosing'){s.cancelStart=true;return;}
    if(s.phase==='countdown'){abort();return;}
    if(s.phase!=='recording'&&s.phase!=='paused')return;
    change('finishing');clearInterval(s.timer);
    if(s.recorder.state!=='inactive')s.recorder.stop();
    release();
  }
  useEffect(()=>{
    const unsubscribe=api.onScreenStop(()=>latest.current.stop());
    const commands=api.onScreenCommand((id,action)=>latest.current.command(id,action));
    return ()=>{unsubscribe();commands();release();};
  },[]);
  function begin(rec,writer){
    const s=ref.current;
    if(s.screen?.getVideoTracks()[0]?.readyState!=='live'){abort('The selected source closed before recording began.');return;}
    rec.ondataavailable=e=>writer.push(e.data);
    rec.onerror=e=>{setError(e.error?.message||'Screen recording interrupted.');stop();};
    rec.onstop=async()=>{
      change('finishing');release();
      try{
        const saved=await writer.finish();
        setAsset(saved);change('review');
      }catch(e){setError(e.message);change('setup');}
      finally{s.id=null;s.recorder=null;}
    };
    try{
      rec.start(1000);change('recording');
      s.elapsed=0;s.began=performance.now();setSeconds(0);
      if(autoplay&&canPlay&&!latest.current.playing)latest.current.play();
      s.timer=setInterval(()=>{
        if(s.phase==='recording')setSeconds(Math.floor((s.elapsed+performance.now()-s.began)/1000));
      },200);
    }catch(e){abort(e.message);}
  }
  async function choose(){
    const s=ref.current;
    if(s.phase!=='setup')return;
    if(mic){
      s.mic=microphone.current?.take();
      if(!s.mic){setError('Choose a connected microphone or turn off Microphone.');return;}
      setMicReady(false);
    }
    s.cancelStart=false;setSeconds(0);setError('');change('choosing');
    try{
      if(!api.prepareScreenPicker())throw Error('A recording is already in progress.');
      s.screen=await navigator.mediaDevices.getDisplayMedia({
        video:{width:{ideal:1920,max:3840},height:{ideal:1080,max:2160},frameRate:{ideal:rate,max:rate}},
        audio:system,systemAudio:system?'include':'exclude'
      });
      const picture=s.screen.getVideoTracks()[0];
      if(!picture)throw Error('Choose a screen or window with video.');
      const audio=system?s.screen.getAudioTracks():[];
      if(system&&!audio.length)throw Error('The picker did not share sound. Choose a display with audio sharing enabled, or turn off System audio.');
      if(mic){
        if(s.mic.getAudioTracks()[0]?.readyState!=='live')throw Error('Microphone disconnected. Select another input or turn off Microphone.');
        audio.push(...s.mic.getAudioTracks());
      }
      const output=new MediaStream([picture]);
      if(audio.length>1){
        const ctx=s.context=new AudioContext({sampleRate:48000});
        await ctx.resume();
        const dest=ctx.createMediaStreamDestination();
        for(const track of audio)ctx.createMediaStreamSource(new MediaStream([track])).connect(dest);
        s.mix=dest.stream;output.addTrack(s.mix.getAudioTracks()[0]);
      }else if(audio.length)output.addTrack(audio[0]);
      const rec=s.recorder=new MediaRecorder(output,recorderOptions(!!audio.length,rate));
      const session=await api.startScreen();
      s.id=session.id;setMicOn(mic);setSystemOn(system);
      if(s.cancelStart){await abort();return;}
      const writer=screenWriter(api,s.id,e=>{setError(e.message);stop();});
      picture.onended=stop;
      for(const track of audio)track.onended=()=>{setError('An audio source disconnected.');stop();};
      if(minimize)api.windowAction('minimize');
      if(countdown){
        change('countdown');let n=3;setSeconds(n);
        const tick=()=>{if(--n===0)begin(rec,writer);else{setSeconds(n);s.wait=setTimeout(tick,1000);}};
        s.wait=setTimeout(tick,1000);
      }else{
        // Close the dialog before capture, even with the countdown off.
        change('countdown');setSeconds(0);
        s.wait=setTimeout(()=>begin(rec,writer),100);
      }
    }catch(e){
      const issue=e.name==='NotAllowedError'?'Sharing was cancelled or denied. Choose a source again, or check System Settings → Privacy & Security → Screen & System Audio Recording.':e.message;
      await abort(issue);
    }
  }
  function keep(place){
    video.current?.pause();
    try{onKeep(asset,place);}catch(e){setError(e.message);}
  }
  const review=phase==='review',setup=phase==='setup';
  const close=()=>{if(ref.current.phase==='setup')onClose();else if(ref.current.phase==='review')keep(false);};
  return <dialog ref={dialog} className="screen-recorder" aria-label="Record screen" onCancel={e=>{e.preventDefault();close();}} onKeyDown={e=>e.stopPropagation()}>
    <header><Monitor size={17}/><strong>{review?'Review screen recording':'Record screen'}</strong>
      {(setup||review)&&<button aria-label={review?'Close and keep in Media':'Close screen recorder'} onClick={close}><X size={16}/></button>}
    </header>
    {setup&&<>
      <p>Enable audio here, then mute or unmute it from the floating bar.</p>
      <div className="screen-options">
        <label><Mic size={15}/>Microphone<input type="checkbox" checked={mic} onChange={e=>{setMicReady(false);setMic(e.target.checked);}}/></label>
        {mic&&<ScreenMicrophone control={microphone} onReady={setMicReady}/>}
        <label><Volume2 size={15}/>System audio<input type="checkbox" checked={system} onChange={e=>setSystem(e.target.checked)}/></label>
        <label>Frame rate<select aria-label="Recording frame rate" value={rate} onChange={e=>setRate(+e.target.value)}><option value="30">30 fps</option><option value="60">60 fps</option></select></label>
        <label>3-second countdown<input type="checkbox" checked={countdown} onChange={e=>setCountdown(e.target.checked)}/></label>
        <label>Play edit when recording starts<input type="checkbox" disabled={!canPlay} checked={autoplay} onChange={e=>setAutoplay(e.target.checked)}/></label>
        <label>Minimize editor when recording<input type="checkbox" checked={minimize} onChange={e=>setMinimize(e.target.checked)}/></label>
      </div>
      <p>For a clean recording, choose the editor window or drag the floating bar to another screen.</p>
      <p>Stop with <kbd>{stopKeys}</kbd> or click Stop in the recording controls. Takes save to {navigator.platform.includes('Mac')?'Movies':'Videos'} → CapCut Copy.</p>
      <footer><button className="primary" disabled={mic&&!micReady} onClick={choose}><i/>Choose source &amp; record</button></footer>
    </>}
    {phase==='choosing'&&<p role="status">Select a screen or window and approve any requested audio access. Cancel in the picker to go back.</p>}
    {phase==='finishing'&&<p role="status">Finishing screen recording…</p>}
    {review&&<>
      <video ref={video} controls src={asset.url} aria-label="Recorded screen preview"/>
      <p>{asset.width} × {asset.height} · {clock(asset.duration)} · {asset.hasAudio?'With audio':'Video only'}</p>
      <p>Add to <b>{timeline}</b> at <b>{timecode(start,fps)}</b> on a free video layer, or save to Media for later.</p>
      <footer><button className="secondary" onClick={()=>api.screenFolder()} title="Show recordings" aria-label="Show recordings"><FolderOpen size={15}/></button><button className="secondary" onClick={()=>keep(false)}>Keep in Media</button><button className="primary" onClick={()=>keep(true)}><Plus size={14}/>Add to timeline</button></footer>
    </>}
    {error&&<p role="alert">{error}</p>}
  </dialog>;
}
