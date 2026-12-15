// Isolated project for manual EQ/vocal-filter UI review; no microphone access.
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'capcut-vocal-review-'));process.env.CAPCUT_USER_DATA=dir;
const audioOnly=process.env.VOCAL_REVIEW_AUDIO==='1',file=path.join(dir,audioOnly?'speech.wav':'speech.mp4');
execFileSync('/opt/homebrew/bin/ffmpeg',audioOnly?['-v','error','-stream_loop','-1','-i',path.resolve('tests/fixtures/caption-speech.wav'),'-t','30','-ar','48000','-ac','2',file]:['-v','error','-loop','1','-i',path.resolve('tests/fixtures/astronaut.png'),'-i',path.resolve('tests/fixtures/caption-speech.wav'),'-t','12','-vf','scale=320:180','-c:v','libx264','-pix_fmt','yuv420p','-af','apad','-c:a','aac',file]);
const asset={id:'vocal-fixture',type:audioOnly?'audio':'video',hasAudio:true,path:file,name:'Speech test',duration:audioOnly?30:12,width:320,height:180};
const clip={id:'vocal-clip',assetId:asset.id,type:asset.type,name:asset.name,start:0,duration:asset.duration,in:0,track:audioOnly?2:1,speed:1,scale:100,x:0,y:0,rotation:0,opacity:100,volume:100,brightness:100,contrast:100,saturation:100,fadeIn:0,fadeOut:0};
fs.writeFileSync(path.join(dir,'autosave.ccopy'),JSON.stringify({id:'vocal-review',version:1,name:'Vocal filter review',width:1920,height:1080,fps:30,assets:[asset],clips:[clip]}));
fs.writeFileSync(path.resolve('evidence/vocal-review-session.json'),JSON.stringify({userData:dir},null,2));
require('../electron/main.cjs');
