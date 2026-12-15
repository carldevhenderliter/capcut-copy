import {execFileSync} from 'node:child_process';
const python = process.platform==='win32'?'python':'python3';
if(!process.argv.includes('--resemble')) execFileSync(python,['scripts/whisper-model.py'],{stdio:'inherit'});
execFileSync(python,['scripts/resemble-model.py'],{stdio:'inherit'});
