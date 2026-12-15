#!/usr/bin/env python3
"""Offline speech cleanup tuned to a paired voice recording and its Adobe Podcast v2 export.

Run: python3 enhance.py recording.mp3
Requires Python 3, NumPy and FFmpeg. Processes one voice track as mono at 48 kHz.
The embedded spectral gain model is independently trained. No Adobe service is used.
"""
import argparse
import base64
import json
import shutil
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

try:
    import numpy as np
except ImportError:
    sys.exit("Install NumPy with python3 -m pip install numpy")

RATE, N, HOP = 48000, 1920, 480
WINDOW = np.hanning(N+1)[:-1].astype('f')
EDGES = np.array([0,75,125,175,250,325,425,550,700,900,1150,1450,1850,
                  2300,2900,3600,4400,5400,6600,7900]) // 25
BANDS = len(EDGES)-1


def smooth(x, radius):
    padded = np.pad(x, ((radius+1,radius),(0,0)), mode='edge')
    acc = padded.cumsum(axis=0,dtype='d')
    return ((acc[2*radius+1:] - acc[:-2*radius-1])/(2*radius+1)).astype('f')


def blocks(x):
    for start in range(0, len(x)-N+1, 512*HOP):
        audio = x[start:start+511*HOP+N]
        frames = np.lib.stride_tricks.sliding_window_view(audio,N)[::HOP]
        yield start//HOP, np.fft.rfft(frames*WINDOW)


def energies(x):
    powers = []
    for _, spectrum in blocks(x):
        power = np.abs(spectrum)**2 * (2/(N*WINDOW.dot(WINDOW)))
        powers.append(np.add.reduceat(power,EDGES,axis=1)[:,:-1])
    return np.vstack(powers).astype('f')


def db(power):
    return 10*np.log10(np.maximum(power,1e-12))


def features(power):
    level = db(power.sum(axis=1))
    nonzero = level[level > -85]
    reference = np.percentile(nonzero,95) if nonzero.size else -20
    bands = np.maximum(db(power) - reference, -62)
    local = smooth(bands, 2)
    wide = smooth(bands, 9)
    return np.column_stack([(bands+27)/16, (local+27)/16, (wide+27)/16,
                            (bands-wide)/12]).astype('f')


def forward(x, weights):
    w1,b1,w2,b2,w3,b3 = weights
    a = np.maximum(x@w1+b1,0)
    b = np.maximum(a@w2+b2,0)
    return a,b,b@w3+b3

def model():
    # Half-precision parameters of the 76 → 64 → 40 → 19 gain predictor.
    params = np.frombuffer(zlib.decompress(base64.b64decode(DATA)), '<f2').astype('f')
    return [w.reshape(shape) for w,shape in zip(np.split(params,[4864,4928,7488,7528,8288]),
            [(76,64),(64,),(64,40),(40,),(40,19),(19,)])]


