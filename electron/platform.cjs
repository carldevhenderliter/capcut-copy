const fs=require('node:fs');
const path=require('node:path');

// A desktop launch may have a different PATH than a terminal session.
function findTool(name,resources,platform=process.platform,env=process.env,exists=fs.existsSync){
  const windows=platform==='win32',p=windows?path.win32:path.posix;
  const executable=windows?name+'.exe':name;
  const dirs=[p.join(resources,'bin')];
  if(platform==='darwin')dirs.push('/opt/homebrew/bin','/usr/local/bin');
  for(const dir of (env.PATH||env.Path||'').split(p.delimiter)){
    const normalized=dir.replace(/^"|"$/g,'');
    if(p.isAbsolute(normalized))dirs.push(normalized);
  }
  if(!windows)dirs.push('/usr/local/bin','/usr/bin');
  return dirs.map(d=>p.join(d,executable)).find(exists);
}
function installAdvice(platform=process.platform){
  switch(platform){
    case 'win32':return {command:'winget install --id Gyan.FFmpeg -e',detail:'Install FFmpeg from PowerShell, then restart the editor. For local captions, add whisper-cli.exe to PATH.'};
    case 'linux':return {command:'sudo apt install ffmpeg',detail:'Install FFmpeg with your package manager, then restart the editor. On Debian and Ubuntu use the command below. For local captions, add whisper-cli to PATH.'};
    default:return {command:'brew install ffmpeg whisper.cpp',detail:'Install Homebrew from brew.sh if needed, then run this command in Terminal and reopen the editor. FFmpeg handles media files and whisper.cpp enables local captions.'};
  }
}
function safeName(value){
  const name=String(value).replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').trim().replace(/[. ]+$/,'')||'Untitled';
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)?'_'+name:name;
}
module.exports={findTool,installAdvice,safeName};
