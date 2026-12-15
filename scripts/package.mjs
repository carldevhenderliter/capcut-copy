import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {execFileSync} from 'node:child_process';
import electron from 'electron';

const metadata = JSON.parse(await fs.readFile('package.json','utf8'));
const diskImage = process.argv.includes('--dmg');
const source = path.resolve(path.dirname(electron),'../..');
const dist = path.dirname(source);
const appName = metadata.productName + '.app';
const version = metadata.version;
const release = path.resolve('release');
const arch = process.arch;
if(process.platform !== 'darwin' || arch !== 'arm64') throw new Error('Build this release on an Apple silicon Mac.');
if((await fs.readFile(path.join(dist,'version'),'utf8')).trim() !== metadata.devDependencies.electron)
  throw new Error('Incorrect Electron version. Run npm ci first.');
const run = (file,args)=>execFileSync(file,args,{stdio:'inherit'});
const filtered = name=>!['.DS_Store','__pycache__'].includes(path.basename(name)) && !path.basename(name).startsWith('._') && !name.endsWith('.pyc');

async function bundle(output){
  await fs.mkdir(path.dirname(output),{recursive:true});
  if(path.basename(output)!==appName) throw new Error('The build destination must end with '+appName);
  if(await fs.stat(output).catch(()=>null)){
    const id = execFileSync('/usr/libexec/PlistBuddy',['-c','Print :CFBundleIdentifier',path.join(output,'Contents/Info.plist')],{encoding:'utf8'}).trim();
    if(id!=='local.capcutcopy.editor') throw new Error('Refusing to replace an unrelated application.');
    await fs.rm(output,{recursive:true});
  }
  await fs.cp(source,output,{recursive:true,verbatimSymlinks:true,filter:filtered});
  const resources = path.join(output,'Contents/Resources');
  await fs.rm(path.join(resources,'default_app.asar'),{force:true});
  const copy = (from,to)=>fs.cp(from,path.join(resources,to),{recursive:true,filter:filtered});
  await copy('build/icon.icns','electron.icns');
  for(const file of ['ggml-base.bin','LICENSE','README.md']) await copy('models/'+file,'models/'+file);
  for(const helper of ['foreground-mask','motion-track']){
    await copy('bin/'+helper,'bin/'+helper);
    await fs.chmod(path.join(resources,'bin',helper),0o755);
  }
  for(const file of ['LICENSE','LICENSES.chromium.html']) await copy(path.join(dist,file),'licenses/electron/'+file);
  for(const name of ['react','react-dom','scheduler','lucide-react']) await copy('node_modules/'+name+'/LICENSE','licenses/'+name+'/LICENSE');
  for(const item of ['enhance.py','resemble_voice.py','models/resemble-stage2.pt','vendor/resemble_enhance','dist','electron','src/model.js','src/commands.js','src/keyframes.js'])
    await copy(item,'app/'+item);
  const {name,productName,type,main} = metadata;
  await fs.writeFile(path.join(resources,'app/package.json'),JSON.stringify({name,productName,version,type,main}));
  const plist = path.join(output,'Contents/Info.plist');
  for(const [key,value] of Object.entries({
    NSMicrophoneUsageDescription:'Record voice-over audio for your video projects.',
    NSAudioCaptureUsageDescription:'Record system sound when you enable it for a screen recording.',
    CFBundleDisplayName:productName,CFBundleName:productName,CFBundleIdentifier:'local.capcutcopy.editor',
    CFBundleShortVersionString:version,CFBundleVersion:version,LSMinimumSystemVersion:'14.0'
  })) run('/usr/libexec/PlistBuddy',['-c','Set :'+key+' '+value,plist]);
  run('/usr/bin/codesign',['--force','--deep','--sign','-',output]);
  run('/usr/bin/codesign',['--verify','--deep','--strict',output]);
  console.log('Built',output);
}

if(!diskImage){
  await bundle(path.resolve(process.env.CAPCUT_PACKAGE_PATH || '/private/tmp/capcut-copy-build/'+appName));
}else{
  // Stage on a native Mac filesystem so framework symlinks and file modes survive.
  const stage = await fs.mkdtemp(path.join(os.tmpdir(),'capcut-dmg-'));
  const filename = 'CapCut-Copy-'+version+'-mac-'+arch+'.dmg';
  const dmg = path.join(release,filename);
  try {
    await bundle(path.join(stage,appName));
    await fs.symlink('/Applications',path.join(stage,'Applications'));
    await fs.copyFile('build/Install.txt',path.join(stage,'Install.txt'));
    await fs.mkdir(release,{recursive:true});
    run('/usr/bin/hdiutil',['create','-ov','-volname',metadata.productName,'-fs','HFS+','-format','UDZO','-srcfolder',stage,dmg]);
    run('/usr/bin/hdiutil',['verify',dmg]);
    const hash = createHash('sha256');
    for await(const chunk of createReadStream(dmg)) hash.update(chunk);
    await fs.writeFile(dmg+'.sha256',hash.digest('hex')+'  '+filename+'\n');
    console.log('Verified',dmg);
  } finally {
    await fs.rm(stage,{recursive:true,force:true});
  }
}
