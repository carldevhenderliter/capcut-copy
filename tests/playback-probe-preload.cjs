const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('testBridge',{config:()=>ipcRenderer.invoke('test-config'),finish:result=>ipcRenderer.send('test-finish',result)});
