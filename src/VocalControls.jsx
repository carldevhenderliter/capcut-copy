import React,{useEffect,useRef,useState} from 'react';
import vocal from '../electron/vocal.cjs';
export default function VocalControls({clip,asset,onApply,onPatch,NumberField,busy}){
 const [draft,setDraft]=useState(()=>vocal.settings(clip.vocal?.settings)),[message,setMessage]=useState(''),[working,setWorking]=useState(false),[percent,setPercent]=useState(0);
 const [autoApply,setAutoApply]=useState(true),[pending,setPending]=useState(false),applying=useRef(false),applyLatest=useRef();
 useEffect(()=>{setDraft(vocal.settings(clip.vocal?.settings));setPending(false);setMessage('');},[clip.id,clip.vocal?.settings]);
 useEffect(()=>window.desktop?.onProcessingProgress?.(p=>{if(p.phase==='Applying vocal filters')setPercent(p.percent||0);}),[]);
 const presetId=Object.keys(vocal.presets).find(id=>JSON.stringify(vocal.settings(vocal.presets[id].settings))===JSON.stringify(draft))||'';
 const edit=value=>{setDraft(value);setPending(true);setMessage('');};
 const loadPreset=id=>edit(vocal.settings(vocal.presets[id]?.settings));
 const change=(key,value)=>edit(s=>({...s,[key]:value}));
 const dirty=JSON.stringify(draft)!==JSON.stringify(vocal.settings(clip.vocal?.settings));
 const invalid=vocal.needsRender({...clip,vocal:clip.vocal?{...clip.vocal,bypass:false}:null},asset);
 const apply=async()=>{if(applying.current||busy)return;applying.current=true;setPending(false);setWorking(true);setPercent(0);setMessage('');try{await onApply(draft);setMessage('');}catch(e){setMessage(e.message+' Click Apply to retry.');}finally{applying.current=false;setWorking(false);}};
 applyLatest.current=apply;
 useEffect(()=>{if(!autoApply||!pending||!dirty||busy||working)return;const timer=setTimeout(()=>applyLatest.current(),600);return()=>clearTimeout(timer);},[autoApply,pending,dirty,draft,busy,working]);
 const canApply=dirty||invalid||(clip.vocal?.bypass&&vocal.filters(draft).length>0);
 const engine=draft.useResemble?'Resemble':'Basic';
 const status=working?`${draft.enhanceSpeech?'Applying '+engine:'Updating voice'}… ${Math.round(percent)}%`:message?message:dirty?(autoApply&&pending?'Changes will apply automatically…':'Changes are not applied. Click Apply to hear them.'):clip.vocal?.bypass?'Bypassed · playing original audio':vocal.activeRender(clip,asset)?`${draft.enhanceSpeech?engine+' active':'Voice effects active'} · ready for playback and export`:'Original audio · no active effects';
 const toggle=(key,label)=><label className="vocal-toggle"><input type="checkbox" aria-label={label} checked={draft[key]} onChange={e=>change(key,e.target.checked)}/>{label}</label>;
 const number=(key,label,suffix,step=1)=>{const [min,max]=vocal.limits[key];return <NumberField label={label} value={draft[key]} min={min} max={max} step={step} suffix={suffix} onChange={v=>change(key,v)}/>;};
 return <div className="vocal-controls"><h3>Voice effects & EQ</h3><p className="muted">Choose a preset or adjust a setting. Changes apply after a short pause; playback switches to the updated voice when ready.</p>
 <label className="vocal-toggle"><input type="checkbox" aria-label="Automatically apply voice changes" checked={autoApply} onChange={e=>setAutoApply(e.target.checked)}/>Automatically apply changes</label>
 <p className={message||invalid?'error-message':'voice-effect-status'} role="status">{status}</p>
 {working&&<div className="vocal-progress"><progress aria-label="Voice processing progress" value={percent} max="100"/><button className="secondary" onClick={()=>window.desktop.cancelProcessing()}>Cancel vocal processing</button></div>}
 <fieldset disabled={!!busy||working||(!asset?.hasAudio&&clip.type!=='audio')}>
 <div className="speech-enhancer">
  {toggle('enhanceSpeech','Enhance speech')}
  <div className="speech-engines" role="group" aria-label="Speech enhancement engine">
   {['Basic','Resemble'].map(name=><button key={name} type="button"
    aria-pressed={draft.enhanceSpeech&&engine===name}
    onClick={()=>edit(s=>({...s,enhanceSpeech:true,useResemble:name==='Resemble'}))}>{name}</button>)}
  </div>
  {draft.enhanceSpeech&&<label className="speech-strength"><span>{draft.useResemble?'Denoise strength':'Strength'} <output>{draft.speechStrength}%</output></span>
   <input type="range" min="1" max="100" aria-label="Speech enhancement strength" aria-valuetext={draft.speechStrength+'%'} value={draft.speechStrength} onChange={e=>change('speechStrength',Number(e.target.value))}/>
  </label>}
  <p className="muted">{!draft.enhanceSpeech?'Choose a local enhancer for mono speech.':draft.useResemble?'Restores vocal detail and reduces noise. Processes the full source and may take several minutes. Mono output.':'Fast noise reduction and voice leveling. Mono output.'}</p>
 </div>
 <div className="voice-effect-presets">{['deep','studio','deepStudio'].map(id=><button key={id} className={presetId===id?'selected':''} aria-pressed={presetId===id} onClick={()=>loadPreset(id)}><strong>{vocal.presets[id].label}</strong><span>{vocal.presets[id].description}</span></button>)}</div>
 <label className="number-field"><span>Voice preset</span><select aria-label="Voice preset" value={presetId} onChange={e=>loadPreset(e.target.value)}><option value="" disabled>Choose preset…</option>{Object.entries(vocal.presets).map(([id,p])=><option key={id} value={id}>{p.label}</option>)}</select></label>
 <details open><summary>Voice pitch</summary>{toggle('pitchEnabled','Change voice pitch')}{draft.pitchEnabled&&<><label className="voice-pitch-slider"><span>Deeper</span><input type="range" aria-label="Voice pitch" min="-12" max="12" step="0.5" value={draft.semitones} onChange={e=>change('semitones',Number(e.target.value))}/><span>Higher</span></label>{number('semitones','Pitch shift','semitones',.5)}</>}<p className="muted">Lower pitch deepens your voice without changing clip length. Small shifts sound more natural.</p></details>
 <button className="primary voice-effect-apply" disabled={!canApply} onClick={apply}>Apply voice effect</button>
 <details open><summary>Equalizer</summary>{toggle('eqEnabled','Enable EQ')}{draft.eqEnabled&&<div className="vocal-eq">{vocal.bands.map((hz,i)=><NumberField key={hz} label={`EQ ${hz>=1000?hz/1000+' kHz':hz+' Hz'}`} value={draft.eq[i]} min={-18} max={18} step={.5} suffix="dB" onChange={v=>edit(s=>({...s,eq:s.eq.map((g,j)=>j===i?v:g)}))}/>)}</div>}</details>
 <details open><summary>Noise cleanup</summary>{toggle('denoise','Denoise')}{draft.denoise&&<>{number('reduction','Noise reduction','dB')}{number('noiseFloor','Noise floor','dB')}{toggle('trackNoise','Adapt to changing noise')}<p className="muted">Reduces steady hiss and room noise. High reduction can soften speech.</p></>}{toggle('highpass','Remove low rumble')}{draft.highpass&&number('cutoff','Rumble cutoff','Hz')}{toggle('lowpass','High-cut filter')}{draft.lowpass&&number('ceiling','High-cut frequency','Hz',100)}</details>
 <details><summary>Vocal dynamics</summary>{toggle('limiter','Studio peak limiter')}{draft.limiter&&number('ceilingDb','Limiter ceiling','dB',.5)}{toggle('deesser','De-esser')}{draft.deesser&&number('deess','De-esser strength','%')}{toggle('compressor','Compressor')}{draft.compressor&&<>{number('threshold','Compressor threshold','dB')}{number('ratio','Compression ratio',':1',.5)}{number('attack','Compressor attack','ms')}{number('release','Compressor release','ms')}{number('makeup','Makeup gain','dB',.5)}</>}{toggle('gate','Noise gate')}{draft.gate&&<>{number('gateThreshold','Gate threshold','dB')}{number('gateRelease','Gate release','ms')}<p className="muted">Lowers quiet background noise between spoken phrases.</p></>}</details>
 <div className="vocal-actions"><button className="primary" disabled={!canApply} onClick={apply}>Apply vocal filters</button><button className="secondary" onClick={()=>{setPending(false);setDraft(vocal.settings());onPatch({vocal:null});setMessage('');}}>Reset filters</button></div>
 {clip.vocal&&<label className="vocal-toggle"><input aria-label="Bypass vocal filters" type="checkbox" checked={!!clip.vocal.bypass} onChange={e=>onPatch({vocal:{...clip.vocal,bypass:e.target.checked}})}/>Bypass vocal filters · hear original</label>}
 </fieldset>
 {invalid&&<p className="error-message">Source changed or processed audio is missing. Apply filters again, or bypass to hear the original.</p>}
 </div>;
}
