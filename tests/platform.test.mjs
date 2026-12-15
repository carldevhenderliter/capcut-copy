import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findTool,installAdvice,safeName} from '../electron/platform.cjs';
test('Windows resolves bundled executables and absolute PATH entries with spaces',()=>{
  const find=(paths,env)=>findTool('ffmpeg','D:\\Editor','win32',env,name=>paths.includes(name));
  const bundled='D:\\Editor\\bin\\ffmpeg.exe',system='C:\\Program Files\\ffmpeg\\ffmpeg.exe';
  const env={Path:';relative;"C:\\Program Files\\ffmpeg";'};
  assert.equal(find([system,bundled],env),bundled);
  assert.equal(find([system],env),system);
  assert.equal(find(['relative\\ffmpeg.exe','ffmpeg.exe'],env),undefined);
});
test('Linux and macOS use platform-specific media tools and installation advice',()=>{
  const found=dir=>path=>path===dir+'/ffprobe';
  assert.equal(findTool('ffprobe','/app','linux',{},found('/usr/bin')),'/usr/bin/ffprobe');
  assert.equal(findTool('ffprobe','/app','darwin',{},found('/opt/homebrew/bin')),'/opt/homebrew/bin/ffprobe');
  assert.equal(findTool('ffprobe','/app','linux',{},found('/opt/homebrew/bin')),undefined);
  for(const [os,cmd] of [['linux','sudo apt'],['darwin','brew'],['win32','winget']])assert.ok(installAdvice(os).command.startsWith(cmd));
});
test('save names retain Unicode but exclude invalid Windows names and path segments',()=>{
  assert.equal(safeName('6 · Final Thoughts'),'6 · Final Thoughts');
  assert.equal(safeName('Edit: 4/5\\6?'),'Edit- 4-5-6-');
  assert.equal(safeName('NUL'),'_NUL');
  assert.equal(safeName('..'),'Untitled');
});
