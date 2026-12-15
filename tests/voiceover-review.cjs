// Manual UI review with synthetic microphone audio; never opens a physical mic.
const {app,systemPreferences}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'capcut-voiceover-review-'));
process.env.CAPCUT_USER_DATA=dir;
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
// Chromium's built-in synthetic beep avoids opening a microphone or a sandboxed file.
systemPreferences.askForMediaAccess=async()=>true;
const asset={id:'background',type:'image',path:path.resolve('tests/fixtures/astronaut.png'),name:'Review image',duration:20,width:512,height:512};
fs.writeFileSync(path.join(dir,'autosave.ccopy'),JSON.stringify({id:'voiceover-review',version:1,name:'Voice-over review',width:1920,height:1080,fps:30,assets:[asset],clips:[{id:'visual',assetId:asset.id,type:'image',name:asset.name,start:0,duration:20,in:0,track:1,speed:1,scale:100,x:0,y:0,rotation:0,opacity:100,volume:100,brightness:100,contrast:100,saturation:100,fadeIn:0,fadeOut:0}]}));
fs.writeFileSync(path.resolve('evidence/voiceover-review-session.json'),JSON.stringify({userData:dir,syntheticMicrophone:true},null,2));
require('../electron/main.cjs');
