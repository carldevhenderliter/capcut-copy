import React,{useEffect,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react';
import {Headphones,Mic,Play,Square} from 'lucide-react';

const preference='capcut-copy.screen-mic.v1';
const stopTracks=input=>input?.getTracks().forEach(t=>t.stop());
function problem(e){
  if(e.name==='NotAllowedError')return 'Allow CapCut Copy in System Settings → Privacy & Security → Microphone, then try again.';
  if(['NotFoundError','OverconstrainedError'].includes(e.name))return 'That microphone is unavailable. Connect it or choose another input.';
  if(e.name==='NotReadableError')return 'Could not open the microphone. Check its connection and try again.';
  return e.message||'Microphone unavailable.';
}

export default function ScreenMicrophone({control,onReady}){
  const [device,setDevice]=useState(()=>{try{return localStorage.getItem(preference)||'';}catch{return '';}});
  const [devices,setDevices]=useState([]),[retry,setRetry]=useState(0);
  const [status,setStatus]=useState('opening'),[error,setError]=useState('');
  const [monitor,setMonitor]=useState(false),[sample,setSample]=useState(false),[remaining,setRemaining]=useState(5);
  const session=useRef(null),meter=useRef(null),audio=useRef(null);
  const ready=status==='ready',testing=status==='testing',playing=status==='playing';
  useLayoutEffect(()=>{onReady(ready||playing);},[ready,playing,onReady]);

  function clearSample(s){
    clearInterval(s.timer);
    if(s.rec){
      s.rec.onstop=s.rec.onerror=s.rec.ondataavailable=null;
      if(s.rec.state!=='inactive')s.rec.stop();
      s.rec=null;
    }
    s.audio.pause();s.audio.removeAttribute('src');
    if(s.url)URL.revokeObjectURL(s.url);
    s.url=null;
  }
  function dispose(s){
    if(session.current!==s)return;
    session.current=null;
    clearSample(s);
    cancelAnimationFrame(s.frame);
    s.source?.disconnect();
    s.ctx?.close().catch(()=>{});
    stopTracks(s.input);
  }
  // Transfer the tested stream into the take without reopening the default input.
  useImperativeHandle(control,()=>({take(){
    const s=session.current,stream=s?.input;
    if(!(ready||playing)||stream?.getAudioTracks()[0]?.readyState!=='live')return null;
    stream.getAudioTracks()[0].onended=null;
    s.input=null;
    dispose(s);
    return stream;
  }}));

  useEffect(()=>{
    let alive=true,revision=0;
    async function refresh(){
      const seq=++revision;
      try{
        const list=await navigator.mediaDevices.enumerateDevices();
        if(alive&&revision===seq)setDevices(list.filter(d=>d.kind==='audioinput'&&d.deviceId));
      }catch{/* The default input can still work without a device list. */}
    }
    refresh();
    navigator.mediaDevices.addEventListener('devicechange',refresh);
    const s=session.current={audio:audio.current};
    setStatus('opening');setMonitor(false);setSample(false);setError('');
    meter.current.value=0;
    function fail(message){
      if(session.current!==s)return;
      dispose(s);setStatus('failed');setMonitor(false);setSample(false);
      setError(message);meter.current.value=0;refresh();
    }
    async function open(){
      try{
        if(!await window.desktop.microphoneAccess())throw new DOMException('Denied','NotAllowedError');
        if(session.current!==s)return;
        const input=await navigator.mediaDevices.getUserMedia({audio:device?{deviceId:{exact:device}}:true,video:false});
        if(session.current!==s){stopTracks(input);return;}
        s.input=input;
        const track=input.getAudioTracks()[0];
        if(track?.readyState!=='live')throw new Error('No active microphone. Choose another input.');
        track.onended=()=>fail('Microphone disconnected. Reconnect it or select another input.');
        refresh();
        const ctx=s.ctx=new AudioContext();
        await ctx.resume();
        if(session.current!==s)return;
        const source=s.source=ctx.createMediaStreamSource(input),meterNode=ctx.createAnalyser();
        meterNode.fftSize=1024;source.connect(meterNode);
        const data=new Float32Array(meterNode.fftSize);
        function update(){
          if(session.current!==s)return;
          meterNode.getFloatTimeDomainData(data);
          let peak=0;
          for(const n of data)peak=Math.max(peak,Math.abs(n));
          meter.current.value=Math.max(meter.current.value*.9,1+20*Math.log10(Math.max(.001,peak))/60);
          s.frame=requestAnimationFrame(update);
        }
        update();setStatus('ready');
        try{localStorage.setItem(preference,device);}catch{}
      }catch(e){fail(problem(e));}
    }
    open();
    return ()=>{
      alive=false;dispose(s);
      navigator.mediaDevices.removeEventListener('devicechange',refresh);
    };
  },[device,retry]);

  function listen(enabled){
    const s=session.current;
    if(!s?.source||enabled===monitor)return;
    if(enabled)s.source.connect(s.ctx.destination);
    else s.source.disconnect(s.ctx.destination);
    setMonitor(enabled);
  }
  function test(){
    const s=session.current;
    if(testing){
      if(s.rec?.state==='recording')s.rec.stop();
      return;
    }
    if(!s?.input||!ready)return;
    listen(false);clearSample(s);setSample(false);setError('');
    function failed(){
      if(session.current!==s)return;
      clearSample(s);setStatus('ready');setError('Could not capture a test. Try speaking for a little longer.');
    }
    try{
      const chunks=[];
      const rec=s.rec=new MediaRecorder(s.input,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000});
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      rec.onerror=failed;
      rec.onstop=()=>{
        if(session.current!==s)return;
        clearInterval(s.timer);s.rec=null;
        if(!chunks.length){failed();return;}
        s.url=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType}));
        s.audio.src=s.url;setSample(true);setStatus('ready');
      };
      rec.start();setStatus('testing');setRemaining(5);
      const end=performance.now()+5000;
      s.timer=setInterval(()=>{
        const left=Math.ceil((end-performance.now())/1000);
        if(left>0)setRemaining(left);
        else if(rec.state==='recording')rec.stop();
      },100);
    }catch{failed();}
  }
  async function replay(){
    const s=session.current;
    if(!s?.url)return;
    if(playing){s.audio.pause();setStatus('ready');return;}
    listen(false);setError('');setStatus('playing');
    try{s.audio.currentTime=0;await s.audio.play();}
    catch{if(session.current===s){setStatus('ready');setError('Could not play the microphone test. Try another sample.');}}
  }

  const defaultMic=devices.find(d=>d.deviceId==='default');
  const options=devices.filter(d=>!['default','communications'].includes(d.deviceId));
  return <div className="mic-check">
    <select aria-label="Microphone input" value={device} onChange={e=>{onReady(false);setDevice(e.target.value);}}>
      <option value="">{defaultMic?.label||'System default microphone'}</option>
      {device&&!options.some(d=>d.deviceId===device)&&<option disabled value={device}>{status==='failed'?'Unavailable microphone':'Selected microphone'}</option>}
      {options.map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||'Microphone '+(i+1)}</option>)}
    </select>
    <meter ref={meter} min="0" max="1" aria-label="Microphone level"/>
    <div className="mic-actions">
      {status==='failed'?<button className="secondary" onClick={()=>setRetry(v=>v+1)}>Retry</button>:
      <button className="secondary mic-test" onClick={test} disabled={!ready&&!testing}>
        {testing?<Square size={12} fill="currentColor"/>:<Mic size={13}/>}
        {testing?'Stop · '+remaining+'s':sample?'Test again':'Test mic · 5s'}
      </button>}
      {sample&&<button className="secondary mic-replay" onClick={replay}>{playing?<Square size={12}/>:<Play size={12}/>}{playing?'Stop':'Play test'}</button>}
      <button className="secondary mic-listen" disabled={!ready} aria-pressed={monitor} onClick={()=>listen(!monitor)}><Headphones size={14}/>{monitor?'Stop listening':'Listen live'}</button>
    </div>
    <audio ref={audio} aria-label="Microphone test playback" onEnded={()=>setStatus('ready')}/>
    {error?<small role="alert">{error}</small>:<small role="status">{status==='opening'?'Connecting microphone…':testing?'Speak now. This test stays out of your project.':monitor?'Monitoring live. This stops when you choose a screen.':'Use headphones for live listening to avoid feedback.'}</small>}
  </div>;
}
