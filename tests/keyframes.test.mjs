import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {blankProject,makeClip,splitClip,trimClip} from '../src/model.js';import {setKeyframe,keyframeValue,evaluatedClip,removeKeyframe} from '../src/keyframes.js';
const require=createRequire(import.meta.url),{buildExport}=require('../electron/export.cjs'),{keyframeExpression}=require('../electron/keyframe-expression.cjs'),ffmpeg='/opt/homebrew/bin/ffmpeg';
const base={...makeClip({id:'a',duration:2,type:'image'}),duration:2};
test('keyframes interpolate all easing modes and survive cuts/trims without changing their motion',()=>{
 for(const [easing,expected]of [['linear',25],['ease-in',6.25],['ease-out',43.75],['ease-in-out',15.625],['hold',0]]){let c=setKeyframe(base,'x',0,0,30,easing);c=setKeyframe(c,'x',2,100);assert.equal(keyframeValue(c,'x',.5),expected);assert.equal(keyframeValue(c,'x',2),100);const right=splitClip(c,1)[1];assert.equal(keyframeValue(right,'x',.5),keyframeValue(c,'x',1.5));const trimmed=trimClip(c,'left',.5);assert.equal(keyframeValue(trimmed,'x',.5),keyframeValue(c,'x',1));}
 let c=setKeyframe(base,'opacity',0,100);c=setKeyframe(c,'opacity',1,0);assert.equal(evaluatedClip(c,.5).opacity,50);c=removeKeyframe(c,'opacity',1);assert.equal(keyframeValue(c,'opacity',1),100);
});
test('FFmpeg expressions evaluate identically to preview easing and offsets',()=>{
 const funcs={if:(c,a,b)=>c?a:b,lt:(a,b)=>a<b,lte:(a,b)=>a<=b};
 for(const easing of ['linear','ease-in','ease-out','ease-in-out','hold']){let c=setKeyframe(base,'x',0,10,30,easing);c=setKeyframe(c,'x',2,90);c.keyframeOffset=.2;const expr=keyframeExpression(c,'x').replaceAll('if(','choose(');const fn=new Function('t','choose','lt','lte',`return ${expr}`);for(const t of [0,.2,.6,1.2,2])assert.ok(Math.abs(fn(t,funcs.if,funcs.lt,funcs.lte)-keyframeValue(c,'x',t))<1e-7);}
});
test('real animated export changes position, scale, rotation, opacity and audio volume over time',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'capcut-keyframes-'));try{
  const file=path.join(tmp,'source.mp4');execFileSync(ffmpeg,['-v','error','-y','-f','lavfi','-i','color=red:s=160x90:r=30:d=2','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',file]);
  const asset={id:'a',path:file,type:'video',duration:2,width:160,height:90,hasAudio:true};let c={...makeClip(asset),duration:2};
  for(const [key,a,b]of [['x',-40,40],['scale',35,65],['rotation',0,90],['opacity',100,40],['volume',0,100]]){c=setKeyframe(c,key,0,a);c=setKeyframe(c,key,2,b);}
  const p={...blankProject(),width:320,height:180,assets:[asset],clips:[c]},out=path.join(tmp,'out.mp4'),{args}=buildExport(p,{});execFileSync(ffmpeg,[...args,out],{stdio:'pipe',maxBuffer:4e6});
  const stats=t=>{const data=execFileSync(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);let count=0,x=0,y=0,red=0,minX=320,maxX=0,minY=180,maxY=0;for(let i=0;i<data.length;i+=3)if(data[i]>35&&data[i]>data[i+1]*2){count++;const px=(i/3)%320,py=Math.floor(i/3/320);minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);x+=px;y+=py;red+=data[i];}return {count,x:x/count,y:y/count,red:red/count,width:maxX-minX,height:maxY-minY};};fs.copyFileSync(out,'evidence/keyframe-export-review.mp4');const a=stats(.2),b=stats(1.5);assert.ok(b.x>a.x+40);assert.ok(b.count>a.count*1.5);assert.ok(b.red<a.red-30);assert.ok(Math.abs(a.y-90)<3&&Math.abs(b.y-90)<3);
  const rms=t=>{const data=execFileSync(ffmpeg,['-v','error','-ss',String(t),'-i',out,'-t','0.1','-f','f32le','-ac','1','pipe:1']);let sum=0;for(let i=0;i<data.length;i+=4)sum+=data.readFloatLE(i)**2;return Math.sqrt(sum/(data.length/4));};assert.ok(rms(1.5)>rms(.2)*3);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('extended left trims allow editing new keyframes before the original animation origin',async()=>{const {validateProject}=await import('../src/model.js');let c={...base,start:3,in:3};c=setKeyframe(c,'x',0,0);c=setKeyframe(c,'x',2,100);c=trimClip(c,'left',-1);c=setKeyframe(c,'x',0,-20);assert.equal(c.keyframeOffset,-1);assert.equal(keyframeValue(c,'x',0),-20);assert.equal(keyframeValue(c,'x',1),0);validateProject({...blankProject(),assets:[{id:'a'}],clips:[c]});});
