const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cc-slip-'));
app.setPath('userData',dir);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let win,draft;
const js=code=>win.webContents.executeJavaScript(code,true);
const color=async channel=>{
 for(let attempt=0;attempt<60;attempt++){
   const rgb=await js("Array.from(document.querySelector('.preview-canvas').getContext('2d').getImageData(80,50,1,1).data)");
   if(rgb[channel]>200)return;
   await delay(50);
 }
 throw Error('Preview did not show expected color '+channel);
};
async function shift(dx,id='moving'){
 await js(`(()=>{
 const el=document.querySelector('[data-clip-id="${id}"]'),r=el.getBoundingClientRect();
 const opt={bubbles:true,button:0,buttons:1,shiftKey:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2};
 el.dispatchEvent(new PointerEvent('pointerdown',opt));
 window.dispatchEvent(new PointerEvent('pointermove',{...opt,clientX:opt.clientX+${dx}}));
 })()`);
 await delay(80);
}
async function release(){
 await js("window.dispatchEvent(new PointerEvent('pointerup',{button:0}))");await delay(80);
 assert.equal(await js("!!document.querySelector('.slip-readout')"),false);
}
const key=async(key,altKey=false)=>{
 await js(`window.dispatchEvent(new KeyboardEvent("keydown",{key:'${key}',altKey:${altKey},bubbles:true}))`);
 await delay(100);
};
async function sliderMouse(type,position){
 const pt=await js(`(()=>{const r=document.querySelector('.slip-track input').getBoundingClientRect();
 return {x:Math.round(r.left+r.width*${position}),y:Math.round(r.top+r.height/2)};})()`);
 win.webContents.sendInputEvent({type,...pt,button:'left',clickCount:1,modifiers:type==='mouseMove'?['leftButtonDown']:[]});
 await delay(90);
}
async function sliderTest(p){
 const input="document.querySelector('.slip-track input')";
 assert.equal(await js(input+'.valueAsNumber'),30);
 await sliderMouse('mouseDown',.5);
 await sliderMouse('mouseMove',.68);
 await sliderMouse('mouseMove',1);
 assert.equal(await js(input+'.valueAsNumber'),60);
 await color(0);
 assert.deepEqual(draft.clips,p.clips);
 await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/slip-slider.png'),i.toPNG()));
 await sliderMouse('mouseUp',1);
 assert.deepEqual(draft.clips,[{...p.clips[0],in:0},p.clips[1]]);
 await js("document.querySelector('[aria-label^=\"Undo (\"]').click()");await delay(120);
 assert.deepEqual(draft.clips,p.clips);await color(2);
 await sliderMouse('mouseDown',.9);await color(0);await key('Escape');
 await sliderMouse('mouseUp',.9);await color(2);
 assert.deepEqual(draft.clips,p.clips);
 await js("document.querySelector('[aria-label=\"Slip left one frame\"]').click()");await delay(80);
 assert.equal(draft.clips[0].in,1+1/30);
 await js(input+".focus();"+input+".dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))");await delay(80);
 assert.equal(draft.clips[0].in,1);
 assert.equal(await js("document.querySelector('.timecode-input').value"),'00:00:00:00');
 await key('t');
 assert.equal(await js(input+'.getBoundingClientRect().width>500'),true);
 await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/slip-theater.png'),i.toPNG()));
 await key('t');
 console.log('Slip slider drag, preview color, one undo, Escape, frame controls and theater passed.');
}
app.whenReady().then(async()=>{try{
 const {blankProject,makeClip}=await import('../src/model.js');
 const file=path.join(dir,'timing.mp4');
 execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=red:s=320x180:r=30:d=1','-f','lavfi','-i','color=blue:s=320x180:r=30:d=3','-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0','-c:v','libx264',file]);
 const asset={id:'source',name:'Screen recording',type:'video',width:320,height:180,duration:4,url:pathToFileURL(file).href};
 const moving={...makeClip(asset),duration:2,in:1,id:'moving'},full={...makeClip(asset,2),id:'full'};
 const p={...blankProject(),assets:[asset],clips:[moving,full]};
 ipcMain.handle('restore',()=>p);ipcMain.handle('session-info',()=>({}));ipcMain.handle('configure-shortcuts',()=>true);
 ipcMain.handle('autosave',()=>true);ipcMain.on('project-draft',(_,p)=>{draft=p;});
 ipcMain.handle('timeline-thumbnails',()=>[]);
 win=new BrowserWindow({width:1160,height:820,show:false,titleBarStyle:'hidden',webPreferences:{preload:path.join(__dirname,'../electron/preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 await win.loadFile(path.join(__dirname,'../dist/index.html'));await delay(600);
 await color(2);
 await shift(45);await color(0);
 assert.match(await js("document.querySelector('.slip-readout').innerText"),/Source start/);
 assert.deepEqual(draft.clips,p.clips);
 await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/slip.png'),i.toPNG()));
 await release();
 assert.deepEqual(draft.clips,[{...moving,in:0},full]);
 await shift(-45);await color(2);await key('Escape');await color(0);
 assert.equal(draft.clips[0].in,0);
 await js("document.querySelector('[aria-label^=\"Undo (\"]').click()");await delay(120);
 assert.deepEqual(draft.clips,p.clips);await color(2);
 await key('ArrowRight',true);assert.equal(draft.clips[0].in,1-1/30);
 await key('ArrowLeft',true);assert.equal(draft.clips[0].in,1);
 await sliderTest(p);
 await shift(0,'full');await release();
 assert.equal(await js("document.querySelectorAll('.timeline-clip.selected').length"),2);
 assert.equal(await js("document.querySelector('.slip-track input').disabled"),true);
 await shift(35,'full');await release();
 assert.match(await js("document.querySelector('.toast').innerText"),/Trim/);
 assert.deepEqual(draft.clips,p.clips);
 console.log('Real video preview, draft isolation, release, undo, cancel, nudges, Shift selection and full-source limit passed.');
 app.exit(0);
}catch(e){console.error(e);app.exit(1);}});
setTimeout(()=>app.exit(2),20000);
