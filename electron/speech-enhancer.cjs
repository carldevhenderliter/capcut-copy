const path = require('node:path');
const {execFile, spawn} = require('node:child_process');
const {promisify} = require('node:util');
const {createInterface} = require('node:readline');
const probe = promisify(execFile);
const fs = require('node:fs');
const model = path.resolve(__dirname, '../models/resemble-stage2.pt');
const script = path.resolve(__dirname, '../enhance.py');

// Finder launches do not necessarily inherit the user's terminal PATH.
async function findPython(signal, resemble) {
  const home = require('node:os').homedir();
  const candidates = process.platform === 'win32'
    ? [path.join(home,'.capcut-copy','voice-env','Scripts','python.exe'), 'python.exe','python3.exe']
    : [path.join(home,'.capcut-copy','voice-env','bin','python3'), 'python3','/usr/local/bin/python3','/usr/bin/python3'];
  if(process.platform==='darwin'){
    candidates.unshift('/opt/homebrew/bin/python3');
    if (resemble) candidates.unshift('/usr/bin/python3', '/opt/homebrew/bin/python3.11');
    candidates.unshift(path.join(home, 'Library', 'Application Support', 'CapCut Copy', 'voice-env', 'bin', 'python3'));
  }
  const check = resemble
    ? 'from importlib.util import find_spec; import sys; assert sys.version_info >= (3,9) and all(find_spec(p) for p in ("numpy","torch","torchaudio"))'
    : 'import numpy.lib.stride_tricks as s; assert hasattr(s,"sliding_window_view")';
  for (const python of candidates) {
    signal?.throwIfAborted();
    try {
      await probe(python, ['-B', '-c', check], {signal, timeout: 10000});
      return python;
    } catch {
      signal?.throwIfAborted();
    }
  }
  if (resemble) throw new Error('Resemble needs Python 3, PyTorch and torchaudio. Choose Basic to continue without them.');
  throw new Error('Enhance speech needs Python 3 with NumPy. Install NumPy with python3 -m pip install numpy and retry.');
}

async function enhanceSpeech({file, output, strength, ffmpeg, signal, progress, resemble = false}) {
  if (resemble && !fs.existsSync(model)) {
    throw new Error('Resemble model is missing. Install the stage-2 model or choose Basic.');
  }
  const python = await findPython(signal, resemble);
  signal?.throwIfAborted();
  await new Promise((resolve, reject) => {
    const proc = spawn(python, ['-B', script, file, '-o', output,
      '--strength', String(Math.round(strength)), '--ffmpeg', ffmpeg, '--progress', ...(resemble ? ['--resemble-model', model] : [])], {
      detached: process.platform!=='win32', windowsHide:true, stdio: ['ignore','pipe','pipe'],
      env: {...process.env, TMPDIR: path.dirname(output)}
    });
    // Terminate the helper and its active FFmpeg child together on macOS.
    const cancel = () => {
      if (!proc.pid || proc.exitCode !== null || proc.signalCode !== null) return;
      if(process.platform==='win32'){proc.kill();return;}
      try { process.kill(-proc.pid, 'SIGTERM'); } catch { proc.kill('SIGTERM'); }
    };
    signal?.addEventListener('abort', cancel, {once:true});
    if (signal?.aborted) cancel();
    let error = '';
    proc.stderr.on('data', chunk => { error = (error + chunk).slice(-1800); });
    createInterface({input:proc.stdout}).on('line', line => {
      const match = /^progress=(\d+)$/.exec(line);
      if (match) progress(Number(match[1]));
    });
    proc.on('error', e => { error = e.message; });
    proc.on('close', code => {
      signal?.removeEventListener('abort', cancel);
      if (signal?.aborted) reject(new Error('Vocal processing cancelled'));
      else if (code !== 0) reject(new Error(error.trim() || 'Speech enhancement failed.'));
      else resolve();
    });
  });
}

module.exports = {enhanceSpeech};
