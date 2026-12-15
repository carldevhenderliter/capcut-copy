import {spawnSync} from 'node:child_process';
import electron from 'electron';
const suite=['captions','guide','slip','snapping','screen','timelines','fullscreen'].find(name=>process.argv.includes('--'+name))||'workspace';
const test=`tests/${suite}-native.cjs`;
const result=spawnSync(electron,[test],{stdio:'inherit'});
if(result.error)throw result.error;
process.exit(result.status??1);
