// Only the editor may request fullscreen, a picked display or a microphone.
const pickerRequests=new WeakMap();
function allowNextPicker(editor){
  pickerRequests.set(editor,Date.now()+5000);
}
function configurePermissions(editor) {
  editor.session.setPermissionCheckHandler((contents,permission,_origin,details)=>
    contents===editor && (permission==='fullscreen' || permission==='display-capture' || (permission==='media' && details.mediaType==='audio')));
  editor.session.setPermissionRequestHandler((contents,permission,respond,details)=>{
    if(contents!==editor||details.isMainFrame!==true)return respond(false);
    const microphone=permission==='media' && details.mediaTypes?.length===1 && details.mediaTypes[0]==='audio';
    // Electron 41 reports getDisplayMedia as "media" with no device types.
    // Only admit that request once after the Record button, still subject to
    // the OS source picker. Never grant webcam access.
    const display=permission==='display-capture'||(permission==='media'&&details.mediaTypes?.length===0);
    const picked=display&&pickerRequests.get(editor)>Date.now();
    if(display)pickerRequests.delete(editor);
    respond(permission==='fullscreen'||picked||microphone);
  });
}
module.exports={configurePermissions,allowNextPicker};
