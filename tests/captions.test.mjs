import test from 'node:test';import assert from 'node:assert/strict';import {parseSubtitles,exportSubtitles,addCaptions,editCaption,splitCaption,mergeCaption} from '../src/captions.js';import {blankProject,makeClip} from '../src/model.js';
test('SRT and VTT preserve text, millisecond timing, ordering and overlapping captions',()=>{const srt='1\r\n00:00:01,250 --> 00:00:03,500\r\nHello\r\nworld\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,100\r\n<i>Second</i>',cues=parseSubtitles(srt);assert.equal(cues[0].start,1.25);assert.equal(cues[0].text,'Hello\nworld');assert.equal(cues[1].text,'Second');for(const format of ['srt','vtt']){const exported=exportSubtitles(cues.map(c=>({...c,duration:c.end-c.start})),format);assert.deepEqual(parseSubtitles(exported),cues);}assert.equal(parseSubtitles('WEBVTT\n\n00:01.000 --> 00:02.500 align:center\nHi')[0].end,2.5);assert.throws(()=>parseSubtitles('1\n00:00:03,000 --> 00:00:02,000\nHi'));});
test('caption insertion creates an overlay without changing source timing and edits respect locks',()=>{const a={id:'a',type:'video',duration:10},p={...blankProject(),assets:[a],clips:[makeClip(a)]},cues=[{start:0,end:1.5,text:'Hello'},{start:2,end:3,text:'World'}],q=addCaptions(p,cues,4);assert.equal(q.clips[0].start,0);assert.equal(q.clips[0].duration,10);assert.equal(q.clips[0].track,2);assert.equal(q.clips[1].start,4);assert.equal(q.clips[1].duration,1.5);assert.equal(q.tracks[0].captions,true);const id=q.clips[1].id,edited=editCaption(q,id,{text:'Changed',duration:2});assert.equal(edited.clips[1].text,'Changed');assert.equal(edited.clips[1].duration,2);const locked={...q,tracks:q.tracks.map((t,i)=>({...t,locked:i===0}))};assert.equal(editCaption(locked,id,{text:'No'}),locked);assert.equal(addCaptions(q,cues).tracks.length,q.tracks.length);});

test('caption split and merge preserve words and timing as complete edits',()=>{const p=addCaptions(blankProject(),[{start:2,end:6,text:'Hello beautiful world'}]),c=p.clips[0],split=splitCaption(p,c.id,6,3);assert.equal(split.clips.length,2);assert.equal(split.clips[0].text,'Hello');assert.equal(split.clips[1].text,'beautiful world');assert.equal(split.clips[1].start,3);assert.equal(split.clips[0].duration+split.clips[1].duration,4);const merged=mergeCaption(split,c.id);assert.equal(merged.clips.length,1);assert.equal(merged.clips[0].text,c.text);assert.equal(merged.clips[0].duration,c.duration);});

import {captionPreview,captionVideo,burnCaptions} from '../src/captions.js';
import {addTimeline,switchTimeline} from '../src/timelines.js';
import {workspaceState} from '../src/project-workspace.js';
import {duration} from '../src/model.js';
test('preview captions and MP4 output are independent and never strip ordinary text',()=>{
 const p=blankProject(),title={...makeClip({type:'text',name:'Title',duration:3}),text:'Title'};
 const q=addCaptions({...p,clips:[title]},[{start:1,end:4,text:'Speech'}]);
 assert.equal(burnCaptions(q),false);
 assert.equal(captionPreview(q,true),q);
 const off=captionPreview(q,false);
 assert.equal(off.clips[1].disabled,true);
 assert.equal(off.clips[0],q.clips[0]);
 assert.equal(duration(off),4);
 const clean=captionVideo(q);
 assert.deepEqual(clean.clips.map(c=>c.text),['Title']);
 assert.equal(duration(clean),3);
 assert.equal(q.clips[1].disabled,undefined);
 const included={...q,includeCaptions:true};
 assert.equal(captionVideo(included),included);
 assert.equal(captionPreview(included,false).clips[1].disabled,true);
 assert.equal(exportSubtitles(q.clips.filter(c=>c.caption)).includes('Speech'),true);
});
test('caption settings follow timelines, including pre-switch projects and workspace defaults',()=>{
 const old=addCaptions(blankProject(),[{start:0,end:1,text:'Old caption'}]);delete old.includeCaptions;
 assert.equal(burnCaptions(old),true);
 const copy=addTimeline({...old,includeCaptions:false},true);
 assert.equal(burnCaptions(copy),false);
 const back=switchTimeline({...copy,includeCaptions:true},'main');
 assert.equal(burnCaptions(back),false);
 assert.equal(burnCaptions(switchTimeline(back,copy.activeTimelineId)),true);
 assert.equal(workspaceState(back).previewCaptions,true);
 assert.equal(workspaceState(back,{previewCaptions:false}).previewCaptions,false);
});

