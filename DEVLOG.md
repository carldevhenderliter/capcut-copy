# CapCut Copy development log

## Version 1.0.35 · December 14, 2026

**Windows and Linux installers** bring the editor to x64 PCs. The desktop builds use native window controls, Ctrl shortcuts and platform-specific media tool setup. Automatic cutout and object tracking require Apple Vision on macOS. Chroma key and stabilization work across platforms.

## Version 1.0.34 · December 14, 2026

**Mac distribution** packages the editor as a drag-and-drop disk image for Apple silicon. The build checks both speech models and verifies the app signature before creating the download.

## Version 1.0.33 · December 13, 2026

**Choose and preview your mic** in **Record screen**. Turn on Microphone, pick an input and check the level. Use **Listen live** with headphones or record a five-second sample with **Test mic** and click **Play test**. The sample stays in memory and clears when you switch inputs, turn off the mic, close setup or choose a screen.

The app remembers your input choice and starts each session with the microphone off. The recording uses the mic you tested. Click the sliders on the floating bar to check its name or mute it.

## Version 1.0.32 · December 13, 2026

**Record while editing** keeps the editor visible. Use Space, scrub the timeline, or switch to theater mode during a take. Turn on **Play edit when recording starts** to start playback automatically.

**Floating recording controls** let you pause and resume the same take, stop and review it, or play and pause the edit independently. The timer skips pauses. Drag the grip to move the bar between displays. Click the sliders to toggle preview sound, captions, theater mode, and any audio sources you enabled in setup. Hide the bar and click **Controls** in the editor to bring it back.

## Version 1.0.31 · December 13, 2026

**Smoother preview playback** keeps the current layers open and prepares up to two upcoming videos and two images within the next four seconds. Trimmed clips cue at their in points before the cut. Replaying the intro releases the decoders from later in the timeline. Your media and exports are unchanged.

## Version 1.0.30 · December 13, 2026

**Highlight spoken word** follows the voice as each caption plays. Change the highlight color or turn it off in **Captions**. New auto captions use local speech timings. For existing captions, choose the voice track and click **Sync words to audio** to keep your text and timing while matching words to speech. The player estimates timing until you sync. Highlighting appears in a video only when **Include in video export** is on.

## Version 1.0.29 · December 13, 2026

**Preview-only captions** stay off the timeline and out of video exports. Press **C** to show or hide them in the player. Edit words and timing in **Captions**. Turn on **Include in video export** to bring the caption track back. Preview-only cues no longer count as timeline clips or get in the way of snapping, jumping between cuts, Select All or Split All.

## Version 1.0.28 · December 13, 2026

**Auto captions** — Fixed a case where generation reached 100% and the caption count stayed at zero. When speech recognition gives a word less than one frame, the editor keeps it with a neighboring caption. Generation errors now stay visible in the Captions panel.

## Version 1.0.27 · December 13, 2026

**Show or hide captions** — Click **CC** under the preview or press **C** during playback. **Hide captions** and **Show captions** change only the player, including theater and fullscreen. If this timeline has no captions, **CC Add captions** opens the Captions panel for generation or import. Existing custom assignments to C stay in place.

## Version 1.0.26 · December 13, 2026

**Preview captions** — In **Captions**, use **Show in preview** or click **CC** in the player. The first captions you add to a timeline appear in the preview by default. To burn them into the MP4, check **Include in video export** in Captions or **Include captions in video** in Export. Each timeline remembers its export choice. Projects with existing captions keep their previous export behavior.

**Whole-track captions** — In **Auto captions**, choose a whole track to transcribe its edited audio in one pass, including cuts and gaps. You can still choose one clip, import SRT or VTT, and save a separate subtitle file with **Export captions**.

## Version 1.0.25 · December 13, 2026

**Framing guide** — Select a video or image, click **Draw guide** in the player and drag a rectangle over the area you want to center. The rectangle stays attached to that part of the footage. Drag the picture to snap the marked area to either centerline, or click the **crosshair** to center both axes at once. Hold **Option** to bypass snapping.

