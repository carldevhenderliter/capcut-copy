"""Inference adapter for Resemble AI's stage-2 checkpoint. No remote calls."""
import hashlib

SHA256 = 'f9d035f318de3e6d919bc70cf7ad7d32b4fe92ec5cbe0b30029a27f5db07d9d6'
SAMPLE_RATE = 44100


def verify(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(4*1024*1024), b''):
            digest.update(block)
    if digest.hexdigest() != SHA256:
        raise ValueError('Resemble Enhance model checksum mismatch. Restore the official stage-2 weights.')


def load(path, strength):
    verify(path)
    import numpy as np
    import torch
    from vendor.resemble_enhance.enhancer.enhancer import Enhancer, HParams
    from vendor.resemble_enhance.inference import inference_chunk, remove_weight_norm_recursively

    torch.set_num_threads(min(4, torch.get_num_threads()))
    torch.manual_seed(0)
    # Inference parameters differing from the source defaults in stage-2 hparams.yaml.
    hp = HParams(lcfm_training_mode='cfm', lcfm_z_scale=6)
    network = Enhancer(hp)
    state = torch.load(path, map_location='cpu', weights_only=True, mmap=True)
    network.load_state_dict(state['module'], strict=True)
    del state
    network.eval()
    remove_weight_norm_recursively(network)
    network.configurate_(nfe=16, solver='midpoint', lambd=strength, tau=0.5)

    device = 'mps' if torch.backends.mps.is_available() else 'cpu'
    if device == 'mps':
        network.to(device)

    def render(samples):
        nonlocal device
        if np.max(np.abs(samples)) < 1e-7:
            return np.zeros_like(samples)
        # Very short tails still need context for STFT padding and the U-Net.
        x = torch.tensor(samples, dtype=torch.float32)
        if x.numel() < SAMPLE_RATE:
            x = torch.nn.functional.pad(x, (0, SAMPLE_RATE - x.numel()))
        try:
            result = inference_chunk(network, x, SAMPLE_RATE, device)
        except (RuntimeError, NotImplementedError):
            if device != 'mps':
                raise
            # Some PyTorch builds lack a Metal operator. Keep the same model.
            device = 'cpu'
            network.to(device)
            torch.mps.empty_cache()
            result = inference_chunk(network, x, SAMPLE_RATE, device)
        audio = result[:len(samples)].numpy()
        if len(audio) != len(samples) or not np.isfinite(audio).all():
            raise ValueError('Resemble Enhance returned an invalid segment.')
        return audio

    return render
