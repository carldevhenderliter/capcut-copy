const {app,BrowserWindow,protocol,ipcMain}=require('electron');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const {mediaResponse}=require('../electron/media-response.cjs');
const target=process.argv[2];
app.setPath('userData','/private/tmp/capcut-playback-regression');
protocol.registerSchemesAsPrivileged([{scheme:'media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}}]);
let win,audible=false,timer,watchdog;
const info=JSON.parse(execFileSync('/opt/homebrew/bin/ffprobe',['-v','quiet','-show_format','-show_streams','-of','json',target],{encoding:'utf8'}));
ipcMain.handle('test-config',()=>({id:'fixture',name:path.basename(target),path:target,url:'media://asset/fixture',type:'video',duration:Number(info.format.duration),hasAudio:info.streams.some(s=>s.codec_type==='audio')}));
ipcMain.on('test-finish',(_event,result)=>{const output={...result,audible};console.log(JSON.stringify(output,null,2));fs.writeFileSync(path.join(__dirname,'../evidence/playback-result.json'),JSON.stringify(output,null,2));clearInterval(timer);clearTimeout(watchdog);app.exit(result.pass&&audible?0:1);});
app.whenReady().then(async()=>{
 protocol.handle('media',req=>mediaResponse(req,target));
 win=new BrowserWindow({show:false,webPreferences:{preload:path.join(__dirname,'playback-probe-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
 timer=setInterval(()=>{audible ||= win.webContents.isCurrentlyAudible();},100);
 watchdog=setTimeout(()=>{console.error('Playback regression timed out');app.exit(1);},35000);
 await win.loadFile(path.join(__dirname,'playback-probe.html'));
});