The **eye** hides or shows the guide and its snapping. **Redraw** replaces the rectangle and the trash button removes it. Each clip can save one guide. Guides work in normal and theater mode and stay out of fullscreen playback and exports.

## Version 1.0.24 · December 13, 2026

**Slip slider** — Select a video or audio clip to see **Slip** under the preview in normal or theater mode. Drag left to show later footage or right to show earlier footage. The source In and Out times update as you drag. The buttons at either end move the contents by one frame. Press **Esc** during a drag to cancel. Releasing the slider creates one undoable edit and keeps both timeline cuts fixed.

## Version 1.0.23 · December 13, 2026

**Slip edits** — With the selection tool active, **Shift-drag** a video or audio clip to slide the contents inside its existing cuts. Drag right to show earlier footage or left to show later footage. The player previews the frame at the playhead, or the frame you grabbed if the playhead is outside the clip. Release to apply, or press **Esc** to cancel. **Shift-click** still changes the selection.

**Frame adjustments** — Select a clip and press **Option + ←** or **Option + →** to slide its contents by one timeline frame. You can also use the two Slip commands in the right-click menu. Linked audio follows when linked selection is on. If a clip uses its entire source, trim it first to leave footage available.

## Version 1.0.22 · December 13, 2026

**Snap to cuts** — Press **N** to toggle snapping. Move a clip or selection by either edge, or drag a trim handle near the start or end of a clip on any track. A cyan guide shows the cut’s timecode. Hold **Option** to move freely. The playhead, blade and clips dragged from Media also snap to cuts.

## Version 1.0.21 · December 13, 2026

Added **Basic** and **Resemble** under **Audio → Voice effects & EQ → Enhance speech**. Existing enhanced clips keep Basic. Resemble uses the official stage-2 checkpoint locally, with a denoise slider and separate processed audio for preview and export. Switching engines preserves other voice settings.

## Version 1.0.20 · December 13, 2026

Added **Enhance speech** under **Audio → Voice effects & EQ** for local voice cleanup. The strength slider defaults to 90%. The editor runs the bundled model before any selected EQ, pitch or dynamics effects. Preview and export share the same centered voice track. Bypass restores the original stereo sound.

## Version 1.0.19 · December 12, 2026

**Screen recording** — Click **Record screen** above the player or press **⌘⇧2**. Select a screen or window in the picker. Microphone and system sound are optional and start off. Choose 30 or 60 fps, a three-second countdown, and whether to minimize the editor.

**Stop and review** — Click **Stop** in the Mac menu bar, use **⌘⇧2** while recording, or return to the app and click **Stop recording**. If the global shortcut is unavailable, the editor stays visible. Preview and scrub the saved WebM, then choose **Add to timeline** to place the recording above existing video at the original playhead, or **Keep in Media** for later. Each file stays in **Movies → CapCut Copy**.

## Version 1.0.18 · December 12, 2026

**Theater mode** — Press **T** or click the wide rectangle beside fullscreen. Both side panels hide, leaving a larger player above compact timeline tracks. Drag the divider to resize the view. Press **T** or **Esc** to return to your normal panel and track sizes. **F** still opens fullscreen. If you previously assigned T, your shortcut stays in place.

**Timeline variations** — Use **+** above the timeline to start an empty cut, or **Duplicate timeline** to try a variation at the current playhead. Double-click the active tab to rename it. Click a tab to switch cuts. Each remembers its playhead, zoom, and selection on this Mac. The tabs share source media and project settings. Undo and redo follow project edits across tabs.

**Reuse clips** — Select clips and choose **Append to…** to copy them to the end of another timeline or start a new one from the selection. To choose a precise position, copy with **⌘C**, switch tabs, move the playhead, and press **⌘V**. Saving includes every timeline. Video and audio export use the active tab.

## Version 1.0.17 · December 12, 2026

