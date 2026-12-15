# CapCut Copy

An independent Electron video editor for Windows, Linux and macOS. Open directly into a multi-track workspace, record a screen or voice-over, edit alternate timelines, and export video or audio. Media processing stays on your computer.

**[Download the latest release](https://github.com/carldevhenderliter/capcut-copy/releases/latest)** · [Development log](DEVLOG.md) · [Build from source](#development-and-validation)

## Choose a download

Open **Assets** in the [latest release](https://github.com/carldevhenderliter/capcut-copy/releases/latest). The three builds include Electron and local speech model weights. Each installer has a matching SHA-256 checksum file. Automatic foreground cutout and object tracking use Apple Vision and require macOS. Chroma key, stabilization, timeline editing and audio tools are available on all three platforms.

### Windows x64

Download the **windows-x64-setup.exe** file and run it to install CapCut Copy for your account. The installer creates a Start menu shortcut. It is unsigned, so Windows may display a warning. Verify the installer against its checksum using `Get-FileHash` in PowerShell.

For media import and export, install FFmpeg in PowerShell and reopen the app.

```powershell
winget install --id Gyan.FFmpeg -e
```

### Linux x64

Download the **linux-amd64.deb** file on Ubuntu or Debian. In its download folder run the following command, using the version you downloaded. APT installs FFmpeg and the required system libraries.

```sh
sudo apt install ./CapCut-Copy-1.0.35-linux-amd64.deb
```

Launch **CapCut Copy** from your desktop menu or run `/opt/capcut-copy/capcut-copy`. Screen capture and system sound depend on the desktop session and its capture permissions.

For automatic captions on Windows or Linux, place the [whisper.cpp](https://github.com/ggml-org/whisper.cpp) command-line program (`whisper-cli` or `whisper-cli.exe`) on PATH. Restart the editor after installing it.

### macOS

Requires macOS 14 or later and an Apple silicon chip. Download the `.dmg` under **Assets**, open it, and drag **CapCut Copy** to **Applications**. The disk image includes the Electron runtime, native helpers, and both speech models.

Install [Homebrew](https://brew.sh/) if needed. Run the following in Terminal for media import, export and automatic captions, then open the app.

```sh
brew install ffmpeg whisper.cpp
```

FFmpeg provides both `ffmpeg` and `ffprobe`. The optional caption tool uses `whisper-cli`. Screen recording and microphone access require macOS permissions when you choose those features. Optional speech restoration uses [Python packages](#voice-enhancement-dependencies).

The app is ad-hoc signed and has no Apple notarization. macOS may block the first launch. Check that you trust the source and verify the download against the matching `.sha256` file in the release. In the folder containing both files, run `shasum -a 256 -c CapCut-Copy-1.0.35-mac-arm64.dmg.sha256`.

## Editing

- Import local video, images, and audio through the Import button, ⌘I, or file drag and drop.
- Click a media card's **+**, double-click it, or drag it onto the timeline.
- Drag clips to reposition them or move them between tracks. Use the + / audio buttons beside the ruler to add tracks. Upper tracks composite over lower tracks. Drag clip edges to trim; use Snapping (N) for alignment or Main track magnet (P) for gap closing and insertion.
- Shift-click clips to select several, or use ⌘A. Move, split, trim, duplicate, cut/copy/paste, or delete the selection together. Right-click a clip for the editing menu.
- Click the ruler to seek. Space plays/pauses, arrows advance one frame, ⌘B splits the selected clip, ⌘D duplicates it, and Backspace deletes it.
- The inspector controls position, scale, rotation, opacity, audio level, playback speed, fade timing, brightness, contrast, and saturation.
- Add styled text, imported or automatically generated captions, and transparent graphic stickers. Drag a selected visual clip in the preview to move it.
- ⌘Z / ⇧⌘Z undo and redo. ⌘S saves an editable `.ccopy` project, and ⌘O reopens it. Autosave restores the latest workspace on launch.
- Export to H.264 or HEVC MP4 with AAC audio at 720p, 1080p, or 4K, with 24/25/30/60 fps options, custom bitrate, and timeline ranges. Source media remains unchanged.

Keep source files in their original locations; projects reference them rather than copying them.

## Scope

This is an independently implemented editor recreation, not the original CapCut engine or a complete feature-for-feature clone. All 32 items in the editor checklist are implemented, including masks, motion tracking, editable compound clips, local automatic captions and cutout, and original graphic libraries. CapCut account/cloud services, AI media generation, and its proprietary effect/template catalog are outside this release. Browser preview alone cannot import/export files; use the Electron app.

## REA provenance

The [morluto/rea repository](https://github.com/morluto/rea) informed the project. Its reverse-engineering workflow guided artifact identification and evidence recording. Its unmodified MIT-licensed Mach-O UUID reconciliation module is retained in `vendor/rea`, pinned to commit `bec6e80d33e68979715c6fe21de79b0a5c550da0`.

`npm run inspect` executes that REA source module against CapCut's native binary identity, alongside macOS `otool`/`dwarfdump` observations. The result is in `evidence/capcut-inspection.json`. The binary links Qt 6.2.2; its UI was observed directly with desktop screenshots. No decompilation or full REA MCP/CLI session was performed, and no original CapCut binaries or assets are included in this app.

## Development and validation

Use Node.js 24, npm, Python 3, curl and FFmpeg. Build on the target operating system. For Windows use Inno Setup 6, with ISCC.exe in its standard install directory or on PATH. For Linux use dpkg-deb on x64 Debian or Ubuntu. Mac builds require Xcode Command Line Tools and the Homebrew tools above. The source checkout excludes model weights, private editing projects, recordings, build output and local verification files.

```sh
npm ci
npm run models       # download and verify Whisper and Resemble weights
npm run build:native # macOS only, compile Vision helpers
npm start            # build and run the desktop editor
node --test tests/platform.test.mjs tests/editing.test.mjs tests/timelines.test.mjs
npm test             # full integration suite on Apple silicon
npm run dist:desktop # Windows installer or Linux .deb on the target OS
npm run dist:mac     # build a DMG and SHA-256 checksum in release/
```

Run `npm run package` for just the application bundle in `/private/tmp/capcut-copy-build/CapCut Copy.app`. Use `CAPCUT_PACKAGE_PATH` to choose a separate build destination ending in `CapCut Copy.app`. The disk image builder stages on the Mac filesystem to preserve framework symlinks. `npm run dev` is a browser layout preview.

### Publishing a release

Use **Actions → Desktop release → Run workflow** to test the installers. A version tag matching `package.json` publishes all three installers and their checksums after the build jobs pass.

### Voice enhancement dependencies

Basic speech cleanup requires Python 3 and NumPy. Resemble additionally requires matching PyTorch and torchaudio packages. On Linux or Windows you can install these packages in a Python environment on PATH, or in `~/.capcut-copy/voice-env`. On macOS use a Python installation available to Finder, such as Homebrew Python. For a dedicated environment, run these commands from Terminal.

```sh
python3 -m venv "$HOME/Library/Application Support/CapCut Copy/voice-env"
"$HOME/Library/Application Support/CapCut Copy/voice-env/bin/python3" -m pip install numpy torch torchaudio
```

Automated tests cover source continuity on split, trim boundaries, malformed projects, and actual FFmpeg composition with audio, gaps, speed changes, and image overlays. Native UI verification covered import, video playback, editing clip duration, text overlays, MP4 export, and project save/reopen. The local 3-second verification export is `evidence/Editor verification.mp4` (1920×1080, 30fps, H.264/AAC).

## Playback fix (1.0.1)

Local media now serves byte-range requests with `206`, `Content-Range`, and `Content-Length`, allowing accurate seeking in multi-gigabyte files. The preview follows the media decoder clock, waits for pending seeks, retains the previous frame while buffering, and reports playback failures.

Seven automated tests pass. The native production-preview regression also passed on the reported 3.5 GB H.264/AAC recording: 75 initial decoded frames, audible output, continued audio/video after a seek to 1185 seconds, and rapid scrubbing to 1481.68 seconds. Run it with:

```sh
npm run test:playback -- /absolute/path/to/video.mp4
```

The test uses an isolated Electron profile and does not change the editing project or source footage. Results are recorded in `evidence/playback-result.json`.

For a narrated project with at least three shots in the opening seven seconds, run `npm run test:playback -- "/path/to/project.ccopy"`. This muted test checks the first 12 seconds and a replay from the start. It records decoded video frames, peak audio, open video sources and time spent buffering in `evidence/project-playback-result.json`.

## Timeline tools and shortcuts (1.0.2)

The native menus, keyboard help, and timeline commands now share one command registry. Editing shortcuts apply to clips when the timeline is active and to text while typing. Range sliders no longer swallow playback shortcuts.

| Tool | Shortcut on Mac |
| --- | --- |
| Select / blade tool | A / B |
| Split at playhead / split all tracks | ⌘B / ⇧⌘B |
| Enable / disable selected clips | V |
| Cut / copy / paste at playhead | ⌘X / ⌘C / ⌘V |
| Select all / duplicate | ⌘A / ⌘D |
| Delete / ripple delete | Backspace / ⇧Backspace |
| Trim start / end to playhead | Q / W |
| Undo / redo | ⌘Z / ⇧⌘Z |
| Previous / next frame | ← / → |
| Back / forward one second | ⇧← / ⇧→ |
| Previous / next edit | ↑ / ↓ |
| Start / end | Home / End |
| Toggle snapping | N |
| Add / delete marker at playhead | M / ⌥M |
| Mute selected clips | ⇧M |
| Fit timeline / zoom | ⇧Z / ⌘− / ⌘+ |

Use Ctrl in place of ⌘ on Windows/Linux. The keyboard button in the title bar shows all shortcuts.

- **Separate audio** creates an independently editable audio clip with matching source trim, speed, and fades, and mutes the original video. Available in the toolbar and right-click menu.
- **Ripple delete** closes deleted time on the affected tracks, preserving overlapping material and the timing of other tracks.
- **Close gaps** packs the tracks containing the selected clips while preserving overlaps.
- Track headers provide **lock**, **mute**, and (for video tracks) **visibility** controls. Muting and visibility apply to both preview and export; locking prevents edits.
- **Markers** are saved with the project. Click a marker to seek, or right-click it to delete.
- Fit now supports long recordings; ruler spacing adapts to zoom and playback follows the playhead horizontally.

Validation: 15 automated tests plus 10 native Electron integration scenarios exercise real keyboard input, native menus, text focus, multi-selection/dragging, clipboard, blade cuts, trims, ripple deletion, undo/redo, markers, and track controls. The playback regression also runs against the reported recording. Native tests use isolated data and do not modify the editing project.

```sh
npm run test:editor
npm run test:playback -- /absolute/path/to/video.mp4
```

## Editor checklist progress (1.0.8)

The ordered implementation and review record is `planning/editor-checklist.json`. All 32 items have been implemented and individually reviewed. Final verification and installation are recorded in `evidence/checkpoint-1.0.8.json`.

- Visible timeline thumbnails sample real source frames and follow trim, speed, scrolling and zoom. Decoding is cached and bounded.
- Real stereo-aware waveform peaks appear on video and audio clips. The first analysis runs in the background; subsequent opens use a disk cache.
- **Main track magnet** (P) closes gaps and inserts adjacent clips independently of **Snapping** (N).
- **Insert / Overwrite** controls placement into occupied time. Insert preserves material; overwrite retains uncovered tails. The magnetic main track always inserts.
- **Link / Unlink** (⌘L / ⇧⌘L), **Group / Ungroup** (⌘G / ⇧⌘G), and **Linked selection** (~) control related clips. Separated audio is linked automatically. Cuts, trims, moves and timing edits preserve audio/video synchronization; locks block incompatible edits.
- Drag empty timeline space to box-select; hold Shift to add. Escape cancels a selection gesture.
- Track header menus rename, reorder or delete tracks. Drag a track's bottom edge to change height. Occupied-track deletion asks for confirmation and remains undoable; media files stay in the library.

Validation at this checkpoint: 34 automated tests, 15 native editor scenarios, and native thumbnail/waveform/linked-media checks. The long recording produced 474,132 waveform peaks in 88 seconds on first analysis and loaded the cached peaks in 7 ms.

```sh
npm run test:timeline-media
```

The next reviewed checkpoint adds anchored timeline zoom (playhead for buttons/keys, mouse for modifier-wheel), continuous edge scrolling during drags, editable HH:MM:SS:FF navigation, compact controls, persistent panel dividers, searchable/customizable shortcuts with conflict detection, a mixed-value multiple-clip inspector, direct layer selection with resize/rotation handles and alignment guides, and freeform/preset crops with horizontal/vertical flips. Cropping and flipping are checked in both preview and real exports.

Double-click a panel divider or choose View → Reset workspace layout to reset panel sizes. In the preview, hold Alt to disable alignment snapping, Shift to constrain movement or snap rotation to 15 degrees, and Escape to cancel the active gesture.

## Keyframes, transitions, speed and audio (1.0.5)

- The Animation inspector edits position, scale, rotation, opacity and volume keyframes, including timing and easing. Preview and FFmpeg export use the same interpolation.
- Select adjacent visual clips and open Transitions to apply a dissolve or fade through black. Edit duration numerically or drag either transition edge in the timeline. Source edges hold the nearest video frame and use silence where audio has no source handle.
- The Speed inspector provides editable speed curves, presets, reverse video/audio, and freeze-frame insertion. Applying a curve renders reusable local media; reset retains access to the source. Linked audio/video stays synchronized. Reverse uses bounded chunks.
- Audio controls provide decibel gain, independent audio fades, measured peak normalization to −1 dB, and live stereo output meters. Visual fades and audio fades can be edited separately.

Checkpoint validation: 60 automated tests, native editor interaction checks, actual exported frame/audio comparisons, and playback on the original 3.5 GB recording with audible output and successful repeated seeks. Per-item evidence is listed in the checklist.

## Text and captions (1.0.6)

Text styling supports outline, background, alignment, letter/line spacing, font choice, italic/underline, and editable animation presets. Caption tools import and export SRT/VTT, edit cue text and timing, and create caption tracks without moving footage.

Automatic captions use the local Whisper base model and `whisper-cli` from Homebrew `whisper.cpp`. The official model and its MIT license are bundled during packaging; generated audio and transcripts stay in the app data directory. Source clips can be selected and language detected or specified. Transcription can be cancelled.

Validation for 1.0.6: 66 automated tests, 28 native interaction scenarios across the main review and speech test, real text-style MP4 export, and local speech recognition with timing, cache and cancellation checks.

## Effects, color, blend and masks (1.0.7)

Five timed, parameterized effects support ordering, bypass and undo. Shared color transforms cover exposure, white balance, tonal controls, HSL, editable RGB/master curves and embedded .cube LUTs. Seven additional layer blend modes preserve opacity. Four mask shapes support rotation, feathering, inversion and animated position/size/rotation/feather. GPU preview and real FFmpeg exports are checked against the same pixel math.

Validation: 73 automated tests plus individual native reviews for all four checklist items.

## Local media tools (1.0.8)

Chroma key and local Apple Vision foreground cutout support transparent video with audio and source restoration. Stabilization produces reversible processed footage; native object tracking attaches another layer through editable position keyframes. The media browser provides source playback/scrubbing, in/out insertion, folders, sorting, grid/list and validated relinking. Editing proxies retain original source paths for export. Native helpers build with `npm run build:native`.


## Recovery, export, compounds and libraries (1.0.8)

- Menu → Recovery snapshots restores verified local snapshots. Atomic autosaves retain twelve distinct versions per project, recover around corrupt snapshots, remember the saved project path, and flush the latest draft on normal quit. Selection, playhead, zoom, snapping and workspace tabs return when reopening a project; playback resumes paused.
- Export supports H.264 or HEVC in MP4, quality or custom bitrate, and exact in/out ranges. Exports always read original media. Layered color/effects/masks/blending are sampled against the native preview, alongside the per-feature export tests.
- Timeline → Create compound clip combines a selection into a transparent sequence with audio. Edit compound contents in the inspector to move, trim, split, duplicate or delete inner clips, adjust properties, color, masks and keyframes, or edit a nested compound. Apply updates the parent; cancel discards the working edit. Parent undo restores the previous sequence. Source clips stay embedded and editable; rendering is local.
- Stickers contains 24 original transparent graphics in five categories with selectable colors, search and favorites. Filters contains 16 color looks with adjustable strength and editable color parameters. Effects contains 11 timed effects, including duotone, solarize, threshold, grain, scanlines and pixelation.
- Cmd+Shift+B splits all unlocked tracks at the playhead. V enables/disables selected clips in both preview and export. Space controls the source preview when its controls have focus. Separated audio can be recreated after its companion is removed.

Final automated validation: 93 tests passed, including actual media generation, export frames/audio, recovery corruption, native Vision cutout/tracking and all effect types. The native editor and original-recording playback results are retained in `evidence/`.

### Voice-over recording

Click the microphone button above the timeline, choose **Audio → Record voice-over**, or press **Cmd/Ctrl+Shift+R**. Allow microphone access, select your input, and press Record. Stop to listen back, then choose **Add to timeline** to place the take at the original playhead. Takes are stored locally as WAV files. Use headphones when recording with timeline sound enabled.

### EQ and vocal filters

Select a voice clip and open **Audio → Voice effects & EQ → Enhance speech**. Click **Basic** for quick cleanup or **Resemble** for speech restoration with [Resemble Enhance](https://github.com/resemble-ai/resemble-enhance). Both run locally, center speech in both channels, and leave the source untouched. With Resemble, the slider controls how much noise reduction happens before vocal restoration. Lower it if consonants sound too soft. The first pass processes the whole source and can take several minutes. Each engine caches its own result, so you can switch back to compare. Turn off Enhance speech to keep your other vocal filters active.

For development builds, run `npm run model:resemble` before packaging. The script verifies the official model checksum. Resemble requires Python with matching torch and torchaudio packages plus NumPy. Basic only needs NumPy. Both use FFmpeg.

Select a timeline clip, open its **Audio** inspector, and scroll to **Voice effects & EQ**. Choose a voice preset or enable individual EQ, denoise, rumble/high-cut, de-esser, compressor, and gate controls. Changes apply automatically after a short pause. Turn off **Automatically apply changes** to use the Apply button manually. **Bypass** lets you compare the original; **Reset filters** removes processing. Processing is local, cancellable, and non-destructive. Applied audio is shared by preview and export. Reapply after replacing or processing the source media.

### Deeper and studio-style voices

Select your voice clip and open **Audio → Voice effects & EQ**. Choose **Deep studio** for a lower voice with cleanup and compression, **Deep voice** for pitch and tone, or **Studio voice** to keep your original pitch. The effect applies automatically; play the timeline to hear it. Fine-tune **Pitch shift** under Voice pitch; use Bypass to compare your original.

### Audio-only export

Click **Export**, set **Export type → Audio only**, and choose **WAV**, **MP3**, or **M4A**. WAV saves uncompressed 24-bit audio; MP3 and M4A offer selectable bitrates. All formats use 48 kHz stereo and include applied voice effects, volume, fades, and unmuted timeline sound. For just one voice track, mute other tracks first. Enable **Export a timeline range** to save only part of the edit. Audio-only timelines default to this mode.

### Split shortcut and waveform height

Open **Keyboard shortcuts**, search for **Split**, click **Use S** beside **Split at playhead**, and choose **Save shortcuts**. You can also click the current binding and press a different key. Cmd/Ctrl+S saves the project.

Use the waveform menu next to the timeline microphone to switch between **Normal**, **50%**, and **100%**. The percentages are relative to the clip height, so dragging the bottom edge of a track also resizes the waveform. The setting is saved locally and has no effect on playback or export.
