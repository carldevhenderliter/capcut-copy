Choose your installer under **Assets**.

- **Windows x64** — Run the setup EXE. Install FFmpeg with `winget install --id Gyan.FFmpeg -e` and restart the editor.
- **Linux x64** — Install the DEB with `sudo apt install ./CapCut-Copy-1.0.35-linux-amd64.deb` on Ubuntu or Debian. APT installs FFmpeg.
- **Apple silicon, macOS 14+** — Open the DMG and drag the app into Applications. Use `brew install ffmpeg whisper.cpp` for media and captions.

Each download has a matching SHA-256 file. The Windows build is unsigned. The Mac build is ad-hoc signed and has no Apple notarization. Automatic cutout and object tracking require Apple Vision on macOS.

See the [setup guide](https://github.com/carldevhenderliter/capcut-copy#choose-a-download) for details on caption and voice dependencies.
