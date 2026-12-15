import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {thumbnailTiles} from '../src/timeline-media.js';
const exec=promisify(execFile),require=createRequire(import.meta.url);
const {TimelineMedia}=require('../electron/timeline-media.cjs');
const ffmpeg='/opt/homebrew/bin/ffmpeg';
test('visible thumbnail samples follow source trim, speed, viewport scroll and zoom',()=>{
 const asset={duration:100,fps:30},clip={start:10,in:7,duration:20,speed:2};
 const tiles=thumbnailTiles(clip,64,{left:720,width:256},asset);
 assert.equal(tiles[0].time,8);assert.equal(tiles[1].time,10);
 const scrolled=thumbnailTiles(clip,64,{left:1360,width:256},asset);assert.ok(scrolled[0].time>tiles[0].time);
 const zoomed=thumbnailTiles(clip,128,{left:1360,width:256},asset);assert.equal(zoomed[0].time,7.5);
 const trimmed=thumbnailTiles({...clip,in:20},64,{left:720,width:256},asset);assert.equal(trimmed[0].time,21);
 assert.deepEqual(thumbnailTiles(clip,64,{left:5000,width:200},asset),[]);
 assert.ok(thumbnailTiles({...clip,start:0,duration:32000},180,{left:200000,width:1600},{duration:64000}).length<30);
});
test('real thumbnail extraction produces distinct source frames and reuses disk cache',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'timeline-media-'));
 try{
  const file=path.join(tmp,'colors.mp4');
  await exec(ffmpeg,['-v','error','-y','-f','lavfi','-i','color=red:s=160x90:r=30:d=1','-f','lavfi','-i','color=lime:s=160x90:r=30:d=1','-f','lavfi','-i','color=blue:s=160x90:r=30:d=1','-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[out]','-map','[out]','-c:v','libx264','-pix_fmt','yuv420p',file]);
  const service=new TimelineMedia({ffmpeg,cacheDir:path.join(tmp,'cache')}),times=[.2,1.2,2.2];
  const frames=await service.thumbnails(file,{times,width:64});
  const pixels=[];
  for(let i=0;i<frames.length;i++){
   const jpg=path.join(tmp,i+'.jpg');await fs.writeFile(jpg,Buffer.from(frames[i].url.split(',')[1],'base64'));
   const {stdout}=await exec(ffmpeg,['-v','error','-i',jpg,'-vf','scale=1:1','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{encoding:'buffer'});pixels.push([...stdout]);
  }
  assert.ok(pixels[0][0]>220&&pixels[0][1]<30);assert.ok(pixels[1][1]>220&&pixels[1][2]<30);assert.ok(pixels[2][2]>220&&pixels[2][0]<30);
  const cached=new TimelineMedia({ffmpeg:'/does-not-exist',cacheDir:path.join(tmp,'cache')});assert.deepEqual(await cached.thumbnails(file,{times,width:64}),frames);
  await assert.rejects(service.thumbnails(file,{times:[-1]}),/Invalid/);
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

test('waveform peaks follow real tone/silence and survive opposite-polarity stereo',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'waveform-'));
 try{
  const file=path.join(tmp,'stereo.wav');
  await exec(ffmpeg,['-v','error','-y','-f','lavfi','-i','aevalsrc=if(lt(t\\,1)\\,0.5*sin(2*PI*440*t)\\,0)|if(lt(t\\,1)\\,-0.5*sin(2*PI*440*t)\\,0):s=48000:d=2',file]);
  const service=new TimelineMedia({ffmpeg,cacheDir:path.join(tmp,'cache')});const data=await service.waveform(file);
  assert.equal(data.peaksPerSecond,240);assert.ok(data.peaks.length>=479);assert.ok(data.peaks[100]>.45);assert.ok(data.peaks[350]<.001);
  const cached=new TimelineMedia({ffmpeg:'/missing',cacheDir:path.join(tmp,'cache')});assert.deepEqual(await cached.waveform(file),data);
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
test('waveform columns respect source trim, speed, volume, fades and zoom',async()=>{
 const {waveformColumns}=await import('../src/timeline-media.js');
 const data={peaksPerSecond:10,peaks:Float32Array.from({length:100},(_,i)=>i<50?.8:.1)};
 const clip={in:0,duration:10,speed:1,volume:50,fadeIn:0,fadeOut:0};
 assert.ok(Math.abs(waveformColumns(clip,10,0,100,data)[25]-.4)<1e-6);
 assert.ok(Math.abs(waveformColumns({...clip,in:5},10,0,20,data)[0]-.05)<1e-6);
 assert.ok(Math.abs(waveformColumns({...clip,speed:2},10,0,50,data)[26]-.05)<1e-6);
 assert.equal(waveformColumns({...clip,fadeIn:2},10,0,30,data)[0],0);
 assert.ok(waveformColumns(clip,1,0,10,data)[6]<.1);
});
