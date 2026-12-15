import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {blankProject,makeClip} from '../src/model.js';
const require=createRequire(import.meta.url),{buildExport}=require('../electron/export.cjs'),{transitions,setTransition,preparedClips,transitionGain}=require('../electron/transitions.cjs'),ffmpeg='/opt/homebrew/bin/ffmpeg';
const assets=[{id:'red',type:'video',duration:2},{id:'blue',type:'video',duration:2}],base={...blankProject(),width:160,height:90,assets,clips:assets.map((a,i)=>({...makeClip(a,i*2),id:a.id,duration:2}))};
test('transitions require adjacent unlocked visual clips and extend render handles without altering the edit',()=>{
 const p=setTransition(base,'red','blue','dissolve',20),t=transitions(p)[0];assert.equal(t.duration,2);assert.deepEqual(p.clips.map(c=>[c.start,c.duration,c.in]),base.clips.map(c=>[c.start,c.duration,c.in]));const clips=preparedClips(p);assert.equal(clips[0].duration,3);assert.equal(clips[1].start,1);assert.equal(clips[1].in,-1);assert.equal(clips[1].keyframeOffset,-1);assert.equal(transitionGain(clips[1],2),.5);assert.equal(transitionGain(clips[0],2,true),.5);
 assert.equal(setTransition({...base,clips:[base.clips[0],{...base.clips[1],start:3}]},'red','blue','dissolve').clips[1].transition,undefined);
 const locked={...base,tracks:Array.from({length:4},()=>({locked:true}))};assert.equal(setTransition(locked,'red','blue','dissolve'),locked);assert.equal(transitions(setTransition(p,'red','blue',null)).length,0);
 const linked={...base,clips:[{...base.clips[0],linkId:'r'},{...base.clips[1],linkId:'b'},{...base.clips[0],id:'ra',type:'audio',track:2,linkId:'r'},{...base.clips[1],id:'ba',type:'audio',track:2,linkId:'b'}]};const linkedRender=preparedClips(setTransition(linked,'red','blue','dissolve',1));assert.equal(linkedRender[3].start,1.5);assert.equal(transitionGain(linkedRender[2],2,true),.5);
});
test('real exported dissolve and black transition match midpoint colors and preserve overall timing at source edges',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'capcut-transitions-'));try{
 const media=assets.map((a,i)=>{const file=path.join(tmp,a.id+'.mp4');execFileSync(ffmpeg,['-v','error','-y','-f','lavfi','-i',`color=${a.id}:s=160x90:r=30:d=2`,'-f','lavfi','-i',`sine=frequency=${i?880:440}:sample_rate=48000:duration=2`,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',file]);return {...a,path:file,hasAudio:true};});
 for(const type of ['dissolve','fade-black']){const project=setTransition({...base,assets:media},'red','blue',type,1),out=path.join(tmp,type+'.mp4'),{args,total}=buildExport(project,{});assert.equal(total,4);execFileSync(ffmpeg,[...args,out],{stdio:'pipe',maxBuffer:4e6,timeout:15000});
 const pixel=t=>{const d=execFileSync(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);return [...d.subarray((45*160+80)*3,(45*160+80)*3+3)];};
 const early=pixel(1),middle=pixel(2),late=pixel(3);assert.ok(early[0]>240&&early[2]<10);assert.ok(late[2]>240&&late[0]<10);if(type==='dissolve'){assert.ok(middle[0]>100&&middle[0]<150,JSON.stringify(middle));assert.ok(middle[2]>100&&middle[2]<150,JSON.stringify(middle));}else assert.ok(Math.max(...middle)<10,JSON.stringify(middle));
 const sound=execFileSync(ffmpeg,['-v','error','-ss','1.8','-i',out,'-t','0.4','-f','f32le','-ac','1','pipe:1']);let sum=0;for(let i=0;i<sound.length;i+=4)sum+=sound.readFloatLE(i)**2;assert.ok(sum>1);fs.copyFileSync(out,`evidence/transition-${type}-review.mp4`);
 }
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
