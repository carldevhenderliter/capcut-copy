import React, {useEffect, useRef, useState} from 'react';
import {Mic, Square, X} from 'lucide-react';
import {timecode} from './model.js';

const micError = e => e.name === 'NotAllowedError' ? 'Microphone access was denied. Enable CapCut Copy in System Settings → Privacy & Security → Microphone, then restart the app.' : e.name === 'NotFoundError' ? 'No microphone found. Connect a microphone and try again.' : e.name === 'NotReadableError' ? 'The microphone is unavailable. Check its connection or close another app using it.' : e.message;

export default function Voiceover({start, fps, onStart, onStop, onSave, onClose}) {
  const [phase, setPhase] = useState('idle'), [devices, setDevices] = useState([]), [device, setDevice] = useState(''), [name, setName] = useState('Voice-over'), [error, setError] = useState(''), [elapsed, setElapsed] = useState(0), [count, setCount] = useState(3), [countdown, setCountdown] = useState(true), [mute, setMute] = useState(true), [level, setLevel] = useState(0), [take, setTake] = useState(null);
  const live = useRef(true), stream = useRef(), context = useRef(), recorder = useRef(), timer = useRef(), frame = useRef(), cancelWait = useRef(), url = useRef(), audio = useRef(), state = useRef(phase), savedAsset = useRef();
  const changePhase = value => {state.current = value; setPhase(value);};
  const release = () => {clearInterval(timer.current);cancelAnimationFrame(frame.current);cancelWait.current?.();cancelWait.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;context.current?.close().catch(()=>{});context.current=null;};
  useEffect(()=>{live.current=true;const refresh=()=>navigator.mediaDevices?.enumerateDevices().then(list=>{if(live.current)setDevices(list.filter(d=>d.kind==='audioinput'));}).catch(()=>{});refresh();navigator.mediaDevices?.addEventListener('devicechange',refresh);return()=>{live.current=false;recorder.current?.state==='recording'&&recorder.current.stop();release();if(url.current)URL.revokeObjectURL(url.current);navigator.mediaDevices?.removeEventListener('devicechange',refresh);};},[]);
  const enable = async () => {
    changePhase('requesting');setError('');
    try {
      if (!await window.desktop.microphoneAccess()) throw Object.assign(new Error(),{name:'NotAllowedError'});
      if (!live.current) return false;
      const input = await navigator.mediaDevices.getUserMedia({audio:{...(device?{deviceId:{exact:device}}:{}),channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
      if (!live.current) {input.getTracks().forEach(t=>t.stop());return false;}
      stream.current=input;
      const ctx = new AudioContext();context.current=ctx;await ctx.resume();
      if(!live.current)return false;
      const meter=ctx.createAnalyser();meter.fftSize=1024;ctx.createMediaStreamSource(input).connect(meter);const samples=new Float32Array(meter.fftSize);
      const tick=()=>{meter.getFloatTimeDomainData(samples);const peak=samples.reduce((m,n)=>Math.max(m,Math.abs(n)),0);setLevel(Math.max(0,(20*Math.log10(Math.max(peak,.001))+60)/60));frame.current=requestAnimationFrame(tick);};tick();
      setDevices((await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'));
      input.getAudioTracks()[0].onended=()=>{if(!live.current)return;setError('Microphone disconnected. Your captured audio can still be kept.');if(recorder.current?.state==='recording')stop();else{release();changePhase('idle');}};
      changePhase('ready');return true;
    } catch(e) {release();if(live.current){setError(micError(e));changePhase('idle');}return false;}
  };
  const stop = () => {
    if(state.current!=='recording')return;
    changePhase('stopping');clearInterval(timer.current);onStop();if(recorder.current.state!=='inactive')recorder.current.stop();
  };
  const record = async () => {
    if(!['idle','ready'].includes(state.current))return;
    if(!stream.current&&!await enable())return;
    setError('');setElapsed(0);
    if(countdown){changePhase('countdown');for(let n=3;n>0;n--){setCount(n);const proceed=await new Promise(resolve=>{const id=setTimeout(()=>{cancelWait.current=null;resolve(true);},1000);cancelWait.current=()=>{clearTimeout(id);resolve(false);};});if(!proceed||!live.current)return;}}
    try {
      const chunks=[], mimeType=['audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));
      const rec=new MediaRecorder(stream.current,{...(mimeType?{mimeType}:{}),audioBitsPerSecond:128000});recorder.current=rec;let size=0;
      rec.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);size+=e.data.size;if(size>60*1024*1024&&state.current==='recording'){setError('Recording stopped at the size limit.');stop();}}};
      rec.onerror=e=>{setError(e.error?.message||'Recording was interrupted.');if(state.current==='recording')stop();};
      rec.onstop=()=>{release();onStop();if(!live.current)return;setLevel(0);const blob=new Blob(chunks,{type:rec.mimeType});if(!blob.size){setError('No audio was captured. Try recording again.');changePhase('idle');return;}url.current=URL.createObjectURL(blob);setTake({blob,url:url.current});changePhase('review');};
      rec.start(250);changePhase('recording');const began=performance.now();onStart(mute);timer.current=setInterval(()=>{const seconds=(performance.now()-began)/1000;setElapsed(seconds);if(seconds>=1800)stop();},100);
    } catch(e) {release();onStop();setError(micError(e));changePhase('idle');}
  };
  const discard = () => {audio.current?.pause();if(url.current)URL.revokeObjectURL(url.current);url.current=null;savedAsset.current=null;setTake(null);setElapsed(0);setError('');setLevel(0);changePhase('idle');};
  const save = async () => {audio.current?.pause();changePhase('saving');setError('');try{const asset=savedAsset.current||await window.desktop.saveVoiceover(new Uint8Array(await take.blob.arrayBuffer()),name);savedAsset.current=asset;await onSave({...asset,name:(name.trim()||'Voice-over')+'.wav'});}catch(e){setError(e.message);changePhase('review');}};
  const cancelCountdown=()=>{release();setLevel(0);changePhase('idle');};
  const close=()=>{if(['recording','stopping','saving'].includes(state.current))return;onStop();release();onClose();};
  const configuring=['idle','ready'].includes(phase);
  return <div className="modal-backdrop voiceover-backdrop"><section className="modal voiceover-modal" role="dialog" aria-modal="true" aria-labelledby="voiceover-title" onKeyDown={e=>{if(e.key==='Tab'){const controls=[...e.currentTarget.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),audio[controls]')];const first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}if(e.key==='Escape'){e.stopPropagation();if(phase==='countdown')cancelCountdown();else if(!take)close();}}}>
    <div className="modal-header"><h2 id="voiceover-title"><Mic size={20}/> Record voice-over</h2><button className="icon-button" aria-label={take?'Discard take and close':'Close voice-over'} disabled={['recording','stopping','saving'].includes(phase)} onClick={close}><X size={18}/></button></div>
    <p className="muted">Starts at {timecode(start,fps)} · Added to a free audio track</p>
    <label className="modal-field">Take name<input autoFocus aria-label="Voice-over name" value={name} maxLength={80} disabled={!configuring&&phase!=='review'} onChange={e=>setName(e.target.value)}/></label>
    <label className="modal-field">Microphone<select aria-label="Microphone" value={device} disabled={!configuring} onChange={e=>{release();setLevel(0);changePhase('idle');setDevice(e.target.value);}}><option value="">System default microphone</option>{devices.filter(d=>d.deviceId&&d.deviceId!=='default').map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||`Microphone ${i+1}`}</option>)}</select></label>
    <div className="voiceover-meter" role="meter" aria-label="Microphone input level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level*100)}><i style={{width:`${level*100}%`,background:level>.98?'#ff6868':undefined}}/></div>
    <div className="voiceover-options"><label><input type="checkbox" checked={countdown} disabled={!configuring} onChange={e=>setCountdown(e.target.checked)}/> 3-second countdown</label><label><input type="checkbox" checked={mute} disabled={!configuring} onChange={e=>setMute(e.target.checked)}/> Mute timeline while recording</label></div>
    <p className="muted">Video plays while you record. Use headphones if timeline audio is on. Takes can be up to 30 minutes.</p>
    <div className={`voiceover-clock ${phase==='recording'?'recording':''}`} role="status">{phase==='countdown'?count:timecode(elapsed,fps)}<small>{({idle:'Microphone off',requesting:'Waiting for microphone access…',ready:'Microphone ready',countdown:'Get ready…',recording:'Recording',stopping:'Finishing take…',review:'Listen back or record another take',saving:'Saving voice-over…'})[phase]}</small></div>
    {take&&<audio ref={audio} controls src={take.url} aria-label="Voice-over playback"/>}
    {error&&<p className="error-message" role="alert">{error}</p>}
    <div className="modal-footer">{phase==='idle'&&<button className="secondary" onClick={enable}>Enable microphone</button>}{configuring&&<button className="primary" onClick={record}><Mic size={15}/> Record</button>}{phase==='countdown'&&<button className="secondary" onClick={cancelCountdown}>Cancel countdown</button>}{phase==='recording'&&<button className="voiceover-stop" onClick={stop}><Square size={15}/> Stop recording</button>}{phase==='review'&&<><button className="secondary" onClick={discard}>Discard and re-record</button><button className="primary" onClick={save}>Add to timeline</button></>}</div>
  </section></div>;
}
