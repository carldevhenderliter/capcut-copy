import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {blankProject,makeClip,validateProject} from '../src/model.js';
import {defaultTracks,deleteClips,splitSelection,trimSelection,clipboardClips,pasteClips,closeGaps,separateAudio} from '../src/editing.js';
import {commands,shortcutAction,isTextTarget} from '../src/commands.js';
const require=createRequire(import.meta.url);
const {buildExport}=require('../electron/export.cjs');
const {editorMenu}=require('../electron/menu.cjs');
const asset={id:'v',name:'Source',type:'video',duration:100,hasAudio:true,path:'/tmp/source.mp4'};
const clip=(id,start,duration,track=1)=>({...makeClip(asset,start,track),id,duration});
const project=(clips)=>({...blankProject(),assets:[asset],clips});
test('copy/paste preserves offsets, tracks, source trim and speed with independent IDs',()=>{
 const p=project([{...clip('a',5,3),in:12,speed:2},clip('b',7,2,2)]),copied=clipboardClips(p,['a','b']);
 const result=pasteClips(p,copied,20);assert.deepEqual(result.project.clips.slice(2).map(c=>[c.start,c.track,c.in,c.speed]),[[20,1,12,2],[22,2,0,1]]);
 assert.equal(new Set(result.project.clips.map(c=>c.id)).size,4);assert.equal(result.project.assets.length,1);assert.equal(p.clips.length,2);
});
test('ripple delete collapses only deleted time on affected tracks, merging ranges and retaining overlaps',()=>{
 const p=project([clip('a',2,3),clip('b',4,3),clip('later',10,2),clip('other',10,2,2)]);
 const r=deleteClips(p,['a','b'],true);assert.equal(r.clips[0].start,5);assert.equal(r.clips[1].start,10);
 const overlap=deleteClips(project([clip('a',2,5),clip('overlap',3,2),clip('later',10,2)]),['a'],true);
 assert.deepEqual(overlap.clips.map(c=>c.start),[2,7]);
 assert.equal(deleteClips(p,['a'],false).clips.find(c=>c.id==='later').start,10);
});
test('split/trim respects selection and source speed; locked tracks reject all destructive commands',()=>{
 const p=project([{...clip('a',2,6),in:10,speed:2},clip('b',2,6,2)]);p.tracks=defaultTracks.map((t,i)=>({...t,locked:i===2}));
 const split=splitSelection(p,['a','b'],4);assert.equal(split.project.clips.length,3);assert.equal(split.project.clips[1].in,14);assert.equal(split.project.clips[2].id,'b');
 const trimmed=trimSelection(p,['a','b'],4,'left');assert.equal(trimmed.clips[0].in,14);assert.equal(trimmed.clips[0].duration,4);assert.equal(trimmed.clips[1].start,2);
 assert.equal(deleteClips(p,['b'],true),p);assert.equal(pasteClips(p,clipboardClips(p,['b']),15).project,p);
});
test('separate audio preserves timing, fades and source offsets while muting original once',()=>{
 const p=project([{...clip('a',3,5),in:8,speed:2,fadeIn:.4,volume:70}]);
 const result=separateAudio(p,['a']);const audio=result.project.clips[1];assert.equal(audio.type,'audio');assert.equal(audio.in,8);assert.equal(audio.start,3);assert.equal(audio.duration,5);assert.equal(audio.fadeIn,.4);assert.equal(audio.volume,70);assert.equal(result.project.clips[0].muted,true);
 assert.equal(separateAudio(result.project,['a']).project,result.project);validateProject(result.project);
});
test('gap closing maintains overlaps and does not change unselected tracks',()=>{
 const result=closeGaps(project([clip('a',3,4),clip('overlap',5,4),clip('later',15,2),clip('other',20,2,2)]),['a']);
 assert.deepEqual(result.clips.map(c=>c.start),[0,2,6,20]);
});
test('all declared shortcuts route consistently for Mac and Ctrl keyboards; text targets are recognized',()=>{
 for(const c of commands.filter(c=>c.key))for(const mac of [true,false]){
   const parts=c.key.split('+'),key=parts.at(-1);const event={key:key==='Space'?' ':key,metaKey:mac&&parts.includes('Mod'),ctrlKey:!mac&&parts.includes('Mod'),shiftKey:parts.includes('Shift'),altKey:parts.includes('Alt')};
   assert.equal(shortcutAction(event),c.id,c.key);
 }
 assert.equal(shortcutAction({key:'Delete',shiftKey:true}),'rippleDelete');assert.equal(shortcutAction({key:'z',ctrlKey:true,shiftKey:true}),'redo');
 assert.equal(shortcutAction({key:'b',altKey:true}),undefined);assert.equal(isTextTarget({tagName:'TEXTAREA'}),true);assert.equal(isTextTarget({tagName:'DIV',isContentEditable:true}),true);
 const events=[];const menus=editorMenu(commands,id=>events.push(id));
 for(const c of commands.filter(c=>c.key?.startsWith('Mod+'))){const item=menus.flatMap(m=>m.submenu).find(m=>m.id===c.id);assert.ok(item.accelerator);item.click();assert.equal(events.at(-1),c.id);assert.equal(item.role,undefined);}
});
test('muted and hidden tracks are honored in export while retaining timeline duration',()=>{
 const p=project([clip('a',0,5)]);p.tracks=defaultTracks.map((t,i)=>({...t,hidden:i===1,muted:i===1}));
 const result=buildExport(p,{});const graph=result.args[result.args.indexOf('-filter_complex')+1];assert.equal(result.total,5);assert.ok(!graph.includes('overlay='));assert.ok(!graph.includes('amix='));
 p.tracks[1].hidden=false;p.tracks[1].muted=false;p.clips[0].muted=true;const r=buildExport(p,{});assert.ok(r.args.join(' ').includes('overlay='));assert.ok(!r.args.join(' ').includes('amix='));
});
test('60 fps cuts and trims can leave a single frame, and copied extra tracks survive a new project',()=>{
 const p={...project([clip('a',0,1)]),fps:60};
 assert.equal(splitSelection(p,['a'],1/60).project.clips.length,2);
 assert.ok(Math.abs(trimSelection(p,['a'],1/60,'right').clips[0].duration-1/60)<1e-8);
 p.tracks=[...defaultTracks,{name:'Extra',kind:'video'}];p.clips[0].track=4;
 const pasted=pasteClips(blankProject(),clipboardClips(p,['a']),0).project;assert.equal(pasted.tracks.length,5);assert.equal(pasted.clips[0].track,4);validateProject(pasted);
 assert.equal(shortcutAction({key:'µ',code:'KeyM',altKey:true}),'deleteMarker');
});

