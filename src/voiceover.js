import {makeClip} from './model.js';
import {tracksFor} from './editing.js';

// A take never overwrites or ripples existing material, regardless of edit mode.
export function addVoiceover(project, asset, start) {
  if (asset.type !== 'audio' || !Number.isFinite(asset.duration) || asset.duration <= 0 || !Number.isFinite(start) || start < 0) throw new Error('Invalid voice-over recording.');
  if (project.clips.length >= 2000) throw new Error('The timeline has reached its clip limit.');
  const tracks = [...tracksFor(project)];
  let track = tracks.findIndex((t, i) => t.kind === 'audio' && !t.locked && !t.muted && !project.clips.some(c => c.track === i && c.start < start + asset.duration && c.start + c.duration > start));
  if (track < 0) {
    if (tracks.length >= 64) throw new Error('Make room on an unlocked, unmuted audio track before adding this take.');
    track = tracks.length;
    tracks.push({name:'Voice-over', kind:'audio'});
  }
  const clip = makeClip(asset, start, track);
  return {project:{...project, tracks, assets:[...project.assets, asset], clips:[...project.clips, clip]}, clip};
}
