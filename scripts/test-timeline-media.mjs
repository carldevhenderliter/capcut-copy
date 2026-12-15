import {spawnSync} from 'node:child_process';
import electron from 'electron';
const result=spawnSync(electron,['tests/timeline-media-native.cjs',...process.argv.slice(2)],{stdio:'inherit'});
if(result.error)throw result.error;process.exit(result.status??1);
