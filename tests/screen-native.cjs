const {app,BrowserWindow,ipcMain,protocol}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cc-screen-test-'));
app.setPath('userData',temp);
protocol.registerSchemesAsPrivileged([{scheme:'media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}}]);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let win,draft,file,source;
const js=code=>win.webContents.executeJavaScript(code,true);
const click=async selector=>{await js('document.querySelector('+JSON.stringify(selector)+').click()');await delay(120);};
const has=async selector=>js('!!document.querySelector('+JSON.stringify(selector)+')');
async function until(selector){
  for(let i=0;i<48;i++){if(await has(selector))return;await delay(100);}
  throw Error('Missing '+selector+' '+await js('document.querySelector("dialog")?.innerText'));
}
app.whenReady().then(async()=>{try{
 const {blankProject,validateProject,makeClip}=await import('../src/model.js');
 const {addTimeline}=await import('../src/timelines.js');
 const p=addTimeline(blankProject());
 p.clips.push({...makeClip({type:'text',name:'Preview',duration:20},0,1),text:'Test edit',duration:20},
   {...makeClip({type:'text',name:'Caption',duration:20},0,0),text:'Test caption',duration:20,caption:true});
 ipcMain.handle('microphone-access',()=>true);
 ipcMain.handle('restore',()=>p);ipcMain.handle('session-info',()=>({}));ipcMain.handle('configure-shortcuts',()=>true);
 ipcMain.handle('autosave',(_,p)=>{validateProject(p);return true;});
 ipcMain.on('project-draft',(_,p)=>{draft=p;});
 ipcMain.handle('timeline-thumbnails',()=>[]);ipcMain.handle('timeline-waveform',()=>[]);
 protocol.handle('media',request=>require('../electron/media-response.cjs').mediaResponse(request,file));
 win=new BrowserWindow({width:1060,height:700,show:false,titleBarStyle:'hidden',webPreferences:{preload:path.join(__dirname,'../electron/preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 win.webContents.setAudioMuted(true);
 require('../electron/permissions.cjs').configurePermissions(win.webContents);
 const probe=f=>JSON.parse(execFileSync('/opt/homebrew/bin/ffprobe',['-v','error','-show_format','-show_streams','-of','json',f]));
 require('../electron/screen-controls.cjs').installScreenRecorder(win,{directory:temp,ffmpeg:'/opt/homebrew/bin/ffmpeg',importPaths:async([f])=>{
   file=f;const info=probe(f),v=info.streams.find(s=>s.codec_type==='video');
   return [{id:'sample',type:'video',hasAudio:info.streams.some(s=>s.codec_type==='audio'),url:'media://asset/sample',path:f,width:v.width,height:v.height,duration:Number(info.format.duration),name:'Test capture'}];
 }});
 // A test-only WebFrameMain is the only permitted source. Never capture the desktop.
 source=new BrowserWindow({show:false,width:640,height:360,webPreferences:{backgroundThrottling:false}});
 await source.loadURL('data:text/html,'+encodeURIComponent('<body style="margin:0;background:#2566ee"><script>let i=0;setInterval(()=>document.body.style.backgroundColor="hsl("+(i+=8)+"deg 90% 50%)",50)</script>'));
 win.webContents.session.setDisplayMediaRequestHandler((request,cb)=>{
   console.log('Test frame request',request.userGesture,request.videoRequested);
   cb({video:source.webContents.mainFrame});
 },{useSystemPicker:false});
 await win.loadFile(path.join(__dirname,'../dist/index.html'));await delay(550);
 await js(`(()=>{
   window.calls=[];
   const url=URL.createObjectURL.bind(URL);
   URL.createObjectURL=blob=>{
     if(blob.type.startsWith('audio/webm'))window.testSample=blob;
     return url(blob);
   };
   window.inputs=[
     {kind:'audioinput',deviceId:'default',label:'Default – Built-in microphone'},
     {kind:'audioinput',deviceId:'usb',label:'USB studio microphone'},
     {kind:'audiooutput',deviceId:'out',label:'Headphones'}
   ];
   navigator.mediaDevices.enumerateDevices=async()=>inputs;
   navigator.mediaDevices.getUserMedia=async constraints=>{
     const device=constraints.audio.deviceId?.exact||'default';
     calls.push(device);
     if(!inputs.some(d=>d.deviceId===device))throw new DOMException('Not connected','OverconstrainedError');
     const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination(),osc=ctx.createOscillator();
     osc.frequency.value=device==="usb"?880:220;osc.connect(dest);osc.start();await ctx.resume();
     window.testMic=dest.stream.getAudioTracks()[0];window.closeMic=()=>ctx.close();
     Object.defineProperty(testMic,'label',{value:inputs.find(d=>d.deviceId===device).label});
     const stop=testMic.stop.bind(testMic);
     testMic.stop=()=>{stop();ctx.close();};
     return dest.stream;
   };
   const display=navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getDisplayMedia=async opt=>{
     const stream=await display({...opt,audio:false,systemAudio:'exclude'});
     if(opt.audio){
       const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination(),osc=ctx.createOscillator();
       osc.connect(dest);osc.start();await ctx.resume();
       window.testSystem=dest.stream.getAudioTracks()[0];stream.addTrack(window.testSystem);
       window.closeTone=()=>ctx.close();
     }
     return stream;
   };
 })()`);
 await click('.record-display');await until('.screen-options');
 await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/record-setup.png'),i.toPNG()));
 const collision=await js('document.querySelector(".project-name").getBoundingClientRect().right>document.querySelector(".record-display").getBoundingClientRect().left');
 assert.equal(collision,false);
 assert.equal(await js('document.querySelectorAll(".screen-options input")[4].checked'),false);
 await click('.screen-recorder .primary');await until('.screen-stop');
 await click('.screen-stop');await until('.screen-options');
 assert.equal(fs.readdirSync(temp).filter(f=>f.endsWith('.webm')).length,0);
 assert.deepEqual(await js('calls'),[]);
 const mic='.screen-options input',select='.mic-check select',start='.screen-recorder .primary';
 await click(mic);
 await until('.mic-check option[value=usb]');
 assert.equal(await js('document.querySelector(".mic-check select").options.length'),2);
 await js('window.previousMic=testMic;true');
 const pick=async id=>{
   await js('(()=>{const el=document.querySelector(".mic-check select");el.value='+JSON.stringify(id)+';el.dispatchEvent(new Event("change",{bubbles:true}));})()');
   await until('.mic-test:not(:disabled)');
 };
 await pick('usb');
 assert.equal(await js('previousMic.readyState'),'ended');
 assert.deepEqual(await js('calls'),['default','usb']);
 await click('.mic-listen');
 assert.ok(await has('.mic-listen[aria-pressed=true]'));
 await click('.mic-test');
 assert.ok(await has('.mic-listen[aria-pressed=false]'));
 assert.ok(await has(start+':disabled'));
 await delay(400);
 assert.ok(await js('document.querySelector("meter").value>0.1'));
 await click('.mic-test');await until('.mic-replay');
 assert.equal(await js('document.querySelector(".mic-check audio").readyState>=2'),true);
 await click('.mic-replay');
 assert.ok(await js('document.querySelector(".mic-check audio").currentTime>0'));
 await js('window.previousMic=testMic;true');
 await click(mic);
 assert.equal(await js('previousMic.readyState'),'ended');
 assert.ok(!await has('.mic-check'));
 await click(mic);await until('.mic-test:not(:disabled)');
 assert.equal(await js('document.querySelector(".mic-check select").value'),'usb');
 assert.ok(!await has('.mic-replay'));
 await js('testMic.dispatchEvent(new Event("ended"))');
 await until('.mic-check [role=alert]');
 assert.ok(await has(start+':disabled'));
 await click('.mic-check button');await until('.mic-test:not(:disabled)');
 await click('.mic-test');await delay(700);await until('.mic-replay');
 const sample=await js('testSample.arrayBuffer().then(b=>new Uint8Array(b))');
 const decoded=execFileSync('/opt/homebrew/bin/ffmpeg',['-v','error','-i','pipe:0','-f','s16le','-ac','1','-ar','8000','pipe:1'],{input:Buffer.from(sample)});
 const power=(pcm,hz)=>{
   const n=Math.min(3600,pcm.length/2-600);
   let real=0,imag=0;
   for(let i=0;i<n;i++){
     const amp=pcm.readInt16LE(2*(600+i)),theta=i*2*Math.PI*hz/8000;
     real+=amp*Math.cos(theta);imag+=amp*Math.sin(theta);
   }
   return Math.hypot(real,imag)/n;
 };
 assert.ok(decoded.length>70000&&decoded.length<90000);
 assert.ok(power(decoded,880)>1000&&power(decoded,880)>power(decoded,220)*10);
 await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/record-microphone.png'),i.toPNG()));
 await js('document.querySelectorAll(".screen-options input").forEach((e,i)=>{if(i>0&&i<4)e.click()})');
 await click('.mic-replay');
 await js('window.tested=testMic;window.testAudio=document.querySelector(".mic-check audio");true');
 await click('.screen-recorder .primary');
 await until('.screen-stop');await delay(450);
 assert.equal(await js('testAudio.paused&&!testAudio.hasAttribute("src")&&tested===testMic&&testMic.readyState==="live"'),true);
 const panel=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/recorder.html'));
 assert.ok(panel?.isVisible()&&panel.isAlwaysOnTop());
 const bar=code=>panel.webContents.executeJavaScript(code,true);
 const press=async selector=>{await bar('document.querySelector('+JSON.stringify(selector)+').click()');await delay(155);};
 assert.equal(await has('dialog[open]'),false);
 assert.ok(!win.isMinimized());
 assert.equal(await bar('document.querySelector(".edit").textContent.trim()'),'Pause edit');
 await js('window.dispatchEvent(new KeyboardEvent("keydown",{key:" ",code:"Space",bubbles:true}))');await delay(160);
 assert.equal(await bar('document.querySelector(".edit").textContent.trim()'),'Play edit');
 await press('.edit');
 assert.equal(await bar('document.querySelector(".edit").textContent.trim()'),'Pause edit');
 await press('.pause');
 assert.equal(await bar('document.querySelector(".pause").innerText'),'Resume');
 const paused=await bar('document.querySelector("time").textContent');
 const pausedAt=Date.now();
 await press('[aria-expanded]');
 assert.equal(panel.getBounds().height,318);
 const snapshot=async name=>fs.writeFileSync(path.join(__dirname,'../evidence/'+name+'.png'),(await panel.webContents.capturePage()).toPNG());
 await snapshot('recorder-settings');
 assert.equal(await bar('document.querySelector(".switch small").textContent'),'USB studio microphone');
 const toggle=n=>press('section button:nth-of-type('+n+')');
 await toggle(1);await toggle(2);
 assert.deepEqual(await js('[testMic.enabled,testSystem.enabled]'),[false,false]);
 await toggle(3);await toggle(4);await toggle(5);
 assert.ok(await has('.editor.theater'));
 assert.ok(await has('.caption-preview-toggle[aria-pressed=false]'));
 assert.equal(await bar('document.querySelectorAll("section [role=switch]")[2].getAttribute("aria-checked")'),'false');
 await toggle(5);
 await press('footer button');assert.ok(!panel.isVisible());
 await click('.live-recording button');assert.ok(panel.isVisible());
 assert.equal(await bar('document.querySelector("time").textContent'),paused);
 console.log('Paused for',Date.now()-pausedAt,'ms');
 await press('.pause');await snapshot('recorder-bar');
 assert.equal(await bar('document.querySelector(".pause").innerText'),'Pause');
 await delay(750);
 await press('[aria-expanded]');await toggle(1);await toggle(2);
 await delay(800);await press('.pause');await press('.stop');
 await until('.screen-recorder video');await delay(300);
 const result=await js('(()=>{const v=document.querySelector(".screen-recorder video");return [v.videoWidth,v.videoHeight,v.duration,v.readyState]})()');
 console.log('Reviewed movie',result);
 assert.ok(result[0]>0&&result[2]>2&&result[3]>=2);
 assert.ok(panel.isDestroyed());
 assert.equal(await has('.live-recording'),false);
 const packets=JSON.parse(execFileSync('/opt/homebrew/bin/ffprobe',['-v','error','-show_packets','-select_streams','v:0','-show_entries','packet=pts_time','-of','json',file])).packets;
 const times=packets.map(p=>Number(p.pts_time));
 const gap=Math.max(...times.slice(1).map((t,i)=>t-times[i]));
 console.log('Largest video frame gap',gap);
 assert.ok(gap<0.6);
 await js('document.querySelector(".screen-recorder video").currentTime=1');
 await delay(250);assert.ok(await js('document.querySelector(".screen-recorder video").readyState>=2'));
 await click('.screen-recorder .primary');
 assert.equal(draft.assets[0].hasAudio,true);
 const tone=execFileSync('/opt/homebrew/bin/ffmpeg',['-v','error','-i',file,'-t','1','-f','s16le','-ac','1','-ar','8000','pipe:1']);
 assert.ok(tone.length>10000&&tone.some(n=>n>8));
 assert.ok(power(tone,880)>1000&&power(tone,880)>power(tone,220)*10);
 console.log('Selected 880 Hz input verified in both the preview and the screen recording');
 await js('closeTone().then(()=>true)');
 assert.equal(draft.clips.length,3);assert.equal(draft.activeTimelineId,p.activeTimelineId);assert.equal(draft.timelines[0].clips.length,0);
 validateProject(draft);
 console.log('PASS: countdown, floating controls, playback, live switches, pause, resume, stop while paused, review and add');
 app.exit(0);
}catch(e){console.error(e);if(win)console.log(await js('[window.testErr,document.hasFocus(),document.visibilityState]'));app.exit(1);}});
setTimeout(()=>app.exit(2),45000);
