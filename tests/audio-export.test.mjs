import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {blankProject,makeClip} from '../src/model.js';
const require=createRequire(import.meta.url),{buildExport,renderProject}=require('../electron/export.cjs'),{audioExportSettings}=require('../electron/export-options.cjs'),{processVocal}=require('../electron/vocal-cache.cjs'),vocal=require('../electron/vocal.cjs');
const ffmpeg='/opt/homebrew/bin/ffmpeg';
const probe=file=>JSON.parse(execFileSync('/opt/homebrew/bin/ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]));
const decode=file=>execFileSync(ffmpeg,['-v','error','-i',file,'-vn','-ar','48000','-ac','1','-f','f32le','pipe:1'],{maxBuffer:5e6});
const window=(b,start,end)=>{const samples=[];for(let i=Math.round(start*48000);i<Math.min(b.length/4,Math.round(end*48000));i++)samples.push(b.readFloatLE(i*4));return samples;};
const rms=s=>Math.sqrt(s.reduce((a,b)=>a+b*b,0)/s.length);
const frequency=s=>s.reduce((n,x,i)=>n+(i>0&&s[i-1]<=0&&x>0?1:0),0)*48000/s.length;

test('audio export validates formats, rates, ranges and audible material',()=>{
 const a={id:'a',path:'/source.wav',type:'audio',duration:3},c=makeClip(a,0,2),p={...blankProject(),assets:[a],clips:[c]};
 for(const options of [{audioFormat:'exe'},{audioBitrate:0},{audioBitrate:999},{rangeStart:2,rangeEnd:1},{rangeEnd:4}])assert.throws(()=>audioExportSettings(p,options));
 for(const clip of [{...c,muted:true},{...c,disabled:true},{...c,volume:0}])assert.throws(()=>buildExport({...p,clips:[clip]},{audioOnly:true}),/No audible clips/);
 assert.throws(()=>buildExport({...p,tracks:[{},{},{muted:true}]},{audioOnly:true}),/No audible clips/);
 assert.throws(()=>buildExport({...p,clips:[{...c,start:1,duration:2}]},{audioOnly:true,rangeStart:0,rangeEnd:.5}),/No audible clips/);
 assert.throws(()=>buildExport({...p,clips:[{...c,vocal:{settings:vocal.settings({pitchEnabled:true,semitones:-3}),render:null}}]},{audioOnly:true}),/Reapply or bypass/);
});

test('WAV, MP3 and M4A contain only edited audio with effects, mixing, fades, silence and exact range placement',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capcut-audio-export-'));
 try{
  const file=path.join(dir,'source.mp4');
  execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','color=blue:s=160x90:r=30:d=4','-f','lavfi','-i','sine=frequency=440:duration=4:sample_rate=48000','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',file]);
  const a={id:'voice-video',type:'video',name:'Voice',path:file,duration:4,hasAudio:true,width:160,height:90};
  const settings=vocal.settings({pitchEnabled:true,semitones:-12}),render=await processVocal({ffmpeg,file,asset:a,options:settings,cacheDir:path.join(dir,'cache')});
  const c={...makeClip(a,1,1),duration:2,in:.2,speed:1.25,volume:80,audioGainDb:-3,audioFadeIn:.2,audioFadeOut:.3,vocal:{settings,render,bypass:false}};
  const second={...makeClip(a,2.25,2),type:'audio',duration:1,volume:25};
  const p={...blankProject(),width:160,height:90,assets:[a],tracks:[{},{hidden:true},{},{muted:true}],clips:[c,second,{...makeClip(a,3,2),duration:1,muted:true},{...makeClip(a,0,3),duration:4},{...makeClip(a,0,2),duration:4,disabled:true}]};
  // Audio-only exports must not load visual-only assets or render text/images.
  const visuals={...p,assets:[...p.assets,{id:'image',type:'image',path:'/missing-image.png'}],clips:[...p.clips,{...makeClip({id:'image',type:'image'},0,0),duration:4},{...makeClip({id:'title',type:'text'},0,0),duration:4,text:'Title'}]};
  const reference=path.join(dir,'reference.mp4');execFileSync(ffmpeg,[...buildExport(p,{}).args,reference],{stdio:'pipe'});const referencePcm=decode(reference);
  for(const [format,codec]of [['wav','pcm_s24le'],['mp3','mp3'],['m4a','aac']]){
   const out=path.join(dir,'edited.'+format),{args}=buildExport(visuals,{audioOnly:true,audioFormat:format,audioBitrate:256});
   assert.ok(!args.includes('/missing-image.png'));assert.ok(!args.includes('-c:v'));assert.equal(args.filter(x=>x===render.path).length,1);
   execFileSync(ffmpeg,[...args,out],{stdio:'pipe'});const info=probe(out),pcm=decode(out);
   assert.equal(info.streams.length,1);assert.equal(info.streams[0].codec_type,'audio');assert.equal(info.streams[0].codec_name,codec);assert.equal(info.streams[0].channels,2);assert.equal(info.streams[0].sample_rate,'48000');assert.ok(Math.abs(+info.format.duration-4)<.08);
   assert.ok(rms(window(pcm,0,.8))<.0001);assert.ok(Math.abs(frequency(window(pcm,1.3,2))-220)<3,'Processed video voice retains lowered pitch');
   for(const [start,end]of [[1.05,1.15],[1.4,2],[2.4,2.6],[2.85,2.95],[3.3,3.9]])assert.ok(Math.abs(rms(window(pcm,start,end))-rms(window(referencePcm,start,end)))<.004,`${format}: mix/fade at ${start}`);
  }
  const range=path.join(dir,'range.wav');await renderProject(ffmpeg,visuals,{audioOnly:true,audioFormat:'wav',rangeStart:1.5,rangeEnd:2.5},range,()=>{},()=>{});
  assert.ok(Math.abs(+probe(range).format.duration-1)<.001);const pcm=decode(range);assert.equal(pcm.length/4,48000);assert.ok(Math.abs(frequency(window(pcm,.1,.5))-220)<3);
  const bypass=path.join(dir,'bypass.wav');execFileSync(ffmpeg,[...buildExport({...p,clips:[{...c,vocal:{...c.vocal,bypass:true}}]},{audioOnly:true,rangeStart:1.3,rangeEnd:2}).args,bypass],{stdio:'pipe'});assert.ok(Math.abs(frequency(window(decode(bypass),.1,.6))-440)<3);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
