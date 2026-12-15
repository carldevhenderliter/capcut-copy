const {app,BrowserWindow,protocol,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {mediaResponse}=require('../electron/media-response.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cc-project-playback-'));
app.setPath('userData',tmp);
protocol.registerSchemesAsPrivileged([{scheme:'media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}}]);
const project=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),files=new Map();
for(const a of project.assets){
 files.set(a.id,a.path);
 a.url='media://asset/'+a.id;
 if(a.proxy?.path){files.set(a.id+'-proxy',a.proxy.path);a.proxy.url=a.url+'-proxy';}
}
let win,requests=0;
ipcMain.handle('test-config',()=>project);
ipcMain.on('test-finish',(_,result)=>{
 const output=JSON.stringify({...result,requests},null,2);
 console.log(output);
 fs.writeFileSync(path.join(__dirname,'../evidence/project-playback-result.json'),output);
 app.exit(result.pass?0:1);
});
app.whenReady().then(async()=>{
 await require('../electron/vocal-cache.cjs').registerVocal(project,files,true);
 protocol.handle('media',req=>{requests++;return mediaResponse(req,files.get(new URL(req.url).pathname.slice(1)));});
 win=new BrowserWindow({show:false,webPreferences:{preload:path.join(__dirname,'playback-probe-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
 win.webContents.setAudioMuted(true);
 setTimeout(()=>{console.error('Project playback test timed out');app.exit(1);},35000);
 await win.loadFile(path.join(__dirname,'project-playback-probe.html'));
});
app.on('quit',()=>fs.rmSync(tmp,{recursive:true,force:true}));