test('main-track magnet closes gaps independently, inserts and reorders without losing source trims',async()=>{
 const {applyMagnetic,insertClips,moveClips}=await import('../src/editing.js');
 const p=project([clip('a',2,3),{...clip('b',9,2),in:10},clip('overlay',8,1,0)]);
 assert.equal(applyMagnetic(p),p);
 const packed=applyMagnetic({...p,magneticMain:true});assert.deepEqual(packed.clips.map(c=>c.start),[0,3,8]);
 const inserted=insertClips(packed,[clip('new',2.9,4)]);const main=inserted.clips.filter(c=>c.track===1).sort((a,b)=>a.start-b.start);
 assert.deepEqual(main.map(c=>[c.id,c.start,c.duration]),[['a',0,3],['new',3,4],['b',7,2]]);assert.equal(main[2].in,10);
 const moved=moveClips(inserted,['a'],20);assert.deepEqual(moved.clips.filter(c=>c.track===1).sort((a,b)=>a.start-b.start).map(c=>c.id),['new','b','a']);
 const deleted=applyMagnetic(deleteClips(inserted,['new']));assert.equal(deleted.clips.find(c=>c.id==='b').start,3);assert.equal(deleted.clips.find(c=>c.id==='overlay').start,8);
 const locked={...packed,tracks:defaultTracks.map((t,i)=>({...t,locked:i===1}))};assert.equal(applyMagnetic(locked),locked);
});
test('magnetic duration edits and moves off the main track close remaining gaps',async()=>{
 const {applyMagnetic,moveClips}=await import('../src/editing.js');
 const p={...project([clip('a',0,3),clip('b',3,2),clip('c',5,4)]),magneticMain:true};
 const resized=applyMagnetic({...p,clips:p.clips.map(c=>c.id==='a'?{...c,duration:6}:c)});assert.deepEqual(resized.clips.map(c=>c.start),[0,6,8]);
 const moved=moveClips(p,['b'],0,-1);assert.equal(moved.clips.find(c=>c.id==='c').start,3);assert.equal(moved.clips.find(c=>c.id==='b').track,0);
});

