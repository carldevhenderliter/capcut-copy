const {BrowserWindow,screen,ipcMain}=require('electron');
const path=require('node:path');
const width=424,collapsed=56,expanded=318;
const commands=new Set(['stop','pause','resume','mic','system','sound','captions','theater','play']);

// Keep the panel separate so a capture of just the editor window stays clean.
function recorderPanel(win,onCommand){
  const display=screen.getDisplayMatching(win.getBounds()).workArea;
  const panel=new BrowserWindow({
    title:'Recording controls',width,height:collapsed,
    x:display.x+display.width-width-20,y:display.y+52,
    show:false,frame:false,transparent:true,hasShadow:true,resizable:false,
    skipTaskbar:true,fullscreenable:false,minimizable:false,maximizable:false,
    ...(process.platform==='darwin'?{type:'panel'}:{}),
    webPreferences:{preload:path.join(__dirname,'recorder-preload.cjs'),sandbox:true,
      nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}
  });
  panel.setAlwaysOnTop(true,'floating');
  if(process.platform!=='win32')panel.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true,skipTransformProcessType:true});
  panel.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  panel.webContents.on('will-navigate',e=>e.preventDefault());
  let state,ready=false,hidden=false,closing=false;
  function resize(height){
    const bounds=panel.getBounds(),area=screen.getDisplayMatching(bounds).workArea;
    const clamp=(a,v,b)=>Math.max(a,Math.min(v,b));
    panel.setBounds({width,height,x:clamp(area.x,bounds.x,area.x+area.width-width),
      y:clamp(area.y,bounds.y,area.y+area.height-height)});
  }
  function sync(){
    if(!ready||!state||panel.isDestroyed())return;
    panel.webContents.send('recorder-state',state);
    if(!hidden&&!panel.isVisible())panel.showInactive();
  }
  function hide(){
    hidden=true;panel.hide();resize(collapsed);
  }
  function command(e,action){
    if(panel.isDestroyed()||e.sender!==panel.webContents||e.senderFrame!==panel.webContents.mainFrame)return;
    if(action==='ready'){ready=true;sync();}
    else if(action==='expand'||action==='collapse')resize(action==='expand'?expanded:collapsed);
    else if(action==='hide')hide();
    else if(commands.has(action))onCommand(action);
  }
  ipcMain.on('recorder-command',command);
  panel.on('close',e=>{if(!closing){e.preventDefault();hide();}});
  panel.on('closed',()=>ipcMain.removeListener('recorder-command',command));
  panel.webContents.on('render-process-gone',()=>{if(!closing)onCommand('stop');});
  const loaded=process.env.VITE_DEV_SERVER_URL?
    panel.loadURL(new URL('recorder.html',process.env.VITE_DEV_SERVER_URL).href):
    panel.loadFile(path.join(__dirname,'../dist/recorder.html'));
  return {
    loaded,
    update(next){state=next;sync();},
    show(){hidden=false;resize(panel.getBounds().height);sync();},
    destroy(){closing=true;if(!panel.isDestroyed())panel.destroy();}
  };
}
module.exports={recorderPanel};
