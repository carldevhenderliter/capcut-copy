import {audioFade,dbGain} from './audio.js';
// Tile positions are clip-local pixels; sample times are source seconds.
export function thumbnailTiles(clip,zoom,viewport,asset,tileWidth=64) {
  const width=clip.duration*zoom,left=80+clip.start*zoom;
  const from=Math.max(0,viewport.left-left-tileWidth),to=Math.min(width,viewport.left+viewport.width-left+tileWidth);
  if(to<=from)return [];
  const first=Math.floor(from/tileWidth),last=Math.ceil(to/tileWidth);
  const fps=asset.fps||30;
  return Array.from({length:Math.min(48,last-first)},(_,i)=>{
    const index=first+i,x=index*tileWidth,w=Math.min(tileWidth,width-x);
    const source=clip.in+(x+w/2)/zoom*clip.speed;
    return {x,width:w,time:Math.max(0,Math.min(Math.max(0,asset.duration-1/fps),Math.floor(source*fps)/fps))};
  });
}

export function waveformColumns(clip,zoom,start,width,data) {
  const result=new Float32Array(Math.ceil(width)),rate=data.peaksPerSecond;
  for(let x=0;x<result.length;x++){
    const local=(start+x)/zoom,source=clip.in+local*clip.speed;
    const first=Math.max(0,Math.floor(source*rate)),last=Math.min(data.peaks.length,Math.max(first+1,Math.ceil((source+clip.speed/zoom)*rate)));
    let peak=0;for(let i=first;i<last;i++)peak=Math.max(peak,data.peaks[i]);
    const fade=audioFade(clip,local);
    result[x]=Math.min(1,peak*(clip.volume??100)/100*fade*dbGain(clip.audioGainDb));
  }
  return result;
}
