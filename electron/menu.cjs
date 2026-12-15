function editorMenu(commands,send) {
  const groups=['File','Edit','Timeline','Playback','View'].map(label=>({label,submenu:commands.filter(c=>c.menu===label).map(c=>({
    id:c.id,label:c.label,
    // Plain keys stay in the renderer so arrows and delete still edit text.
    ...(c.key?.startsWith('Mod+')?{accelerator:c.key.replace('Mod','CmdOrCtrl')}:{}),
    click:()=>send(c.id),
  }))}));
  groups.at(-1).submenu.push({type:'separator'},{role:'togglefullscreen'},{role:'toggleDevTools'});
  return [{label:'CapCut Copy',submenu:[{role:'about'},{type:'separator'},{role:'hide'},{role:'quit'}]},...groups];
}
function sendMenuAction(contents,action){
  // Chromium requires a user gesture for fullscreen. A normal IPC message
  // loses the gesture from the native View menu click.
  if(action==='fullscreenPreview'){
    return contents.executeJavaScript('window.dispatchEvent(new Event("editor-fullscreen-preview"))',true);
  }
  contents.send('menu-action',action);
}
module.exports={editorMenu,sendMenuAction};
