const { app, BrowserWindow, clipboard, dialog, ipcMain, protocol, Menu, shell, systemPreferences } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const {sendMenuAction}=require('./menu.cjs');
const {mediaResponse} = require('./media-response.cjs');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {randomUUID} = require('node:crypto');
const {renderProject} = require('./export.cjs');
const exec = promisify(execFile);
if (process.env.CAPCUT_USER_DATA) app.setPath('userData', process.env.CAPCUT_USER_DATA);
protocol.registerSchemesAsPrivileged([{scheme:'media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true}}]);
let win, projectPath = null, exportProcess = null, lastExport = null, exporting = false;
const media = new Map();
let processingController=null;
const {findTool,installAdvice,safeName}=require('./platform.cjs');
function binary(name) {
  return findTool(name,process.resourcesPath) || path.join(process.resourcesPath,'bin',name+(process.platform==='win32'?'.exe':''));
}
let timelineMedia;
function mediaAnalysis(){return timelineMedia ||= new (require('./timeline-media.cjs').TimelineMedia)({ffmpeg:binary('ffmpeg'),cacheDir:path.join(app.getPath('userData'),'timeline-cache')});}
const store=new (require('./project-store.cjs').ProjectStore)(app.getPath('userData'),async p=>(await import('../src/model.js')).validateProject(p));
let pendingDraft=null,quitting=false,screenRecorder;
async function flushDraft(){const p=pendingDraft;pendingDraft=null;if(p)await store.autosave(p);}
ipcMain.on('project-draft',(_event,p)=>{if(!store.active)store.activate(p).catch(console.error);pendingDraft=p;});
app.on('before-quit',event=>{if(screenRecorder?.interceptQuit()){event.preventDefault();return;}if(quitting)return;event.preventDefault();quitting=true;exportProcess?.kill();processingController?.abort();flushDraft().then(()=>store.clean()).then(()=>app.exit()).catch(error=>{quitting=false;dialog.showErrorBox('Project could not be saved',error.message);});});
async function registerAssets(p,checkMissing=false) { const {validateProject} = await import('../src/model.js'); validateProject(p); for(const a of p.assets) { if(a.sequence)await registerAssets(a.sequence,checkMissing);media.set(a.id,a.path); a.url=`media://asset/${a.id}${a.revision?'?revision='+a.revision:''}`;if(a.proxy?.path){media.set(a.id+'-proxy',a.proxy.path);a.proxy.url=`media://asset/${a.id}-proxy${a.revision?'?revision='+a.revision:''}`;if(checkMissing){try{await fs.access(a.proxy.path);const stat=await fs.stat(a.path);a.proxy.stale=stat.size!==a.proxy.sourceSize||stat.mtimeMs!==a.proxy.sourceMtimeMs;a.proxy.missing=false;}catch{a.proxy.missing=true;}}}if(checkMissing){try{await fs.access(a.path);if(a.missing)a.missing=false;}catch{a.missing=true;}} } await require('./vocal-cache.cjs').registerVocal(p,media,checkMissing);return p; }
async function importPaths(paths) {
  const assets=[];
  for(const filename of paths.slice(0,100)) {
    const ext=path.extname(filename).toLowerCase();
    if(!['.mp4','.mov','.mkv','.webm','.m4v','.avi','.mp3','.wav','.m4a','.aac','.flac','.ogg','.png','.jpg','.jpeg','.webp','.gif','.bmp'].includes(ext)) throw new Error(`Unsupported media: ${path.basename(filename)}`);
    const {stdout}=await exec(binary('ffprobe'),['-v','quiet','-show_format','-show_streams','-of','json',filename],{maxBuffer:4*1024*1024});
    const info=JSON.parse(stdout), video=info.streams.find(s=>s.codec_type==='video'), audio=info.streams.find(s=>s.codec_type==='audio');
    const type=['.png','.jpg','.jpeg','.webp','.gif','.bmp'].includes(ext)?'image':video?'video':'audio';
    const id=randomUUID(); media.set(id,filename);
    let thumbnail='';
    if(video) { try { const {stdout:thumb}=await exec(binary('ffmpeg'),['-v','error','-i',filename,'-frames:v','1','-vf','scale=320:-1','-f','image2pipe','-vcodec','mjpeg','pipe:1'],{encoding:'buffer',maxBuffer:8*1024*1024}); thumbnail=`data:image/jpeg;base64,${thumb.toString('base64')}`; }catch{} }
    assets.push({id,name:path.basename(filename),path:filename,url:`media://asset/${id}`,type,duration:type==='image'?5:Number(info.format.duration)||5,width:video?.width||0,height:video?.height||0,hasAudio:!!audio,hasAlpha:video?.tags?.alpha_mode==='1',thumbnail});
  } return assets;
}
app.whenReady().then(async()=>{
  protocol.handle('media',request=>{ const id=new URL(request.url).pathname.slice(1); const file=media.get(id); return mediaResponse(request,file); });
  win=new BrowserWindow({width:1600,height:980,minWidth:1050,minHeight:700,title:'CapCut Copy',backgroundColor:'#1c1c1c',...(process.platform==='darwin'?{titleBarStyle:'hidden',trafficLightPosition:{x:15,y:13}}:{autoHideMenuBar:true,icon:path.join(process.resourcesPath,'icon.png')}),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(e,url)=>{if(url!==win.webContents.getURL())e.preventDefault();});
  require('./permissions.cjs').configurePermissions(win.webContents);
  screenRecorder=require('./screen-controls.cjs').installScreenRecorder(win,{
    directory:path.join(app.getPath('videos'),'CapCut Copy'),ffmpeg:binary('ffmpeg'),importPaths
  });
  const send=action=>sendMenuAction(win.webContents,action);
  const {commands}=await import('../src/commands.js');
  Menu.setApplicationMenu(Menu.buildFromTemplate(require('./menu.cjs').editorMenu(commands,send)));
  if(process.env.VITE_DEV_SERVER_URL) await win.loadURL(process.env.VITE_DEV_SERVER_URL); else await win.loadFile(path.join(__dirname,'../dist/index.html'));
  if(app.isPackaged && ['ffmpeg','ffprobe'].some(name=>!findTool(name,process.resourcesPath))){
    const {command,detail}=installAdvice();
    const {response}=await dialog.showMessageBox(win,{
      type:'info', message:'Install media tools to import and export',
      detail:detail+'\n\n'+command,
      buttons:['Copy command','Continue'],defaultId:0,cancelId:1
    });
    if(response===0) clipboard.writeText(command);
  }
});
function trustedRecorder(event){if(event.sender!==win?.webContents||event.senderFrame!==win.webContents.mainFrame)throw new Error('Voice-over is only available in the editor.');}
ipcMain.handle('microphone-access',async event=>{trustedRecorder(event);return process.platform!=='darwin'||await systemPreferences.askForMediaAccess('microphone');});
ipcMain.handle('save-voiceover',async(event,bytes,name)=>{trustedRecorder(event);return require('./voiceover.cjs').saveVoiceover({bytes,name,directory:path.join(app.getPath('userData'),'voiceovers'),ffmpeg:binary('ffmpeg'),importPaths});});
ipcMain.handle('configure-shortcuts',async(_event,overrides,capture)=>{
 const {commandsFor,validShortcutOverrides}=await import('../src/commands.js');
 const commands=commandsFor(validShortcutOverrides(overrides)).map(c=>capture?{...c,key:null}:c);
 Menu.setApplicationMenu(Menu.buildFromTemplate(require('./menu.cjs').editorMenu(commands,action=>sendMenuAction(win.webContents,action))));return true;
});
ipcMain.handle('create-library-image',async(_event,name,data)=>{if(typeof data!=='string'||data.length>8e6||!data.startsWith('data:image/png;base64,'))throw new Error('Invalid graphic image.');const bytes=Buffer.from(data.slice(22),'base64'),image=require('electron').nativeImage.createFromBuffer(bytes),size=image.getSize();if(image.isEmpty()||size.width>4096||size.height>4096)throw new Error('Graphic image is invalid or too large.');const key=require('node:crypto').createHash('sha256').update(bytes).digest('hex'),dir=path.join(app.getPath('userData'),'library-assets');await fs.mkdir(dir,{recursive:true});const file=path.join(dir,key+'.png');await fs.writeFile(file,bytes);const [asset]=await importPaths([file]);return {...asset,name:String(name).slice(0,100),hasAlpha:true};});
ipcMain.handle('render-compound',async(_event,p,textImages)=>{if(processingController)throw new Error('Wait for the current media operation.');await registerAssets(p,true);processingController=new AbortController();try{const result=await require('./compound.cjs').renderCompound({ffmpeg:binary('ffmpeg'),project:p,textImages,cacheDir:path.join(app.getPath('userData'),'compounds'),signal:processingController.signal,onProgress:progress=>win.webContents.send('processing-progress',{progress,message:'Rendering compound…'})});const [asset]=await importPaths([result.path]);return {...asset,duration:result.duration,name:p.name,hasAlpha:true};}finally{processingController=null;}});
ipcMain.handle('create-proxy',async(_event,id,options)=>{if(processingController)throw new Error('Wait for the current media operation.');const file=media.get(id);if(!file)throw new Error('Source media is missing.');processingController=new AbortController();try{const [asset]=await importPaths([file]);const result=await require('./proxy.cjs').createProxy({ffmpeg:binary('ffmpeg'),file,asset,options,cacheDir:path.join(app.getPath('userData'),'proxies'),signal:processingController.signal,onProgress:p=>win.webContents.send('processing-progress',p)});const [output]=await importPaths([result.path]);media.set(id+'-proxy',result.path);return {...result,width:output.width,height:output.height,url:`media://asset/${id}-proxy?cache=${Date.now()}`};}finally{processingController=null;}});
ipcMain.handle('check-media',async()=>Object.fromEntries(await Promise.all([...media].map(async([id,file])=>[id,await fs.access(file).then(()=>false).catch(()=>true)]))));
ipcMain.handle('relink-asset',async(_event,id)=>{if(!media.has(id))throw new Error('Media is not registered.');const r=await dialog.showOpenDialog(win,{title:'Locate replacement media',properties:['openFile']});if(r.canceled)return null;const [asset]=await importPaths(r.filePaths);return asset;});
ipcMain.handle('import-media',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Media',extensions:['mp4','mov','mkv','webm','m4v','avi','mp3','wav','m4a','aac','flac','ogg','png','jpg','jpeg','webp','gif','bmp']}]});return r.canceled?[]:importPaths(r.filePaths);});
ipcMain.handle('timeline-waveform',(_event,id)=>{const file=media.get(id);if(!file)throw new Error('Media is not registered.');return mediaAnalysis().waveform(file);});
ipcMain.handle('timeline-thumbnails',(_event,id,options)=>{const file=media.get(id);if(!file)throw new Error('Media is not registered.');return mediaAnalysis().thumbnails(file,options);});
ipcMain.handle('import-paths',(_,paths)=>importPaths(paths));
ipcMain.handle('import-lut',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'3D LUT',extensions:['cube']}]});if(r.canceled)return null;const file=r.filePaths[0];if((await fs.stat(file)).size>12e6)throw new Error('LUT must be smaller than 12 MB.');return require('./color.cjs').parseCube(await fs.readFile(file,'utf8'),path.basename(file));});
ipcMain.handle('import-subtitles',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Subtitles',extensions:['srt','vtt']}]});if(r.canceled)return null;const file=r.filePaths[0];if((await fs.stat(file)).size>5*1024*1024)throw new Error('Subtitle files must be smaller than 5 MB.');return {text:await fs.readFile(file,'utf8'),name:path.basename(file)};});
ipcMain.handle('export-subtitles',async(_event,text,format)=>{if(!['srt','vtt'].includes(format)||typeof text!=='string'||text.length>5*1024*1024)throw new Error('Invalid subtitles.');const r=await dialog.showSaveDialog(win,{defaultPath:`Captions.${format}`,filters:[{name:'Subtitles',extensions:[format]}]});if(r.canceled)return null;await fs.writeFile(r.filePath,text);return r.filePath;});
async function runTranscription(run){
 if(processingController)throw new Error('Wait for the current media operation.');
 processingController=new AbortController();
 try{
   if(!findTool('whisper-cli',process.resourcesPath))throw new Error('Install whisper.cpp and add whisper-cli to PATH, then restart the editor to generate captions.');
   const model=[path.join(process.resourcesPath,'models','ggml-base.bin'),path.join(__dirname,'../models/ggml-base.bin')].find(p=>fsSync.existsSync(p));
   return await run({ffmpeg:binary('ffmpeg'),whisper:binary('whisper-cli'),model:model||'',signal:processingController.signal,
     onProgress:value=>win.webContents.send('processing-progress',value)});
 }finally{processingController=null;}
}
ipcMain.handle('transcribe-audio',(_event,id,options)=>runTranscription(tools=>{
 const file=media.get(id);
 if(!file)throw new Error('Source media is missing.');
 return require('./transcription.cjs').transcribe({...tools,file,options,cacheDir:path.join(app.getPath('userData'),'transcriptions')});
}));
ipcMain.handle('transcribe-track',(_event,project,track,language)=>runTranscription(async tools=>{
 await registerAssets(project,true);
 return require('./transcription.cjs').transcribeTrack({...tools,project,track,language});
}));
ipcMain.handle('process-vocal',async(_event,id,settings,revision)=>{if(processingController)throw new Error('Wait for the current media operation.');const file=media.get(id);if(!file)throw new Error('Source media is missing.');processingController=new AbortController();try{const [source]=await importPaths([file]);const result=await require('./vocal-cache.cjs').processVocal({ffmpeg:binary('ffmpeg'),file,asset:{...source,id,revision:Number(revision)||0},options:settings,cacheDir:path.join(app.getPath('userData'),'vocal-audio'),signal:processingController.signal,onProgress:p=>win.webContents.send('processing-progress',p)});media.set('vocal-'+result.key,result.path);return {...result,url:`media://asset/vocal-${result.key}`};}finally{processingController=null;}});
ipcMain.handle('normalize-audio',(_event,id,options)=>{const file=media.get(id);if(!file)throw new Error('Source media is missing.');return require('./audio.cjs').normalizeAudio(binary('ffmpeg'),file,options);});
for(const [channel,method]of [['stabilize','stabilize'],['track-motion','track']])ipcMain.handle(channel,async(_event,id,options)=>{if(processingController)throw new Error('Wait for the current media operation.');const file=media.get(id);if(!file)throw new Error('Source media is missing.');processingController=new AbortController();try{const [asset]=await importPaths([file]);const helper=[path.join(process.resourcesPath,'bin/motion-track'),path.join(__dirname,'../bin/motion-track')].find(p=>fsSync.existsSync(p));if(method==='track'&&!helper)throw Error('Motion tracking requires macOS with Apple Vision.');const result=await require('./motion.cjs')[method]({ffmpeg:binary('ffmpeg'),helper,file,asset,options,cacheDir:path.join(app.getPath('userData'),'motion'),signal:processingController.signal,onProgress:p=>win.webContents.send('processing-progress',p)});if(method==='track')return result;const [output]=await importPaths([result.path]);return {...output,duration:result.duration,name:asset.name+' · Stabilized'};}finally{processingController=null;}});
ipcMain.handle('auto-cutout',async(_event,id,options)=>{if(processingController)throw new Error('Wait for the current media operation.');const file=media.get(id);if(!file)throw new Error('Source media is missing.');processingController=new AbortController();try{const [asset]=await importPaths([file]);const helper=[path.join(process.resourcesPath,'bin','foreground-mask'),path.join(__dirname,'../bin/foreground-mask')].find(p=>fsSync.existsSync(p));if(!helper)throw new Error('Automatic cutout requires macOS with Apple Vision.');const result=await require('./cutout.cjs').cutout({ffmpeg:binary('ffmpeg'),helper,file,asset,options,cacheDir:path.join(app.getPath('userData'),'cutouts'),signal:processingController.signal,onProgress:p=>win.webContents.send('processing-progress',p)});const [output]=await importPaths([result.path]);return {...output,...result,id:output.id,url:output.url,name:asset.name+' · Cutout'};}finally{processingController=null;}});
ipcMain.handle('process-speed',async(_event,id,options)=>{
 if(processingController)throw new Error('Wait for the current media operation.');const file=media.get(id);if(!file)throw new Error('Source media is missing.');processingController=new AbortController();
 try{const [asset]=await importPaths([file]);const result=await require('./speed.cjs').processSpeed({ffmpeg:binary('ffmpeg'),file,cacheDir:path.join(app.getPath('userData'),'processed-media'),asset,options,signal:processingController.signal});const [output]=await importPaths([result.path]);return {...output,duration:result.duration,name:`${asset.name} · ${options.freeze!==undefined?'Freeze':options.reverse?'Reverse':'Speed curve'}`};}finally{processingController=null;}
});
ipcMain.handle('cancel-processing',()=>processingController?.abort());
ipcMain.handle('save-project',async(_,p,saveAs)=>{await registerAssets(p);let file=store.info().projectPath;if(!file||saveAs){const r=await dialog.showSaveDialog(win,{defaultPath:file||`${safeName(p.name)}.ccopy`,filters:[{name:'CapCut Copy project',extensions:['ccopy']}]});if(r.canceled)return null;file=r.filePath;}return store.save(p,file);});
ipcMain.handle('open-project',async()=>{const r=await dialog.showOpenDialog(win,{filters:[{name:'CapCut Copy project',extensions:['ccopy']}],properties:['openFile']});if(r.canceled)return null;const p=await registerAssets(JSON.parse(await fs.readFile(r.filePaths[0],'utf8')),true);await flushDraft();await store.activate(p,r.filePaths[0]);await store.autosave(p);return p;});
ipcMain.handle('autosave',async(_,p)=>{await registerAssets(p);if(!store.active)await store.activate(p);return store.autosave(p);});
ipcMain.handle('new-project',async(_,p)=>{await flushDraft();await store.activate(p);await store.autosave(p);return true;});
ipcMain.handle('restore',async()=>{const p=await store.restore();return p?registerAssets(p,true):null;});
ipcMain.handle('session-info',()=>store.info());
ipcMain.handle('recovery-list',()=>store.list());
ipcMain.handle('recovery-restore',async(_,id)=>{await flushDraft();return registerAssets(await store.recover(id),true);});
async function exportMedia(p,options={},audioOnly=false){
 if(exporting)throw new Error('An export is already running.');
 exporting=true;let staging;
 try{
  await registerAssets(p,true);
  options={...options,audioOnly};
  const format=audioOnly?require('./export-options.cjs').audioExportSettings(p,options):{extension:'mp4',label:'MP4 video'};
  if(audioOnly)require('./export.cjs').buildExport(p,options);
  const r=await dialog.showSaveDialog(win,{title:audioOnly?'Export audio':'Export video',defaultPath:`${safeName(p.name)}${p.timelines?.length>1?" - "+safeName(p.timelines.find(t=>t.id===p.activeTimelineId).name):""}.${format.extension}`,filters:[{name:format.label,extensions:[format.extension]}]});
  if(r.canceled)return null;
  const sources=p.assets.map(a=>a.path).concat([p.clips,...(p.timelines||[]).map(t=>t.clips||[])].flat().map(c=>c.vocal?.render?.path)).filter(Boolean);
  if(sources.some(file=>path.resolve(file)===path.resolve(r.filePath)))throw new Error('Choose a different filename to keep your source media intact.');
  staging=r.filePath+`.${randomUUID()}.rendering.${format.extension}`;
  await renderProject(binary('ffmpeg'),p,options,staging,v=>win.webContents.send('export-progress',v),proc=>{exportProcess=proc;});
  await fs.rename(staging,r.filePath);lastExport=r.filePath;return lastExport;
 }finally{exporting=false;if(staging)await fs.rm(staging,{force:true});}
}
ipcMain.handle('export-video',(_,p,options)=>exportMedia(p,options,false));
ipcMain.handle('export-audio',(_,p,options)=>exportMedia(p,options,true));
ipcMain.handle('cancel-export',()=>{exportProcess?.kill('SIGTERM');});
ipcMain.handle('show-export',()=>{if(lastExport)shell.showItemInFolder(lastExport);});
ipcMain.on('edit-text',(event,action)=>{if(['undo','redo','cut','copy','paste','selectAll'].includes(action))event.sender[action]();});
ipcMain.on('window-action',(_,action)=>{if(action==='minimize')win.minimize();if(action==='maximize')win.isMaximized()?win.unmaximize():win.maximize();});
app.on('window-all-closed',()=>{exportProcess?.kill();processingController?.abort();app.quit();});
