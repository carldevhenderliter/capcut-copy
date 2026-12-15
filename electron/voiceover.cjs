const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const exec = promisify(execFile);

async function saveVoiceover({bytes, name, directory, ffmpeg, importPaths}) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 32 || bytes.byteLength > 64 * 1024 * 1024) throw new Error('The recording is empty or exceeds the 64 MB limit.');
  const label = (typeof name === 'string' ? name : '').replace(/[\x00-\x1f/\\:]/g, ' ').trim().slice(0, 80) || 'Voice-over';
  await fs.mkdir(directory, {recursive:true});
  const id = randomUUID(), source = path.join(directory, id + '.webm'), output = path.join(directory, id + '.wav');
  try {
    await fs.writeFile(source, bytes, {flag:'wx'});
    await exec(ffmpeg, ['-v','error','-nostdin','-i',source,'-map','0:a:0','-vn','-t','1800','-ar','48000','-ac','1','-c:a','pcm_s16le',output], {timeout:120000, maxBuffer:1024*1024});
    const [asset] = await importPaths([output]);
    if (!asset || asset.type !== 'audio' || !Number.isFinite(asset.duration) || asset.duration <= 0) throw new Error('No playable audio was captured.');
    return {...asset, name:label + '.wav', voiceover:true};
  } catch (error) {
    await fs.rm(output, {force:true});
    throw error;
  } finally {
    await fs.rm(source, {force:true});
  }
}
module.exports = {saveVoiceover};
