import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {normalizedCrop,cropPreset,sourceCrop} from '../src/crop.js';import {blankProject,makeClip} from '../src/model.js';
const require=createRequire(import.meta.url),{buildExport}=require('../electron/export.cjs'),ffmpeg='/opt/homebrew/bin/ffmpeg';
test('crop presets fit source aspect and freeform bounds never exceed source pixels',()=>{assert.deepEqual(cropPreset(1,1920,1080),{x:.21875,y:0,width:.5625,height:1});assert.deepEqual(normalizedCrop({x:.8,y:.9,width:1,height:1}),{x:.8,y:.9,width:1-.8,height:1-.9});assert.deepEqual(sourceCrop({x:.5,y:0,width:.5,height:1},320,180),{x:160,y:0,width:160,height:180});});
test('real exports crop the intended source region and apply horizontal/vertical flips',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'capcut-crop-'));try{
  const file=path.join(tmp,'quadrants.png');execFileSync(ffmpeg,['-v','error','-y','-f','lavfi','-i','color=red:s=320x180,drawbox=x=160:y=0:w=160:h=90:c=lime:t=fill,drawbox=x=0:y=90:w=160:h=90:c=blue:t=fill,drawbox=x=160:y=90:w=160:h=90:c=yellow:t=fill','-frames:v','1',file]);
  const asset={id:'q',path:file,type:'image',duration:1,width:320,height:180};const base={...makeClip(asset),duration:.2};
  const frame=values=>{const project={...blankProject(),width:320,height:180,assets:[asset],clips:[{...base,...values}]},output=path.join(tmp,'out.mp4');const {args}=buildExport(project,{});execFileSync(ffmpeg,[...args,output],{stdio:'pipe'});return execFileSync(ffmpeg,['-v','error','-i',output,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);};
  const pixel=(data,x,y)=>[...data.subarray((y*320+x)*3,(y*320+x)*3+3)];const blue=p=>p[2]>180&&p[0]<60&&p[1]<60,red=p=>p[0]>180&&p[1]<60&&p[2]<60,green=p=>p[1]>180&&p[0]<60&&p[2]<60;
  const crop={x:0,y:0,width:.5,height:1};let data=frame({crop});assert.ok(red(pixel(data,160,40)));assert.ok(blue(pixel(data,160,140)));assert.ok(pixel(data,10,40).every(n=>n<20));
  data=frame({crop,flipY:true});assert.ok(blue(pixel(data,160,40)));assert.ok(red(pixel(data,160,140)));
  data=frame({flipX:true});assert.ok(green(pixel(data,40,40)));assert.ok(red(pixel(data,280,40)));
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
