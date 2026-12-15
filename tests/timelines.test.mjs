import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {blankProject,validateProject,makeClip,duration} from '../src/model.js';
import {activeTab,activeId,addTimeline,switchTimeline,removeTimeline,renameTimeline,appendSelection,copySelection,pasteSelection} from '../src/timelines.js';
import {compoundSelection,createCompound,updateCompound} from '../src/compound.js';
import {relinkMedia} from '../src/media-browser.js';
import {shortcutAction,commandsFor,validShortcutOverrides} from '../src/commands.js';
import {ProjectStore} from '../electron/project-store.cjs';
import {readWorkspace,writeWorkspace} from '../src/project-workspace.js';
const fixture=()=>{
 const a={id:'v',name:'video',type:'video',duration:30};
 return {...blankProject(),assets:[a],markers:[{id:'m',time:1}],clips:[
  {...makeClip(a,2),duration:4,id:'one',linkId:'group',in:1},
  {...makeClip(a,3,2),type:'audio',duration:2,id:'voice',linkId:'group'},
  {...makeClip(a,6),duration:2,id:'two',transition:{type:'fade',from:'one'}}
 ]};
};
test('a legacy cut duplicates without sharing clip or marker edits and can be renamed and removed',()=>{
 const p=fixture(),q=addTimeline(p,true);
 assert.equal(activeTab(p).name,'Timeline 01');assert.equal(q.assets,p.assets);
 q.clips[0].in++;q.markers[0].time++;
 const back=switchTimeline(q,'main');assert.deepEqual(back.clips,p.clips);assert.deepEqual(back.markers,p.markers);
 assert.throws(()=>renameTimeline(q,' timeline 01 '));
 const renamed=renameTimeline(q,'B');assert.equal(activeTab(renamed).name,'B');
 const first=removeTimeline(renamed);assert.throws(()=>removeTimeline(first));assert.deepEqual(first.clips,p.clips);
});
test('appending selected linked clips uses new identities, relative timing and transition references',()=>{
 const original=fixture(),p=addTimeline(original,true);
 const {project:q,time,ids}=appendSelection(p,['one','two'],'main');
 assert.equal(time,8);assert.equal(ids.length,3);assert.equal(duration(q),14);
 const [a,b,c]=q.clips.filter(x=>ids.includes(x.id));
 assert.equal(a.start,8);assert.equal(b.start,9);assert.equal(a.in,1);
 assert.equal(a.linkId,b.linkId);assert.notEqual(a.linkId,'group');assert.equal(c.transition.from,a.id);
 assert.deepEqual(switchTimeline(q,activeId(p)).clips,original.clips);
 assert.equal(appendSelection(original,['two'],null).project.clips[0].transition,undefined);
});
test('paste uses available tracks of matching kinds without dropping a locked counterpart',()=>{
 const p=fixture(),dest={...addTimeline(p),tracks:[{kind:'audio',name:'A'},{kind:'video',locked:true,name:'V'}]};
 const {project:q}=pasteSelection(dest,copySelection(p,['one']),3);
 assert.equal(q.clips.length,2);assert.equal(q.clips[0].track,2);assert.equal(q.clips[1].track,0);
 assert.equal(q.clips[0].start,3);assert.equal(q.clips[1].start,4);validateProject(q);
});
test('saved project and recovery preserve every tab and reject invalid inactive cuts',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cc-sequences-'));
 try{
 const p=addTimeline(fixture()),store=new ProjectStore(dir,validateProject);
 const file=path.join(dir,'edit.ccopy');await store.save(p,file);
 const restored=await new ProjectStore(dir,validateProject).restore();
 assert.equal(activeId(restored),activeId(p));assert.equal(duration(restored),0);
 assert.equal(duration(switchTimeline(restored,'main')),8);
 assert.throws(()=>relinkMedia(restored,'v',{type:'video',duration:3,hasAudio:true}));
 const invalid=JSON.parse(await fs.readFile(file,'utf8'));
 invalid.timelines[0].clips[0].assetId='missing';assert.throws(()=>validateProject(invalid));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('editing a shared compound forks its render and retains the original',()=>{
 const p=addTimeline(fixture(),true),spec=compoundSelection(p,['one','two']);
 assert.equal(spec.sequence.timelines,undefined);
 const a={id:'render1',duration:6,type:'video',name:'Compound'};
 const q=addTimeline(createCompound(p,spec,a).project,true);
 const result=updateCompound(q,a.id,spec.sequence,{...a,id:'render2'});
 assert.equal(result.clips[0].assetId,'render2');
 assert.equal(switchTimeline(result,activeId(p)).clips[0].assetId,'render1');validateProject(result);
});
test('each timeline restores its own playhead, zoom and selection, including the legacy workspace',()=>{
 const entries=new Map();globalThis.localStorage={setItem:(k,v)=>entries.set(k,v),getItem:k=>entries.get(k)};
 try{
 const p=fixture(),q=addTimeline(p,true);
 writeWorkspace(p,{time:3,zoom:2,selection:['one']});writeWorkspace(q,{time:6,zoom:20});
 const back=readWorkspace(switchTimeline(q,'main'));assert.equal(back.time,3);assert.equal(back.zoom,2);assert.deepEqual(back.selection,['one']);
 assert.equal(readWorkspace(q).time,6);
 }finally{delete globalThis.localStorage;}
});
test('T toggles theater without overriding a saved shortcut',()=>{
 assert.equal(shortcutAction({key:'t'}),'theater');
 assert.equal(shortcutAction({key:'t'},commandsFor(validShortcutOverrides({split:'T'}))),'split');
});
