import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {blankProject,makeClip,validateProject,splitClip} from '../src/model.js';
import {relinkMedia} from '../src/media-browser.js';
const require=createRequire(import.meta.url),vocal=require('../electron/vocal.cjs'),{processVocal,registerVocal}=require('../electron/vocal-cache.cjs'),{buildExport}=require('../electron/export.cjs'),ffmpeg='/opt/homebrew/bin/ffmpeg';
const decode=(file,extra=[])=>execFileSync(ffmpeg,['-v','error','-i',file,...extra,'-f','f32le','-ac','1','pipe:1'],{maxBuffer:8e6});
const rms=b=>{let sum=0;for(let i=0;i<b.length;i+=4)sum+=b.readFloatLE(i)**2;return Math.sqrt(sum/(b.length/4));};
const run=(source,filter)=>execFileSync(ffmpeg,['-v','error','-f','lavfi','-i',source,'-af',filter,'-f','f32le','-ac','1','pipe:1'],{maxBuffer:8e6});
test('EQ, denoise, rumble removal, gate, and compressor measurably change their target signals',()=>{
 const tone='sine=frequency=1000:duration=2:sample_rate=48000',base=rms(run(tone,'anull'));
 const eq=rms(run(tone,vocal.filters({eqEnabled:true,eq:[0,0,-12,0,0]}).join(',')));assert.ok(eq<base*.3&&eq>base*.2);
 const rumble='sine=frequency=30:duration=2:sample_rate=48000';assert.ok(rms(run(rumble,vocal.filters({highpass:true,cutoff:200}).join(',')))<rms(run(rumble,'anull'))*.05);
 const noise='anoisesrc=amplitude=0.003:duration=2:sample_rate=48000:seed=7';assert.ok(rms(run(noise,vocal.filters({denoise:true,noiseFloor:-40,reduction:24,trackNoise:false}).join(',')))<rms(run(noise,'anull'))*.6);
 assert.ok(rms(run(tone,'volume=0.05,'+vocal.filters({gate:true,gateThreshold:-25}).join(',')))<base*.01);
 assert.ok(rms(run(tone,'volume=6,'+vocal.filters({compressor:true,threshold:-24,ratio:8,attack:1}).join(',')))<base*2);
 for(const preset of Object.values(vocal.presets)){const bytes=run(tone,vocal.filters(preset.settings).join(','));assert.ok(bytes.length>300000);assert.ok(Number.isFinite(rms(bytes)));}
});
test('processing cache, bypass, split, source changes, persistence and video/audio export stay consistent',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capcut-vocal-'));
 try{
  const file=path.join(dir,'source.mp4');execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','color=c=blue:s=160x90:r=30:d=2','-f','lavfi','-i','sine=frequency=1000:duration=2:sample_rate=48000','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',file]);
  const asset={id:'video',type:'video',name:'Voice video',hasAudio:true,path:file,duration:2,width:160,height:90};
  const options=vocal.settings({eqEnabled:true,eq:[0,0,-12,0,0]});const config={ffmpeg,file,asset,options,cacheDir:path.join(dir,'cache')};const render=await processVocal(config);assert.equal((await processVocal(config)).cached,true);assert.ok(Math.abs(decode(render.path).length/4/48000-2)<.001);
  const c={...makeClip(asset,0,1),vocal:{settings:options,render,bypass:false}};
  const audioAsset={...asset,id:'other',type:'audio'},other={...makeClip(audioAsset,2,2),duration:1};
  const p={...blankProject(),width:160,height:90,assets:[asset,audioAsset],clips:[c,other]};validateProject(p);
  const map=new Map();await registerVocal(p,map,true);assert.equal(map.get('vocal-'+render.key),render.path);assert.ok(vocal.activeRender(c,asset));
  for(const cut of splitClip(c,1,30))assert.ok(vocal.activeRender(cut,asset));
  assert.equal(vocal.activeRender({...c,vocal:{...c.vocal,bypass:true}},asset),null);
  const relinked=relinkMedia(p,'video',{...asset,path:file+'new'});assert.ok(vocal.needsRender(relinked.clips[0],relinked.assets[0]));assert.throws(()=>buildExport(relinked,{}),/Reapply or bypass/);
  const output=path.join(dir,'filtered.mp4'),dry=path.join(dir,'dry.mp4');
  execFileSync(ffmpeg,[...buildExport(p,{}).args,output],{maxBuffer:4e6,stdio:'pipe'});
  execFileSync(ffmpeg,[...buildExport({...p,clips:[{...c,vocal:{...c.vocal,bypass:true}},other]},{}).args,dry],{maxBuffer:4e6,stdio:'pipe'});
  const wetRms=rms(decode(output,['-t','1'])),dryRms=rms(decode(dry,['-t','1']));assert.ok(wetRms<dryRms*.3&&wetRms>dryRms*.2);assert.ok(rms(decode(output,['-ss','2','-t','0.5']))>dryRms*.8);
  const audioOnly={...p,clips:[{...c,type:'audio',track:2}]},audioOut=path.join(dir,'audio-only.mp4');execFileSync(ffmpeg,[...buildExport(audioOnly,{}).args,audioOut],{maxBuffer:4e6,stdio:'pipe'});assert.ok(Math.abs(rms(decode(audioOut,['-t','1']))-wetRms)<.005);
  await fs.rm(render.path);await registerVocal(p,map,true);assert.ok(vocal.needsRender(c,asset));assert.throws(()=>buildExport(p,{}),/Reapply or bypass/);
  const aborted=new AbortController();aborted.abort();await assert.rejects(processVocal({...config,signal:aborted.signal}));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('invalid settings are bounded and cannot inject filter expressions',()=>{
 const s=vocal.settings({cutoff:Infinity,noiseFloor:-1000,eq:[999,'anull;amovie=bad',NaN],compressor:true,ratio:100});assert.equal(s.cutoff,80);assert.equal(s.noiseFloor,-80);assert.deepEqual(s.eq,[18,0,0,0,0]);assert.equal(s.ratio,20);assert.ok(!vocal.filters(s).join(',').includes('amovie'));
});

const frequency=bytes=>{const start=24000,end=Math.min(bytes.length/4,72000);let crossings=0;for(let i=start+1;i<end;i++)if(bytes.readFloatLE((i-1)*4)<=0&&bytes.readFloatLE(i*4)>0)crossings++;return crossings*48000/(end-start);};
test('voice pitch changes frequency in semitones while keeping speech duration',()=>{
 for(const semitones of [-12,-3,-2.5,3,12]){
  const bytes=run('sine=frequency=440:duration=2:sample_rate=48000',vocal.filters({pitchEnabled:true,semitones}).join(','));
  assert.ok(Math.abs(frequency(bytes)-440*2**(semitones/12))<3,`Pitch ${semitones}: ${frequency(bytes)}`);
  assert.ok(Math.abs(bytes.length/4/48000-2)<.07,`Duration changed for ${semitones}`);
 }
 const bytes=run('sine=frequency=1000:duration=2:sample_rate=48000','volume=20,'+vocal.filters({limiter:true,ceilingDb:-1}).join(','));
 let peak=0;for(let i=0;i<bytes.length;i+=4)peak=Math.max(peak,Math.abs(bytes.readFloatLE(i)));assert.ok(peak<=10**(-1/20)*1.001&&peak>.85);assert.equal(bytes.length/4,96000);
});
test('old vocal-filter projects remain valid with neutral pitch and limiter defaults',()=>{
 const old=vocal.settings(vocal.presets.podcast.settings);for(const k of ['pitchEnabled','semitones','limiter','ceilingDb'])delete old[k];
 const c={vocal:{settings:old,bypass:false}};assert.doesNotThrow(()=>vocal.validate(c));assert.equal(vocal.settings(old).pitchEnabled,false);assert.equal(vocal.settings(old).limiter,false);
 assert.throws(()=>vocal.validate({vocal:{settings:{...old,semitones:100}}}),/Invalid/);
});
test('Deep studio processed audio and export retain pitch, timeline placement and duration',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capcut-deep-'));
 try{
  const file=path.join(dir,'tone.wav');execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','sine=frequency=440:duration=2:sample_rate=48000',file]);
  const asset={id:'deep',name:'Deep test',type:'audio',path:file,duration:2,hasAudio:true};
  const options=vocal.settings(vocal.presets.deepStudio.settings),render=await processVocal({ffmpeg,file,asset,options,cacheDir:path.join(dir,'cache')});
  const bytes=decode(render.path);assert.equal(bytes.length/4,96000);assert.ok(Math.abs(frequency(bytes)-440*2**(-2.5/12))<3);
  const c={...makeClip(asset,1,2),vocal:{settings:options,render,bypass:false}},p={...blankProject(),width:160,height:90,clips:[c],assets:[asset]},out=path.join(dir,'deep.mp4');
  execFileSync(ffmpeg,[...buildExport(p,{}).args,out],{maxBuffer:4e6,stdio:'pipe'});
  const exported=decode(out,['-ss','1','-t','2']);assert.ok(Math.abs(frequency(exported)-frequency(bytes))<2);assert.ok(rms(decode(out,['-t','0.8']))<.0001);assert.equal(p.clips[0].start,1);assert.equal(p.clips[0].duration,2);
  // Disabling the final effect must restore the original in preview and export,
  // while retaining neutral controls (e.g. an enabled pitch slider at zero).
  const neutral={...c,vocal:{settings:vocal.settings({pitchEnabled:true,semitones:0}),render:null,bypass:false}};
  assert.equal(vocal.activeRender(neutral,asset),null);assert.equal(vocal.needsRender(neutral,asset),false);
  const restored={...p,clips:[neutral]},dry=path.join(dir,'restored.mp4');validateProject(restored);
  execFileSync(ffmpeg,[...buildExport(restored,{}).args,dry],{maxBuffer:4e6,stdio:'pipe'});
  assert.ok(Math.abs(frequency(decode(dry,['-ss','1','-t','2']))-440)<2);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('Enhance speech uses the local model, preserves timing, supports bypass, cache and export',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capcut-speech-'));
 try {
  const file=path.resolve('tests/fixtures/caption-speech.wav');
  const asset={id:'speech',name:'Voice',type:'audio',path:file,duration:3.763625,hasAudio:true};
  const options=vocal.settings(vocal.presets.enhance.settings);
  const config={ffmpeg,file,asset,options,cacheDir:dir};
  const progress=[];
  const render=await processVocal({...config,onProgress:p=>progress.push(p.percent)});
  assert.equal(options.speechStrength,90);
  assert.equal(vocal.settings({}).enhanceSpeech,false);
  assert.equal(vocal.settings({speechStrength:150}).speechStrength,100);
  assert.ok(progress.includes(8)&&progress.includes(95));
  assert.equal((await processVocal(config)).cached,true);
  const samples=decode(render.path);
  assert.equal(samples.length/4,Math.round(asset.duration*48000));
  assert.ok(rms(samples)>.01);
  assert.deepEqual((await fs.readdir(path.dirname(render.path))).filter(n=>!n.startsWith('._')).sort(),['complete.json','voice.wav']);
  const mild=await processVocal({...config,options:{...options,speechStrength:20}});
  assert.notEqual(mild.key,render.key);
  assert.ok(!decode(mild.path).equals(samples));
  const c={...makeClip(asset,0,2),vocal:{settings:options,render,bypass:false}};
  const project={...blankProject(),assets:[asset],clips:[c]};
  validateProject(JSON.parse(JSON.stringify(project)));
  assert.equal(vocal.activeRender(c,asset).path,render.path);
  const out=path.join(dir,'export.wav');
  execFileSync(ffmpeg,[...buildExport(project,{audioOnly:true,audioFormat:'wav'}).args,out],{stdio:'pipe'});
  const exported=decode(out);
  assert.equal(exported.length,samples.length);
  let peakError=0;
  for(let i=0;i<samples.length;i+=4)peakError=Math.max(peakError,Math.abs(exported.readFloatLE(i)-samples.readFloatLE(i)));
  assert.ok(peakError<.000001,'Unity-speed export differs from cached playback by '+peakError);
  c.vocal.bypass=true;
  assert.equal(vocal.activeRender(c,asset),null);
  const controller=new AbortController();
  const cancelDir=path.join(dir,'cancelled');
  await assert.rejects(processVocal({...config,cacheDir:cancelDir,signal:controller.signal,
    onProgress:()=>controller.abort()}),/cancelled|aborted/i);
  assert.deepEqual(await fs.readdir(cancelDir),[]);
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('the engine switch defaults to Basic on older projects and validates saved choices',()=>{
 const old={enhanceSpeech:true,speechStrength:90};
 assert.equal(vocal.settings(old).useResemble,false);
 assert.equal(vocal.settings(vocal.presets.resemble.settings).useResemble,true);
 assert.doesNotThrow(()=>vocal.validate({vocal:{settings:old}}));
 assert.throws(()=>vocal.validate({vocal:{settings:{...old,useResemble:'yes'}}}),/Invalid/);
 assert.equal(vocal.filters({useResemble:true,enhanceSpeech:false}).length,0);
});

test('Resemble speech is distinct from Basic, cached independently and shared by playback and export',async t=>{
 const model=path.resolve('models/resemble-stage2.pt');
 try{await fs.access(model);}catch{t.skip('Install the offline model with npm run model:resemble');return;}
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capcut-resemble-test-'));
 try{
  const file=path.resolve('tests/fixtures/caption-speech.wav');
  const asset={id:'speech',type:'audio',name:'Speech',path:file,hasAudio:true,duration:3.763625};
  const config={file,ffmpeg,asset,cacheDir:dir};
  const options=vocal.settings(vocal.presets.resemble.settings);
  const basic=await processVocal({...config,options:{...options,useResemble:false}});
  const progress=[];
  const render=await processVocal({...config,options,onProgress:p=>progress.push(p.percent)});
  assert.ok(progress.includes(2)&&progress.includes(86));
  assert.notEqual(render.key,basic.key);
  const samples=decode(render.path);
  assert.equal(samples.length,Math.round(asset.duration*48000)*4);
  assert.ok(rms(samples)>.001&&rms(samples)<.6);
  assert.ok(!samples.equals(decode(basic.path)));
  const clip={...makeClip(asset,0,2),vocal:{settings:options,render,bypass:false}};
  const project=JSON.parse(JSON.stringify({...blankProject(),assets:[asset],clips:[clip]}));
  validateProject(project);
  assert.equal(vocal.activeRender(project.clips[0],asset).path,render.path);
  const output=path.join(dir,'speech.wav');
  execFileSync(ffmpeg,[...buildExport(project,{audioOnly:true,audioFormat:'wav'}).args,output],{stdio:'pipe'});
  const exported=decode(output);
  assert.equal(exported.length,samples.length);
  for(let i=0;i<samples.length;i+=4)assert.ok(Math.abs(samples.readFloatLE(i)-exported.readFloatLE(i))<1e-6);
  const again=await processVocal({...config,options:vocal.presets.enhance.settings});
  assert.ok(again.cached&&again.key===basic.key);
  assert.ok((await processVocal({...config,options})).cached);
  const controller=new AbortController();
  await assert.rejects(processVocal({...config,options:{...options,speechStrength:43},signal:controller.signal,
   onProgress:p=>{if(p.percent===2)controller.abort();}}),/cancelled|aborted/i);
  assert.deepEqual((await fs.readdir(dir)).sort(),[render.key,basic.key,'speech.wav'].sort());
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
