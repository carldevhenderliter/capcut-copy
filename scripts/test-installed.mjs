// Verify the installed resources and a real boot with a disposable project.
import {execFileSync,spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {once} from 'node:events';

const [exe,base]=process.argv.slice(2);
const root=path.resolve(base);
const require=createRequire(path.join(root,'app','package.json'));
const {findTool}=require('./electron/platform.cjs');
const {renderProject}=require('./electron/export.cjs');
const ffmpeg=findTool('ffmpeg',root),probe=findTool('ffprobe',root);
assert(ffmpeg&&probe,'FFmpeg and ffprobe required for package check');
for(const name of ['models/ggml-base.bin','app/models/resemble-stage2.pt','app/dist/index.html','app/dist/recorder.html']){
  assert((await fs.stat(path.join(root,name))).size>0,name);
}
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'CapCut Copy test '));
const video=path.join(temp,'source clip.mp4'),output=path.join(temp,'edited clip.mp4');
execFileSync(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=30:duration=2','-f','lavfi','-i','sine=duration=2','-c:v','libx264','-c:a','aac',video]);
const asset={id:'clip',type:'video',name:'test',width:320,height:180,duration:2,hasAudio:true,path:video};
const {blankProject,makeClip}=await import(require('node:url').pathToFileURL(require.resolve('./src/model.js')));
const project={...blankProject(),width:320,height:180,fps:30,assets:[asset],clips:[{...makeClip(asset),in:0.5,duration:1}]};
await renderProject(ffmpeg,project,{},output,()=>{},()=>{});
const {streams,format}=JSON.parse(execFileSync(probe,['-v','error','-show_streams','-show_format','-of','json',output]));
assert(streams.some(s=>s.codec_type==='audio') && streams.some(s=>s.codec_type==='video'));
assert(Math.abs(Number(format.duration)-1)<0.1);
console.log('Installed exporter rendered a one-second clip with video and audio');
const proc=spawn(exe,[],{stdio:'inherit',env:{...process.env,CAPCUT_USER_DATA:temp}});
const done=once(proc,'exit');
try{
  for(let i=0;i<120;i++){
    if(proc.exitCode!==null||proc.signalCode)throw Error('Editor exited during startup: '+(proc.exitCode??proc.signalCode));
    const raw=await fs.readFile(path.join(temp,'autosave.ccopy'),'utf8').catch(()=>null);
    if(raw){
      assert.equal(JSON.parse(raw).version,1);
      console.log('Installed editor launched and autosaved a new project');
      break;
    }
    if(i===119)throw Error('No autosave from the installed editor');
    await wait(500);
  }
} finally {
  if(proc.exitCode===null&&!proc.signalCode)proc.kill();
  await done;
  await fs.rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}
