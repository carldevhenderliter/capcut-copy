import {spawn} from 'node:child_process';
import executable from 'electron';
const child=spawn(executable,[process.cwd()],{stdio:'inherit'});
child.on('exit',code=>process.exit(code??0));
