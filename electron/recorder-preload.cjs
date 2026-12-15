const {contextBridge,ipcRenderer}=require('electron');
// The floating panel has no access to project files, capture tokens or the picker.
contextBridge.exposeInMainWorld('recorder',{
  command:action=>ipcRenderer.send('recorder-command',action),
  subscribe:fn=>{
    const update=(_,state)=>fn(state);
    ipcRenderer.on('recorder-state',update);
    ipcRenderer.send('recorder-command','ready');
    return ()=>ipcRenderer.removeListener('recorder-state',update);
  }
});