test('insert placement splits at the insertion point and shifts followers without losing source material',async()=>{
 const {insertClips}=await import('../src/editing.js');
 const p=project([{...clip('a',0,10),in:10,speed:2},clip('b',12,3),clip('other',0,15,2)]);
 const result=insertClips(p,[clip('new',4,3)]);const row=result.clips.filter(c=>c.track===1).sort((a,b)=>a.start-b.start);
 assert.deepEqual(row.map(c=>[c.start,c.duration,c.in]),[[0,4,10],[4,3,0],[7,6,18],[15,3,0]]);
 assert.equal(result.clips.find(c=>c.id==='other').start,0);assert.equal(new Set(result.clips.map(c=>c.id)).size,result.clips.length);
});
test('overwrite placement preserves both uncovered tails with correct source offsets',async()=>{
 const {insertClips}=await import('../src/editing.js');
 const p={...project([{...clip('a',0,10),in:10,speed:2},clip('later',15,2)]),editMode:'overwrite'};
 const result=insertClips(p,[clip('new',3,4)]);const row=result.clips.sort((a,b)=>a.start-b.start);
 assert.deepEqual(row.map(c=>[c.start,c.duration,c.in]),[[0,3,10],[3,4,0],[7,3,24],[15,2,0]]);
 assert.equal(row[0].id,'a');assert.notEqual(row[2].id,'a');
});
test('moving clips into occupied time resolves collisions; nonmagnetic trims stop at neighbors',async()=>{
 const {moveClips,constrainedTrim}=await import('../src/editing.js');
 const p=project([clip('a',0,3),clip('b',3,4),clip('c',10,2)]);
 const moved=moveClips(p,['c'],-8);const row=moved.clips.sort((a,b)=>a.start-b.start);for(let i=1;i<row.length;i++)assert.ok(row[i].start>=row[i-1].start+row[i-1].duration-1e-8);
 assert.equal(constrainedTrim(p,p.clips[0],'right',5,100).duration,3);
 const c={...p.clips[1],in:10};assert.equal(constrainedTrim({...p,clips:[p.clips[0],c]},c,'left',-2,100).start,3);
});

test('groups and links expand selection, locked members protect the entire relationship, copies get independent relationships',async()=>{
 const {setRelationship,expandSelection,editableSelection,moveClips}=await import('../src/editing.js');
 const p=project([clip('a',0,4),{...clip('b',1,4,2),type:'audio'},clip('c',12,2)]);
 const grouped=setRelationship(p,['a','b'],'group');assert.deepEqual(expandSelection(grouped,['a']),['a','b']);
 const moved=moveClips(grouped,['a'],-2);assert.equal(moved.clips.find(c=>c.id==='b').start,1);
 const copy=pasteClips(grouped,clipboardClips(grouped,['a']),20).project;const pasted=copy.clips.slice(3);assert.equal(pasted.length,2);assert.equal(pasted[0].groupId,pasted[1].groupId);assert.notEqual(pasted[0].groupId,grouped.clips[0].groupId);
 const lockedGroup={...grouped,tracks:defaultTracks.map((t,i)=>({...t,locked:i===2}))};assert.equal(editableSelection(lockedGroup,['a']).length,0);assert.equal(deleteClips(lockedGroup,['a']),lockedGroup);
 const ungrouped=setRelationship(grouped,['a'],'group',true);assert.deepEqual(expandSelection(ungrouped,['a']),['a']);
});
test('separated audio stays linked for moves, split sides and trimming, and unlink restores independent selection',async()=>{
 const {expandSelection,moveClips,trimLinkedClips,setRelationship}=await import('../src/editing.js');
 const p=separateAudio(project([{...clip('v',2,8),in:4,speed:2}]),['v']).project;const audio=p.clips[1];assert.equal(p.clips[0].linkId,audio.linkId);
 const moved=moveClips(p,['v'],3);assert.deepEqual(moved.clips.map(c=>c.start),[5,5]);
 const trimmed=trimLinkedClips(p,'v','left',2);assert.deepEqual(trimmed.clips.map(c=>[c.start,c.in,c.duration]),[[4,8,6],[4,8,6]]);
 const split=splitSelection(p,['v'],5);assert.equal(split.project.clips.length,4);
 const left=split.project.clips.filter(c=>c.start===2),right=split.project.clips.filter(c=>c.start===5);assert.equal(left[0].linkId,left[1].linkId);assert.equal(right[0].linkId,right[1].linkId);assert.notEqual(left[0].linkId,right[0].linkId);assert.equal(expandSelection(split.project,[right[0].id]).length,2);
 const unlinked=setRelationship(p,['v'],'link',true);assert.deepEqual(expandSelection(unlinked,['v']),['v']);assert.equal(deleteClips(p,['v']).clips.length,0);
});

