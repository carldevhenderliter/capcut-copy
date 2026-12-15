import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {parseSubtitles} from '../src/captions.js';
const require=createRequire(import.meta.url),{transcribe}=require('../electron/transcription.cjs');
test('local speech recognition produces timed editable subtitles and reuses its source-range cache',{timeout:120000},async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'capcut-transcription-'));try{const options={ffmpeg:'/opt/homebrew/bin/ffmpeg',whisper:'/opt/homebrew/bin/whisper-cli',model:path.resolve('models/ggml-base.bin'),file:path.resolve('tests/fixtures/caption-speech.wav'),options:{in:0,length:3.763625,speed:1,language:'en'},cacheDir:dir};const phases=[],text=await transcribe({...options,onProgress:p=>phases.push(p)}),cues=parseSubtitles(text);assert.match(text,/welcome/i);assert.match(text,/captions/i);assert.ok(cues.every(c=>c.start>=0&&c.end>c.start&&c.end<=4.5));assert.ok(phases.some(p=>p.includes('Transcribing')));const cachePhases=[];assert.equal(await transcribe({...options,onProgress:p=>cachePhases.push(p)}),text);assert.equal(cachePhases.length,0);fs.writeFileSync('evidence/transcription-review.srt',text);fs.writeFileSync('evidence/transcription-result.json',JSON.stringify({pass:true,cues,phases},null,2));const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),100);try{await assert.rejects(transcribe({...options,options:{...options.options,in:.1},signal:controller.signal}));}finally{clearTimeout(timer);}}finally{fs.rmSync(dir,{recursive:true,force:true});}});

import {blankProject,makeClip,splitClip} from '../src/model.js';
test('whole-track transcription mixes edited speech clips and returns their timeline offset',{timeout:120000},async()=>{
 const a={type:'audio',id:'voice',name:'Narrator',duration:3.763625,path:path.resolve('tests/fixtures/caption-speech.wav')};
 const clips=splitClip(makeClip(a,5),6.5);
 const project={...blankProject(),assets:[a],clips:[...clips,{...makeClip(a,0,3),id:'unrelated'}]};
 const options={project,track:2,language:'en',ffmpeg:'/opt/homebrew/bin/ffmpeg',whisper:'/opt/homebrew/bin/whisper-cli',model:path.resolve('models/ggml-base.bin')};
 const {transcribeTrack}=require('../electron/transcription.cjs');
 const {text,offset,length}=await transcribeTrack(options);
 assert.equal(offset,5);assert.ok(Math.abs(length-a.duration)<1e-6);
 assert.match(text,/welcome/i);assert.match(text,/captions/i);
 await assert.rejects(transcribeTrack({...options,track:1}),/audible/);
 await assert.rejects(transcribeTrack({...options,signal:AbortSignal.abort()}),/cancelled/);
});
