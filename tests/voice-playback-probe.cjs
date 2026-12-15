const {app,BrowserWindow,protocol,ipcMain}=require('electron');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {mediaResponse}=require('../electron/media-response.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cc-voice-playback-'));
app.setPath('userData',tmp);
protocol.registerSchemesAsPrivileged([{scheme:'media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}}]);
const target=path.join(tmp,'voice.mp3');
execFileSync('/opt/homebrew/bin/ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=330:sample_rate=48000:duration=423.36','-ac','2','-c:a','libmp3lame','-b:a','192k',target]);
let win,requests=0;
ipcMain.handle('test-config',()=>({id:'recording',name:'Sample recording',path:target,url:'media://asset/recording',type:'audio',duration:423.36,hasAudio:true}));
ipcMain.on('test-finish',(_,result)=>{
 const output=JSON.stringify({...result,requests},null,2);
 console.log(output);
 fs.writeFileSync(path.join(__dirname,'../evidence/voice-playback-result.json'),output);
 fs.rmSync(tmp,{recursive:true,force:true});
 app.exit(result.pass?0:1);
});
app.whenReady().then(async()=>{
 protocol.handle('media',req=>{requests++;return mediaResponse(req,target);});
 win=new BrowserWindow({show:false,webPreferences:{preload:path.join(__dirname,'playback-probe-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
 setTimeout(()=>{console.error('Voice playback test timed out');app.exit(1);},26000);
 await win.loadFile(path.join(__dirname,'voice-playback-probe.html'));
});
app.on('quit',()=>fs.rmSync(tmp,{recursive:true,force:true}));