test('inserting and overwriting linked source material edits matching audio and video segments only once',async()=>{
 const {insertClips}=await import('../src/editing.js');
 const p=separateAudio(project([clip('v',0,10)]),['v']).project;
 const inserted=insertClips(p,[clip('new',4,2)]);
 const video=inserted.clips.filter(c=>c.id!=='new'&&c.type==='video').sort((a,b)=>a.start-b.start),audio=inserted.clips.filter(c=>c.type==='audio').sort((a,b)=>a.start-b.start);
 assert.deepEqual(video.map(c=>[c.start,c.duration,c.in]),audio.map(c=>[c.start,c.duration,c.in]));assert.equal(video[1].linkId,audio[1].linkId);assert.notEqual(video[0].linkId,video[1].linkId);
 const paired=[{...clip('v2',4,2),linkId:'incoming'},{...clip('a2',4,2,2),type:'audio',linkId:'incoming'}];
 const both=insertClips(p,paired);assert.equal(Math.max(...both.clips.map(c=>c.start+c.duration)),12);
 const overwritten=insertClips({...p,editMode:'overwrite'},[clip('new',3,4)]);const oldVideo=overwritten.clips.filter(c=>c.type==='video'&&c.id!=='new'),oldAudio=overwritten.clips.filter(c=>c.type==='audio');assert.deepEqual(oldVideo.map(c=>[c.start,c.in,c.duration,c.linkId]),oldAudio.map(c=>[c.start,c.in,c.duration,c.linkId]));
 const lockedP={...p,tracks:defaultTracks.map((t,i)=>({...t,locked:i===2}))};assert.equal(insertClips(lockedP,[clip('new',4,2)]),lockedP);
});
test('magnetic packing and inspector timing changes maintain separated-audio sync',async()=>{
 const {applyMagnetic,updateClipProperties}=await import('../src/editing.js');
 const p=separateAudio(project([clip('v',5,8)]),['v']).project;
 assert.deepEqual(applyMagnetic({...p,magneticMain:true}).clips.map(c=>c.start),[0,0]);
 const speed=updateClipProperties(p,'v',{speed:2,duration:4});assert.deepEqual(speed.clips.map(c=>[c.speed,c.duration]),[[2,4],[2,4]]);
 const duration=updateClipProperties(p,'v',{duration:6});assert.deepEqual(duration.clips.map(c=>c.duration),[6,6]);
});

test('magnetic insertion rolls back entirely if an existing linked companion is locked',async()=>{
 const {insertClips}=await import('../src/editing.js');
 let p=separateAudio(project([clip('v',0,10)]),['v']).project;
 p={...p,magneticMain:true,tracks:p.tracks.map((t,i)=>({...t,locked:i===2}))};
 assert.equal(insertClips(p,[clip('new',0,2)]),p);
});

test('ripple deletion moves linked followers together and refuses a locked companion',async()=>{
 const p=project([clip('remove',0,3),{...clip('v',3,5),linkId:'pair'},{...clip('a',3,5,2),type:'audio',linkId:'pair'}]);
 const r=deleteClips(p,['remove'],true);assert.deepEqual(r.clips.map(c=>c.start),[0,0]);
 const lockedP={...p,tracks:defaultTracks.map((t,i)=>({...t,locked:i===2}))};assert.equal(deleteClips(lockedP,['remove'],true),lockedP);
});
test('slowing linked clips pushes following pairs without introducing overlaps or losing synchronization',async()=>{
 const {updateClipProperties}=await import('../src/editing.js');
 let p=separateAudio(project([clip('v',0,4),clip('v2',4,4)]),['v','v2']).project;
 const result=updateClipProperties(p,'v',{speed:.5,duration:8});
 for(const video of result.clips.filter(c=>c.type==='video')){const audio=result.clips.find(c=>c.type==='audio'&&c.linkId===video.linkId);assert.equal(video.start,audio.start);assert.equal(video.duration,audio.duration);}
 assert.equal(result.clips.find(c=>c.id==='v2').start,8);
});

