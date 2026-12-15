import {GuideTools,useClipGuide} from './ClipGuide.jsx';
import {canSlip} from './slip.js';
import {useSlipEdit,SlipReadout,SlipSlider} from './SlipEdit.jsx';
import vocalTools from '../electron/vocal.cjs';
import {RectangleHorizontal} from 'lucide-react';
import TimelineTabs from './TimelineTabs.jsx';
import {activeId,activeTab,addTimeline,switchTimeline,renameTimeline,removeTimeline,copySelection,pasteSelection,appendSelection} from './timelines.js';
import {useFullscreen} from './useFullscreen.js';
import ScreenRecorder from './ScreenRecorder.jsx';
import {addScreenTake} from './screen-recording.js';
import Voiceover from './Voiceover.jsx';
import {addVoiceover} from './voiceover.js';
import Devlog from './Devlog.jsx';
import AssetLibrary from './AssetLibrary.jsx';
import CompoundEditor from './CompoundEditor.jsx';
import {compoundSelection,createCompound,updateCompound,compoundTextImages} from './compound.js';
import {readWorkspace,writeWorkspace} from './project-workspace.js';
import React,{useState,useEffect,useLayoutEffect,useRef,useMemo} from 'react';
import {AudioLines,Mic,BookOpen,Film,Music2,Type,Smile,Star,Blend,Subtitles,SlidersHorizontal,FolderOpen,Plus,ChevronDown,ChevronRight,Undo2,Redo2,Scissors,Trash2,MousePointer2,Magnet,Link,ZoomIn,ZoomOut,Maximize,Minimize,Play,Pause,SkipBack,SkipForward,Volume2,VolumeX,Upload,Download,Search,Grid2X2,Settings2,Check,Copy,RotateCcw,Diamond,Monitor,Keyboard,PanelTop,Folder,Image as ImageIcon,X,Save,GripVertical,Eye,EyeOff,ArrowLeftRight,Info,Expand,AlignCenter,Square,Layers,LoaderCircle,CheckCircle2,LockKeyhole,Unlock,Flag,ClipboardPaste,ChevronsLeft,ChevronsRight,ChevronsLeftRight,MoreHorizontal} from 'lucide-react';
import {TimelineThumbnails,TimelineWaveform,useTimelineViewport} from './TimelineMedia.jsx';
import Preview,{textImage,exportTextImage} from './Preview.jsx';
import {uid,blankProject,makeClip,duration,timecode,splitClip,trimClip} from './model.js';
import {commands as defaultCommands,commandsFor,validShortcutOverrides,shortcutAction,shortcutLabel,isTextTarget,textCommands} from './commands.js';
import {tracksFor,locked,editableSelection,deleteClips,splitSelection,trimSelection,clipboardClips,pasteClips,closeGaps,separateAudio,applyMagnetic,insertClips,moveClips,constrainedTrim,updateClipProperties,expandSelection,setRelationship,trimLinkedClips,marqueeSelection,trackHeight,trackAtPosition,renameTrack,reorderTrack,deleteTrack,mainTrack,ensureMediaTrack} from './editing.js';
import {evaluatedClip,animatedPatch} from './keyframes.js';
import KeyframeEditor from './KeyframeEditor.jsx';
import CropControls from './CropControls.jsx';
import {burnCaptions,captionPreview,captionVideo,isCaption,timelineView} from './captions.js';
import {highlightEnabled} from './caption-words.js';
import Captions from './Captions.jsx';
import TextControls from './TextControls.jsx';
import blendTools from '../electron/blend.cjs';
import Effects from './Effects.jsx';
import {attachProxy} from './proxy.js';
import MediaBrowser from './MediaBrowser.jsx';
import MotionControls from './MotionControls.jsx';
import {applyTracking,resetTracking,applyStabilization,resetStabilization} from './motion.js';
import CutoutControls from './CutoutControls.jsx';
import {applyCutout,resetCutout} from './cutout.js';
import MaskControls from './MaskControls.jsx';
import ColorControls from './ColorControls.jsx';
import AudioControls from './AudioControls.jsx';
import SpeedControls from './SpeedControls.jsx';
import {speedTargets,speedSource,applySpeedResults,resetSpeed,insertFreeze} from './speed.js';
import {TransitionLibrary,TimelineTransition,transitionTools} from './Transitions.jsx';
import BatchInspector from './BatchInspector.jsx';
import {batchProperties} from './batch.js';
import ShortcutEditor from './ShortcutEditor.jsx';
import {useWorkspace} from './useWorkspace.jsx';
import {SplitIcon,TrimStartIcon,TrimEndIcon} from './TimelineIcons.jsx';
import TimecodeField from './TimecodeField.jsx';
import {cutPoints,dragSnapper,snapPosition,alignedGuide} from './snapping.js';
import {zoomScrollLeft,edgeScroll} from './navigation.js';
const api=window.desktop;
const isMac=navigator.platform.toUpperCase().includes('MAC');

