const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const {renderProject}=require('../electron/export.cjs');
const {transcribeTrack}=require('../electron/transcription.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cc-caption-test-'));
const ffmpeg='/opt/homebrew/bin/ffmpeg';
app.setPath('userData',dir);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let win,draft,output,failed;
const js=code=>win.webContents.executeJavaScript(code,true);
async function key(key){
 await js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'${key}',bubbles:true}))`);
 await delay(130);
}
async function control(label){
 const state=await js(`(()=>{
   const cc=document.querySelector('.caption-preview-toggle'),r=cc.getBoundingClientRect();
   const t=document.querySelector('.transport').getBoundingClientRect();
   return [cc.querySelector('span').innerText,cc.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),r.right<=t.left||r.left>=t.right];
 })()`);
 assert.deepEqual(state,[label,true,true]);
}
async function checkTimeline(included){
 const clips=draft.clips.filter(c=>included||!c.caption);
 const ids=await js("Array.from(document.querySelectorAll('.timeline-clip'),e=>e.dataset.clipId)");
 assert.deepEqual(ids.sort(),clips.map(c=>c.id).sort());
 assert.equal(await js("!!document.querySelector('[aria-label=\"Track options: Captions\"]')"),included);
 assert.equal(await js("document.querySelectorAll('.timeline-surface .track').length"),included?5:4);
 assert.equal(await js("document.querySelector('.timeline-status').textContent.startsWith('"+clips.length+" clips')"),true);
}
async function click(selector){
 await js(`document.querySelector(${JSON.stringify(selector)}).click()`);await delay(120);
}
async function waitFor(fn){
 for(let i=0;i<220;i++){
  if(failed)throw failed;
  if(await fn())return;
  await delay(90);
 }
 throw Error('Timeout '+await js("document.querySelector('.toast,.error-message')?.textContent"));
}
const pixels=()=>js(`(()=>{const el=document.querySelector('.preview-canvas'),data=el.getContext('2d').getImageData(0,el.height*.7,el.width,el.height*.3).data;return data.some((v,i)=>i%4===0&&v>140)})()`);
const highlightX=()=>js(`(()=>{
 const canvas=document.querySelector('.preview-canvas'),w=canvas.width;
 const data=canvas.getContext('2d').getImageData(0,canvas.height*.7,w,canvas.height*.3).data;
 let n=0,sum=0;
 for(let i=0;i<data.length;i+=4)if(data[i]>210&&data[i+1]>160&&data[i+2]<120){n++;sum+=i/4%w;}
 return n?sum/n:-1;
})()`);
function exportedHighlight(file,seconds){
 const data=execFileSync(ffmpeg,['-loglevel','error','-ss',String(seconds),'-i',file,'-frames:v','1','-vf','scale=960:540','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:2*1024*1024});
 let sum=0,n=0;
 for(let i=960*380*3;i<data.length;i+=3)if(data[i]>195&&data[i+1]>150&&data[i+2]<135){n++;sum+=i/3%960;}
 return n?sum/n:-1;
}
function checkFrame(file,captions){
 const raw=execFileSync(ffmpeg,['-loglevel','error','-ss','0.65','-i',file,'-frames:v','1','-vf','scale=320:180','-pix_fmt','gray','-f','rawvideo','-']);
 assert.equal(raw.length,320*180);
 assert(raw.subarray(0,320*80).some(v=>v>140),'ordinary title must remain');
 assert.equal(raw.subarray(320*125).some(v=>v>140),captions);
}
app.whenReady().then(async()=>{try{
 const {blankProject,makeClip,splitClip}=await import('../src/model.js');
 const file=path.resolve('tests/fixtures/caption-speech.wav');
 const voice={id:'voice',type:'audio',hasAudio:true,name:'Narration',path:file,url:pathToFileURL(file).href,duration:3.763625};
 const title={...makeClip({type:'text',duration:3.76,name:'Title'}),text:'Chapter One',fontSize:52,y:-145};
 const p={...blankProject(),width:960,height:540,assets:[voice],clips:[title,...splitClip(makeClip(voice),1.5)]};
 for(const [name,value] of Object.entries({'session-info':{},autosave:true,'configure-shortcuts':true}))ipcMain.handle(name,()=>value);
 ipcMain.handle('restore',()=>draft??p);
 ipcMain.on('project-draft',(_,p)=>{draft=p;});
 const media=new (require('../electron/timeline-media.cjs').TimelineMedia)({ffmpeg,cacheDir:path.join(dir,'analysis')});
 ipcMain.handle('timeline-waveform',()=>media.waveform(file));
 ipcMain.handle('transcribe-track',async(_,project,track)=>{
  const result=await transcribeTrack({project,track,ffmpeg,language:'en',whisper:'/opt/homebrew/bin/whisper-cli',model:path.resolve('models/ggml-base.bin')});
  // Reproduce the zero-time word emitted at a speech segment boundary.
  return {...result,text:'0\n00:00:00,000 --> 00:00:00,000\nHello\n\n'+result.text};
 });
 ipcMain.handle('export-video',async(_,project,options)=>{
  try{
   assert.equal(project.clips.some(c=>c.caption),project.includeCaptions);
   assert.equal(Object.keys(options.textImages).length,project.clips.filter(c=>c.type==='text').length);
   const file=path.join(dir,project.includeCaptions?'with.mp4':'without.mp4');
   await renderProject(ffmpeg,project,options,file,()=>{},()=>{});
   output=file;return file;
  }catch(e){failed=e;throw e;}
 });
 win=new BrowserWindow({width:1340,height:900,show:false,titleBarStyle:'hidden',webPreferences:{preload:path.join(__dirname,'../electron/preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 await win.loadFile(path.join(__dirname,'../dist/index.html'));await delay(650);
 await control('Add captions');
 await click('.caption-preview-toggle');
 assert.equal(await js("document.querySelector('[aria-label=\"Caption source clip\"]').value"),'track:2');
 await click('.captions-browser>.primary');
 await waitFor(()=>draft?.clips.some(c=>c.caption));
 assert.match(draft.clips.find(c=>c.caption).text,/^Hello .*welcome/i);
 assert.equal(draft.includeCaptions,false);
 await checkTimeline(false);
 await click('.caption-index');await waitFor(pixels);
 assert.equal(await js("document.querySelectorAll('.timeline-clip.selected').length"),0);
 const cue=draft.clips.find(c=>c.caption);
 assert.equal(cue.wordStarts.length,cue.text.split(/\s+/).length);
 const firstX=await highlightX();assert.ok(firstX>0);
 await click('.word-highlight input[type=checkbox]');assert.equal(await highlightX(),-1);
 await click('.word-highlight input[type=checkbox]');assert.equal(await highlightX(),firstX);
 await js("document.querySelector('.timecode-input').focus()");
 await js("const field=document.querySelector('.timecode-input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'1.1');field.dispatchEvent(new Event('input',{bubbles:true}))");
 await key('Enter');
 assert.ok(await highlightX()>firstX+100,'spoken word advances on seek');
 await click('.caption-index');assert.equal(await highlightX(),firstX);
 await control('Hide captions');
 await key('c');await control('Show captions');assert.equal(await pixels(),false);
 await checkTimeline(false);
 win.setSize(1020,710);await delay(240);await control('Show captions');
 win.setSize(1340,900);await delay(240);
 await key('t');await control('Show captions');
 await click('.caption-preview-toggle');await waitFor(pixels);
 await control('Hide captions');await key('t');
 await js("document.querySelector('.caption-row textarea').focus()");
 await key('c');assert.equal(await pixels(),true);
 await js("document.activeElement.blur()");
 assert.equal(draft.includeCaptions,false);
 await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/captions-preview.png'),i.toPNG()));
 const count=draft.clips.length;
 await click('.title-actions .primary');
 const burn='[aria-label="Include captions in video"]';
 assert.equal(await js(`document.querySelector('${burn}').checked`),false);
 await click('.export-modal .modal-footer .primary');await waitFor(()=>output);
 checkFrame(output,false);
 await click('[aria-label="Close export"]');
 await click('.caption-preview-toggle');assert.equal(await pixels(),false);
 assert.equal(draft.clips.length,count);
 await click('.title-actions .primary');await click(burn);assert.equal(draft.includeCaptions,true);
 await checkTimeline(true);
 await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/captions-export.png'),i.toPNG()));
 output=null;await click('.export-modal .modal-footer .primary');await waitFor(()=>output);
 checkFrame(output,true);
 const early=exportedHighlight(output,.2),late=exportedHighlight(output,1.1);
 console.log('MP4 word highlight positions',early,late);
 assert.ok(early>0&&late>early+100);
 await click('[aria-label="Close export"]');
 assert.equal(await pixels(),false);
 assert.deepEqual(await js("Array.from(document.querySelectorAll('.caption-options > label input'),e=>e.checked)"),[false,true]);
 await click('.caption-options > label:first-child input');await waitFor(pixels);
 await click('.caption-index');
 assert.equal(await js("document.querySelectorAll('.timeline-clip.selected').length"),1);
 await click('.caption-options label:nth-child(2) input');assert.equal(draft.includeCaptions,false);
 await checkTimeline(false);await waitFor(pixels);
 assert.equal(await js("document.querySelectorAll('.timeline-clip.selected').length"),0);
 await click('.caption-preview-toggle');await waitFor(async()=>!(await pixels()));
 await win.loadFile(path.join(__dirname,'../dist/index.html'));await delay(550);
 assert.equal(await js("document.querySelector('.caption-options input').checked"),false);
 assert.equal(await pixels(),false);
 await click('.caption-preview-toggle');await waitFor(pixels);
 await checkTimeline(false);
 const original=draft.clips.map(c=>[c.text,c.id,c.start,c.duration]);
 await click('.sync-words');
 await waitFor(()=>js("!document.querySelector('.sync-words').disabled"));
 assert.deepEqual(draft.clips.map(c=>[c.text,c.id,c.start,c.duration]),original);
 assert.equal(draft.highlightWords,true);
 assert.ok(await highlightX()>0);
 console.log('Whole track, CC preview, independent export settings and both rendered MP4 frames passed. Titles remained visible.');
 app.exit(0);
}catch(error){console.error(error);app.exit(1);}});
setTimeout(()=>app.exit(2),60000);
