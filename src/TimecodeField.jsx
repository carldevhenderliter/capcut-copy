import React,{useState} from 'react';
import {timecode} from './model.js';
import {parseTimecode} from './navigation.js';
export default function TimecodeField({time,fps,onSeek}){
 const [draft,setDraft]=useState(null),[invalid,setInvalid]=useState(false);
 return <input className="timecode-input" aria-label="Playhead timecode" title="Enter HH:MM:SS:FF, MM:SS, or seconds" aria-invalid={invalid} value={draft??timecode(time,fps)} onFocus={e=>{setDraft(timecode(time,fps));e.target.select();}} onChange={e=>{setDraft(e.target.value);setInvalid(false);}} onBlur={()=>{setDraft(null);setInvalid(false);}} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();e.currentTarget.blur();}if(e.key==='Enter'){const value=parseTimecode(draft??'',fps);if(value===null){setInvalid(true);return;}onSeek(value);e.currentTarget.blur();}}}/>;
}
