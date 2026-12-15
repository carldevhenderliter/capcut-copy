import test from 'node:test';
import assert from 'node:assert/strict';
import {blankProject,makeClip,splitClip,trimClip,validateProject,duration} from '../src/model.js';
import {createRequire} from 'node:module';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url),{renderProject}=require('../electron/export.cjs');
const exec=promisify(execFile),ffmpeg='/opt/homebrew/bin/ffmpeg',ffprobe='/opt/homebrew/bin/ffprobe';
test('splitting a sped-up clip preserves source continuity and total length',()=>{const a={id:'a',name:'clip',type:'video',duration:12};const clip={...makeClip(a,3),speed:2,duration:6,in:1};const parts=splitClip(clip,5);assert.equal(parts.length,2);assert.equal(parts[0].duration,2);assert.equal(parts[1].in,5);assert.equal(parts[1].duration,4);assert.equal(parts[1].start,5);assert.equal(duration({clips:parts}),9);assert.equal(splitClip(clip,3).length,1);});
test('trimming respects source boundaries and cannot create negative time or duration',()=>{const clip={...makeClip({id:'a',name:'clip',type:'video',duration:10},2),in:2,duration:8};const left=trimClip(clip,'left',-9,10);assert.equal(left.start,0);assert.equal(left.in,0);assert.equal(left.duration,10);assert.equal(trimClip(clip,'right',10,10).duration,8);assert.ok(trimClip(clip,'left',40,10).duration>=1/30-1e-8);});
test('project validation rejects corrupt clip references and invalid speed',()=>{const p=blankProject();p.clips=[makeClip({id:'missing',name:'x',type:'video',duration:4})];assert.throws(()=>validateProject(p),/missing/);p.assets=[{id:'missing'}];p.clips[0].speed=0;assert.throws(()=>validateProject(p),/invalid/);});
test('real MP4 export preserves gaps, mixed source audio, overlays and output duration',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'capcut-test-'));try{
 const video=path.join(tmp,'red.mp4'),audio=path.join(tmp,'tone.wav'),image=path.join(tmp,'blue.png'),output=path.join(tmp,'edited.mp4');
 await exec(ffmpeg,['-v','error','-y','-f','lavfi','-i','color=red:s=320x180:r=30:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',video]);
 await exec(ffmpeg,['-v','error','-y','-f','lavfi','-i','sine=frequency=880:duration=3',audio]);
 await exec(ffmpeg,['-v','error','-y','-f','lavfi','-i','color=blue:s=160x90','-frames:v','1',image]);
 const assets=[{id:'v',name:'red',path:video,type:'video',duration:2,hasAudio:true},{id:'a',name:'tone',path:audio,type:'audio',duration:3,hasAudio:true},{id:'i',name:'blue',path:image,type:'image',duration:5}];
 const p={...blankProject(),width:320,height:180,assets,clips:[{...makeClip(assets[0],.5),duration:1,speed:2},{...makeClip(assets[1],0),duration:3,volume:25},{...makeClip(assets[2],2,0),duration:1,scale:50}]};
 await renderProject(ffmpeg,p,{width:320,height:180,fps:30},output,()=>{},()=>{});
 const {stdout}=await exec(ffprobe,['-v','quiet','-show_format','-show_streams','-of','json',output]);const info=JSON.parse(stdout);assert.ok(Math.abs(Number(info.format.duration)-3)<.1);assert.equal(info.streams.find(s=>s.codec_type==='video').width,320);assert.ok(info.streams.some(s=>s.codec_type==='audio'));
 const pixel=async t=>{const {stdout}=await exec(ffmpeg,['-v','error','-ss',String(t),'-i',output,'-frames:v','1','-vf','crop=2:2:160:90,scale=1:1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{encoding:'buffer'});return [...stdout];};
 const gap=await pixel(.2),red=await pixel(.8),blue=await pixel(2.5);assert.ok(gap.every(v=>v<12),`gap ${gap}`);assert.ok(red[0]>180&&red[2]<40,`red clip ${red}`);assert.ok(blue[2]>180&&blue[0]<40,`overlay ${blue}`);
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
