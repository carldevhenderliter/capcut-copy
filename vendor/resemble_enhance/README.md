# Resemble Enhance inference code

This folder contains the model layers and inference functions from [Resemble AI's repository](https://github.com/resemble-ai/resemble-enhance/tree/8e978149bfe8abab3eb77d965d579a111afdb0ff). The upstream MIT license is in LICENSE. The alias-free filters reference Apache 2.0, included under incl_licenses.

The editor uses the stage-2 denoiser, latent conditional flow model, and UnivNet vocoder. The vendored files omit training, visualization, and most CLI code. Deferred annotations support Python 3.9. The stage-2 time mapping uses bisection for the same root as the upstream SciPy routine. The adapter in resemble_voice.py loads verified parameters and sets the inference configuration. The editor handles audio decoding, bounded chunks, fades, loudness, and output timing in enhance.py.

The [official checkpoint](https://huggingface.co/ResembleAI/resemble-enhance/tree/4e3510ce4a8391159f665903544c5150bee7b2cb/enhancer_stage2) is stored as models/resemble-stage2.pt in the project and in the packaged app. Use npm run model:resemble on a clean checkout. It requires 713 MB. Python needs a matching torch and torchaudio distribution plus NumPy. Inference runs locally.
