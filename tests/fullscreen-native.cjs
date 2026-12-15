const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {configurePermissions}=require('../electron/permissions.cjs');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'cc-fullscreen-')));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let win;
const js=code=>win.webContents.executeJavaScript(code);
const checks=[];
const check=msg=>{console.log(msg);checks.push(msg);};
async function click(selector,count=1){
 const pos=await js(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
 for(let n=1;n<=count;n++)for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...pos,button:'left',clickCount:n});
}
function key(keyCode){win.focus();win.webContents.focus();for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode});}
const info=()=>js(`(()=>{
 const pane=document.querySelector('.player-panel'),canvas=pane.querySelector('canvas'),r=canvas.getBoundingClientRect();
 return {playing:!!pane.querySelector('[aria-label^="Pause"]'),full:document.fullscreenElement===pane,width:r.width,height:r.height,page:[innerWidth,innerHeight],fit:getComputedStyle(canvas).objectFit,overlay:getComputedStyle(pane.querySelector('.transform-overlay')).display,time:pane.querySelector('.timecode-input').value,toast:document.querySelector('.toast')?.textContent};
})()`);
async function waitPlayer(test){
 for(let n=0;n<35;n++){await delay(80);const state=await info();if(test(state))return state;}
 throw Error('Player state did not settle: '+JSON.stringify(await info()));
}
async function mode(expected){
 for(let i=0;i<45;i++){
  await delay(100);const s=await info();
  if(s.full===expected&&(!expected||s.width===s.page[0]&&s.height===s.page[1])){
   await delay(850);return info();
  }
 }
 throw Error('Expected fullscreen='+expected+' got '+JSON.stringify(await info()));
}
app.whenReady().then(async()=>{try{
 const {blankProject,makeClip}=await import('../src/model.js');
 const p=blankProject(),asset={id:'sample',type:'image',name:'Sample',duration:35,width:640,height:360,url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#20797e"/><circle cx="320" cy="180" r="110" fill="#fff"/></svg>')};
 p.assets=[asset];p.clips=[{...makeClip(asset),duration:35}];
 for(const [name,value] of Object.entries({'session-info':{},restore:p,autosave:true,'configure-shortcuts':true}))ipcMain.handle(name,()=>value);
 win=new BrowserWindow({width:1150,height:740,titleBarStyle:'hidden',webPreferences:{preload:path.join(__dirname,'../electron/preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:false}});
 configurePermissions(win.webContents);
 await win.loadFile(path.join(__dirname,'../dist/index.html'));win.focus();await delay(650);
 const original=await info();
 const {editorMenu,sendMenuAction}=require('../electron/menu.cjs');
 const {commands}=await import('../src/commands.js');
 const menu=editorMenu(commands,id=>sendMenuAction(win.webContents,id));
 await menu.find(m=>m.label==='View').submenu.find(c=>c.id==='fullscreenPreview').click();
 await mode(true);key('Escape');await mode(false);check('Native View menu enters preview');
 key('Space');await waitPlayer(s=>s.playing);
 await click('[aria-label^="Fullscreen preview"]');
 await mode(true);
 const {bounds,workArea}=require('electron').screen.getDisplayMatching(win.getBounds());
 for(let i=0;i<45&&win.getBounds().width<bounds.width-2;i++)await delay(100);
 const big=await info();
 console.log({bounds,workArea,window:win.getBounds(),native:win.isFullScreen(),big});
 assert.ok(win.getBounds().width>=bounds.width-2&&win.getBounds().height>=workArea.height-2&&win.isFullScreen());
 assert.equal(big.width,big.page[0]);assert.equal(big.height,big.page[1]);
 assert.equal(big.fit,'contain');assert.equal(big.overlay,'none');assert.ok(big.width>original.width);
 assert.ok(await js('!!document.querySelector(".fullscreen-seek")'));
 check('Button opens the full player with undistorted picture and controls');
 await waitPlayer(s=>s.playing&&s.time!==big.time);key('Space');await waitPlayer(s=>!s.playing);
 const paused=await info();await delay(220);assert.equal((await info()).time,paused.time);
 check('Playback continues on entry and Space pauses');
 await click('.fullscreen-seek');await delay(150);assert.match((await info()).time,/00:00:17/);
 await click('[aria-label^="Exit fullscreen"]');
 const back=await mode(false);assert.ok(Math.abs(back.width-original.width)<2);assert.match(back.time,/00:00:17/);
 check('Seeking and exit button restore the layout at the new time');
 key('f');await mode(true);key('Escape');await mode(false);
 check('F and Escape work');
 key('Space');await waitPlayer(s=>s.playing);
 await click('.preview-hit-area',2);const entered=await mode(true);
 await waitPlayer(s=>s.playing&&s.time!==entered.time);
 await click('.preview-canvas',2);await mode(false);key('Space');
 check('Double-click toggles preview in both directions and preserves playback');
 win.setFullScreen(true);await delay(1200);assert.ok(win.isFullScreen());assert.equal((await info()).full,false);
 win.setFullScreen(false);await delay(1000);assert.ok(!win.isFullScreen());
 check('Native editor window toggle is independent');
 fs.writeFileSync(path.join(__dirname,'../evidence/fullscreen.json'),JSON.stringify({checks,original,big,back},null,2));app.exit(0);
}catch(e){console.error(e);app.exit(1);}});
setTimeout(()=>app.exit(2),40000);
