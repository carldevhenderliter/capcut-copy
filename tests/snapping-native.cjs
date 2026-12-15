const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'cc-snap-')));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let win,draft;
const js=code=>win.webContents.executeJavaScript(code,true);
const key=async key=>{await js('window.dispatchEvent(new KeyboardEvent("keydown",{key:'+JSON.stringify(key)+',bubbles:true}))');await delay(80);};
const guide=()=>js('document.querySelector(".cut-guide")?.dataset.snapTime??null');
const moving=()=>draft.clips.find(c=>c.id==='moving');
async function pointer(selector,dx,alt=false){
 const pt=await js(`(()=>{const el=document.querySelector('${selector}'),r=el.getBoundingClientRect();
 const x=r.left+r.width/2,y=r.top+r.height/2;
 el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:x,clientY:y}));
 return {x,y};})()`);
 await delay(60);
 await js(`window.dispatchEvent(new PointerEvent('pointermove',{buttons:1,altKey:${alt},clientX:${pt.x+dx},clientY:${pt.y}}))`);
 await delay(100);
}
async function release(){
 await js("window.dispatchEvent(new PointerEvent('pointerup',{button:0}))");await delay(65);
 assert.equal(await guide(),null);
}
app.whenReady().then(async()=>{try{
 const {blankProject,makeClip}=await import('../src/model.js');
 const asset={id:'test',type:'image',name:'Screen sample',width:320,height:180,duration:12,url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#135469"/></svg>')};
 const clip=(id,start,duration,track)=>({...makeClip(asset,start,track),duration,id,in:1});
 const p={...blankProject(),assets:[asset],clips:[clip('moving',2,3,0),clip('first',0,4,1),clip('second',4,4,1),clip('last',8,5,1)]};
 ipcMain.handle('restore',()=>p);ipcMain.handle('session-info',()=>({}));ipcMain.handle('configure-shortcuts',()=>true);
 ipcMain.handle('autosave',()=>true);ipcMain.on('project-draft',(_,p)=>{draft=p;});
 ipcMain.handle('timeline-thumbnails',()=>[]);
 win=new BrowserWindow({width:1160,height:820,show:false,titleBarStyle:'hidden',webPreferences:{preload:path.join(__dirname,'../electron/preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 await win.loadFile(path.join(__dirname,'../dist/index.html'));await delay(600);
 const selector='[data-clip-id="moving"]';
 for(const [edge,dx,start,end,target] of [['',266,8,11,8],['',139,5,8,8],[' .trim-handle.right',130,2,8,8],[' .trim-handle.left',86,4,5,4]]){
   await pointer(selector+edge,dx);
   assert.equal(await guide(),String(target));assert.equal(moving().start,start);assert.equal(moving().start+moving().duration,end);
   if(edge.includes('right'))await win.webContents.capturePage().then(i=>fs.writeFileSync(path.join(__dirname,'../evidence/snapping.png'),i.toPNG()));
   await release();await js("document.querySelector('[aria-label^=\"Undo (\"]').click()");await delay(90);
   assert.deepEqual(draft.clips,p.clips);
 }
 console.log('Both edges move and trim to cross-track cuts. Guides clear and undo restores the original.');
 await pointer(selector,139,true);assert.equal(await guide(),null);assert.notEqual(moving().start,5);
 await js("window.dispatchEvent(new KeyboardEvent('keyup',{key:'Alt',altKey:false}))");await delay(80);
 assert.equal(await guide(),'8');assert.equal(moving().start,5);
 await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Alt',altKey:true}))");await delay(80);
 assert.equal(await guide(),null);assert.notEqual(moving().start,5);
 await key('Escape');assert.deepEqual(draft.clips,p.clips);
 await key('n');await pointer(selector+' .trim-handle.right',130);assert.equal(await guide(),null);assert.notEqual(moving().duration,6);
 await key('Escape');await key('n');
 await js(`(()=>{const el=document.querySelector('.ruler'),r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:r.left+80+356,clientY:r.top+15}))})()`);
 await delay(100);assert.equal(await guide(),'8');await release();
 assert.equal(await js("document.querySelector('.timecode-input').value"),'00:00:08:00');
 await key('b');await js(`(()=>{const el=document.querySelector('[data-clip-id="moving"]'),r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:r.left+94,clientY:r.top+22}))})()`);
 await delay(120);assert.equal(moving().duration,2);
 console.log('Option, Escape, N, ruler and blade passed.');
 app.exit(0);
}catch(e){console.error(e);app.exit(1);}});
setTimeout(()=>app.exit(2),20000);