def enhance(x, strength):
    # Center the analysis windows and remove all padding after overlap-add.
    padded = np.pad(x,N)
    power = energies(padded)
    gains = forward(features(power),model())[-1]*15
    gains = smooth(np.clip(gains,-34,6),1)
    # Reduce the risk of pumping or losing soft consonants on other microphones.
    gains = np.maximum(gains,smooth(gains,5)-8)
    gains = np.maximum(gains,gains.max(axis=1,keepdims=True)-18)
    gains = .72*gains + .28*smooth(gains,4)
    gains = np.clip(gains,-34,5)
    # The reference is band-limited. Keep high frequencies on wider-band inputs.
    centers = (EDGES[1:]+EDGES[:-1])/2
    bins = np.arange(N//2+1)
    idx = np.searchsorted(centers,bins).clip(1,BANDS-1)
    alpha = np.clip((bins-centers[idx-1])/(centers[idx]-centers[idx-1]),0,1).astype('f')
    presence = (2.4*np.exp(-.5*((bins*RATE/N-5200)/1850)**2)).astype('f')
    out = np.zeros_like(padded)
    for i,spectrum in blocks(padded):
        g = gains[i:i+len(spectrum)]
        mask = g[:,idx-1]*(1-alpha) + g[:,idx]*alpha
        mask[:,EDGES[-1]:] = np.clip(g.max(axis=1,keepdims=True)+1,-25,1)
        # Preserve a little extra consonant detail on band-limited speech.
        frames = np.fft.irfft(spectrum * 10**((mask+presence)*strength/20))
        frames *= WINDOW/1.5
        for k in range(4):
            segment = frames[k::4].reshape(-1)
            start = (i+k)*HOP
            out[start:start+len(segment)] += segment
    return out[N:-N]


def process(source, output, strength, ffmpeg='ffmpeg', progress=lambda percent: None, resemble_model=None):
    if resemble_model:
        from resemble_voice import load, SAMPLE_RATE
        rate = SAMPLE_RATE
        progress(2)
        render = load(resemble_model, strength)
        # Align every chunk and its context to the 420-sample model hop.
        step, margin = 6*rate, 21*420
    else:
        rate = RATE
        render = lambda x: enhance(x, strength)
        step, margin = 120*RATE, RATE
    with tempfile.TemporaryDirectory(prefix='speech-') as folder:
        raw = Path(folder)/'input.f32'
        clean = Path(folder)/'clean.f32'
        ff = [ffmpeg,'-hide_banner','-nostdin','-n']
        subprocess.run(ff + ['-v','error','-i',str(source),'-map','0:a:0','-ac','1',
                       '-ar',str(rate),'-af','anull' if resemble_model else 'highpass=f=65:p=2',
                       '-f','f32le',str(raw)],check=True)
        if not raw.stat().st_size:
            raise ValueError('No audio samples found')
        audio = np.memmap(raw,dtype='<f4',mode='r')
        progress(8)
        # Process in bounded chunks with context and short crossfades at joins.
        with clean.open('wb') as dest:
            carry = None
            for start in range(0,len(audio),step):
                end = min(len(audio),start+step)
                left = max(0,start-margin)
                right = min(len(audio),end+2*margin)
                block = render(audio[left:right])[start-left:]
                if carry is not None:
                    n = len(carry)
                    block[:n] += (carry-block[:n])*np.linspace(1,0,n,dtype='f')
                carry = block[end-start:end-start+margin].copy()
                block[:end-start].astype('<f4',copy=False).tofile(dest)
                progress(8 + int(78 * end / len(audio)))
        del audio
        pcm = ['-f','f32le','-ar',str(rate),'-ac','1','-i',str(clean)]
        # Measure once and use constant gain to avoid boosting the room in pauses.
        measurement = subprocess.run(ff+pcm+['-af','loudnorm=print_format=json',
                                     '-f','null','-'],stderr=subprocess.PIPE,text=True,check=True).stderr
        info = json.loads(measurement[measurement.rindex('{'):measurement.rindex('}')+1])
        progress(88)
        loudness = float(info['input_i'])
        gain = np.clip(-17-loudness,-24,22) if np.isfinite(loudness) else 0
        samples = round((clean.stat().st_size//4)*RATE/rate)
        chain = (f'volume={gain:.3f}dB,aresample=96000,'
                 'alimiter=limit=0.84:attack=5:release=90:level=0:latency=1,'
                 f'aresample={RATE},apad=whole_len={samples},atrim=end_sample={samples}')
        subprocess.run(ff+['-v','error']+pcm+['-af',chain,'-c:a','pcm_s24le','-rf64','auto',str(output)],check=True)


def main():
    parser = argparse.ArgumentParser(description='Clean spoken audio locally and save a new 24-bit WAV.')
    parser.add_argument('input',type=Path,help='Audio or video file')
    parser.add_argument('-o','--output',type=Path,help='Destination WAV (default: INPUT-studio.wav)')
    parser.add_argument('--strength',type=int,default=90,help='Cleanup amount from 0 to 100 (default: 90)')
    parser.add_argument('--ffmpeg', default='ffmpeg', help=argparse.SUPPRESS)
    parser.add_argument('--progress', action='store_true', help=argparse.SUPPRESS)
    parser.add_argument('--resemble-model', type=Path, help=argparse.SUPPRESS)
    args = parser.parse_args()
    source = args.input.expanduser().resolve()
    output = (args.output.expanduser().absolute() if args.output else source.with_name(source.stem+'-studio.wav'))
    if not source.is_file():
        parser.error(f'Cannot find {source}')
    if output.suffix.lower() != '.wav' or not output.parent.is_dir():
        parser.error('Choose a WAV file in an existing directory.')
    if output.exists() or output.is_symlink():
        parser.error(f'File already exists. Choose another output with -o. {output}')
    if not 0 <= args.strength <= 100:
        parser.error('Strength must be between 0 and 100.')
    if not shutil.which(args.ffmpeg):
        parser.error('FFmpeg is required. On Mac, install it with brew install ffmpeg.')
    try:
        def progress(percent):
            if args.progress:
                print(f'progress={percent}', flush=True)
        process(source,output,args.strength/100,args.ffmpeg,progress,args.resemble_model)
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.stderr or 'FFmpeg could not process this file.')
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
    print(output)



# Compressed model parameters, no source audio.
DATA = b"""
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
"""

if __name__ == '__main__':
    main()