Fixed fullscreen preview. Click the expand button under the player, double-click the picture, or press **F**. Use **Esc**, double-click again, or click the exit button to return to the timeline. The player keeps the video’s aspect ratio, hides editing handles and shows playback controls when you move the pointer. Space toggles playback and the slider lets you seek.

The preview shortcut can be changed in Keyboard shortcuts. Existing assignments to F are preserved. The View menu also keeps its separate command for taking the entire editor fullscreen.

## Version 1.0.16 · December 11, 2026

Reduced buffering when editing voice-overs with many cuts. The player reuses audio decoders and prepares up to two upcoming cuts while the current clip plays. A test with 20 clips from a seven-minute MP3 used three decoders, down from 20.

If playback stalls for 2.5 seconds, the editor reloads the source once at the same position. If it still cannot play, it shows an error and lets you retry with Play. This change affects preview playback only.

## Version 1.0.15 · December 11, 2026

Added **Use S** beside **Split at playhead** in Keyboard shortcuts. Save the shortcut to cut at the playhead with S. The shortcut recorder now captures keys even when focus was in the search box. Clicking the timeline ruler or changing waveform height returns focus to the timeline. Cmd+S still saves projects.

Added **Waveform height** beside the timeline microphone. Normal keeps the original waveform sizes. Choose 50% or 100% to fill half or all of each clip, including video clips with sound. These sizes follow track resizing. The editor remembers the choice locally across projects. Waveform height affects only the display and leaves audio levels and exports unchanged.

## Version 1.0.14 · December 11, 2026

Added **Audio only** to the Export dialog. Save WAV (uncompressed 24-bit), MP3, or M4A/AAC at 48 kHz stereo; compressed formats offer 128–320 kbps. Audio-only timelines default to audio export. The export mixes unmuted timeline clips, including video sound and recorded voice-over, with applied voice effects, EQ, pitch, volume, keyframes, fades, speed, and audio transitions. Visual layers are skipped.

Export the whole timeline or a selected time range. Progress, cancellation, success, and Show in Finder work for audio files. The app checks for audible clips and prevents replacing source media. Audio-only output shares the video export audio mix so the two remain consistent.

## Version 1.0.13 · December 11, 2026

Fixed voice controls appearing to do nothing: presets, pitch, EQ, denoise, and dynamics now apply automatically after a short pause in adjustment. Playback continues while audio processes locally, then switches to the updated result. A visible status above the presets shows pending, processing, active, bypassed, or failed settings. Automatic application can be turned off for manual processing; Apply remains available for immediate application and retry.

Turning off the final effect now restores original audio instead of leaving the previous effect active. Neutral settings remain editable, and undo, bypass, reset, and export continue to use the committed settings. Failed or cancelled processing does not retry in a loop.

## Version 1.0.12 · December 11, 2026

Added **Deep voice**, **Studio voice**, **Deep studio**, and **Radio presenter** effects. Quick preset cards appear at the top of Voice effects & EQ. Deep studio combines a 2.5-semitone pitch drop with gentle denoise, low-rumble removal, EQ, de-essing, compression, and a −1 dB peak limiter.

Added an adjustable voice-pitch slider from −12 to +12 semitones, with half-semitone precision and tempo compensation to retain clip length. Added a studio peak limiter with adjustable ceiling and delay compensation. The original recording remains available through bypass or reset. Applied effects use the same processed audio for playback and export; existing projects with earlier vocal-filter settings remain compatible.

Tests measure the actual pitch change, duration preservation, limiter peak ceiling, preset rendering, export timing, and compatibility with earlier projects.

## Version 1.0.11 · December 11, 2026

Added **EQ & vocal filters** to the Audio inspector for voice-over, imported audio, and video sound. Includes five-band EQ (100 Hz, 300 Hz, 1 kHz, 3 kHz, 8 kHz), adjustable spectral denoise with adaptive noise tracking, low-rumble removal, a high-cut filter, de-esser, compressor with threshold/ratio/attack/release/makeup controls, and a noise gate.