import {parseTranscript} from '../src/captions.js';
test('zero-length generated words survive across a speech segment boundary',()=>{
 const srt='1\n00:01:41,240 --> 00:01:43,200\nFirst\n\n2\n00:01:43,200 --> 00:01:43,200\nand\n\n3\n00:01:43,200 --> 00:01:44,200\nsecond';
 assert.deepEqual(parseTranscript(srt,105,30),[{start:101.24,end:103.2,text:'First'},{start:103.2,end:104.2,text:'and second'}]);
 assert.throws(()=>parseSubtitles(srt),/ends before/);
});
test('speech with short, leading, consecutive and trailing fragments stays within the audio',()=>{
 const raw='00:00:00,000 --> 00:00:00,000\nA\n\n00:00:00,000 --> 00:00:00,010\nsmall\n\n00:00:00,010 --> 00:00:02,000\ntest\n\n00:00:02,000 --> 00:00:02,000\nends';
 assert.deepEqual(parseTranscript(raw,2,30),[{start:.01,end:2,text:'A small test ends'}]);
 assert.deepEqual(parseTranscript('',2,30),[]);
 assert.deepEqual(parseTranscript('00:00:00,000 --> 00:00:00,000\nWord',.5,30),[{start:0,end:.5,text:'Word'}]);
});

import {timelineView} from '../src/captions.js';
import {trackAtPosition,marqueeSelection,ensureMediaTrack,reorderTrack,splitSelection,expandSelection} from '../src/editing.js';
import {cutPoints} from '../src/snapping.js';
test('preview-only rows take no space and do not affect cuts or selection',()=>{
 const title=makeClip({type:'text',duration:5,name:'Title'},0,0);
 const p=addCaptions({...blankProject(),clips:[title]},[{start:1,end:3,text:'Voice'}]);
 for(const theater of [false,true]){
   const view=timelineView(p,theater);
   assert.deepEqual(view.rows,[1,2,3,4]);
   assert.deepEqual(cutPoints(view),[0,5]);
   assert.equal(trackAtPosition(view,10),1);
   assert.equal(trackAtPosition(view,35+(theater?48:64)),2);
   assert.deepEqual(marqueeSelection(view,{left:140,top:50,width:10,height:8},45),[title.id]);
   assert.equal(ensureMediaTrack(p,'video',true).index,1);
   const split=splitSelection(p,view.clips.map(c=>c.id),2);
   assert.deepEqual(split.project.clips.filter(c=>c.caption),[p.clips[1]]);
 }
 const reordered=timelineView(reorderTrack(p,0,2));
 assert.deepEqual(reordered.rows,[0,1,3,4]);
 assert.equal(trackAtPosition(reordered,35+128),3);
 const included=timelineView({...p,includeCaptions:true});
 assert.deepEqual(included.rows,[0,1,2,3,4]);
 assert.deepEqual(cutPoints(included),[0,1,3,5]);
 assert.equal(p.tracks[0].collapsed,undefined);
});
test('mixed caption tracks preserve ordinary titles and do not select grouped hidden cues',()=>{
 const p=addCaptions(blankProject(),[{start:0,end:2,text:'Voice'}]);
 p.clips[0].groupId='group';
 const title={...makeClip({type:'text',name:'Title',duration:3},0,0),groupId:'group'};
 p.clips.push(title);
 assert.deepEqual(timelineView(p).clips,[title]);
 assert.equal(timelineView(p).rows[0],0);
 assert.deepEqual(expandSelection(p,[title.id]),[title.id]);
 assert.deepEqual(timelineView({...p,clips:[]}).rows,[1,2,3,4]);
});