test('marquee selection uses visible clip bounds, zoom, track positions and lock state',async()=>{
 const {marqueeSelection}=await import('../src/editing.js');
 const p=project([clip('a',1,2),clip('b',4,2),clip('audio',1,2,2)]);
 assert.deepEqual(marqueeSelection(p,{left:110,top:95,width:80,height:65},40),['a']);
 assert.deepEqual(marqueeSelection(p,{left:110,top:95,width:80,height:130},40),['a','audio']);
 const lockedP={...p,tracks:defaultTracks.map((t,i)=>({...t,locked:i===2}))};assert.deepEqual(marqueeSelection(lockedP,{left:110,top:95,width:80,height:130},40),['a']);
 assert.deepEqual(marqueeSelection(p,{left:80,top:0,width:20,height:300},180),[]);
});

test('track rename/reorder/delete preserve media references, layer order and the designated main track',async()=>{
 const {renameTrack,reorderTrack,deleteTrack,mainTrack,trackAtPosition}=await import('../src/editing.js');
 const p=project([clip('video',0,5),clip('overlay',0,2,0),clip('audio',0,5,2)]);
 const renamed=renameTrack(p,1,'Main footage');assert.equal(renamed.tracks[1].name,'Main footage');
 const reordered=reorderTrack(renamed,1,0);assert.equal(mainTrack(reordered),0);assert.equal(reordered.clips.find(c=>c.id==='video').track,0);assert.equal(reordered.clips.find(c=>c.id==='overlay').track,1);assert.deepEqual(reordered.assets,p.assets);
 const removed=deleteTrack(reordered,1);assert.equal(removed.clips.length,2);assert.equal(removed.clips.find(c=>c.id==='audio').track,1);assert.deepEqual(removed.assets,p.assets);validateProject(removed);
 const minimal=deleteTrack(deleteTrack(removed,2),1);assert.equal(minimal.tracks.length,1);validateProject(minimal);assert.equal(deleteTrack(minimal,0),minimal);
 const resized={...p,tracks:defaultTracks.map((t,i)=>({...t,height:i===0?120:64}))};assert.equal(trackAtPosition(resized,150),0);assert.equal(trackAtPosition(resized,170),1);
});

test('imports recreate missing track kinds and text gets an overlay above the main track',async()=>{
 const {ensureMediaTrack,mainTrack}=await import('../src/editing.js');
 const p={...project([clip('v',0,4,0)]),tracks:[{name:'Main',kind:'video',main:true}]};
 const overlay=ensureMediaTrack(p,'video',true);assert.equal(overlay.index,0);assert.equal(overlay.project.clips[0].track,1);assert.equal(mainTrack(overlay.project),1);
 const audio=ensureMediaTrack(p,'audio');assert.equal(audio.index,1);assert.equal(audio.project.tracks[1].kind,'audio');validateProject(audio.project);
});

test('separated audio can be recreated after deleting its companion and remains audible',()=>{const a={id:'video',type:'video',duration:5,hasAudio:true},p={...blankProject(),assets:[a],clips:[{...makeClip(a),id:'video-clip'}]},first=separateAudio(p,['video-clip']).project,without={...first,clips:first.clips.filter(c=>c.type!=='audio')},again=separateAudio(without,['video-clip']).project;assert.equal(again.clips.length,2);assert.equal(again.clips.find(c=>c.type==='audio').muted,false);assert.equal(separateAudio(again,['video-clip']).project,again);});
test('disabled clips are excluded from rendered inputs while timeline length stays intact',()=>{const a={id:'disabled',type:'video',path:'/not/read.mp4',duration:5,hasAudio:true},p={...blankProject(),assets:[a],clips:[{...makeClip(a),disabled:true}]},{args,total}=buildExport(p,{});assert.equal(total,5);assert.ok(!args.includes(a.path));assert.ok(!args.includes('[outa]'));});
