"""Fetch pinned weights for local builds. The installed editor never downloads a model."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'models/resemble-stage2.pt'
REVISION = '4e3510ce4a8391159f665903544c5150bee7b2cb'
URL = (f'https://huggingface.co/ResembleAI/resemble-enhance/resolve/{REVISION}/'
       'enhancer_stage2/ds/G/default/mp_rank_00_model_states.pt?download=true')


def main():
    import sys
    sys.path.insert(0, str(ROOT))
    from resemble_voice import verify
    if TARGET.exists():
        verify(TARGET)
    else:
        TARGET.parent.mkdir(exist_ok=True)
        part = TARGET.with_suffix('.partial')
        subprocess.run(['curl', '--fail', '--location', '--retry', '3', '--continue-at', '-',
                        '--output', str(part), URL], check=True)
        try:
            verify(part)
        except ValueError:
            part.unlink()
            raise
        part.rename(TARGET)
    print(f'Verified {TARGET}')


if __name__ == '__main__':
    main()
