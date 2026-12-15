# Local speech recognition

The editor uses the multilingual Whisper base model in GGML format.

- Source: https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin
- Official model list: https://github.com/ggml-org/whisper.cpp/blob/master/models/README.md
- Expected SHA-1: `465707469ff3a37a2b9b8d8f89f2f99de7299dac`
- Runtime: Homebrew `whisper.cpp`, providing `/opt/homebrew/bin/whisper-cli`.

The packaging script bundles the model. Transcription runs locally; media is never uploaded to the model host.
