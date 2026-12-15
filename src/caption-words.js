// Offsets are relative to the cue. Moving a caption retains its performance.
export const defaultHighlight='#ffdd39';
export const highlightEnabled=p=>p.highlightWords??(p.includeCaptions===false||!p.clips.some(c=>c.caption));
export const highlightColor=p=>/^#[0-9a-f]{6}$/i.test(p.highlightColor)?p.highlightColor:defaultHighlight;
const tokens=text=>text?.match(/\S+/gu)||[];
const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}]/gu,'')||text;

// Interpolate only missing timestamps. Leave enough room for words that
// Whisper places at exactly the same instant, including across cue breaks.
function fillStarts(parts,duration,starts=[]){
 const count=parts.length;
 if(!count)return [];
 const gap=Math.min(.05,duration/count);
 const out=[0];
 let left=0;
 for(let i=1;i<=count;i++){
   if(i<count&&!Number.isFinite(starts[i]))continue;
   const right=i===count?duration:Math.min(duration-gap*(count-i),Math.max(out[left]+gap*(i-left),starts[i]));
   const weights=parts.slice(left,i).map(t=>Math.max(2,Array.from(t).length));
   const sum=weights.reduce((a,b)=>a+b,0);
   let acc=0;
   for(let k=left+1;k<i;k++){
     acc+=weights[k-left];
     out[k]=out[left]+gap*(k-left)+(right-out[left]-gap*(i-left))*acc/sum;
   }
   if(i<count)out[i]=right;
   left=i;
 }
 return out;
}

export function wordStarts(c){
 const parts=tokens(c.text),starts=c.wordStarts;
 if(Array.isArray(starts)&&starts.length===parts.length&&starts[0]===0&&
    starts.every((t,i)=>Number.isFinite(t)&&t<c.duration&&(!i||t>starts[i-1])))return starts;
 return fillStarts(parts,c.duration);
}

export function activeWord(c,local){
 if(local<0||local>=c.duration)return -1;
 const starts=wordStarts(c);
 for(let i=starts.length-1;i>=0;i--)if(local>=starts[i]-1e-7)return i;
 return -1;
}

export function captionFrame(project,c,local){
 if(!c.caption||!highlightEnabled(project))return c;
 return {...c,activeWord:activeWord(c,local),wordColor:highlightColor(project)};
}

// Match in speech order near the existing cues so corrections to the text
// never require replacing the user's captions or changing cue boundaries.
export function timeWords(cues,words=[],offset=0){
 if(!words.length)return cues;
 const speech=words.map(w=>({key:normalize(w.text),time:w.start+offset}));
 let cursor=0;
 return cues.map(c=>{
   const parts=tokens(c.text),duration=c.end-c.start;
   const starts=[];
   let hits=0;
   while(cursor<speech.length&&speech[cursor].time<c.start-.25)cursor++;
   for(const [i,part] of parts.entries()){
     const key=normalize(part);
     for(let j=cursor;j<speech.length&&j<cursor+8&&speech[j].time<c.end+.05;j++){
       if(speech[j].key!==key)continue;
       starts[i]=speech[j].time-c.start;
       cursor=j+1;
       hits++;
       break;
     }
   }
   if(!hits)return c;
   return {...c,wordStarts:fillStarts(parts,duration,starts)};
 });
}

export function syncCaptionWords(project,words,offset,length){
 const cues=project.clips.filter(c=>c.caption&&!project.tracks?.[c.track]?.locked&&
   c.start<offset+length&&c.start+c.duration>offset).sort((a,b)=>a.start-b.start)
   .map(c=>({id:c.id,start:c.start,end:c.start+c.duration,text:c.text}));
 const synced=timeWords(cues,words,offset).filter(c=>c.wordStarts);
 if(!synced.length)throw new Error('No matching words. Choose the voice track used for these captions.');
 const byId=new Map(synced.map(c=>[c.id,c.wordStarts]));
 return {...project,highlightWords:true,clips:project.clips.map(c=>byId.has(c.id)?{...c,wordStarts:byId.get(c.id)}:c)};
}
