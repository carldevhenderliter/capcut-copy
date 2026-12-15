import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {blankProject,makeClip,validateProject} from '../src/model.js';
import {defaultTracks} from '../src/editing.js';
import {addVoiceover} from '../src/voiceover.js';
const {saveVoiceover}=createRequire(import.meta.url)('../electron/voiceover.cjs');
const asset={id:'take',type:'audio',name:'Voice-over.wav',duration:3.12,hasAudio:true};
test('voice-over preserves playhead placement and existing clips in overwrite and magnetic modes',()=>{
 const original={...blankProject(),editMode:'overwrite',magneticMain:true,tracks:defaultTracks.map(t=>({...t})),assets:[{...asset,id:'music'}],clips:[makeClip({...asset,id:'music',duration:20},0,2)]};
 const snapshot=structuredClone(original),result=addVoiceover(original,asset,4.5);
 assert.equal(result.clip.start,4.5);assert.equal(result.clip.track,3);assert.deepEqual(result.project.clips[0],original.clips[0]);assert.deepEqual(original,snapshot);validateProject(result.project);
});
test('voice-over skips locked, muted, and occupied audio tracks and creates a track when needed',()=>{
 const p={...blankProject(),tracks:[{name:'locked',kind:'audio',locked:true},{name:'muted',kind:'audio',muted:true}]};
 const r=addVoiceover(p,asset,0);assert.equal(r.clip.track,2);assert.equal(r.project.tracks[2].name,'Voice-over');validateProject(r.project);
});
test('adjacent takes reuse tracks; full track and clip limits fail without altering the project',()=>{
 const p={...blankProject(),assets:[asset],clips:[makeClip(asset,0,2)]};
 assert.equal(addVoiceover(p,{...asset,id:'second'},asset.duration).clip.track,2);
 const full={...blankProject(),tracks:Array.from({length:64},()=>({name:'Locked',kind:'audio',locked:true}))};
 assert.throws(()=>addVoiceover(full,asset,0),/Make room/);assert.equal(full.assets.length,0);
 assert.throws(()=>addVoiceover({...p,clips:Array(2000).fill(p.clips[0])},asset,0),/clip limit/);
 assert.throws(()=>addVoiceover(p,{...asset,duration:NaN},0),/Invalid/);
});
test('recorded Opus becomes durable mono 48 kHz PCM audio and temporary input is removed',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'voiceover-test-'));
 try{
  const ffmpeg='/opt/homebrew/bin/ffmpeg',ffprobe='/opt/homebrew/bin/ffprobe';
  const input=execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','sine=frequency=440:duration=1.1','-c:a','libopus','-f','webm','pipe:1']);
  const importPaths=async files=>{const info=JSON.parse(execFileSync(ffprobe,['-v','quiet','-show_format','-show_streams','-of','json',files[0]],{encoding:'utf8'}));assert.equal(info.streams[0].sample_rate,'48000');assert.equal(info.streams[0].channels,1);assert.equal(info.streams[0].codec_name,'pcm_s16le');return [{...asset,path:files[0],duration:Number(info.format.duration)}];};
  const result=await saveVoiceover({bytes:new Uint8Array(input),name:'Narration / take 1',directory:dir,ffmpeg,importPaths});
  assert.ok(result.duration>=1&&result.duration<1.3);assert.equal(result.voiceover,true);assert.equal(result.name,'Narration   take 1.wav');assert.equal((await readdir(dir)).length,1);assert.ok((await readFile(result.path)).length>96000);
  await assert.rejects(()=>saveVoiceover({bytes:new Uint8Array(64),directory:dir,ffmpeg,importPaths}));assert.equal((await readdir(dir)).length,1);
  await assert.rejects(()=>saveVoiceover({bytes:'bad',directory:dir,ffmpeg,importPaths}),/empty/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
