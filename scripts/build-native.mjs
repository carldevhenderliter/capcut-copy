import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

fs.mkdirSync('bin',{recursive:true});
const buildTime = fs.statSync(fileURLToPath(import.meta.url)).mtimeMs;
for(const [source,name] of [['ForegroundMask.swift','foreground-mask'],['MotionTrack.swift','motion-track']]){
  const input = path.resolve('native',source);
  const output = path.resolve('bin',name);
  if(!fs.existsSync(output) || Math.max(buildTime,fs.statSync(input).mtimeMs)>fs.statSync(output).mtimeMs){
    execFileSync('xcrun',['swiftc','-target','arm64-apple-macosx14.0','-O','-module-cache-path',
      path.join(os.tmpdir(),'capcut-swift-cache'),input,'-o',output],{stdio:'inherit'});
    execFileSync('codesign',['--force','--sign','-',output],{stdio:'inherit'});
  }
}