Added Clean speech, Warm voice, Vocal clarity, Podcast, and Telephone presets. Adjust settings and click **Apply vocal filters**, then play the timeline to hear the result. Bypass compares the original sound, and Reset removes processing. Apply, bypass, and reset support undo/redo. Original media stays intact; processed audio is saved locally and reused for timeline playback, waveforms, normalization, and export. Source changes or missing processed files prompt reapplication instead of silently exporting different sound.

Verification included measured EQ/noise/dynamics changes, all presets, processing-cache reuse, timeline trims/splits, source relinking, missing-file handling, mixed video/audio export, and a manual Electron review of preset application, playback, bypass, undo, and separated audio. Processing uses the existing local FFmpeg installation; no cloud service is needed.

## Version 1.0.10 · December 11, 2026

Added **voice-over recording** from the timeline microphone button, Audio tab, and Timeline menu (Cmd/Ctrl+Shift+R). Choose a microphone, check the live input meter, use an optional three-second countdown, and record while watching the video. Timeline sound is muted by default, with an option to hear it through headphones.

Stop to listen back, discard and re-record, or add the take at the original playhead position. Recordings are saved locally as 48 kHz WAV audio, appear in the media library with waveforms, and support the existing audio editing and export tools. Placement uses a free, unlocked, unmuted audio track without moving or replacing existing clips. Adding a take is undoable. The recorder handles denied permission, unavailable microphones, disconnections, and saving failures, and releases the microphone when finished or closed. Takes are limited to 30 minutes.

## December 6, 2026

**Editor completion release: 1.0.8.** All 32 editor checklist items have been implemented, individually reviewed, and installed. This cumulative log covers the initial Electron editor, the playback and shortcut repairs, and the completed editor expansion.

The app opens directly into the editing workspace. Development focused on the editor rather than a home screen or project launcher.

## Version 1.0.9

Added the **Devlog tab** beside Media in the editor. It displays this complete development history inside the app, with search across features, fixes, and releases. The log is bundled locally and can be read offline. The selected tab is remembered with the project workspace.

## Initial editor and playback repairs

The initial application added a local Electron shell, media import and drag and drop, a multitrack timeline, video preview, a property inspector, editable text, project settings, undo and redo, `.ccopy` project files, and local video export. The layout was compared with the installed CapCut editor.

**Version 1.0.1 repaired the reported first-frame-only video and missing-audio behavior.** Local media gained byte-range responses for large files. Preview playback follows the media decoder clock, waits for seeks to finish, holds the previous frame during buffering, and reports media failures. Playback and seeking were checked against the original 3.5 GB recording.

**Version 1.0.2 expanded timeline commands and repaired shortcut routing.** Native menus, keyboard handling, and shortcut help now use one command registry. Editing commands act on text while typing and on clips when editing the timeline. This stage added or completed multiple-clip operations, clipboard editing, the blade tool, ripple deletion, trim-to-playhead commands, audio separation, markers, and track lock/mute/visibility controls.

## Timeline and workspace additions

These numbers match the implementation checklist.

1. **Timeline thumbnails.** Actual source frames appear across visible video clips. Sampling follows source trims, playback speed, timeline zoom, and scrolling, with bounded decoding and caching.

2. **Audio waveforms.** Video and audio clips display real source waveform peaks. Waveforms account for source timing, speed, gain, fades, zoom, and muted state. Analysis is cached for subsequent opens.

3. **Magnetic main track.** Main-track magnet mode closes gaps and inserts or reorders clips. It operates independently of snapping.

4. **Clip overlap handling.** Insert and overwrite modes give moves, pastes, duplicates, and duration changes predictable placement. Insert preserves existing material; overwrite retains uncovered portions with their source timing intact.

5. **Linked clips and groups.** Clips can be linked, unlinked, grouped, or ungrouped. Separated audio is linked to its video, and related clips stay synchronized through moves, splits, trims, magnetic packing, and ripple edits.

