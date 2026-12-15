import React,{useState,useEffect} from 'react';
import {parseTranscript,parseSubtitles,exportSubtitles,addCaptions,editCaption,splitCaption,mergeCaption} from './captions.js';
import {highlightEnabled,highlightColor,timeWords,syncCaptionWords} from './caption-words.js';
import {locked,tracksFor} from './editing.js';

export default function Captions({project,selected,time,onChange,onSelect,onSeek,NumberField,notify,preview,setPreview,include,setInclude}){
 const [cursor,setCursor]=useState(null),[source,setSource]=useState(selected||''),[language,setLanguage]=useState('auto');
 const [problem,setProblem]=useState('');
 const [busy,setBusy]=useState(false),[phase,setPhase]=useState(''),[format,setFormat]=useState('srt');
 const sources=project.clips.filter(c=>c.type==='audio'||c.type==='video'&&project.assets.find(a=>a.id===c.assetId)?.hasAudio);
 const captions=project.clips.filter(c=>c.caption).sort((a,b)=>a.start-b.start);
 const hiddenTracks=new Set(captions.filter(c=>project.tracks?.[c.track]?.hidden).map(c=>c.track));
 const tracks=tracksFor(project).map((t,index)=>({...t,index,count:sources.filter(c=>c.track===index&&!c.disabled&&!c.muted).length})).filter(t=>t.count>1&&!t.muted);
 const options=[...tracks.map(t=>({id:'track:'+t.index,label:`Whole track · ${t.name} (${t.count} clips)`,track:t.index})),
   ...sources.map(c=>({id:c.id,label:`${c.name} · ${c.start.toFixed(1)}s`,clip:c}))];
 const choice=options.find(o=>o.id===source)||options[0];
 useEffect(()=>{if(sources.some(c=>c.id===selected))setSource(selected);},[selected]);
 useEffect(()=>window.desktop?.onProcessingProgress?.(setPhase),[]);
 const add=async()=>{try{const result=await window.desktop.importSubtitles();if(result)onChange(p=>addCaptions(p,parseSubtitles(result.text)));}catch(e){notify(e.message);}};
 const save=async()=>{try{const file=await window.desktop.exportSubtitles(exportSubtitles(captions,format),format);if(file)notify('Captions exported');}catch(e){notify(e.message);}};
 const highlighting=highlightEnabled(project);
 const timed=captions.filter(c=>c.wordStarts?.length>0).length;
 const transcribe=async(sync=false)=>{
   if(!choice)return;
   setProblem('');setBusy(true);setPhase('Preparing audio…');
   try{
     const c=choice.clip;
     const {text,words,offset,length}=c?{
       ...await window.desktop.transcribe(c.assetId,{in:c.in,length:c.duration*c.speed,speed:c.speed,language,words:true}),
       offset:c.start,length:c.duration
     }:await window.desktop.transcribeTrack(project,choice.track,language);
     const cues=timeWords(parseTranscript(text,length,project.fps),words);
     if(!cues.length)throw new Error('No speech detected. Choose the whole voice-over track or a longer clip with speech.');
     onChange(p=>{
       if(p.clips!==project.clips||p.tracks!==project.tracks||p.assets!==project.assets)throw new Error('The timeline changed. Generate captions again.');
       return sync?syncCaptionWords(p,words,offset,length):addCaptions(p,cues,offset);
     });
     notify(sync?'Synced word highlights to speech':`Added ${cues.length} captions`);
   }catch(e){setProblem(e.message);notify(e.message);}finally{setBusy(false);setPhase('');}
 };
 return <div className="captions-browser"><h3>Captions</h3>
   <div className="caption-options">
     <label><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/> Show in preview</label>
     <label><input type="checkbox" checked={include} onChange={e=>setInclude(e.target.checked)}/> Include in video export</label>
     <p>{include?'Captions appear on the timeline and in the exported video.':preview?'Preview only. Edit captions here. They stay off the timeline and out of the exported video.':'Captions are hidden from the preview, timeline and video export. You can still edit them here.'}</p>
     {hiddenTracks.size>0&&<button className="secondary" onClick={()=>onChange(p=>({...p,tracks:p.tracks.map((t,i)=>hiddenTracks.has(i)?{...t,hidden:false}:t)}))}>Unhide tracks containing captions</button>}
     <div className="word-highlight">
       <label><input type="checkbox" checked={highlighting} onChange={e=>{const highlightWords=e.target.checked;onChange(p=>({...p,highlightWords}));}}/> Highlight spoken word</label>
       <input type="color" aria-label="Word highlight color" title="Word highlight color" disabled={!highlighting} value={highlightColor(project)} onChange={e=>{const highlightColor=e.target.value;onChange(p=>({...p,highlightColor}));}}/>
     </div>
     {highlighting&&captions.length>0&&<p>{timed===captions.length?'Using speech timing.':timed?`Speech timing on ${timed} of ${captions.length} captions. Other words use estimated timing.`:'Word timing is estimated. Sync to the voice track below for closer timing.'}</p>}
   </div>
<div className="caption-actions"><button className="secondary" disabled={busy} onClick={add}>Import SRT / VTT</button><select aria-label="Subtitle export format" value={format} onChange={e=>setFormat(e.target.value)}><option value="srt">SRT</option><option value="vtt">VTT</option></select><button className="secondary" disabled={!captions.length} onClick={save}>Export captions</button></div><h4>Auto captions</h4><select aria-label="Caption source clip" disabled={busy||!sources.length} value={choice?.id||''} onChange={e=>{setProblem('');setSource(e.target.value);}}>
     {!options.length&&<option value="">Add a clip with audio</option>}
     {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
   </select><select aria-label="Caption language" disabled={busy} value={language} onChange={e=>setLanguage(e.target.value)}>{[['auto','Detect language'],['en','English'],['es','Spanish'],['fr','French'],['de','German'],['it','Italian'],['pt','Portuguese'],['ja','Japanese'],['ko','Korean'],['zh','Chinese']].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><button className="primary" disabled={busy||!sources.length} onClick={()=>transcribe(false)}>{busy?'Processing speech…':'Generate captions'}</button>{captions.length>0&&<button className="secondary sync-words" disabled={busy||!sources.length} title="Use the selected audio to time existing words without changing the text" onClick={()=>transcribe(true)}>Sync words to audio</button>}{busy&&<button className="secondary" onClick={()=>window.desktop.cancelProcessing()}>Cancel</button>}{problem?<p role="alert" className="error-message">{problem}</p>:<p className="muted">{phase||'Speech recognition runs locally on your computer.'}</p>}<div className="caption-list-heading"><h4>{busy?'Generating…':captions.length+' captions'}</h4><button className="secondary" onClick={()=>onChange(p=>addCaptions(p,[{start:time,end:time+3,text:'Your caption here'}]))}>Add caption</button></div><div className="caption-list">{captions.map((c,i)=><div key={c.id} className={`caption-row ${selected===c.id?'selected':''} ${time>=c.start&&time<c.start+c.duration?'current':''}`}><button className="caption-index" onClick={()=>{onSelect(c.id);onSeek(c.start);}}>{i+1}</button><div><textarea aria-label={`Caption ${i+1} text`} disabled={locked(project,c)} value={c.text} onSelect={e=>setCursor({id:c.id,index:e.currentTarget.selectionStart})} onChange={e=>onChange(p=>editCaption(p,c.id,{text:e.target.value}))}/><div className="caption-times"><NumberField label={`Caption ${i+1} start`} value={c.start} suffix="s" min={0} max={c.start+c.duration-1/project.fps} step={.01} onChange={start=>onChange(p=>editCaption(p,c.id,{start,duration:c.start+c.duration-start}))}/><NumberField label={`Caption ${i+1} end`} value={c.start+c.duration} suffix="s" min={c.start+1/project.fps} step={.01} onChange={end=>onChange(p=>editCaption(p,c.id,{duration:end-c.start}))}/></div><div className="caption-row-actions"><button className="secondary" disabled={locked(project,c)||cursor?.id!==c.id||!cursor.index||cursor.index>=c.text.length} onClick={()=>onChange(p=>splitCaption(p,c.id,cursor.index,time))}>Split at cursor</button><button className="secondary" disabled={locked(project,c)||i===captions.length-1||captions[i+1].track!==c.track} onClick={()=>onChange(p=>mergeCaption(p,c.id))}>Merge next</button></div></div><button className="caption-delete" aria-label={`Delete caption ${i+1}`} disabled={locked(project,c)} onClick={()=>onChange(p=>({...p,clips:p.clips.filter(x=>x.id!==c.id)}))}>×</button></div>)}</div></div>;
}
