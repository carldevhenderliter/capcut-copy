const {desktopCapturer,ipcMain,Menu,globalShortcut,Tray,nativeImage,shell}=require('electron');
const {ScreenTakes}=require('./screen-recording.cjs');

function installScreenRecorder(win,options){
  const editor=win.webContents;
  const takes=new ScreenTakes(options);
  const shortcut='CommandOrControl+Shift+2';
  let registered=false,tray,stopping=false,panel;
  function requestStop(){
    if(!takes.active||stopping||editor.isDestroyed())return;
    stopping=true;
    editor.send('screen-stop');
  }
  function release(){
    if(registered)globalShortcut.unregister(shortcut);
    registered=false;
    panel?.destroy();panel=null;
    tray?.destroy();tray=null;
    if(!editor.isDestroyed())editor.setBackgroundThrottling(true);
  }
  function handle(channel,fn){
    ipcMain.handle(channel,(event,...args)=>{
      if(event.sender!==editor||event.senderFrame!==editor.mainFrame)throw Error('Screen recording is only available in the editor.');
      return fn(...args);
    });
  }
  // Prefer macOS's per-session picker. On systems without it, require an
  // explicit selection from a native menu. Never automatically choose a screen.
  editor.session.setDisplayMediaRequestHandler(async(request,callback)=>{
    if(request.frame!==editor.mainFrame||!request.userGesture||!request.videoRequested)return callback({});
    let answered=false;
    const reply=value=>{if(!answered){answered=true;callback(value);}};
    try{
      const sources=await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:0,height:0}});
      if(!sources.length)return reply({});
      const menu=Menu.buildFromTemplate([...sources.map(source=>({
        label:(source.id.startsWith('screen:')?'Display · ':'Window · ')+source.name,
        click:()=>reply({video:source,...(request.audioRequested?{audio:'loopback'}:{})})
      })),{type:'separator'},{label:'Cancel',click:()=>reply({})}]);
      menu.popup({window:win,callback:()=>setImmediate(()=>reply({}))});
    }catch{reply({});}
  },{useSystemPicker:true});
  ipcMain.on('screen-picker',event=>{
    const trusted=event.sender===editor&&event.senderFrame===editor.mainFrame&&!takes.active;
    if(trusted)require('./permissions.cjs').allowNextPicker(editor);
    event.returnValue=trusted;
  });
  handle('screen-start',async()=>{
    if(!takes.active)stopping=false;
    const id=await takes.start();
    editor.setBackgroundThrottling(false);
    try{
      panel=require('./recorder-panel.cjs').recorderPanel(win,action=>{
        if(takes.active?.id!==id||stopping||editor.isDestroyed())return;
        if(action==='stop')requestStop();
        else editor.send('screen-command',id,action);
      });
      await panel.loaded;
    }catch(error){
      release();await takes.end(id,true);
      throw Error('Could not open recording controls. '+error.message);
    }
    try{registered=globalShortcut.register(shortcut,requestStop);}catch{registered=false;}
    if(process.platform==='darwin'){
      try{
        tray=new Tray(nativeImage.createEmpty());
        tray.setTitle('■ Stop');
        tray.setToolTip('Stop screen recording');
        tray.on('click',requestStop);
      }catch{tray?.destroy();tray=null;}
    }
    return {id,registered};
  });
  handle('screen-show',()=>{if(!stopping)panel?.show();});
  ipcMain.on('screen-status',(event,id,state)=>{
    if(!panel||stopping||event.sender!==editor||event.senderFrame!==editor.mainFrame||takes.active?.id!==id)return;
    if(!state||!Number.isSafeInteger(state.seconds)||!['recording','countdown','paused'].includes(state.phase))return;
    const {seconds,phase}=state;
    panel.update(state);
    const label=phase==='countdown'?'Starting in '+seconds:(phase==='paused'?'Paused  ':'')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    tray?.setTitle('■ Stop  '+label);
  });
  handle('screen-write',(id,bytes)=>takes.write(id,bytes));
  handle('screen-finish',async(id,cancel)=>{
    takes.get(id);stopping=true;release();
    if(win.isMinimized())win.restore();
    win.show();
    return takes.end(id,!!cancel);
  });
  handle('screen-folder',()=>shell.openPath(options.directory));
  win.on('close',event=>{
    if(!takes.active)return;
    event.preventDefault();requestStop();
  });
  editor.on('render-process-gone',()=>{
    release();
    if(takes.active?.handle&&!takes.active.closing)takes.end(takes.active.id,true).catch(()=>{});
  });
  return {interceptQuit(){if(!takes.active)return false;requestStop();return true;}};
}
module.exports={installScreenRecorder};