6. **Multiple selection.** Added marquee selection, Shift-based additive selection, clear selection indicators, and Escape cancellation without moving clips or the playhead.

7. **Track organization.** Tracks can be renamed, reordered, resized, and deleted. Changes preserve media references and compositing order and can be undone. Track locks protect related edits.

8. **Timeline navigation.** Zoom anchors to the playhead or pointer. Dragging near an edge scrolls continuously. Editable timecode supports precise frame-based seeking, with fit-to-timeline and adaptive ruler spacing for long recordings.

9. **Editor layout.** Refined toolbar order, icons, spacing, typography, clip styling, panel proportions, and inspector density against the installed CapCut editor.

10. **Resizable panels.** Browser, player, inspector, and timeline dividers can be dragged. Dimensions persist, respect minimum sizes, and can be reset by double-clicking a divider or using Reset workspace layout.

11. **Shortcut customization.** Added a searchable shortcut editor with key recording, conflict detection, persistence, reset, and synchronized native menu accelerators. Defaults were checked against the installed CapCut shortcut dialog.

12. **Multiple-clip inspector.** Shared property editing shows mixed values and applies changes to eligible selected clips. Locked clips are protected, and a completed batch edit can be undone together.

13. **Preview transform handles.** Layers can be selected directly in the preview, moved, resized from corners, and rotated. Alignment guides, modifier keys, and gesture cancellation support precise placement.

14. **Crop and flip.** Added freeform cropping, aspect-ratio presets, and horizontal/vertical flips, with matching preview and exported framing.

## Keyframes, transitions, speed and audio

Delivered in the 1.0.5 checkpoint.

15. **Keyframes.** Animate position, scale, rotation, opacity, and volume. Edit point values, timing, and easing; seek between points; remove points; and retain animation continuity through cuts and trims. Export uses matching interpolation.

16. **Transitions.** Added adjacent-clip dissolve and fade-through-black transitions with editable durations and draggable timeline handles. Source edges hold the nearest available frame, with matching audio behavior and export timing.

17. **Speed tools.** Added editable speed curves, ramp presets, reverse video and audio, and freeze-frame insertion. Processed media is cached locally, original sources remain available for reset, and linked audio/video timing stays aligned.

18. **Audio controls.** Added decibel gain, independent audio fades, measured peak normalization to −1 dB, and live stereo output meters. Visual fades and audio fades can be adjusted separately.

## Text and captions

Delivered in the 1.0.6 checkpoint.

19. **Text styling.** Added font selection, alignment, character and line spacing, outline, background, italic, underline, and editable animation presets. Preview and export share text rendering behavior.

20. **Captions.** Added SRT/VTT import and export, a timed caption list, cue text/timing edits, split and merge operations, and automatic local transcription using Whisper. Generated captions become editable timeline clips; transcription supports cancellation and caching.

## Effects, color, blending and masks

Delivered in the 1.0.7 checkpoint, with the effect library expanded in 1.0.8.

21. **Timed effects.** Effects have editable strength, start/end timing, ordering, bypass, removal, and undo. The final library contains monochrome, sepia, invert, posterize, vignette, duotone, solarize, threshold, film grain, scanlines, and pixelate.

22. **Color adjustment.** Added exposure, temperature, tint, highlights/shadows, hue, HSL adjustments, editable master/RGB curves, and imported `.cube` LUTs with strength controls. Color changes can be bypassed or reset. GPU preview and export use shared color math.

23. **Blend modes.** Added multiply, screen, overlay, darken, lighten, difference, and exclusion alongside normal compositing and opacity.

24. **Masks.** Added ellipse, rectangle, diamond, and linear masks, with position, size, rotation, feathering, inversion, and bypass. Mask properties can be keyframed and are reflected in export.

## Local media, recovery and finishing tools

Delivered in the 1.0.8 checkpoint.

25. **Background removal.** Added chroma key with color, tolerance, softness, and spill controls, plus automatic subject cutout using local Apple Vision processing. Cutout supports transparent stills/video, retains audio, and can restore the original source.

