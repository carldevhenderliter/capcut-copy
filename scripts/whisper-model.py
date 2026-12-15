"""Download and check the local speech recognition model during a build."""
from hashlib import sha256
from pathlib import Path
from subprocess import run

target = Path(__file__).resolve().parents[1] / 'models/ggml-base.bin'
expected = '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe'
url = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin'

def verify(file):
    digest = sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError(f'Whisper model checksum mismatch in {file}')

if target.exists():
    verify(target)
else:
    target.parent.mkdir(exist_ok=True, parents=True)
    part = target.with_suffix('.partial')
    run(['curl', '--fail', '--location', '--retry', '3', '-o', str(part), url], check=True)
    verify(part)
    part.replace(target)
print('Verified Whisper base')
