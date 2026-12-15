import test from 'node:test';
import assert from 'node:assert/strict';
import {activeWord,captionFrame,highlightEnabled,syncCaptionWords,timeWords,wordStarts} from '../src/caption-words.js';
import {addCaptions,editCaption,splitCaption,mergeCaption,captionVideo} from '../src/captions.js';
import {addTimeline,switchTimeline} from '../src/timelines.js';
import {blankProject} from '../src/model.js';
import speech from '../electron/transcription.cjs';

const cue={start:5,end:7,text:'Welcome to\nCapCut!'};
const words=[{text:'Welcome',start:0},{text:'to',start:.75},{text:'CapCut!',start:1}];
test('speech tokens join into words including contractions, split names and punctuation',()=>{
 const tokens=[['[_BEG_]',0,50364],[' Welcome',0],[' to',750],[' Cap',1000],['C',1100],['ut',1200],['!',1300],['[_TT_]',1400,50400]]
   .map(([text,from,id=1])=>({text,id,offsets:{from}}));
 assert.deepEqual(speech.speechWords({transcription:[{tokens}]}),words);
});
test('existing captions sync without modifying typography, timing or export settings',()=>{
 const before=addCaptions(blankProject(),[cue]),after=syncCaptionWords(before,words,5,2);
 const c=after.clips[0];
 assert.deepEqual(c.wordStarts,[0,.75,1]);
 assert.equal(c.id,before.clips[0].id);
 assert.equal(c.text,cue.text);
 assert.equal(c.duration,2);
 assert.equal(c.start,5);
 assert.deepEqual([-.01,0,.74,.75,1,1.99,2].map(t=>activeWord(c,t)),[-1,0,0,1,2,2,-1]);
 assert.equal(captionVideo(after).clips.length,0);
 assert.equal(captionFrame({...after,highlightColor:'#ff0000'},c,.85).wordColor,'#ff0000');
 assert.equal(captionFrame({...after,highlightWords:false},c,.85),c);
 assert.throws(()=>syncCaptionWords(before,words,20,2),/No matching/);
 const locked={...after,tracks:[{...after.tracks[0],locked:true},...after.tracks.slice(1)]};
 assert.throws(()=>syncCaptionWords(locked,words,5,2),/No matching/);
});
test('fallback words remain visible with missing and duplicate speech timestamps',()=>{
 const [timed]=timeWords([cue],words.map(w=>({...w,start:0})),5);
 assert.ok(timed.wordStarts[2]>timed.wordStarts[1]&&timed.wordStarts[1]>0);
 const c={text:'One two   three.',duration:1};
 assert.equal(wordStarts(c).length,3);
 assert.equal(activeWord(c,.99),2);
 assert.equal(activeWord({...c,text:''},.5),-1);
});
test('word timing follows edits, split, merge, per-timeline settings and undoable copies',()=>{
 const p=addCaptions(blankProject(),timeWords([cue],words,5)),id=p.clips[0].id;
 const edited=editCaption(p,id,{duration:4});
 assert.deepEqual(edited.clips[0].wordStarts,[0,1.5,2]);
 const split=splitCaption(p,id,10,6);
 assert.deepEqual(split.clips.map(c=>c.wordStarts),[[0,.75],[0]]);
 assert.deepEqual(mergeCaption(split,id).clips[0].wordStarts,[0,.75,1]);
 const copy=addTimeline({...p,highlightWords:true,highlightColor:'#00ff00'},true);
 const back=switchTimeline({...copy,highlightWords:false,highlightColor:'#ffffff'},'main');
 assert.equal(back.highlightColor,'#00ff00');
 assert.equal(highlightEnabled(back),true);
 assert.equal(highlightEnabled({...p,includeCaptions:true}),false);
});
