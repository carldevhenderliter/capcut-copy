function exportSettings(project,options={}){
 const total=Math.max(0,...project.clips.map(c=>c.start+c.duration));if(!Number.isFinite(total)||total<=0)throw new Error('Add clips to the timeline before exporting.');
 const width=options.width??project.width,height=options.height??project.height,fps=options.fps??project.fps,codec=options.codec||'h264';
 if(![width,height].every(n=>Number.isInteger(n)&&n>=2&&n<=7680&&n%2===0)||!Number.isFinite(fps)||fps<1||fps>120)throw new Error('Choose an even export size up to 7680 pixels and 1–120 fps.');
 if(!['h264','hevc'].includes(codec))throw new Error('Choose H.264 or HEVC.');
 const bitrate=options.bitrate==null?null:Number(options.bitrate);if(bitrate!==null&&(!Number.isFinite(bitrate)||bitrate<.1||bitrate>200))throw new Error('Bitrate must be between 0.1 and 200 Mbps.');
 const start=options.rangeStart??0,end=options.rangeEnd??total;if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>total+1e-6||end-start<1/fps-1e-8)throw new Error('Choose an export range within the timeline, at least one frame long.');
 return {width,height,fps,codec,bitrate,start,end,duration:end-start,total};
}
const audioFormats={wav:{label:'WAV · uncompressed',extension:'wav',codec:'pcm_s24le'},mp3:{label:'MP3',extension:'mp3',codec:'libmp3lame'},m4a:{label:'M4A · AAC',extension:'m4a',codec:'aac'}};
function audioExportSettings(project,options={}){
 const total=Math.max(0,...project.clips.map(c=>c.start+c.duration));
 if(!Number.isFinite(total)||total<=0)throw new Error('Add clips to the timeline before exporting.');
 const format=options.audioFormat??'wav';if(!Object.hasOwn(audioFormats,format))throw new Error('Choose WAV, MP3, or M4A audio.');
 const bitrate=options.audioBitrate??256;if(![128,192,256,320].includes(bitrate))throw new Error('Choose an audio bitrate from 128 to 320 kbps.');
 const start=options.rangeStart??0,end=options.rangeEnd??total,fps=project.fps;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>total+1e-6||end-start<1/fps-1e-8)throw new Error('Choose an export range within the timeline, at least one frame long.');
 return {...audioFormats[format],format,bitrate,fps,start,end,total,duration:end-start};
}
module.exports={exportSettings,audioExportSettings,audioFormats};
