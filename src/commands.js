// One command list drives the native menus, help panel, and renderer shortcuts.
export const commands = [
  ['new','New project','Mod+N','File'], ['open','Open project…','Mod+O','File'],
  ['save','Save project','Mod+S','File'], ['saveAs','Save project as…','Mod+Shift+S','File'],
  ['import','Import media…','Mod+I','File'], ['export','Export…','Mod+E','File'],
  ['undo','Undo','Mod+Z','Edit'], ['redo','Redo','Mod+Shift+Z','Edit'],
  ['cut','Cut','Mod+X','Edit'], ['copy','Copy','Mod+C','Edit'], ['paste','Paste at playhead','Mod+V','Edit'],
  ['selectAll','Select all clips','Mod+A','Edit'], ['duplicate','Duplicate','Mod+D','Edit'],
  ['split','Split at playhead','Mod+B','Timeline'], ['splitAll','Split all tracks','Mod+Shift+B','Timeline'], ['toggleClips','Enable / disable selected clips','V','Timeline'], ['delete','Delete','Backspace','Timeline'],
  ['rippleDelete','Ripple delete','Shift+Backspace','Timeline'],
  ['trimLeft','Trim start to playhead','Q','Timeline'], ['trimRight','Trim end to playhead','W','Timeline'],
  ['slipLeft','Slip contents left one frame','Alt+ArrowLeft','Timeline'],
  ['slipRight','Slip contents right one frame','Alt+ArrowRight','Timeline'],
  ['recordScreen','Record screen…','Mod+Shift+2','Timeline'],
  ['recordVoiceover','Record voice-over…','Mod+Shift+R','Timeline'],
  ['extractAudio','Separate audio',null,'Timeline'], ['closeGaps','Close gaps on selected tracks',null,'Timeline'],
  ['muteClips','Mute / unmute selected clips','Shift+M','Timeline'],
  ['selectionTool','Selection tool','A','Timeline'], ['bladeTool','Blade tool','B','Timeline'],
  ['createCompound','Create compound clip',null,'Timeline'], ['editCompound','Edit compound contents',null,'Timeline'],
  ['group','Group clips','Mod+G','Timeline'], ['ungroup','Ungroup clips','Mod+Shift+G','Timeline'],
  ['link','Link clips','Mod+L','Timeline'], ['unlink','Unlink clips','Mod+Shift+L','Timeline'], ['linkedSelection','Linked selection','`','Timeline'],
  ['magnetic','Main track magnet','P','Timeline'],
  ['snap','Toggle snapping','N','Timeline'], ['marker','Add marker','M','Timeline'],
  ['deleteMarker','Delete marker at playhead','Alt+M','Timeline'],
  ['previewCaptions','Toggle preview captions','C','Playback'],
  ['play','Play / pause','Space','Playback'], ['previousFrame','Previous frame','ArrowLeft','Playback'],
  ['nextFrame','Next frame','ArrowRight','Playback'], ['backSecond','Back one second','Shift+ArrowLeft','Playback'],
  ['forwardSecond','Forward one second','Shift+ArrowRight','Playback'],
  ['previousCut','Previous edit','ArrowUp','Playback'], ['nextCut','Next edit','ArrowDown','Playback'],
  ['start','Go to start','Home','Playback'], ['end','Go to end','End','Playback'],
  ['newTimeline','New timeline',null,'Timeline'], ['duplicateTimeline','Duplicate timeline',null,'Timeline'],
  ['theater','Theater mode','T','View'],
  ['fullscreenPreview','Fullscreen preview','F','View'],
  ['resetLayout','Reset workspace layout',null,'View'],
  ['zoomIn','Zoom in','Mod+=','View'], ['zoomOut','Zoom out','Mod+-','View'], ['fit','Fit timeline','Shift+Z','View'],
].map(([id,label,key,menu])=>({id,label,key,menu}));
export const textCommands = new Set(['undo','redo','cut','copy','paste','selectAll']);
export const isTextTarget = el => !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName==='INPUT'&&!['range','color','checkbox','radio','button'].includes(el.type)));
export function eventChord(event){
 let key=event.key===' '?'Space':event.key;
 if(!key||['Meta','Control','Shift','Alt','Dead','Unidentified'].includes(key))return null;
 if(event.altKey&&/^Key[A-Z]$/.test(event.code||''))key=event.code.slice(3);
 if(event.shiftKey&&/^Digit[0-9]$/.test(event.code||''))key=event.code.slice(5);
 if(key==='Delete')key='Backspace';
 let shift=!!event.shiftKey;
 if(key==='+'||key==='='){key='=';shift=false;}
 if(key==='~'||key==='`'){key='`';shift=false;}
 if(key.length===1)key=key.toUpperCase();
 return [event.metaKey||event.ctrlKey?'Mod':'',shift?'Shift':'',event.altKey?'Alt':'',key].filter(Boolean).join('+');
}
export function shortcutAction(event,list=commands){const chord=eventChord(event)?.toLowerCase();return list.find(c=>c.key?.toLowerCase()===chord)?.id;}
export function commandsFor(overrides={}){return commands.map(c=>({...c,key:Object.hasOwn(overrides,c.id)?overrides[c.id]:c.key}));}
export function shortcutErrors(overrides={}){
 const errors={},seen=new Map(),reserved=new Set(['Mod+Q','Mod+H','Mod+M','Mod+Space','Mod+Tab','Alt+F4']);
 for(const c of commandsFor(overrides)){
  if(c.key===null||c.key==='')continue;
  if(typeof c.key!=='string'||!/^(Mod\+)?(Shift\+)?(Alt\+)?([A-Z0-9=\-`]|Space|Backspace|Home|End|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|F([1-9]|1[0-2]))$/.test(c.key)){errors[c.id]='Unsupported key combination';continue;}
  const textOwner=commands.find(x=>textCommands.has(x.id)&&x.key===c.key);if(textOwner&&textOwner.id!==c.id){errors[c.id]=`Reserved for text ${textOwner.label.toLowerCase()}`;}
  if(reserved.has(c.key)){errors[c.id]='Reserved by the operating system';continue;}
  if(seen.has(c.key)){const other=seen.get(c.key);errors[c.id]=`Also assigned to ${other.label}`;errors[other.id]=`Also assigned to ${c.label}`;}else seen.set(c.key,c);
 }
 return errors;
}
export function validShortcutOverrides(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 const filtered=Object.fromEntries(commands.filter(c=>Object.hasOwn(value,c.id)).map(c=>[c.id,value[c.id]]));
 for(const id of ['slipLeft','slipRight','previewCaptions']){
  if(!Object.hasOwn(filtered,id)&&Object.values(filtered).includes(commands.find(c=>c.id===id).key))filtered[id]=null;
 }
 if(!Object.hasOwn(filtered,'recordScreen')&&Object.values(filtered).includes('Mod+Shift+2'))filtered.recordScreen=null;
 if(!Object.hasOwn(filtered,'theater')&&Object.values(filtered).includes('T'))filtered.theater=null;
 // Preserve existing custom F shortcuts when upgrading.
 if(!Object.hasOwn(filtered,'fullscreenPreview')&&Object.values(filtered).includes('F'))filtered.fullscreenPreview=null;
 return Object.keys(shortcutErrors(filtered)).length?{}:filtered;
}
export function shortcutLabel(key, mac = true) {
  if (!key) return '';
  return key.replace('Mod',mac?'⌘':'Ctrl').replace('Shift','⇧').replace('Alt',mac?'⌥':'Alt').replace('ArrowLeft','←').replace('ArrowRight','→').replace('ArrowUp','↑').replace('ArrowDown','↓').replace('Backspace','⌫').replace('`','~').split('+').join(' ');
}
