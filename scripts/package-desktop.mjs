import fs from 'node:fs/promises';
import {createReadStream,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import electron from 'electron';
import {filtered,installResources} from './app-resources.mjs';

const windows=process.platform==='win32';
if((!windows && process.platform!=='linux')||process.arch!=='x64'){
  throw Error('Build on Windows x64 or Linux x64. On Apple silicon use npm run dist:mac.');
}
const meta=JSON.parse(await fs.readFile('package.json','utf8'));
const dist=path.dirname(electron);
if((await fs.readFile(path.join(dist,'version'),'utf8')).trim()!==meta.devDependencies.electron)
  throw Error('Wrong Electron version. Run npm ci first.');
const deb=path.resolve('release/debian');
const target=windows?path.resolve('release/unpacked'):path.join(deb,'opt/capcut-copy');
const result=path.resolve('release','CapCut-Copy-'+meta.version+(windows?'-windows-x64-setup.exe':'-linux-amd64.deb'));
const run=(file,args)=>execFileSync(file,args,{stdio:'inherit'});
await fs.rm(windows?target:deb,{recursive:true,force:true});
await fs.cp(dist,target,{recursive:true,verbatimSymlinks:true,filter:filtered});
await fs.rename(path.join(target,path.basename(electron)),path.join(target,windows?'CapCut Copy.exe':'capcut-copy'));
const resources=path.join(target,'resources');
await installResources(resources,dist,meta);
if(windows){
  await fs.copyFile('build/icon.ico',path.join(resources,'icon.ico'));
  const compiler=[process.env.ISCC, ...['ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA'].map(key=>
    path.join(process.env[key]||'',key==='LOCALAPPDATA'?'Programs':'','Inno Setup 6','ISCC.exe'))].find(f=>f&&existsSync(f));
  run(compiler||'ISCC.exe',['/Qp','/DAppVersion='+meta.version,path.resolve('build/windows.iss')]);
}else{
  await fs.chmod(path.join(target,'capcut-copy'),0o755);
  await fs.chmod(path.join(target,'chrome-sandbox'),0o4755);
  await fs.mkdir(path.join(deb,'DEBIAN'),{recursive:true});
  const control=[
    'Package: capcut-copy','Version: '+meta.version,'Section: video','Priority: optional','Architecture: amd64',
    'Maintainer: carldevhenderliter <243670618+carldevhenderliter@users.noreply.github.com>',
    'Homepage: https://github.com/carldevhenderliter/capcut-copy',
    'Depends: ffmpeg, libgtk-3-0 | libgtk-3-0t64, libnss3, libasound2 | libasound2t64, libxss1, libgbm1, libx11-xcb1, libxtst6, libnotify4, libdrm2, libxkbcommon0, libatspi2.0-0 | libatspi2.0-0t64',
    'Description: '+meta.description,''
  ];
  await fs.writeFile(path.join(deb,'DEBIAN/control'),control.join('\n'));
  await fs.cp('build/capcut-copy.desktop',path.join(deb,'usr/share/applications/capcut-copy.desktop'));
  await fs.cp('build/icon.png',path.join(deb,'usr/share/icons/hicolor/1024x1024/apps/capcut-copy.png'));
  run('dpkg-deb',['--root-owner-group','-Zgzip','-z3','--build',deb,result]);
}
const digest=createHash('sha256');
for await(const buf of createReadStream(result))digest.update(buf);
await fs.writeFile(result+'.sha256',digest.digest('hex')+'  '+path.basename(result)+'\n');
console.log('Built',result);
