import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {blankProject,makeClip,validateProject} from '../src/model.js';
import {mainTrack,defaultTracks} from '../src/editing.js';
import {addScreenTake,screenWriter} from '../src/screen-recording.js';
import {ScreenTakes} from '../electron/screen-recording.cjs';
import {configurePermissions,allowNextPicker} from '../electron/permissions.cjs';
import {shortcutAction,validShortcutOverrides,commandsFor} from '../src/commands.js';
const asset={type:'video',duration:5,name:'Screen',id:'screen',hasAudio:true};
test('screen takes use an open layer or create one above occupied or locked tracks without shifting time',()=>{
 const old={...asset,id:'old'},p={...blankProject(),assets:[old],clips:[makeClip(old,2,1)],editMode:'overwrite',magneticMain:true};
 const q=addScreenTake(p,asset,3);
 assert.equal(q.clip.track,0);assert.equal(q.clip.start,3);assert.deepEqual(q.project.clips[0],p.clips[0]);
 const z=addScreenTake(q.project,{...asset,id:'another'},4);
 assert.equal(z.clip.track,0);assert.equal(mainTrack(z.project),2);
 for(const [i,c] of q.project.clips.entries())assert.deepEqual(z.project.clips[i],{...c,track:c.track+1});
 validateProject(z.project);
 const locked={...p,tracks:defaultTracks.map(t=>({...t,locked:true}))};
 assert.equal(addScreenTake(locked,asset,8).project.tracks.length,5);
 assert.throws(()=>addScreenTake({...locked,tracks:Array(64).fill(locked.tracks[0])},asset,3));
 assert.throws(()=>addScreenTake(p,asset,-1));
});
test('screen permission requires a single picker action in the editor, including Chromium empty media types',()=>{
 let request;
 const editor={session:{setPermissionCheckHandler(){},setPermissionRequestHandler(fn){request=fn;}}};
 configurePermissions(editor);
 const allow=(contents,permission,mediaTypes,main=true)=>{let answer;request(contents,permission,value=>answer=value,{isMainFrame:main,mediaTypes});return answer;};
 assert.equal(allow(editor,'media',[]),false);
 allowNextPicker(editor);
 assert.equal(allow(editor,'media',['video']),false);assert.equal(allow({},'media',[]),false);
 assert.equal(allow(editor,'media',[],false),false);assert.equal(allow(editor,'media',[]),true);
 assert.equal(allow(editor,'media',[]),false);
 allowNextPicker(editor);assert.equal(allow(editor,'display-capture'),true);assert.equal(allow(editor,'display-capture'),false);
});
test('a cancelled countdown releases the file and stale tokens cannot write into another take',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'screen-'));
 try{
 const takes=new ScreenTakes({directory});
 const id=await takes.start();await assert.rejects(takes.start());await takes.end(id,true);
 assert.deepEqual(await readdir(directory),[]);
 const next=await takes.start();
 assert.throws(()=>takes.write(id,new Uint8Array([1])));
 assert.throws(()=>takes.write(next,new Uint8Array()));
 await assert.rejects(takes.end(next),/No video/);
 assert.equal(takes.active,null);
 }finally{await rm(directory,{recursive:true,force:true});}
});
test('recording chunks stay ordered, bounded and fully drained before finalization',async()=>{
 const log=[];
 const writer=screenWriter({writeScreen:async(id,bytes)=>{assert.ok(bytes.byteLength<=4194304);log.push([id,bytes.length,bytes[0]]);},finishScreen:()=>log.push('end')},'t',assert.fail);
 writer.push(new Blob([new Uint8Array(4194305).fill(1)]));writer.push(new Blob([new Uint8Array([3])]));
 await writer.finish();assert.deepEqual(log,[['t',4194304,1],['t',1,1],['t',1,3],'end']);
});
test('screen recording has a shortcut without overriding prior assignments',()=>{
 const key={key:'@',code:'Digit2',shiftKey:true,metaKey:true};
 assert.equal(shortcutAction(key),'recordScreen');
 assert.equal(shortcutAction(key,commandsFor(validShortcutOverrides({split:'Mod+Shift+2'}))),'split');
});
