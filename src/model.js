import vocalTools from '../electron/vocal.cjs';
import chromaTools from '../electron/chroma.cjs';
import maskTools from '../electron/masks.cjs';
import colorTools from '../electron/color.cjs';
import effectTools from '../electron/effects.cjs';
import {validateAnimation} from './keyframes.js';
export const uid = () => crypto.randomUUID();
export const blankProject = () => ({ id: uid(), version: 1, name: 'Untitled project', width: 1920, height: 1080, fps: 30, assets: [], clips: [] });
export const duration = p => Math.max(0, ...p.clips.map(c => c.start + c.duration));
export const timecode = (s, fps = 30) => { const f = Math.max(0, Math.round(s * fps)); return [Math.floor(f / fps / 3600), Math.floor(f / fps / 60) % 60, Math.floor(f / fps) % 60, f % fps].map(v => String(v).padStart(2, '0')).join(':'); };
export const makeClip = (asset, start = 0, track = asset.type === 'audio' ? 2 : 1) => ({ id: uid(), assetId: asset.id, type: asset.type, name: asset.name, start, duration: asset.type === 'image' ? 5 : asset.duration, in: 0, track, speed: 1, scale: 100, x: 0, y: 0, rotation: 0, opacity: 100, volume: 100, brightness: 100, contrast: 100, saturation: 100, fadeIn: 0, fadeOut: 0 });
export function splitClip(clip, time, fps = 30) { const offset = time - clip.start; if (offset < 1/fps - 1e-8 || offset > clip.duration - 1/fps + 1e-8) return [clip]; return [{ ...clip, duration: offset, fadeOut: 0, ...(clip.audioFadeOut!==undefined?{audioFadeOut:0}:{}) }, { ...clip, id: uid(), start: time, ...((clip.keyframes||clip.effects?.length)?{keyframeOffset:(clip.keyframeOffset||0)+offset}:{}), in: clip.in + offset * clip.speed, duration: clip.duration - offset, fadeIn: 0, ...(clip.audioFadeIn!==undefined?{audioFadeIn:0}:{}) }]; }
export function trimClip(clip, edge, delta, sourceDuration = Infinity, fps = 30) { const c = { ...clip }, minimum = Math.min(c.duration,1/fps); if (edge === 'left') { const d = Math.max(-c.start, -c.in / c.speed, Math.min(delta, c.duration - minimum)); c.start += d; c.in += d * c.speed; if(c.keyframes||c.effects?.length)c.keyframeOffset=(c.keyframeOffset||0)+d; c.duration -= d; } else c.duration = Math.max(minimum, Math.min(c.duration + delta, (sourceDuration - c.in) / c.speed)); return c; }
export function validateProject(p,depth=0,seen=new Set()) { if(depth>8||seen.has(p))throw new Error('Compound sequences support eight levels and cannot contain themselves.');seen.add(p); if (!p || p.version !== 1 || !Array.isArray(p.assets) || !Array.isArray(p.clips) || p.clips.length > 2000 || ![p.width,p.height,p.fps].every(n => Number.isFinite(n) && n > 0)) throw new Error('This is not a valid CapCut Copy project.'); if(p.mediaFolders&&(!Array.isArray(p.mediaFolders)||p.mediaFolders.length>500||p.mediaFolders.some(f=>!f||typeof f.id!=='string'||typeof f.name!=='string')))throw new Error('Invalid media folders.');
 validateTimeline(p);
 if(p.timelines!==undefined||p.activeTimelineId!==undefined){
   const tabs=p.timelines;
   if(!Array.isArray(tabs)||!tabs.length||!tabs.some(t=>t?.id===p.activeTimelineId))throw new Error('Invalid active timeline.');
   const ids=new Set();
   for(const t of tabs){
     if(!t||typeof t.id!=='string'||!t.id||ids.has(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>64)throw new Error('Invalid timeline tab.');
     ids.add(t.id);
     if(t.id===p.activeTimelineId){
       if(t.clips!==undefined)throw new Error('Duplicate active timeline data.');
     }else validateTimeline({clips:t.clips,tracks:t.tracks,markers:t.markers,assets:p.assets});
   }
 }
 for(const a of p.assets)if(a.sequence)validateProject(a.sequence,depth+1,seen);seen.delete(p);return p; }

function validateTimeline(p){
 if(!Array.isArray(p.clips)||p.clips.length>2000)throw new Error('Invalid timeline clips.');
 if(p.tracks&&(!Array.isArray(p.tracks)||p.tracks.length<1||p.tracks.length>64||p.tracks.some(t=>!t||typeof t.name!=='string'||!['video','audio'].includes(t.kind))))throw new Error('Invalid project tracks.'); if(p.markers&&(!Array.isArray(p.markers)||p.markers.some(m=>!m||typeof m.id!=='string'||!Number.isFinite(m.time)||m.time<0)))throw new Error('Invalid project markers.'); for (const c of p.clips) { if(c.framingGuide!=null){
   const {x,y,width,height}=c.framingGuide;
   if(![x,y,width,height].every(Number.isFinite)||x<0||y<0||width<=0||height<=0||x+width>1.0000001||y+height>1.0000001)throw new Error('Invalid clip guide.');
 } vocalTools.validate(c); validateAnimation(c); effectTools.validateEffects(c); colorTools.validateColor(c); maskTools.validate(c); chromaTools.validate(c); if (![c.start,c.duration,c.in,c.speed,c.track].every(Number.isFinite) || c.start < 0 || c.duration <= 0 || c.in < 0 || c.speed < .25 || c.speed > 4 || c.track < 0 || c.track > 63 || !Number.isInteger(c.track)) throw new Error('The project contains an invalid clip.'); if(c.track>=(p.tracks?.length||4))throw new Error('A clip is missing its track.'); if (c.type !== 'text' && !p.assets.some(a=>a.id===c.assetId)) throw new Error('A clip is missing its media reference.'); }
}