const tabs=[['Media',Film],['Devlog',BookOpen],['Audio',Music2],['Text',Type],['Stickers',Smile],['Effects',Star],['Transitions',Blend],['Captions',Subtitles],['Filters',Blend],['Adjustment',SlidersHorizontal]];
const tool=(Icon,title,fn,active=false,disabled=false)=><button className={`icon-button ${active?'active':''}`} title={title} aria-label={title} onClick={fn} disabled={disabled}><Icon size={16}/></button>;
function NumberField({label,value,onChange,suffix,min=-9999,max=9999,step=1}){
 const [draft,setDraft]=useState(String(Number(Number(value).toFixed(2))));const focused=useRef(false),cancel=useRef(false);
 useEffect(()=>{if(!focused.current)setDraft(String(Number(Number(value).toFixed(2))));},[value]);
 const apply=()=>{focused.current=false;if(cancel.current){cancel.current=false;setDraft(String(value));return;}const parsed=Number(draft);const next=draft.trim()!==''&&Number.isFinite(parsed)?Math.max(min,Math.min(max,parsed)):value;setDraft(String(next));if(next!==value)onChange(next);};
 return <label className="number-field"><span>{label}</span><div><input aria-label={label} type="number" value={draft} step={step} min={min} max={max} onFocus={()=>{focused.current=true;}} onChange={e=>setDraft(e.target.value)} onBlur={apply} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.stopPropagation();cancel.current=true;e.currentTarget.blur();}}}/>{suffix&&<small>{suffix}</small>}</div></label>;
}
function RangeField({label,value,onChange,min=0,max=200,suffix='%'}){return <div className="range-field"><label>{label}</label><div><input aria-label={label} type="range" min={min} max={max} value={value} onChange={e=>onChange(Number(e.target.value))}/><input aria-label={`${label} value`} type="number" min={min} max={max} value={value} onChange={e=>onChange(Math.max(min,Math.min(max,Number(e.target.value))))}/><small>{suffix}</small></div></div>;}
export default function App(){
 const [theater,setTheater]=useState(false);
 const workspace=useWorkspace(theater);
 const toggleTheater=()=>{
   if(!theater)document.querySelectorAll('.media-panel video,.media-panel audio').forEach(el=>el.pause());
   setTheater(v=>!v);
   timelineRef.current?.focus({preventScroll:true});
 };
 const [shortcutOverrides,setShortcutOverrides]=useState(()=>{try{return validShortcutOverrides(JSON.parse(localStorage.getItem('capcut-copy.shortcuts.v1')||'{}'));}catch{return {};}});
 const commands=commandsFor(shortcutOverrides);
 const commandTitle=id=>{const c=commands.find(c=>c.id===id);return c.label+(c.key?` (${shortcutLabel(c.key,isMac)})`:'');};
 const [project,setProject]=useState(blankProject),[ready,setReady]=useState(false),[tab,setTab]=useState('Media'),[sidebar,setSidebar]=useState('Import'),[selected,setPrimarySelected]=useState(null),[time,updateTime]=useState(0),[seekRevision,setSeekRevision]=useState(0),[playing,setPlaying]=useState(false),[zoom,setZoom]=useState(45),[snap,setSnap]=useState(true),[inspector,setInspector]=useState('Basic'),[search,setSearch]=useState(''),[toast,setToast]=useState(''),[busy,setBusy]=useState(false),[exportOpen,setExportOpen]=useState(false),[progress,setProgress]=useState(null),[exported,setExported]=useState(null),[exportError,setExportError]=useState(''),[settings,setSettings]=useState(false),[shortcuts,setShortcuts]=useState(false),[menu,setMenu]=useState(false),[saved,setSaved]=useState(true),[quality,setQuality]=useState('high'),[resolution,setResolution]=useState('1080'),[exportFps,setExportFps]=useState(30),[historyTick,setHistoryTick]=useState(0);
 const [selection,setSelection]=useState([]),[editingTool,setEditingTool]=useState('selection'),[contextMenu,setContextMenu]=useState(null),[marquee,setMarquee]=useState(null),[trackMenu,setTrackMenu]=useState(null),[editingTrack,setEditingTrack]=useState(null),[removeTrack,setRemoveTrack]=useState(null);
 useEffect(()=>{try{localStorage.setItem('capcut-copy.shortcuts.v1',JSON.stringify(shortcutOverrides));}catch{}api?.configureShortcuts?.(shortcutOverrides,shortcuts).catch(e=>notify(e.message));},[shortcutOverrides,shortcuts]);
 const [projectPath,setProjectPath]=useState(null),[recovery,setRecovery]=useState(null);
 const [exportType,setExportType]=useState('video'),[audioFormat,setAudioFormat]=useState('wav'),[audioBitrate,setAudioBitrate]=useState(256);
 const [exportCodec,setExportCodec]=useState('h264'),[customBitrate,setCustomBitrate]=useState(false),[exportBitrate,setExportBitrate]=useState(12),[exportRange,setExportRange]=useState(false),[exportIn,setExportIn]=useState(0),[exportOut,setExportOut]=useState(0);
 const [compoundEditor,setCompoundEditor]=useState(null);const compoundActions=useRef();
 const [screenTake,setScreenTake]=useState(null);
 const [screenLive,setScreenLive]=useState(false),screenControls=useRef(null);
 const recordingDialog=!!screenTake&&!screenLive;
 const [voiceover,setVoiceover]=useState(null),[recordingMuted,setRecordingMuted]=useState(false);
 const clipboard=useRef(null);
 const selectMany=ids=>{setSelection(expandSelection(projectRef.current,ids));setPrimarySelected(ids.at(-1)||null);};
 const setSelected=id=>selectMany(id?[id]:[]);
 const editable=editableSelection(project,selection);
 const setTime=value=>{updateTime(value);setSeekRevision(n=>n+1);};
 const history=useRef({past:[],future:[]}),projectRef=useRef(project),gesture=useRef(null),canvasRef=useRef(),timelineRef=useRef(),toastTimer=useRef(),marqueeCancel=useRef(),navigationGesture=useRef(false),pendingScroll=useRef(null);projectRef.current=project;
 const timelineViewport=useTimelineViewport(timelineRef);
 const [snapGuide,setSnapGuide]=useState(null);
 const snapEnabled=useRef(snap);snapEnabled.current=snap;
 const [waveformHeight,setWaveformHeight]=useState(()=>{
   try{const saved=localStorage.getItem('capcut-copy.waveform-height');if(['50','100'].includes(saved))return saved;}catch{}
   return 'normal';
 });
 const changeWaveformHeight=e=>{
   const height=e.target.value;setWaveformHeight(height);
   try{localStorage.setItem('capcut-copy.waveform-height',height);}catch{}
   timelineRef.current?.focus({preventScroll:true});
 };
 const total=duration(project), rawClip=project.clips.find(c=>c.id===selected),clip=rawClip?evaluatedClip(rawClip,time):null,asset=project.assets.find(a=>a.id===clip?.assetId);
 const notify=message=>{setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3500);};
 const commitEdit=next=>{const old=projectRef.current;if(next===old)return;history.current.past.push(old);history.current.past=history.current.past.slice(-80);history.current.future=[];projectRef.current=next;setProject(next);setHistoryTick(v=>v+1);};
 const commit=fn=>commitEdit(applyMagnetic(typeof fn==='function'?fn(projectRef.current):fn));
 const slip=useSlipEdit({projectRef,commitEdit,setSelected,setPlaying,notify,time,zoom});
 const [previewCaptions,setPreviewCaptions]=useState(true);
 const previewSource=slip.preview?.project??project;
 const previewProject=useMemo(()=>captionPreview(previewSource,previewCaptions),[previewSource,previewCaptions]);
 const videoProject=useMemo(()=>captionVideo(project),[project]);
 const timeline=useMemo(()=>timelineView(previewSource,theater),[previewSource,theater]);
 const {tracks,rows}=timeline;
 const menuRow=trackMenu?rows.indexOf(trackMenu.index):-1;
 const hasCaptions=project.clips.some(isCaption);
 // Dropping the caption row also clears prior selections on it, including
 // those restored from a workspace or by undoing the export switch.
 useLayoutEffect(()=>{
   if(videoProject===project||!selection.length)return;
   const hidden=new Set(project.clips.filter(isCaption).map(c=>c.id));
   const keep=selection.filter(id=>!hidden.has(id));
   if(keep.length!==selection.length){setSelection(keep);setPrimarySelected(keep.at(-1)||null);}
 },[project,videoProject,selection]);
 const includeCaptions=burnCaptions(project);
 const setIncludeCaptions=include=>commitEdit({...project,includeCaptions:include,highlightWords:highlightEnabled(project)});
 const exportTotal=exportType==='video'?duration(videoProject):total;
 const openCut=(next,options={})=>{
   const w=readWorkspace(next);
   const ids=options.ids??w.selection;
   setPlaying(false);setTime(options.time??w.time);setZoom(options.zoom??w.zoom);setSnap(w.snap);setPreviewCaptions(w.previewCaptions);
   setSelection(ids);setPrimarySelected(ids.at(-1)||null);setInspector(w.inspector);
   setTrackMenu(null);setContextMenu(null);setEditingTrack(null);setExportRange(false);setExportIn(0);setExportOut(0);
   gesture.current=null;pendingScroll.current=options.scrollLeft??w.scrollLeft;
   if(timelineRef.current)timelineRef.current.scrollTop=0;
   timelineRef.current?.focus({preventScroll:true});
 };
 const changeCut=(action,value)=>{
   if(busy||voiceover||navigationGesture.current||gesture.current||!ready)return false;
   const old=projectRef.current;
   try{
     let next,view={};
     switch(action){
       case 'new':next=addTimeline(old);break;
       case 'duplicate':
         next=addTimeline(old,true);view={time,zoom,scrollLeft:timelineRef.current.scrollLeft};break;
       case 'switch':next=switchTimeline(old,value);break;
       case 'rename':next=renameTimeline(old,value);break;
       case 'delete':next=removeTimeline(old);break;
       case 'append':{
         const result=appendSelection(old,selection,value==='__new__'?null:value);
         next=result.project;view={time:result.time,ids:result.ids};
         notify('Copied '+result.ids.length+' clip'+(result.ids.length===1?'':'s')+' to '+activeTab(next).name);break;
       }
       default:return false;
     }
     if(next===old)return true;
     // Switching tabs is navigation. Structural changes are one project undo step.
     if(action!=='switch'){
       const h=history.current;h.past=[...h.past.slice(-79),old];h.future=[];
     }
     if(activeId(next)!==activeId(old))openCut(next,view);
     projectRef.current=next;setProject(next);
     return true;
   }catch(error){notify(error.message);return false;}
 };
 const undo=()=>{const h=history.current;if(!h.past.length)return;h.future.push(projectRef.current);const p=h.past.pop();if(activeId(p)!==activeId(projectRef.current))openCut(p);projectRef.current=p;setProject(p);setHistoryTick(v=>v+1);};
 const redo=()=>{const h=history.current;if(!h.future.length)return;h.past.push(projectRef.current);const p=h.future.pop();if(activeId(p)!==activeId(projectRef.current))openCut(p);projectRef.current=p;setProject(p);setHistoryTick(v=>v+1);};
 const makeCompound=async()=>{if(busy)return;const before=projectRef.current;try{const spec=compoundSelection(before,selection);setBusy('Creating compound…');setPlaying(false);const asset=await api.renderCompound(spec.sequence,compoundTextImages(spec.sequence,textImage));if(projectRef.current!==before)throw new Error('The timeline changed. Create the compound again.');const result=createCompound(before,spec,asset);commit(result.project);setSelected(result.clip.id);notify('Compound created. Open its contents to edit the original clips.');}catch(e){notify(e.message);}finally{setBusy(false);}};
 const editCompound=()=>{if(!asset?.sequence||locked(project,rawClip))return;setPlaying(false);setCompoundEditor({assetId:asset.id,sequence:asset.sequence});};
 const generateProxy=async(asset,options)=>{if(busy)return;setBusy('Creating proxy…');try{const result=await window.desktop.createProxy(asset.id,options);if(projectRef.current.assets.some(a=>a.id===asset.id&&a.path===asset.path)){commit(p=>attachProxy(p,asset.id,result));notify('Proxy ready. Export retains original quality.');}}catch(e){notify(e.message);}finally{setBusy(false);}};
 const runMotion=async(mode,options)=>{const p=projectRef.current,c=p.clips.find(c=>c.id===selection[0]);if(!c||locked(p,c)||busy)return;setBusy(mode==='track'?'Tracking…':'Stabilizing…');setPlaying(false);try{const result=await window.desktop[mode](c.assetId,{...options,in:c.in,duration:c.duration,speed:c.speed,fps:p.fps});if(projectRef.current!==p){notify('The timeline changed while processing. Run the tool again on the current edit.');return;}commit(p=>mode==='track'?applyTracking(p,c.id,options.targetId,result):applyStabilization(p,c.id,result));notify(mode==='track'?'Tracking applied as editable position keyframes':'Stabilization applied');}catch(e){notify(e.message);}finally{setBusy(false);}};
 const autoCutout=async()=>{const p=projectRef.current,c=p.clips.find(c=>c.id===selection[0]);if(!c||locked(p,c))return;setBusy('Removing background…');setPlaying(false);try{const result=await window.desktop.cutout(c.assetId,{in:c.in,duration:c.duration,speed:c.speed,fps:p.fps});if(projectRef.current!==p){notify('The timeline changed while processing. Apply cutout again to the current edit.');return;}commit(p=>applyCutout(p,c.id,result));notify('Background removed');}catch(e){notify(e.message);}finally{setBusy('');}};
 const patch=(id,values,finish=true)=>{if(!projectRef.current.clips.some(c=>c.id===id))return;if(locked(projectRef.current,projectRef.current.clips.find(c=>c.id===id)||{}))return;if(!finish){if(!gesture.current)gesture.current=projectRef.current;const next={...projectRef.current,clips:projectRef.current.clips.map(c=>c.id===id?animatedPatch(c,values,time,project.fps):c)};projectRef.current=next;setProject(next);}else if(gesture.current){history.current.past.push(gesture.current);history.current.future=[];gesture.current=null;setHistoryTick(v=>v+1);}else commit(p=>{const original=p.clips.find(c=>c.id===id),animated=animatedPatch(original,values,time,p.fps);return updateClipProperties(p,id,{...values,...(animated.keyframes?{keyframes:animated.keyframes}:{})});});};
 const loadProject=p=>{history.current={past:[],future:[]};gesture.current=null;clipboard.current=null;projectRef.current=p;setProject(p);setHistoryTick(v=>v+1);setPlaying(false);setTheater(false);setExportRange(false);const w=readWorkspace(p);setZoom(w.zoom);setTime(w.time);setSnap(w.snap);setPreviewCaptions(w.previewCaptions);setSelection(w.selection);setPrimarySelected(w.selection.at(-1)||null);setTab(w.tab);setSidebar(w.sidebar);setInspector(w.inspector);pendingScroll.current=w.scrollLeft;requestAnimationFrame(()=>{if(timelineRef.current)timelineRef.current.scrollLeft=w.scrollLeft;});};
 const refreshSession=async()=>{const info=await api?.sessionInfo?.();setProjectPath(info?.projectPath||null);if(info?.notice)notify(info.notice);};
 const showRecovery=async()=>{if(screenTake)return;try{setRecovery(await api?.recoveryList?.()||[]);}catch(e){notify(e.message);}};
 useEffect(()=>{(async()=>{try{const p=await api?.restore();if(p)loadProject(p);await refreshSession();}catch(e){notify(e.message);}setReady(true);})();return()=>clearTimeout(toastTimer.current);},[]);
 useEffect(()=>{if(!ready)return;api?.draft?.(project);setSaved(false);const timer=setTimeout(async()=>{try{await api?.autosave(project);if(projectRef.current===project)setSaved(true);}catch(e){notify(`Autosave failed: ${e.message}`);}},700);return()=>clearTimeout(timer);},[project,ready]);
 useEffect(()=>{if(ready)writeWorkspace(project,{zoom,time,snap,previewCaptions,selection,tab,sidebar,inspector,scrollLeft:timelineViewport.left||0});},[ready,project.id,project.activeTimelineId,zoom,time,snap,previewCaptions,selection,tab,sidebar,inspector,timelineViewport.left]);
 useEffect(()=>api?.onExportProgress(setProgress),[]);
 const processSpeed=async recipe=>{
  if(!api||!rawClip||busy)return;const before=projectRef.current,id=rawClip.id,targets=speedTargets(before,id);if(targets.some(c=>locked(before,c)))return;setBusy(true);setPlaying(false);
  try{if(recipe.freeze){const c=rawClip,asset=await api.processSpeed(c.assetId,{in:c.in,length:c.duration*c.speed,fps:project.fps,freeze:c.in+Math.max(0,Math.min(c.duration,time-c.start))*c.speed});if(projectRef.current!==before)throw new Error('The timeline changed. Try the freeze frame again.');commit(p=>insertFreeze(p,id,asset,time));notify('Freeze frame inserted');}
   else{const outputs=[],cache=new Map();for(const c of targets){const source=speedSource(c),options={...recipe,in:source.in,length:source.duration*source.speed,fps:project.fps},key=JSON.stringify([source.assetId,options]);let asset=cache.get(key);if(!asset){asset=await api.processSpeed(source.assetId,options);cache.set(key,asset);}outputs.push({id:c.id,asset});}if(projectRef.current!==before)throw new Error('The timeline changed. Apply the speed curve again.');commit(p=>applySpeedResults(p,id,outputs,recipe));notify(recipe.reverse?'Reverse playback ready':'Speed curve ready');}
  }catch(e){notify(e.message);}finally{setBusy(false);}
 };
 const importMedia=async(paths)=>{if(!api){notify('Open the Electron app to import local media.');return;}setBusy(true);try{const assets=paths?await api.importPaths(paths):await api.importMedia();if(assets.length){commit(p=>({...p,assets:[...p.assets,...assets]}));setTab('Media');notify(`Imported ${assets.length} ${assets.length===1?'file':'files'}`);}}catch(e){notify(e.message);}finally{setBusy(false);}};
 const addAsset=(a,start,track,range)=>{
   if(a.missing){notify('Relink the missing source file before adding it.');return;}
   const target=track===undefined?ensureMediaTrack(project,a.type==='audio'?'audio':'video'):{project,index:track};
   if(target.index<0){notify('The timeline has reached its 64-track limit.');return;}
   if(tracksFor(target.project)[target.index]?.locked){notify('Unlock the destination track before adding clips.');return;}
   const c=makeClip(a,start??Math.max(0,...target.project.clips.filter(c=>c.track===target.index).map(c=>c.start+c.duration)),target.index);
   if(range){c.in=Math.max(0,range.in||0);c.duration=Math.max(1/project.fps,Math.min(range.duration,a.type==='image'?range.duration:a.duration-c.in));}
   commit(insertClips(target.project,[c]));setSelected(c.id);setTime(c.start);setInspector('Basic');
 };
 const addSticker=async(item,data)=>{const asset=await api.createLibraryImage(item.name,data),target=ensureMediaTrack(projectRef.current,'video',true);if(target.index<0||tracksFor(target.project)[target.index]?.locked)throw new Error('Choose an unlocked overlay track.');const c={...makeClip(asset,time,target.index),scale:35,librarySticker:item.id};commit(insertClips({...target.project,assets:[...target.project.assets,asset]},[c]));setSelected(c.id);setInspector('Basic');};
 const addText=(text='Default text',style={})=>{
   const target=ensureMediaTrack(project,'video',true);if(target.index<0){notify('The timeline has reached its 64-track limit.');return;}
   if(tracksFor(target.project)[target.index]?.locked){notify('Unlock the overlay track before adding text.');return;}
   const c={...makeClip({id:null,name:'Text',type:'text',duration:5},time,target.index),text,fontSize:80,color:'#ffffff',bold:false,...style};
   commit(insertClips(target.project,[c]));setSelected(c.id);setInspector('Basic');
 };
 const applyResult=result=>{if(result.project===projectRef.current&&result.ids.length){notify('A locked linked track prevents this edit.');return;}commit(result.project);if(result.ids.length)selectMany(result.ids);};
 const remove=(ripple=false)=>{commit(p=>deleteClips(p,selection,ripple));selectMany(selection.filter(id=>projectRef.current.clips.some(c=>c.id===id)));};
 const split=()=>{const ids=selection.length?selection:timeline.clips.filter(c=>time>c.start&&time<c.start+c.duration).map(c=>c.id);const result=splitSelection(project,ids,time);if(result.project===project){notify('Place the playhead inside an unlocked clip to split.');return;}applyResult(result);};
 const copy=()=>{const value=copySelection(project,selection);if(value){clipboard.current=value;notify(`Copied ${value.clips.length} clip${value.clips.length===1?'':'s'}`);}};
 const paste=()=>{try{applyResult(pasteSelection(project,clipboard.current,time));}catch(e){notify(e.message);}};
 const duplicate=()=>{if(!editable.length)return;applyResult(pasteClips(project,clipboardClips(project,editable.map(c=>c.id)),Math.max(...editable.map(c=>c.start+c.duration))));};
 const changeZoom=(value,anchor)=>{const el=timelineRef.current;if(!el)return;const next=Math.max(.01,Math.min(180,value)),playhead=80+time*zoom-el.scrollLeft;
   anchor??=playhead>=80&&playhead<=el.clientWidth-20?playhead:(el.clientWidth+80)/2;
   pendingScroll.current=zoomScrollLeft(el.scrollLeft,zoom,next,anchor);setZoom(next);
 };
 useLayoutEffect(()=>{if(pendingScroll.current!==null&&timelineRef.current){timelineRef.current.scrollLeft=pendingScroll.current;pendingScroll.current=null;}},[zoom,project.activeTimelineId,project.id]);
 useEffect(()=>{const el=timelineRef.current;if(!el)return;const wheel=e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();changeZoom(zoom*(e.deltaY<0?1.15:1/1.15),e.clientX-el.getBoundingClientRect().left);};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);},[zoom,time]);
 const fit=()=>{pendingScroll.current=0;setZoom(Math.max(.01,Math.min(180,(timelineRef.current.clientWidth-120)/Math.max(total,1))));timelineRef.current.scrollLeft=0;};
 const seekTo=value=>{setPlaying(false);setTime(Math.max(0,Math.min(total,value)));};
 const jumpCut=direction=>{const cuts=[0,total,...timeline.clips.flatMap(c=>[c.start,c.start+c.duration])];const candidates=cuts.filter(t=>direction>0?t>time+1/project.fps/2:t<time-1/project.fps/2);seekTo(candidates.length?(direction>0?Math.min(...candidates):Math.max(...candidates)):direction>0?total:0);};
 const toggleTrack=(index,key)=>commit(p=>({...p,tracks:tracksFor(p).map((t,i)=>i===index?{...t,[key]:!t[key]}:t)}));
 const addTrack=kind=>{if(tracks.length>=64)return;commit(p=>({...p,tracks:[...tracksFor(p),{name:kind==='audio'?'Audio':'Video',kind}]}));};
 const marker=()=>{if(project.markers?.some(m=>Math.abs(m.time-time)<1/project.fps))return;commit(p=>({...p,markers:[...(p.markers||[]),{id:uid(),time,name:`Marker ${(p.markers?.length||0)+1}`}]}));};
 const toggleMute=()=>{const ids=new Set(editable.map(c=>c.id)),mute=editable.some(c=>!c.muted);commit(p=>ids.size?{...p,clips:p.clips.map(c=>ids.has(c.id)?{...c,muted:mute}:c)}:p);};
 const save=async(saveAs=false)=>{try{const path=await api?.saveProject(projectRef.current,saveAs);if(path){setProjectPath(path);notify('Project saved');}}catch(e){notify(e.message);}};
 const open=async()=>{if(screenTake)return;try{const p=await api?.openProject();if(p){loadProject(p);await refreshSession();}}catch(e){notify(e.message);}};
 const applyVocal=async(id,settings)=>{if(busy)throw new Error('Wait for the current media operation.');const before=projectRef.current,c=before.clips.find(c=>c.id===id),a=before.assets.find(a=>a.id===c?.assetId);if(!c||!a||locked(before,c))throw new Error('Select an unlocked clip with audio.');setBusy('Applying vocal filters…');try{const render=vocalTools.filters(settings).length?await api.processVocal(a.id,settings,a.revision||0):null;if(projectRef.current!==before)throw new Error('The timeline changed. Apply the filters again to the current edit.');commit(p=>({...p,clips:p.clips.map(x=>x.id===id?{...x,vocal:{settings:vocalTools.settings(settings),render,bypass:false}}:x)}));}finally{setBusy(false);}};
 const openScreen=()=>{
   if(!ready||busy||voiceover||screenTake||!api?.startScreen)return;
   setPlaying(false);setContextMenu(null);setMenu(false);
   document.querySelectorAll('audio,video').forEach(el=>el.pause());
   setScreenTake({start:time,projectId:project.id,tab:activeId(project)});
 };
 const keepScreen=(asset,place)=>{
   const p=projectRef.current;
   if(p.id!==screenTake.projectId)throw Error('Return to the timeline where you started recording.');
   const take=place?addScreenTake(p,asset,activeId(p)===screenTake.tab?screenTake.start:time):null;
   const next=take?.project??{...p,assets:[...p.assets,asset]};
   // A recording adds media without re-packing a magnetic main track.
   const h=history.current;h.past=[...h.past.slice(-79),p];h.future=[];
   projectRef.current=next;setProject(next);setScreenTake(null);setTab('Media');setSidebar('Import');setSearch('');
   if(take){
     setSelected(take.clip.id);setTime(take.clip.start);setInspector('Basic');
     if(timelineRef.current)timelineRef.current.scrollTop=0;
   }
   notify(place?'Screen recording added to '+activeTab(next).name:'Screen recording saved in Media');
 };
 const openVoiceover=()=>{if(screenTake){notify('Finish screen recording before recording a voice-over.');return;}if(busy||voiceover)return;setPlaying(false);document.querySelectorAll('audio,video').forEach(el=>el.pause());setVoiceover({start:time,projectId:project.id});};
 const keepVoiceover=async asset=>{if(projectRef.current.id!==voiceover.projectId)throw new Error('The active project changed. Return to the original project before adding this take.');const result=addVoiceover(projectRef.current,asset,voiceover.start);commit(result.project);setSelected(result.clip.id);setTime(result.clip.start);setInspector('Basic');setTab('Audio');setVoiceover(null);setRecordingMuted(false);notify('Voice-over added to the timeline');};
 const fullscreen=useFullscreen(total,playing,notify);
 const guide=useClipGuide({project,rawClip,time,setTime,setPlaying,setSelected,commitEdit,notify,fullscreen:fullscreen.active,playing});
 const captionLabel=!hasCaptions?'Add captions':previewCaptions?'Hide captions':'Show captions';
 const togglePreviewCaptions=()=>{
   if(hasCaptions){
     setPreviewCaptions(value=>!value);
     if(!previewCaptions&&!project.clips.some(c=>isCaption(c)&&!c.disabled&&!project.tracks?.[c.track]?.hidden)){
       notify('Unhide the caption track or enable a caption clip to see captions.');
     }
     return;
   }
   setPlaying(false);
   if(fullscreen.active)fullscreen.toggle();
   setTheater(false);
   setPreviewCaptions(true);
   setTab('Captions');
   setSearch('');
   requestAnimationFrame(()=>{
     document.querySelector('.category-tabs [title="Captions"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
     document.querySelector('.captions-browser')?.scrollIntoView({block:'start'});
   });
 };
 const actionRef=useRef();actionRef.current={previewCaptions:togglePreviewCaptions,recordScreen:openScreen,theater:toggleTheater,newTimeline:()=>changeCut('new'),duplicateTimeline:()=>changeCut('duplicate'),fullscreenPreview:fullscreen.toggle,recordVoiceover:openVoiceover,import:()=>importMedia(),save:()=>save(),saveAs:()=>save(true),open,recovery:showRecovery,undo,redo,export:()=>{setExportType(videoProject.clips.length&&videoProject.clips.every(c=>c.disabled||c.type==='audio')?'audio':'video');setExported(null);setProgress(null);setExportError('');setExportOpen(true);},
   splitAll:()=>applyResult(splitSelection(project,timeline.clips.map(c=>c.id),time)),toggleClips:()=>{const ids=new Set(editable.map(c=>c.id)),disabled=editable.some(c=>!c.disabled);commit(p=>ids.size?{...p,clips:p.clips.map(c=>ids.has(c.id)?{...c,disabled}:c)}:p);},
   createCompound:makeCompound,editCompound,split,duplicate,delete:()=>remove(),rippleDelete:()=>remove(true),copy,cut:()=>{if(!editable.length)return;clipboard.current=copySelection(project,editable.map(c=>c.id));remove();},paste,
   selectAll:()=>selectMany(timeline.clips.filter(c=>!locked(project,c)).map(c=>c.id)),
   slipLeft:()=>slip.nudge(rawClip,-1),slipRight:()=>slip.nudge(rawClip,1),
   trimLeft:()=>commit(p=>trimSelection(p,selection,time,'left')),trimRight:()=>commit(p=>trimSelection(p,selection,time,'right')),
   extractAudio:()=>{const result=separateAudio(project,selection);if(result.project===project)notify('Select a video with audio that has not already been separated.');else applyResult(result);},
   closeGaps:()=>commit(p=>closeGaps(p,selection)),muteClips:toggleMute,
   group:()=>commit(p=>setRelationship(p,selection,'group')),ungroup:()=>commit(p=>setRelationship(p,selection,'group',true)),link:()=>commit(p=>setRelationship(p,selection,'link')),unlink:()=>commit(p=>setRelationship(p,selection,'link',true)),linkedSelection:()=>{commit(p=>({...p,linkedSelection:p.linkedSelection===false}));setSelected(null);},magnetic:()=>commit(p=>({...p,magneticMain:!p.magneticMain})),selectionTool:()=>setEditingTool('selection'),bladeTool:()=>setEditingTool('blade'),snap:()=>setSnap(v=>!v),marker,
   deleteMarker:()=>commit(p=>({...p,markers:(p.markers||[]).filter(m=>Math.abs(m.time-time)>=1/project.fps)})),
   play:()=>{if(total){if(time>=total)setTime(0);setPlaying(v=>!v);}},previousFrame:()=>seekTo(time-1/project.fps),nextFrame:()=>seekTo(time+1/project.fps),
   backSecond:()=>seekTo(time-1),forwardSecond:()=>seekTo(time+1),previousCut:()=>jumpCut(-1),nextCut:()=>jumpCut(1),start:()=>seekTo(0),end:()=>seekTo(total),
   resetLayout:workspace.reset,zoomIn:()=>changeZoom(zoom*1.3),zoomOut:()=>changeZoom(zoom/1.3),fit,
   new:async()=>{if(screenTake)return;if(projectRef.current.clips.length||projectRef.current.assets.length||projectRef.current.timelines?.length){const result=await api?.saveProject(projectRef.current,false);if(!result)return;}const p=blankProject();await api?.newProject(p);loadProject(p);setProjectPath(null);}};
 const dispatchRef=useRef();dispatchRef.current=(action,fromMenu=false)=>{
   if(slip.cancel.current)return;
   if(recordingDialog)return;
   if(isTextTarget(document.activeElement)){
     if(textCommands.has(action)){if(api?.editText)api.editText(action);else document.execCommand(action);return;}
     if(!['save','saveAs','import','open','new','export'].includes(action))return;
   }
   if(voiceover)return;
   if(compoundEditor){compoundActions.current?.(action);return;}
   if(action==='play'){const source=document.activeElement?.closest('.source-preview');if(source){source.querySelector('[aria-label="Play source"],[aria-label="Pause source"]')?.click();return;}}
   if(voiceover||settings||shortcuts||exportOpen||recovery||removeTrack!==null)return;
   if(fullscreen.active&&action!=='fullscreenPreview'&&action!=='save'&&!commands.some(c=>c.id===action&&c.menu==='Playback'))return;
   setContextMenu(null);actionRef.current[action]?.();
 };
 useEffect(()=>{
   const toggle=()=>dispatchRef.current('fullscreenPreview',true);
   window.addEventListener('editor-fullscreen-preview',toggle);
   const unsubscribe=api?.onMenu(action=>dispatchRef.current(action,true));
   return ()=>{unsubscribe?.();window.removeEventListener('editor-fullscreen-preview',toggle);};
 },[]);
 useEffect(()=>{const handler=e=>{
   if(voiceover||recordingDialog)return;
   if(e.key==='Escape'&&guide.drawing){e.preventDefault();guide.cancel();return;}
   if(e.key==='Escape'&&theater&&!fullscreen.active&&!isTextTarget(document.activeElement)&&!contextMenu&&!trackMenu&&!menu&&!settings&&!exportOpen&&!shortcuts&&!compoundEditor&&!recovery&&removeTrack===null&&!marqueeCancel.current){e.preventDefault();toggleTheater();return;}
   if(e.key==='Escape'&&fullscreen.active){e.preventDefault();fullscreen.toggle();return;}
   if(e.key==='Escape'){if(marqueeCancel.current){marqueeCancel.current();return;}if(isTextTarget(document.activeElement))return;setContextMenu(null);setTrackMenu(null);setRemoveTrack(null);setMenu(false);setShortcuts(false);setSettings(false);if(progress===null||progress===100)setExportOpen(false);setSelected(null);setEditingTool('selection');return;}
   const action=shortcutAction(e,isTextTarget(document.activeElement)?defaultCommands:commands);
   if(document.activeElement?.getAttribute('role')==='separator')return;
   if(isTextTarget(document.activeElement)){if(textCommands.has(action)){e.preventDefault();dispatchRef.current(action);}return;}
   if(compoundEditor){compoundActions.current?.(action);return;}
   if(action==='play'){const source=document.activeElement?.closest('.source-preview');if(source){source.querySelector('[aria-label="Play source"],[aria-label="Pause source"]')?.click();return;}}
   if(voiceover||settings||shortcuts||exportOpen||recovery||removeTrack!==null)return;
   if(!action)return;e.preventDefault();if(e.repeat&&!['previousFrame','nextFrame','slipLeft','slipRight','backSecond','forwardSecond','zoomIn','zoomOut'].includes(action))return;dispatchRef.current(action);
 };window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);});
 useEffect(()=>{if(!contextMenu&&!trackMenu)return;const close=()=>{setContextMenu(null);setTrackMenu(null);};window.addEventListener('pointerdown',close);window.addEventListener('blur',close);return()=>{window.removeEventListener('pointerdown',close);window.removeEventListener('blur',close);};},[contextMenu,trackMenu]);
 useEffect(()=>{const el=timelineRef.current;if(!el||navigationGesture.current)return;const x=time*zoom+80;if(x>el.scrollLeft+el.clientWidth-30||x<el.scrollLeft+80)el.scrollLeft=Math.max(0,x-100);},[seekRevision,playing,time]);
 const pointAt=(ev,points,min=0,max=total)=>{
   const el=timelineRef.current;
   const raw=Math.max(0,(ev.clientX-el.getBoundingClientRect().left+el.scrollLeft-80)/zoom);
   const hit=snapEnabled.current&&!ev.altKey&&snapPosition(points,raw,zoom,0,min,max);
   return {at:hit?hit.target:Math.max(0,Math.min(total,Math.round(raw*project.fps)/project.fps)),guide:hit?hit.target:null};
 };
 const seek=e=>{
   if(e.button!==0)return;
   const el=timelineRef.current,points=cutPoints(timeline);
   el.focus({preventScroll:true});navigationGesture.current=true;setPlaying(false);
   const move=ev=>{const {at,guide}=pointAt(ev,points);setTime(at);setSnapGuide(guide);};
   move(e);
   const stop=edgeScroll(el,e,move,{vertical:false});
   const up=()=>{
     stop();navigationGesture.current=false;setSnapGuide(null);
     window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);window.removeEventListener('blur',up);
   };
   window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);window.addEventListener('blur',up);
 };
 const selectBackground=e=>{
   if(e.button!==0)return;e.preventDefault();document.activeElement?.blur();setPlaying(false);
   const el=timelineRef.current,rect=el.getBoundingClientRect();
   const position=ev=>({x:ev.clientX-rect.left+el.scrollLeft,y:ev.clientY-rect.top+el.scrollTop});
   navigationGesture.current=true;let stop=()=>{};
   const origin=position(e),initial=selection,additive=e.shiftKey||e.metaKey||e.ctrlKey;let dragged=false;
   const cleanup=()=>{stop();navigationGesture.current=false;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);setMarquee(null);marqueeCancel.current=null;};
   const move=ev=>{const current=position(ev);if(!dragged&&Math.hypot(current.x-origin.x,current.y-origin.y)<4)return;dragged=true;
     const box={left:Math.min(origin.x,current.x),top:Math.min(origin.y,current.y),width:Math.abs(current.x-origin.x),height:Math.abs(current.y-origin.y)};
     setMarquee(box);selectMany([...new Set([...(additive?initial:[]),...marqueeSelection(timeline,box,zoom)])]);
   };
   const up=ev=>{if(!dragged){if(!additive)setSelected(null);seekTo(pointAt(ev,cutPoints(timeline)).at);}cleanup();};
   const cancel=()=>{selectMany(initial);cleanup();};marqueeCancel.current=cancel;stop=edgeScroll(el,e,move);
   window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);
 };
 const dragClip=(e,c,edge)=>{
   e.stopPropagation();if(e.button!==0)return;document.activeElement?.blur();if(!editableSelection(project,[c.id]).length){notify('Unlock the linked or grouped tracks to edit these clips.');return;}
   if(!edge&&editingTool==='blade'){
     const {at}=pointAt(e,cutPoints(timeline,new Set([c.id]),time),c.start+1/project.fps,c.start+c.duration-1/project.fps);
     applyResult(splitSelection(project,[c.id],at));setTime(at);return;
   }
   const toggle=()=>{
     const members=expandSelection(project,[c.id]);
     selectMany(selection.includes(c.id)?selection.filter(id=>!members.includes(id)):[...selection,...members]);
   };
   if(editingTool==='selection'&&e.shiftKey&&!e.metaKey&&!e.ctrlKey&&canSlip(c))return slip.begin(e,c,toggle);
   if(!edge&&(e.shiftKey||e.metaKey||e.ctrlKey))return toggle();
   const ids=edge?[c.id]:selection.includes(c.id)?selection:[c.id];selectMany(ids);setPlaying(false);
   navigationGesture.current=true;const startScroll=timelineRef.current.scrollLeft;
   const startX=e.clientX,startY=e.clientY,original=projectRef.current,moving=editableSelection(original,ids),movingIds=new Set(moving.map(c=>c.id));
   const findSnap=dragSnapper(timeline,c,moving,edge,time);
   let changed=false,lastPoint=null;
   const move=ev=>{
     if(Math.abs(ev.clientX-startX)<2&&Math.abs(ev.clientY-startY)<2&&timelineRef.current.scrollLeft===startScroll&&!changed)return;
     lastPoint={clientX:ev.clientX,clientY:ev.clientY,altKey:ev.altKey};
     const raw=(ev.clientX-startX+timelineRef.current.scrollLeft-startScroll)/zoom;
     const hit=snapEnabled.current&&!ev.altKey?findSnap(raw,zoom):null;
     let delta=hit?hit.delta:Math.round(raw*project.fps)/project.fps;
     let clips;
     if(edge){clips=trimLinkedClips(original,c.id,edge,delta).clips;}
     else{
       delta=Math.max(-Math.min(...moving.map(c=>c.start)),delta);
       const r=timelineRef.current.getBoundingClientRect();let trackDelta=trackAtPosition(timeline,ev.clientY-r.top+timelineRef.current.scrollTop)-c.track;trackDelta=Math.max(-Math.min(...moving.map(c=>c.track)),Math.min(tracks.length-1-Math.max(...moving.map(c=>c.track)),trackDelta));
       if(moving.some(c=>tracks[c.track+trackDelta]?.locked||tracks[c.track+trackDelta]?.collapsed))trackDelta=0;
       clips=moveClips(original,[...movingIds],delta,trackDelta).clips;
     }
     const next=applyMagnetic({...original,clips});
     setSnapGuide(alignedGuide(next,hit));
     changed=true;projectRef.current=next;setProject(next);
   };
   const stop=edgeScroll(timelineRef.current,e,move);
   const modifier=event=>{
     if(event.key==='Alt'&&lastPoint)move({...lastPoint,altKey:event.altKey});
     if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();cancel();}
   };
   const finish=cancelled=>{
     stop();navigationGesture.current=false;setSnapGuide(null);
     window.removeEventListener('pointercancel',cancel);window.removeEventListener('pointermove',move);
     window.removeEventListener('pointerup',up);window.removeEventListener('blur',cancel);
     window.removeEventListener('keydown',modifier,true);window.removeEventListener('keyup',modifier,true);
     if(changed){
       const byId=new Map(projectRef.current.clips.map(c=>[c.id,c]));
       const moved=original.clips.some(c=>{
         const next=byId.get(c.id);
         return !next||c.track!==next.track||Math.abs(c.start-next.start)>1e-8||Math.abs(c.duration-next.duration)>1e-8;
       });
       if(cancelled||!moved){projectRef.current=original;setProject(original);}
       else{history.current.past.push(original);history.current.future=[];setHistoryTick(v=>v+1);}
     }else if(!edge&&!cancelled)selectMany([c.id]);
   };
   const up=()=>finish(false),cancel=()=>finish(true);
   window.addEventListener('pointercancel',cancel);window.addEventListener('pointermove',move);
   window.addEventListener('pointerup',up);window.addEventListener('blur',cancel);
   window.addEventListener('keydown',modifier,true);window.addEventListener('keyup',modifier,true);
 };
 const resizeTrack=(e,index)=>{
   if(theater)return;
   e.preventDefault();e.stopPropagation();const original=projectRef.current,startY=e.clientY,height=trackHeight(tracks[index]);let changed=false;
   const move=ev=>{const value=Math.max(48,Math.min(180,height+ev.clientY-startY));changed ||= value!==height;const next={...original,tracks:tracksFor(original).map((t,i)=>i===index?{...t,height:value}:t)};projectRef.current=next;setProject(next);};
   const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);if(changed){history.current.past.push(original);history.current.future=[];setHistoryTick(v=>v+1);}};
   window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);
 };
 const drop=async(e,track)=>{e.preventDefault();if(tracks[track]?.locked){notify('Unlock this track before adding clips.');return;}const assetId=e.dataTransfer.getData('asset');if(assetId){const a=project.assets.find(a=>a.id===assetId);if(a){const r=timelineRef.current.getBoundingClientRect();const raw=Math.max(0,(e.clientX-r.left+timelineRef.current.scrollLeft-80)/zoom);
     const hit=snap&&!e.altKey?snapPosition(cutPoints(timeline,new Set(),time),raw,zoom,makeClip(a).duration):null;
     addAsset(a,hit?hit.delta:raw,track);}}else if(e.dataTransfer.files.length){const paths=[...e.dataTransfer.files].map(f=>api?.filePath(f)).filter(Boolean);await importMedia(paths);}};
 const doExport=async()=>{setExportError('');setProgress(0);setExported(null);setPlaying(false);try{const range=exportRange?{rangeStart:exportIn,rangeEnd:Math.min(exportOut,exportTotal)}:{};let output;if(exportType==='audio'){output=await api.exportAudio(project,{audioFormat,audioBitrate,...range});}else{const h=Number(resolution),w=Math.round(h*project.width/project.height/2)*2;const textImages=Object.fromEntries(videoProject.clips.filter(c=>c.type==='text'&&!c.disabled).map(c=>[c.id,exportTextImage(c,videoProject)]));output=await api.exportVideo(videoProject,{width:w,height:h,fps:exportFps,quality,textImages,codec:exportCodec,bitrate:customBitrate?exportBitrate:null,...range});}if(output){setExported(output);setProgress(100);}else setProgress(null);}catch(e){setExportError(e.message);setProgress(null);}};
 const play=()=>{if(!total)return;if(time>=total)setTime(0);setPlaying(v=>!v);};
 const sectionTitle=(title,reset)=><div className="section-title"><b>{title}</b>{reset&&tool(RotateCcw,`Reset ${title}`,reset)}</div>;
 return <div data-native-frame={isMac?undefined:"true"} className={theater?"editor theater":"editor"} onDragOver={e=>e.preventDefault()} onDrop={e=>{if(recordingDialog){e.preventDefault();return;}if(!e.defaultPrevented){e.preventDefault();const paths=[...e.dataTransfer.files].map(f=>api?.filePath(f)).filter(Boolean);if(paths.length)importMedia(paths);}}}>
  <header className="titlebar"><div className="title-left"><button className="menu-trigger" onClick={()=>setMenu(!menu)}>Menu <ChevronDown size={12}/></button><span className="save-status"><Check size={11}/>{saved?'Auto saved':'Saving…'}</span></div><input className="project-name" aria-label="Project name" value={project.name} onChange={e=>commit(p=>({...p,name:e.target.value}))}/><div className="title-actions">{screenLive?<div className="live-recording">
    <button title="Show floating recording controls" onClick={()=>api.showScreenControls()}>Controls</button>
    <button className="screen-stop" aria-label="Stop screen recording" onClick={()=>screenControls.current?.stop()}>Stop</button>
   </div>:<button className="secondary small record-display" disabled={!ready||!!busy||!!voiceover||!api?.startScreen} title={commandTitle('recordScreen')} onClick={openScreen}><Monitor size={14}/>Record screen</button>}{tool(PanelTop,'Project settings',()=>setSettings(true))}{tool(Keyboard,'Keyboard shortcuts',()=>setShortcuts(true))}<button className="secondary small" onClick={()=>save()}><Save size={13}/> Save</button><button className="primary small" onClick={()=>actionRef.current.export()}><Upload size={14}/> Export</button></div></header>
  {menu&&<div className="app-menu">{[['New project','⌘N','new'],['Open project…','⌘O','open'],['Save project','⌘S','save'],['Save project as…','⇧⌘S','saveAs'],['Recovery snapshots…','','recovery'],['Import media…','⌘I','import'],['Export…','⌘E','export']].map(([label,key,action])=><button key={action} disabled={!!screenTake&&['new','open','recovery'].includes(action)} onClick={()=>{setMenu(false);actionRef.current[action]();}}>{label}<span>{isMac?key:key.replace('⇧⌘','Ctrl+Shift+').replace('⌘','Ctrl+')}</span></button>)}</div>}
  <main className="workspace" style={{"--picture-ratio":project.width/project.height,gridTemplateColumns:`${workspace.dimensions.media}px minmax(0,1fr) ${workspace.dimensions.inspector}px`}}>
   <section className="media-panel panel"><nav className="category-tabs">{tabs.map(([name,Icon])=><button key={name} title={name} className={tab===name?'active':''} onClick={()=>{setTab(name);setSearch('');}}><Icon size={17} strokeWidth={1.6}/><span>{name}</span></button>)}</nav><div className="media-body">{tab!=='Devlog'&&<aside className="library-sidebar">{(tab==='Media'?['Import','Media','Timeline','Subprojects','Yours','Spaces','Library']:tab==='Audio'?['Import','Your audio']:tab==='Text'?['Add text','Text presets']:tab==='Filters'?['Featured','Basic']:tab==='Adjustment'?['Custom']:['Overview']).map((name,i)=><button key={name} className={`${sidebar===name||i===0?'selected':''} ${['Media','Timeline','Subprojects'].includes(name)?'indent':''}`} onClick={()=>{setSidebar(name);if(['Subprojects','Spaces'].includes(name))notify(name==='Spaces'?'This local editor does not connect to CapCut cloud spaces.':'Select timeline clips, then use Timeline → Create compound clip. Open a compound’s contents from its inspector.');if(name==='Import'&&tab==='Audio')importMedia();}}>{name}{['Import','Yours','Spaces','Library'].includes(name)&&<ChevronDown size={11}/>}</button>)}</aside>}
   <div className="library-content">
   {tab==='Devlog'&&<Devlog/>}
   {tab==='Audio'&&<button className="secondary voiceover-entry" disabled={!!busy} onClick={openVoiceover}><Mic size={16}/> Record voice-over</button>}
   {(tab==='Media'||tab==='Audio')&&<MediaBrowser project={project} search={search} onSearch={setSearch} tab={tab} sidebar={sidebar} busy={busy} onProxy={generateProxy} onImport={importMedia} onAdd={(a,range)=>addAsset(a,undefined,undefined,range)} onChange={commit} onPreview={()=>setPlaying(false)} playing={playing} notify={notify} NumberField={NumberField}/>}
   {tab==='Text'&&<><h3>Text</h3><button className="add-text" onClick={()=>addText()}><Type size={30}/><span>Default text</span><Plus size={15}/></button><h4>Text presets</h4><div className="preset-grid">{[['Title',{bold:true,fontSize:110}],['Subtitle',{fontSize:54,y:350}],['CHAPTER 01',{fontSize:65,bold:true,color:'#f4dc88'}],['Your story',{fontSize:95,fontFamily:'Georgia'}]].map(([text,style])=><button key={text} onClick={()=>addText(text,style)} style={{color:style.color,fontFamily:style.fontFamily,fontWeight:style.bold?700:400}}>{text}</button>)}</div></>}
   {tab==='Filters'&&<AssetLibrary mode="filters" clip={rawClip} disabled={clip&&locked(project,clip)} NumberField={NumberField} onPatch={v=>patch(clip.id,v)}/>}
   {tab==='Adjustment'&&(clip&&clip.type!=='audio'?<ColorControls key={clip.id} clip={rawClip} disabled={locked(project,clip)} onPatch={values=>patch(clip.id,values)} NumberField={NumberField}/>:<p className="muted">Select a visual clip to adjust its color.</p>)}
   {tab==='Stickers'&&<AssetLibrary mode="stickers" onSticker={addSticker} NumberField={NumberField}/>}
   {tab==='Transitions'&&<TransitionLibrary project={project} selected={selected} onChange={commit} NumberField={NumberField}/>}
   {tab==='Effects'&&<Effects clip={rawClip} disabled={clip&&locked(project,clip)} onPatch={values=>patch(clip.id,values)} NumberField={NumberField}/>}
   {tab==='Captions'&&<Captions key={activeId(project)} project={project} preview={previewCaptions} setPreview={setPreviewCaptions} include={includeCaptions} setInclude={setIncludeCaptions} selected={selected} time={time} onChange={fn=>{if(projectRef.current.id!==project.id||activeId(projectRef.current)!==activeId(project))throw new Error("Return to the original timeline and retry.");commit(fn);}} onSelect={id=>setSelected(includeCaptions?id:null)} onSeek={seekTo} NumberField={NumberField} notify={notify}/>}
   </div></div></section>
   <section ref={fullscreen.panel} tabIndex={-1} className={`player-panel panel ${fullscreen.idle?'player-idle':''}`}><div className="panel-heading"><span className="player-name">{slip.preview?`Slip preview · Source ${timecode(slip.preview.clip.in+(slip.preview.time-slip.preview.clip.start)*slip.preview.clip.speed,project.fps)}`:`Player · ${activeTab(project).name}`}</span>{!theater&&!slip.preview&&<GuideTools guide={guide}/>}</div><div className={`preview-stage ${!total?'empty-preview':''}`} onDoubleClick={guide.drawing?undefined:fullscreen.toggle}>{total>0?<Preview guide={slip.preview||fullscreen.active?null:guide} key={activeId(project)} project={previewProject} muted={recordingMuted} time={slip.preview?.time??time} seekRevision={seekRevision} playing={playing} onTime={updateTime} onError={message=>{setPlaying(false);notify(message);}} onEnd={()=>setPlaying(false)} selected={!slip.preview&&clip&&!locked(project,clip)?selected:null} onSelect={setSelected} onBegin={()=>setPlaying(false)} onCancel={()=>{if(gesture.current){projectRef.current=gesture.current;setProject(gesture.current);gesture.current=null;}}} onMove={patch} canvasRef={canvasRef}/>:<div className="preview-placeholder"><Film size={36} strokeWidth={1}/><span>Your story starts here</span></div>}</div>
    {!fullscreen.active&&canSlip(rawClip)&&<SlipSlider key={rawClip.id} project={project} clip={rawClip} slip={slip}/>}
    <div className="player-controls">{fullscreen.active&&<input className="fullscreen-seek" type="range" aria-label="Seek preview" min="0" max={total} step={1/project.fps} value={time} onChange={e=>seekTo(Number(e.target.value))}/>}<div className="time-display"><TimecodeField time={slip.preview?.time??time} fps={project.fps} onSeek={seekTo}/><i>/</i>{timecode(total,project.fps)}</div><div className="transport">{tool(SkipBack,'Previous frame',()=>{setPlaying(false);setTime(t=>Math.max(0,t-1/project.fps));})}{tool(playing?Pause:Play,playing?'Pause (Space)':'Play (Space)',play,false,!total)}{tool(SkipForward,'Next frame',()=>{setPlaying(false);setTime(t=>Math.min(total,t+1/project.fps));})}</div><div className="player-tools"><button title="Project aspect ratio" onClick={()=>setSettings(true)}>Ratio</button><button className="caption-preview-toggle" aria-label={hasCaptions?'Preview captions':'Add captions'} aria-pressed={hasCaptions?previewCaptions:undefined}
      title={hasCaptions?commandTitle('previewCaptions')+' · Does not change export':'Generate or import captions for this timeline'}
      onClick={togglePreviewCaptions}><b aria-hidden="true">CC</b><span>{captionLabel}</span></button>{theater&&!fullscreen.active&&!slip.preview&&<GuideTools guide={guide}/>}{!fullscreen.active&&<button className={`icon-button theater-toggle ${theater?'active':''}`} aria-label={commandTitle('theater')} title={theater?'Exit theater mode (Esc)':commandTitle('theater')} aria-pressed={theater} onClick={toggleTheater}><RectangleHorizontal size={17}/>{theater&&'Exit theater'}</button>}{tool(fullscreen.active?Minimize:Maximize,fullscreen.active?'Exit fullscreen (Esc)':commandTitle('fullscreenPreview'),fullscreen.toggle,false,!total)}</div></div></section>
   <section className="inspector-panel panel">{selection.filter(id=>project.clips.some(c=>c.id===id)).length>1?<BatchInspector project={project} ids={selection} onChange={(key,value,kind)=>commit(p=>batchProperties(p,selection,key,value,kind,time))}/>:!clip?<><div className="panel-heading accent">Details</div><div className="project-details"><dl><dt>Name:</dt><dd>{project.name}</dd><dt>Saved:</dt><dd>{saved?'Saved locally':'Saving…'}</dd><dt>Imported media:</dt><dd>Stay in original location</dd><dt>Arrange layers:</dt><dd>Turned on</dd><dt>Proxy:</dt><dd>{project.useProxies?'Turned on':'Turned off'}</dd></dl><hr/><dl><dt>Aspect ratio:</dt><dd>{project.width===project.height?'1:1':project.width/project.height===4/3?'4:3':project.width>project.height?'16:9':'9:16'}</dd><dt>Resolution:</dt><dd>{project.width} × {project.height}</dd><dt>Frame rate:</dt><dd>{project.fps.toFixed(2)}fps</dd></dl><p className="details-hint">Select a clip to adjust its properties.</p></div><div className="inspector-footer"><button className="secondary" onClick={()=>setSettings(true)}>Modify</button></div></>:<><div className="inspector-tabs">{(clip.type==='audio'?['Audio','Speed','Animation']:clip.type==='text'?['Text','Animation','Adjustment']:['Video','Audio','Speed','Animation','Adjustment']).map(name=><button className={(inspector===name||(inspector==='Basic'&&name===(clip.type==='text'?'Text':clip.type==='audio'?'Audio':'Video')))?'active':''} key={name} onClick={()=>setInspector(name)}>{name}</button>)}</div><div className={`inspector-content ${clip&&locked(project,clip)?'locked-inspector':''}`}><div className="sub-tabs"><button className="active">{inspector==='Speed'?'Normal':inspector==='Animation'?'Keyframes':'Basic'}</button></div>
   {clip.type==='text'&&(inspector==='Basic'||inspector==='Text')&&<TextControls clip={clip} fps={project.fps} onPatch={values=>patch(clip.id,values)} onAnimate={next=>commit(p=>({...p,clips:p.clips.map(c=>c.id===next.id?next:c)}))} NumberField={NumberField}/>}
   {inspector==='Speed'?<SpeedControls key={clip.id} clip={rawClip} onPatch={values=>patch(clip.id,values)} onProcess={processSpeed} onReset={()=>commit(p=>resetSpeed(p,clip.id))} NumberField={NumberField} busy={busy}/>:inspector==='Animation'?<><KeyframeEditor key={clip.id} clip={rawClip} time={time} fps={project.fps} NumberField={NumberField} onSeek={seekTo} onChange={next=>commit(p=>({...p,clips:p.clips.map(c=>c.id===next.id?next:c)}))}/><section>{sectionTitle('Fade')}<NumberField label="Fade in" suffix="s" value={clip.fadeIn} min={0} max={clip.duration} step={.1} onChange={v=>patch(clip.id,{fadeIn:v})}/><NumberField label="Fade out" suffix="s" value={clip.fadeOut} min={0} max={clip.duration} step={.1} onChange={v=>patch(clip.id,{fadeOut:v})}/></section></>:inspector==='Adjustment'?<ColorControls key={clip.id} clip={rawClip} disabled={locked(project,clip)} onPatch={values=>patch(clip.id,values)} NumberField={NumberField}/>:inspector==='Audio'||clip.type==='audio'?<AudioControls key={clip.id} clip={clip} asset={asset} onPatch={values=>patch(clip.id,values)} NumberField={NumberField} RangeField={RangeField} busy={busy} onApplyVocal={values=>applyVocal(clip.id,values)}/>:<><section>{sectionTitle('Transform',()=>patch(clip.id,{scale:100,x:0,y:0,rotation:0}))}<RangeField label="Scale" value={clip.scale} min={1} max={300} onChange={v=>patch(clip.id,{scale:v})}/><div className="uniform"><Check size={12}/><span>Uniform scale</span></div><div className="position-row"><NumberField label="Position X" value={clip.x} onChange={v=>patch(clip.id,{x:v})}/><NumberField label="Y" value={clip.y} onChange={v=>patch(clip.id,{y:v})}/></div><NumberField label="Rotate" suffix="°" value={clip.rotation} min={-360} max={360} onChange={v=>patch(clip.id,{rotation:v})}/><div className="align-buttons">{tool(AlignCenter,'Center clip',()=>patch(clip.id,{x:0,y:0}))}{tool(RotateCcw,'Rotate left 90°',()=>patch(clip.id,{rotation:clip.rotation-90}))}{tool(Expand,'Reset scale',()=>patch(clip.id,{scale:100}))}</div></section><section>{sectionTitle('Blend',()=>patch(clip.id,{opacity:100,blendMode:'normal'}))}<label className="number-field"><span>Mode</span><select aria-label="Blend mode" value={clip.blendMode||'normal'} onChange={e=>patch(clip.id,{blendMode:e.target.value})}>{Object.entries(blendTools.modes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><RangeField label="Opacity" value={clip.opacity} max={100} onChange={v=>patch(clip.id,{opacity:v})}/></section></>}
   {asset?.sequence&&<section><h3>Compound clip</h3><button className="secondary" aria-label="Edit compound contents" onClick={editCompound}>Edit compound contents</button><p className="muted">{asset.sequence.clips.length} editable clips inside this sequence</p></section>}
   {clip.type==='video'&&<MotionControls key={`motion-${clip.id}`} project={project} clip={rawClip} asset={asset} busy={busy} onStabilize={options=>runMotion('stabilize',options)} onReset={()=>commit(p=>resetStabilization(p,clip.id))} onTrack={isMac?options=>runMotion('track',options):null} NumberField={NumberField}/>}
   {clip.trackingOriginal&&<section><h3>Motion tracking</h3><button className="secondary" onClick={()=>commit(p=>resetTracking(p,clip.id))}>Remove motion tracking</button></section>}
   {['video','image'].includes(clip.type)&&<CutoutControls key={`cutout-${clip.id}`} clip={clip} onPatch={values=>patch(clip.id,values)} onAuto={isMac?autoCutout:null} onReset={()=>commit(p=>resetCutout(p,clip.id))} busy={busy} NumberField={NumberField}/>}
   {clip.type!=='audio'&&<MaskControls clip={clip} onPatch={values=>patch(clip.id,values)} NumberField={NumberField}/>}
   {['video','image'].includes(clip.type)&&<CropControls clip={clip} asset={asset} onChange={values=>patch(clip.id,values)} NumberField={NumberField}/>}
   <section>{sectionTitle('Timing')}<NumberField label="Start" suffix="s" value={clip.start} min={0} step={.1} onChange={v=>patch(clip.id,{start:v})}/><NumberField label="Duration" suffix="s" value={clip.duration} min={1/project.fps} max={asset&&asset.type!=='image'?(asset.duration-clip.in)/clip.speed:3600} step={.1} onChange={v=>patch(clip.id,{duration:v})}/><p className="clip-filename">{clip.name}</p></section></div></>}
   </section>
  {workspace.separator('media','Resize media and player panels')}{workspace.separator('inspector','Resize player and inspector panels')}
  </main>
  {workspace.separator('timeline','Resize timeline panel')}
  <section className="timeline-panel panel" style={{flexBasis:workspace.dimensions.timeline}}>
  <TimelineTabs key={project.id} project={project} selected={selection.length} disabled={!ready||!!busy||!!voiceover} onAction={changeCut}/>
  <div className="timeline-toolbar"><div className="toolbar-group timeline-edit-tools">
    {tool(MousePointer2,commandTitle('selectionTool'),()=>setEditingTool('selection'),editingTool==='selection')}
    <span className="toolbar-divider"/>
    {tool(Undo2,commandTitle('undo'),undo,false,!history.current.past.length)}{tool(Redo2,commandTitle('redo'),redo,false,!history.current.future.length)}<span className="toolbar-divider"/>
    {tool(SplitIcon,commandTitle('split'),split,false,!total)}{tool(TrimStartIcon,commandTitle('trimLeft'),actionRef.current.trimLeft,false,!editable.length)}{tool(TrimEndIcon,commandTitle('trimRight'),actionRef.current.trimRight,false,!editable.length)}
    {tool(Trash2,commandTitle('delete'),()=>remove(),false,!editable.length)}{tool(ChevronsLeftRight,commandTitle('rippleDelete'),()=>remove(true),false,!editable.length)}
    {tool(Scissors,commandTitle('bladeTool'),()=>setEditingTool('blade'),editingTool==='blade')}
    {tool(Copy,commandTitle('duplicate'),duplicate,false,!editable.length)}{tool(ClipboardPaste,commandTitle('paste'),paste,false,!clipboard.current)}
    {tool(Music2,commandTitle('extractAudio'),actionRef.current.extractAudio,false,!editable.some(c=>c.type==='video'&&!c.audioSeparated&&project.assets.find(a=>a.id===c.assetId)?.hasAudio))}
    {tool(Flag,commandTitle('marker'),marker)}{tool(Type,'Add text',()=>{setTab('Text');addText();})}
    {tool(MoreHorizontal,'More timeline tools',e=>setContextMenu({x:Math.min(window.innerWidth-280,100),y:Math.min(window.innerHeight-440,timelineRef.current.getBoundingClientRect().top)}))}
  </div><div className="toolbar-group timeline-zoom-tools">
    <label className="waveform-height" title="Waveform height · Normal, half or full clip height. Audio volume stays the same.">
     <AudioLines size={15} aria-hidden="true"/>
     <select aria-label="Waveform height" value={waveformHeight} onChange={changeWaveformHeight}>
      <option value="normal">Normal</option><option value="50">50%</option><option value="100">100%</option>
     </select>
    </label>
    {tool(Mic,commandTitle('recordVoiceover'),openVoiceover,false,!!busy)}<select className="placement-mode" aria-label="Clip placement" title="Insert preserves existing material. Overwrite replaces the covered interval." value={project.editMode||'insert'} onChange={e=>commit(p=>({...p,editMode:e.target.value}))}><option value="insert">Insert</option><option value="overwrite">Overwrite</option></select>{tool(ArrowLeftRight,commandTitle('magnetic'),actionRef.current.magnetic,!!project.magneticMain)}{tool(Magnet,commandTitle('snap'),()=>setSnap(v=>!v),snap)}{tool(Link,commandTitle('linkedSelection'),actionRef.current.linkedSelection,project.linkedSelection!==false)}<span className="toolbar-divider"/>{tool(Expand,commandTitle('fit'),fit)}{tool(ZoomOut,commandTitle('zoomOut'),actionRef.current.zoomOut)}<input type="range" aria-label="Timeline zoom" min={Math.log(.01)} max={Math.log(180)} step="0.01" value={Math.log(zoom)} onChange={e=>changeZoom(Math.exp(Number(e.target.value)))}/>{tool(ZoomIn,commandTitle('zoomIn'),actionRef.current.zoomIn)}</div></div>
  <div className={`timeline-scroll ${editingTool==='blade'?'blade-mode':''}`} ref={timelineRef} tabIndex={0} aria-label="Editing timeline" onContextMenu={e=>{e.preventDefault();setContextMenu({x:Math.min(e.clientX,window.innerWidth-280),y:Math.max(8,Math.min(e.clientY,window.innerHeight-440))});}}><div className="timeline-surface" style={{width:Math.max(timelineRef.current?.clientWidth||1000,(Math.max(total+2,10))*zoom+100)}}><div className="ruler" onPointerDown={seek}><div className="ruler-label" onPointerDown={e=>e.stopPropagation()}>{tool(Plus,'Add video track',()=>addTrack('video'))}{tool(Music2,'Add audio track',()=>addTrack('audio'))}</div>{(()=>{const interval=[1,2,5,10,15,30,60,120,300,600,1800,3600,7200,14400].find(n=>n*zoom>=70)||28800;return Array.from({length:Math.ceil(Math.max(total+2,10)/interval)+1},(_,i)=>{const s=i*interval;return <div className="ruler-tick" key={i} style={{left:80+s*zoom}}><span>{timecode(s).slice(s>=3600?0:3,8)}</span></div>;});})()}{(project.markers||[]).map(m=><button key={m.id} className="timeline-marker" title={`${m.name} · ${timecode(m.time,project.fps)} (right-click to delete)`} aria-label={m.name} style={{left:80+m.time*zoom}} onPointerDown={e=>{e.stopPropagation();seekTo(m.time);}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();commit(p=>({...p,markers:p.markers.filter(x=>x.id!==m.id)}));}}><Flag size={13}/></button>)}</div>
  {tracks.map((track,index)=>!track.collapsed&&<div key={index} className={`track track-${index} ${track.locked?'locked-track':''}`} style={{height:trackHeight(track)}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.stopPropagation();drop(e,index);}} onPointerDown={e=>{if(e.target===e.currentTarget)selectBackground(e);}}><div className="track-label" style={{height:trackHeight(track)}} onPointerDown={e=>e.stopPropagation()} onContextMenu={e=>{e.preventDefault();e.stopPropagation();setTrackMenu({index,x:e.clientX,y:Math.min(e.clientY,window.innerHeight-200)});}}><div className="track-name-row">{editingTrack===index?<input aria-label="Track name" autoFocus defaultValue={track.name} onBlur={e=>{commit(p=>renameTrack(p,index,e.target.value));setEditingTrack(null);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=track.name;e.currentTarget.blur();}}}/>:<span title={`${track.name}${index===mainTrack(project)?' · Main track':''} · Double-click to rename`} onDoubleClick={()=>setEditingTrack(index)}>{track.name}</span>}<button className="track-options" aria-label={`Track options: ${track.name}`} onClick={e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();setTrackMenu({index,x:r.right,y:Math.min(r.top,window.innerHeight-200)});}}><MoreHorizontal size={11}/></button></div><div className="track-buttons">{tool(track.locked?LockKeyhole:Unlock,`${track.locked?'Unlock':'Lock'} ${track.name} track`,()=>toggleTrack(index,'locked'),track.locked)}{tool(track.muted?VolumeX:Volume2,`${track.muted?'Unmute':'Mute'} ${track.name} track`,()=>toggleTrack(index,'muted'),track.muted)}{track.kind!=='audio'&&tool(track.hidden?EyeOff:Eye,`${track.hidden?'Show':'Hide'} ${track.name} track`,()=>toggleTrack(index,'hidden'),track.hidden)}</div></div>{!timeline.clips.length&&index===mainTrack(project)&&<div className="timeline-empty" onClick={()=>importMedia()}><Film size={16}/><span>Drag material here and start to create</span></div>}{timeline.clips.filter(c=>c.track===index).map(c=>{const a=project.assets.find(a=>a.id===c.assetId);return <div key={c.id} data-clip-id={c.id} title={canSlip(c)&&editingTool==='selection'?'Shift-drag to slip contents · Shift-click to select':undefined} aria-label={`${c.name}${c.disabled?' (disabled)':''}, ${timecode(c.start,project.fps)}`} className={`timeline-clip ${slip.preview?.clip.id===c.id?'slip-active':''} ${c.type} ${waveformHeight==='100'&&(c.type==='audio'||(c.type==='video'&&a?.hasAudio))?'full-waveform':''} ${selection.includes(c.id)?'selected':''} ${c.muted||track.muted?'muted-clip':''} ${track.hidden||c.disabled?'hidden-clip':''}`} style={{left:80+c.start*zoom,width:Math.max(8,c.duration*zoom),height:c.type==='text'?36:trackHeight(track)-11,top:c.type==='text'?(trackHeight(track)-36)/2:6}} onPointerDown={e=>dragClip(e,c)} onContextMenu={()=>{if(!selection.includes(c.id))setSelected(c.id);}} onDoubleClick={()=>{setSelected(c.id);setTime(c.start);setInspector('Basic');}}><div className="trim-handle left" onPointerDown={e=>dragClip(e,c,'left')}/><div className="clip-title">{c.muted||track.muted?<VolumeX size={11}/>:c.type==='text'?<Type size={11}/>:c.type==='audio'?<Music2 size={11}/>:<Film size={11}/>}<span>{c.type==='text'?c.text:c.name}</span>{c.linkId&&<Link size={10}/ >}{c.groupId&&<Layers size={10}/>}</div>{a&&c.type!=='audio'&&<TimelineThumbnails clip={c} asset={a} zoom={zoom} viewport={timelineViewport} height={trackHeight(track)-29}/>}{a&&(c.type==='audio'||(c.type==='video'&&a.hasAudio))&&<TimelineWaveform clipHeight={trackHeight(track)-13} heightMode={waveformHeight} clip={c} asset={vocalTools.activeRender(c,a)?{...a,id:"vocal-"+c.vocal.render.key,url:c.vocal.render.url,path:c.vocal.render.path}:a} zoom={zoom} viewport={timelineViewport} muted={c.muted||track.muted}/>}<div className="trim-handle right" onPointerDown={e=>dragClip(e,c,'right')}/></div>;})}{transitionTools.transitions(project).filter(t=>t.track===index).map(t=><TimelineTransition key={t.to} transition={t} zoom={zoom} project={project} onChange={commit} onSelect={id=>{setSelected(id);setTab('Transitions');}}/>)}<div className="track-resizer" title="Resize track" aria-label={`Resize ${track.name} track`} onPointerDown={e=>resizeTrack(e,index)}/></div>)}
  {snap&&snapGuide!==null&&<div className="cut-guide" aria-hidden="true" data-snap-time={snapGuide} style={{left:80+snapGuide*zoom}}><span>{timecode(snapGuide,project.fps)}</span></div>}
  {marquee&&<div className="selection-marquee" style={marquee} aria-label="Selection rectangle"/>}<div className="playhead" style={{left:80+time*zoom}} onPointerDown={seek}><div/><i/></div></div></div><div className="timeline-status"><span>{timeline.clips.length} clips <i>·</i> {selection.filter(id=>project.clips.some(c=>c.id===id)).length} selected <i>·</i> {project.fps} fps</span><span>{editingTool==='blade'?`Blade: click a clip to cut · ${shortcutLabel(commands.find(c=>c.id==='selectionTool').key,isMac)} to select`:'Shift-drag to slip contents · Shift-click to select · Right-click for tools'} <i>·</i> Space to play</span></div></section>
  {trackMenu&&<div className="timeline-context track-context" role="menu" style={{left:trackMenu.x,top:trackMenu.y}} onPointerDown={e=>e.stopPropagation()}>
    <button role="menuitem" onClick={()=>{setEditingTrack(trackMenu.index);setTrackMenu(null);}}>Rename track</button>
    <button role="menuitem" disabled={menuRow<=0} onClick={()=>{commit(p=>reorderTrack(p,trackMenu.index,rows[menuRow-1]));setTrackMenu(null);}}>Move track up</button>
    <button role="menuitem" disabled={menuRow===rows.length-1} onClick={()=>{commit(p=>reorderTrack(p,trackMenu.index,rows[menuRow+1]));setTrackMenu(null);}}>Move track down</button>
    <button role="menuitem" disabled={rows.length<=1||tracks[trackMenu.index].locked} onClick={()=>{const index=trackMenu.index;setTrackMenu(null);if(project.clips.some(c=>c.track===index))setRemoveTrack(index);else commit(p=>deleteTrack(p,index));}}>Delete track</button>
  </div>}
  {removeTrack!==null&&<div className="modal-backdrop"><div className="modal"><div className="modal-header"><h2>Delete {tracks[removeTrack]?.name}?</h2></div><p>This removes the track and its {project.clips.filter(c=>c.track===removeTrack).length} clips from the timeline. Source files stay in your library. You can undo this edit.</p><div className="modal-footer"><button className="secondary" onClick={()=>setRemoveTrack(null)}>Cancel</button><button className="primary" onClick={()=>{commit(p=>deleteTrack(p,removeTrack));setRemoveTrack(null);setSelected(null);}}>Delete track and clips</button></div></div></div>}
  {contextMenu&&<div className="timeline-context" role="menu" style={{left:contextMenu.x,top:contextMenu.y}} onPointerDown={e=>e.stopPropagation()}>{['split','splitAll','toggleClips','trimLeft','trimRight','slipLeft','slipRight','copy','cut','paste','duplicate','delete','rippleDelete','extractAudio','createCompound','editCompound','link','unlink','group','ungroup','muteClips','closeGaps','selectAll'].map(id=>{const c=commands.find(c=>c.id===id);return <button role="menuitem" key={id} disabled={id==='slipLeft'||id==='slipRight'?!canSlip(rawClip)||!editable.length:id==='paste'?!clipboard.current:['selectAll','split'].includes(id)?!project.clips.length:['copy'].includes(id)?!selection.length:!editable.length} onClick={()=>{setContextMenu(null);actionRef.current[id]();}}><span>{c.label}</span><kbd>{shortcutLabel(c.key,isMac)}</kbd></button>;})}<p>Ripple delete closes removed time on the affected tracks.</p></div>}
  {slip.preview&&!slip.preview.slider&&<SlipReadout preview={slip.preview}/>}
  {toast&&<div className="toast"><Info size={16}/>{toast}</div>}
  {compoundEditor&&<CompoundEditor snap={snap} key={compoundEditor.assetId} sequence={compoundEditor.sequence} library={project.assets.filter(a=>a.id!==compoundEditor.assetId)} NumberField={NumberField} actionRef={compoundActions} onClose={()=>setCompoundEditor(null)} onApply={(sequence,rendered)=>{commit(p=>updateCompound(p,compoundEditor.assetId,sequence,rendered));setCompoundEditor(null);notify('Compound updated');}}/>}
  {screenTake&&<ScreenRecorder controls={screenControls} onLive={setScreenLive}
    canPlay={!!total} playing={playing} play={play} setPlaying={setPlaying} muted={recordingMuted} setMuted={setRecordingMuted}
    theater={theater} toggleTheater={toggleTheater} fullscreen={fullscreen.active}
    hasCaptions={!!hasCaptions} captions={previewCaptions} toggleCaptions={togglePreviewCaptions}
    start={activeId(project)===screenTake.tab?screenTake.start:time} fps={project.fps} timeline={activeTab(project).name} onKeep={keepScreen} onClose={()=>setScreenTake(null)}/>}
  {voiceover&&<Voiceover start={voiceover.start} fps={project.fps} onStart={mute=>{setRecordingMuted(mute);setTime(voiceover.start);setPlaying(total>voiceover.start);}} onStop={()=>{setPlaying(false);setRecordingMuted(false);}} onSave={keepVoiceover} onClose={()=>{setVoiceover(null);setTime(voiceover.start);}}/>}
  {recovery&&<div className="modal-backdrop"><div className="modal"><div className="modal-header"><h2>Project recovery</h2>{tool(X,'Close recovery',()=>setRecovery(null))}</div><p className="muted">{projectPath||'This project has not been saved to a chosen location.'}</p><p>Restore an earlier local snapshot. Your current edit is kept as another snapshot.</p><div className="recovery-list">{recovery.length?recovery.map(row=><button className="secondary" key={row.id} onClick={async()=>{try{const p=await api.recover(row.id);loadProject(p);await refreshSession();setRecovery(null);notify('Snapshot restored');}catch(e){notify(e.message);}}}>{new Date(row.at).toLocaleString()} · {row.name} · {row.clips} clips</button>):<p className="muted">No recovery snapshots yet. Edits are saved automatically.</p>}</div></div></div>}
  {settings&&<div className="modal-backdrop"><div className="modal settings-modal"><div className="modal-header"><h2>Project settings</h2>{tool(X,'Close settings',()=>setSettings(false))}</div><label className="modal-field">Aspect ratio<select value={`${project.width}:${project.height}`} onChange={e=>{const [width,height]=e.target.value.split(':').map(Number);commit(p=>({...p,width,height}));}}><option value="1920:1080">16:9 · Landscape</option><option value="1080:1920">9:16 · Portrait</option><option value="1080:1080">1:1 · Square</option><option value="1440:1080">4:3 · Standard</option></select></label><label className="modal-field">Frame rate<select value={project.fps} onChange={e=>commit(p=>({...p,fps:Number(e.target.value)}))}>{[24,25,30,60].map(f=><option key={f} value={f}>{f} fps</option>)}</select></label><p className="muted">{projectPath?`Saved project: ${projectPath}`:"Project has not been saved to a chosen location."} Local recovery snapshots are saved automatically.</p><div className="modal-footer"><button className="primary" onClick={()=>setSettings(false)}>Done</button></div></div></div>}
  {shortcuts&&<ShortcutEditor value={shortcutOverrides} onClose={()=>setShortcuts(false)} onSave={value=>{setShortcutOverrides(value);setShortcuts(false);timelineRef.current?.focus({preventScroll:true});notify('Keyboard shortcuts saved');}}/>}
  {exportOpen&&<div className="modal-backdrop"><div className="modal export-modal"><div className="modal-header"><h2>Export</h2>{tool(X,'Close export',()=>setExportOpen(false),false,progress!==null&&progress<100)}</div>{exported?<div className="export-success"><CheckCircle2 size={48}/><h2>{exportType==='audio'?'Audio exported':'Video exported'}</h2><p>{exported.split(/[\\/]/).at(-1)}</p><button className="primary" onClick={()=>api.showExport()}>Show in Finder</button></div>:<><div className="export-overview">{exportType==='audio'?<Music2 size={32}/>:<Film size={32}/>}<div><b>{project.name}{project.timelines?.length>1&&" · "+activeTab(project).name}</b><span>{timecode(exportTotal,project.fps)} · {(exportType==='video'?videoProject:project).clips.length} clips</span></div></div><label className="modal-field">Export type<select aria-label="Export type" value={exportType} disabled={progress!==null} onChange={e=>setExportType(e.target.value)}><option value="video">Video · MP4</option><option value="audio">Audio only</option></select></label>{exportType==='audio'?<><label className="modal-field">Audio format<select aria-label="Audio format" value={audioFormat} disabled={progress!==null} onChange={e=>setAudioFormat(e.target.value)}><option value="wav">WAV · uncompressed 24-bit</option><option value="mp3">MP3</option><option value="m4a">M4A · AAC</option></select></label>{audioFormat!=='wav'&&<label className="modal-field">Audio bitrate<select aria-label="Audio bitrate" value={audioBitrate} disabled={progress!==null} onChange={e=>setAudioBitrate(Number(e.target.value))}>{[128,192,256,320].map(n=><option key={n} value={n}>{n} kbps</option>)}</select></label>}<p className="muted">48 kHz · Stereo · Mixes unmuted timeline audio, including voice effects, EQ, fades, and volume changes.</p></>:<><label className="modal-field">Resolution<select value={resolution} disabled={progress!==null} onChange={e=>setResolution(e.target.value)}><option value="720">720p</option><option value="1080">1080p</option><option value="2160">4K</option></select></label><label className="modal-field">Quality<select value={quality} disabled={progress!==null} onChange={e=>setQuality(e.target.value)}><option value="high">High quality</option><option value="standard">Recommended</option></select></label><label className="modal-field">Frame rate<select value={exportFps} disabled={progress!==null} onChange={e=>setExportFps(Number(e.target.value))}>{[24,25,30,60].map(f=><option key={f} value={f}>{f} fps</option>)}</select></label><label className="modal-field">Codec<select aria-label="Export codec" disabled={progress!==null} value={exportCodec} onChange={e=>setExportCodec(e.target.value)}><option value="h264">H.264 · MP4</option><option value="hevc">HEVC / H.265 · MP4</option></select></label>{hasCaptions&&<div className="caption-export-choice">
    <label><input type="checkbox" aria-label="Include captions in video" checked={includeCaptions} disabled={progress!==null} onChange={e=>setIncludeCaptions(e.target.checked)}/> Include captions in video</label>
    <p>{includeCaptions?'Enabled captions on visible tracks will be permanently visible in the MP4.':'The MP4 will omit caption clips. Titles and other text stay in the video.'}</p>
   </div>}<label className="speed-reverse"><input aria-label="Custom export bitrate" type="checkbox" checked={customBitrate} disabled={progress!==null} onChange={e=>setCustomBitrate(e.target.checked)}/> Custom video bitrate</label>{customBitrate&&<NumberField label="Video bitrate" value={exportBitrate} min={.1} max={200} step={.5} suffix="Mbps" onChange={setExportBitrate}/>}</>}<label className="speed-reverse"><input aria-label="Export selected range" type="checkbox" checked={exportRange} disabled={progress!==null} onChange={e=>{setExportRange(e.target.checked);if(!exportOut)setExportOut(exportTotal);}}/> Export a timeline range</label>{exportRange&&<><NumberField label="Export in" value={exportIn} min={0} max={exportTotal} step={1/project.fps} suffix="s" onChange={setExportIn}/><NumberField label="Export out" value={Math.min(exportOut,exportTotal)} min={0} max={exportTotal} step={1/project.fps} suffix="s" onChange={setExportOut}/><div className="speed-actions"><button className="secondary" disabled={progress!==null} onClick={()=>setExportIn(time)}>In at playhead</button><button className="secondary" disabled={progress!==null} onClick={()=>setExportOut(time)}>Out at playhead</button><button className="secondary" disabled={!selection.length||progress!==null} onClick={()=>{const clips=project.clips.filter(c=>selection.includes(c.id));setExportIn(Math.min(...clips.map(c=>c.start)));setExportOut(Math.max(...clips.map(c=>c.start+c.duration)));}}>Use selected clips</button></div></>}{exportType==='video'&&<p className="muted">Audio: AAC · 192 kbps · Includes applied voice effects</p>}{busy&&<p className="muted">Wait for audio or media processing to finish before exporting.</p>}{exportError&&<p className="error-message">{exportError}</p>}{progress!==null&&<div className="export-progress"><div><i style={{width:`${progress}%`}}/></div><span>Exporting… {Math.round(progress)}%</span></div>}<div className="modal-footer"><span className="muted">Exported locally on your computer</span>{progress!==null?<button className="secondary" onClick={()=>api.cancelExport()}>Cancel export</button>:<button className="primary" disabled={!exportTotal||!api||!!busy} onClick={doExport}><Upload size={15}/> Export</button>}</div></>}</div></div>}
 </div>;
}
