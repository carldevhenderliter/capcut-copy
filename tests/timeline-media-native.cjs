const {app,BrowserWindow,ipcMain,protocol}=require('electron');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const {TimelineMedia}=require('../electron/timeline-media.cjs');
const {mediaResponse}=require('../electron/media-response.cjs');
const temp='/private/tmp/capcut-timeline-media-review';fs.mkdirSync(temp,{recursive:true});
app.setPath('userData',path.join(temp,'profile'));
protocol.registerSchemesAsPrivileged([{scheme:'media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
const provided=process.argv[2],file=provided||path.join(temp,'review.mp4');
if(!provided)execFileSync('/opt/homebrew/bin/ffmpeg',['-v','error','-y',...['red','lime','blue'].flatMap(c=>['-f','lavfi','-i',`color=${c}:s=320x180:r=30:d=4`]),'-f','lavfi','-i','aevalsrc=if(lt(mod(t\\,2)\\,1)\\,0.5*sin(2*PI*440*t)\\,0):s=48000:d=12','-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]','-map','[v]','-map','3:a','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',file]);
const info=JSON.parse(execFileSync('/opt/homebrew/bin/ffprobe',['-v','quiet','-show_format','-show_streams','-of','json',file],{encoding:'utf8'}));
const service=new TimelineMedia({ffmpeg:'/opt/homebrew/bin/ffmpeg',cacheDir:path.join(temp,'cache')});
let win,fixture,latest;const checks=[];const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=code=>win.webContents.executeJavaScript(code,true);
async function until(check,label){const start=Date.now();while(!await check()){if(Date.now()-start>40000)throw new Error('Timed out: '+label);await wait(60);}}
async function snapshot(){latest=null;win.webContents.send('menu-action','save');await until(()=>!!latest,'snapshot');return latest;}
async function key(keyCode,modifiers=[]){win.webContents.sendInputEvent({type:'keyDown',keyCode,modifiers});win.webContents.sendInputEvent({type:'keyUp',keyCode,modifiers});await wait(80);}
ipcMain.handle('save-project',(_event,p)=>{latest=p;return '/private/tmp/timeline-review.ccopy';});
ipcMain.handle('configure-shortcuts',()=>true);
ipcMain.handle('restore',()=>fixture);ipcMain.handle('autosave',()=>true);
ipcMain.handle('timeline-waveform',(_event,id)=>service.waveform(file));
ipcMain.handle('timeline-thumbnails',(_event,id,options)=>service.thumbnails(file,options));
app.whenReady().then(async()=>{try{
 const {blankProject,makeClip}=await import('../src/model.js');
 const asset={id:'review',name:path.basename(file),path:file,url:'media://asset/review',type:'video',duration:Number(info.format.duration),fps:30,hasAudio:true};
 fixture={...blankProject(),assets:[asset],clips:[{...makeClip(asset),id:'review-clip',...(provided?{}:{in:3,speed:2,duration:4})},...provided?[]:[{...makeClip({...asset,type:'audio'},0,2),id:'audio-review',duration:4,volume:50}]]};
 protocol.handle('media',request=>mediaResponse(request,file));
 win=new BrowserWindow({width:1500,height:950,show:true,webPreferences:{preload:path.join(__dirname,'../electron/preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 await win.loadFile(path.join(__dirname,'../dist/index.html'));win.focus();
 await until(()=>js("!!document.querySelector('.sampled-filmstrip[data-thumbnail-state=ready]')"),'visible thumbnails');
 let samples=await js("Array.from(document.querySelectorAll('.filmstrip-tile')).map(e=>({time:Number(e.dataset.sourceTime),src:e.querySelector('img')?.src}))");
 assert.ok(samples.length>1);assert.ok(new Set(samples.map(s=>s.src)).size>1);checks.push('Distinct decoded frames appear across the visible clip');
 if(!provided){
   await until(()=>js("document.querySelectorAll('.timeline-waveform[data-waveform-state=ready]').length===2 && Array.from(document.querySelectorAll('.timeline-waveform canvas')).every(c=>c.width>1)"),'waveform decoding');
   const amplitudes=await js(`(()=>{const canvas=document.querySelector('.on-video canvas'),ctx=canvas.getContext('2d'),dpr=devicePixelRatio;const energy=x=>{const data=ctx.getImageData(Math.round(x*dpr),0,1,canvas.height).data;let alpha=0;for(let i=3;i<data.length;i+=4)alpha+=data[i];return alpha;};return {silence:energy(10),tone:energy(33)};})()`);
   assert.ok(amplitudes.tone>amplitudes.silence*1.5,JSON.stringify(amplitudes));checks.push('Video and audio waveforms decode; visible peaks distinguish tone from silence at trimmed 2x positions');
   assert.ok(Math.abs(samples[0].time-(3+32/45*2))<1/30);
   const colors=await js("Array.from(document.querySelectorAll('.filmstrip-tile img')).map(img=>{const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(img,0,0,1,1);return Array.from(x.getImageData(0,0,1,1).data).slice(0,3);})");
   assert.ok(colors[0][1]>200);assert.ok(colors.at(-1)[2]>200);checks.push('Frame pixels match the trimmed, 2x source position');
   const r=await js("(()=>{const r=document.querySelector('[data-clip-id=review-clip]').getBoundingClientRect();return {x:Math.round(r.x+20),y:Math.round(r.y+20)};})()");
   win.webContents.sendInputEvent({type:'mouseDown',...r,button:'left',clickCount:1});win.webContents.sendInputEvent({type:'mouseUp',...r,button:'left',clickCount:1});await wait(80);
   await key('Home');await key('Right',['shift']);await key('q');
   await until(()=>js("Number(document.querySelector('.filmstrip-tile')?.dataset.sourceTime)>6 && !!document.querySelector('.sampled-filmstrip[data-thumbnail-state=ready]')"),'trim refresh');checks.push('Trim-to-playhead refreshes source samples');
 }
 const oldCount=await js("document.querySelectorAll('.filmstrip-tile').length");await key('z',['shift']);await until(()=>js("document.querySelectorAll('.filmstrip-tile').length>"+oldCount+" && !!document.querySelector('.sampled-filmstrip[data-thumbnail-state=ready]') && Array.from(document.querySelectorAll('.filmstrip-tile img')).every(i=>i.complete&&i.naturalWidth>0)"),'zoom samples');
 checks.push('Fit timeline regenerates samples for the visible zoom');
 if(!provided){
   win.webContents.send('menu-action','extractAudio');await wait(100);let p=await snapshot();const v=p.clips.find(c=>c.id==='review-clip'),audio=p.clips.find(c=>c.type==='audio'&&c.linkId===v.linkId);assert.ok(audio);assert.equal(v.start,audio.start);assert.equal(v.in,audio.in);assert.equal(v.duration,audio.duration);
   await key('Home');await key('Right',['shift']);await key('Right',['shift']);await key('b',['meta']);p=await snapshot();const right=p.clips.filter(c=>c.start===2&&c.linkId);assert.equal(right.length,2);assert.equal(right[0].linkId,right[1].linkId);assert.notEqual(right[0].linkId,p.clips.find(c=>c.id==='review-clip').linkId);
   await key('Backspace');const deleted=await snapshot();assert.ok(right.every(c=>!deleted.clips.some(x=>x.id===c.id)));await key('z',['meta']);assert.deepEqual((await snapshot()).clips,p.clips);
   checks.push('Separate audio, linked split and linked delete/undo preserve matching source timing in the running editor');
 }

 if(provided){await js("const t=document.querySelector('.timeline-scroll');t.scrollLeft=t.scrollWidth/2;t.dispatchEvent(new Event('scroll'))");await wait(150);}
 await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
 await win.webContents.capturePage().then(im=>fs.writeFileSync(path.join(__dirname,'../evidence/timeline-linked-review.png'),im.toPNG()));
 const result={pass:true,checks,sampleCount:samples.length,source:file};fs.writeFileSync(path.join(__dirname,'../evidence/timeline-linked-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));app.exit(0);
 }catch(error){console.error(error);app.exit(1);}});
setTimeout(()=>{console.error('Review timed out');app.exit(1);},90000);