26. **Stabilization and motion tracking.** Stabilization generates reversible processed footage with strength and crop controls. Object tracking accepts an editable tracking region and attaches another layer through editable position keyframes. Both operations run locally and support cancellation.

27. **Media browser.** Added source preview, audible playback, scrubbing, source in/out ranges, range insertion, folders, sorting, grid/list views, search, missing-file indicators, file checks, and validated relinking.

28. **Editing proxies.** Generate lower-resolution proxies and switch between proxy and original playback. Timing and audio remain intact. Original source paths are retained for export, and stale or missing proxies fall back safely.

29. **Project recovery.** Added serialized atomic saves, checksum-verified recovery snapshots, fallback around corrupt snapshots, remembered save paths, and twelve distinct snapshots per project. The latest draft is flushed on normal quit. Reopening restores selection, playhead, zoom, snapping, and workspace tabs with playback paused. Project changes clear unrelated undo history.

30. **Export controls and matching.** Added H.264 or HEVC MP4 export, quality presets or custom video bitrate, and exact timeline in/out ranges. Export uses original media. Composed output was compared with preview pixels, alongside individual frame/audio checks for the editing tools.

31. **Compound clips and nested sequences.** Selected clips can become a transparent compound with audio. Its contents remain editable in a sequence editor with local undo/redo, timing, transforms, effects, color, masks, keyframes, and nested-sequence editing. Applying changes updates the parent; parent undo restores the previous sequence.

32. **Local asset libraries.** Added 24 original transparent graphic stickers across five categories, selectable primary/accent colors, search, and favorites. Added 16 adjustable color looks and expanded the timed effect library to 11 effects. These assets are available locally.

## Fixes caught during review

- Corrected stale speed-curve controls caused by inspector components sharing React keys.
- Refreshed preview and thumbnail caches when processed media replaces a source.
- Fixed non-monotonic audio timestamps during export by using bounded sample-based padding.
- Preserved alpha when decoding and exporting transparent VP9 cutout and compound footage.
- Corrected image access settings needed for local canvas processing.
- Preserved slowed-clip timing through automatic cutout.
- Matched mask/flip processing order between preview and export and bounded crops on tiny source images.
- Prevented delayed autosaves from a previous project from replacing the active project.
- Allowed separated audio to be recreated after its companion is deleted, with audible output.
- Added **Cmd+Shift+B** to split all unlocked tracks and **V** to enable/disable selected clips in preview and export.
- Routed Space to source playback when source-preview controls have focus.
- Reset the export dialog correctly after a completed export and allowed scrolling on smaller windows.

## Verification and installation

The final 1.0.8 build passed **93 automated tests** and **43 native Electron editor scenarios**. Checks included real keyboard input, undo/redo, local media processing, exported video pixels and audio, corrupt-save recovery, compound editing, and library interactions.

The original 3.5 GB recording remained audible, advanced through 76 initial decoded frames, and resumed through 36 frames after a seek. The measured seek completed in approximately 40 ms; rapid scrubbing also passed.

The installed app was opened, reviewed, closed cleanly, and reopened. The existing two clips, one media asset, and one marker were preserved. The only project-data migration was the addition of a stable project identifier. The prior app and project were backed up before installation.

The installed application is named **CapCut Copy.app**.

- [Completed implementation checklist](planning/editor-checklist.json)
- [Final build and installation verification](evidence/checkpoint-1.0.8.json)
- [Native editor scenario results](evidence/checkpoint-1.0.8-editor-result.json)
- [Original-recording playback results](evidence/playback-result.json)

## Scope of this release

This is an independently implemented local editor recreation. The completed checklist covers the editor tools described above; it does not include CapCut account/cloud services or CapCut's proprietary asset and template catalog. Automatic captions, cutout, stabilization, and tracking use local processing. Editing and export require the Electron app and the local media tools configured on this computer.
