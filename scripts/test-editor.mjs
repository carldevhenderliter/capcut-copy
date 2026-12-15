import {spawnSync} from 'node:child_process';
import electron from 'electron';
const result=spawnSync(electron,['tests/editor-native.cjs'],{stdio:'inherit'});
if(result.error)throw result.error;
process.exit(result.status??1);
