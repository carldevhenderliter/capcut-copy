const vocal=require('./vocal.cjs');
const {expressions:blendExpressions}=require('./blend.cjs');
const chroma=require('./chroma.cjs');
const masks=require('./masks.cjs');
const {colorFilter}=require('./color-cache.cjs');
const {effectFilters}=require('./effects.cjs');
const {preparedClips,transitionExpression}=require('./transitions.cjs');
const {keyframeExpression,escaped}=require('./keyframe-expression.cjs');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const clamp = (n, min, max, fallback) => Number.isFinite(Number(n)) ? Math.max(min, Math.min(max, Number(n))) : fallback;
function buildExport(project, options, textPaths = {}) {
  const audioOnly=options.audioOnly===true;
  const settings=require('./export-options.cjs')[audioOnly?'audioExportSettings':'exportSettings'](project,options),w=settings.width,h=settings.height,fps=settings.fps;
  const total = Math.max(...project.clips.map(c => c.start + c.duration));
  if (!Number.isFinite(total) || total <= 0) throw new Error('Add clips to the timeline before exporting.');
  const args = ['-hide_banner','-y','-filter_complex_threads','1'];
  if(!audioOnly)args.push('-f','lavfi','-i',`color=c=${options.transparent?'black@0':'black'}:s=${w}x${h}:r=${fps}:d=${total},format=rgba`);
  const filters = audioOnly?[]:['[0:v]format=rgba[base0]'];
  const audio = []; let input = audioOnly?0:1, layer = 0;
  // Lower-numbered tracks appear above higher-numbered tracks, as in the editor.
  const clips = preparedClips(project).sort((a,b) => b.track - a.track || a.start - b.start);
  for (const c of clips) {
    const a = project.assets.find(a=>a.id===c.assetId);
    const audible=(c.type==='audio'||a?.hasAudio)&&(c.volume>0||c.keyframes?.volume?.some(p=>p.value>0))&&!c.muted&&!project.tracks?.[c.track]?.muted;
    if(audioOnly&&(!audible||!['audio','video'].includes(c.type)||c.start+c.duration<=settings.start||c.start>=settings.end))continue;
    const processed=vocal.activeRender(c,a);let extraAudio=false;
    const file = c.type === 'text' ? textPaths[c.id] : (c.type==='audio'||audioOnly)&&processed?processed.path:a?.path;
    if (!file) throw new Error(`Missing media for ${c.name}`);
    const speed = clamp(c.speed,.25,4,1), d = c.duration;
    if(!audioOnly&&a?.hasAlpha&&c.type==='video')args.push('-c:v','libvpx-vp9');
    if (c.type === 'image' || c.type === 'text') args.push('-loop','1','-framerate',String(fps),'-t',String(d*speed),'-i',file);
    else args.push('-ss',String(Math.max(0,Math.min((a.duration||Infinity)-1/fps,c.in))),'-t',String(Math.max(1/fps,Math.min(d*speed-Math.max(0,-c.in),(a.duration||Infinity)-Math.max(0,c.in)))),'-i',file);
    const prefix=c.type==='video'||c.type==='audio'?Math.max(0,-c.in/speed):0,suffix=c.type==='video'||c.type==='audio'?Math.max(0,(c.in+d*speed-(a.duration||Infinity))/speed):0;
    if (!audioOnly && c.type !== 'audio' && !project.tracks?.[c.track]?.hidden) {
      const scale = clamp(c.scale,1,300,100)/100;
      const sw = Math.max(2,Math.round(w*scale/2)*2), sh = Math.max(2,Math.round(h*scale/2)*2);
      const opacity = clamp(c.opacity,0,100,100)/100;
      const animated=Object.values(c.keyframes||{}).some(points=>points?.length),expr=(key,variable='t',fallback=0)=>escaped(keyframeExpression(c,key,variable,fallback));
      const chain = [`setpts=(PTS-STARTPTS)/${speed}`,...(prefix||suffix?[`tpad=start_mode=clone:start_duration=${prefix}:stop_mode=clone:stop_duration=${suffix}`,`trim=duration=${d}`]:[]),...(animated?[`fps=${fps}`]:[]),'format=rgba'];
      const sheet=c.type==='text'&&options.textImages?.[c.id];
      if(sheet&&typeof sheet==='object'){
        const {starts,rowHeight}=sheet;
        if(!c.caption||!Number.isInteger(rowHeight)||rowHeight<1||rowHeight>project.height||
           !Array.isArray(starts)||starts.length<2||starts.length>2000||starts[0]!==0||
           !starts.every((s,i)=>Number.isFinite(s)&&s>=0&&s<d&&(!i||s>starts[i-1])))throw new Error('Invalid caption word timings.');
        const row=starts.slice(1).map(s=>`gte(t,${s.toFixed(7)})`).join('+');
        chain.push(`crop=iw:${rowHeight}:0:'${rowHeight}*(${row})':exact=1`,`pad=iw:${project.height}:0:(oh-ih)/2:color=black@0`);
      }
      if(c.crop&&c.type!=='text'){
        const x=clamp(c.crop.x,0,.99,0),y=clamp(c.crop.y,0,.99,0),cw=clamp(c.crop.width,.01,1-x,1-x),ch=clamp(c.crop.height,.01,1-y,1-y);
        chain.push(`crop=w=max(1\\,min(iw-min(iw-1\\,round(iw*${x}))\\,round(iw*${cw}))):h=max(1\\,min(ih-min(ih-1\\,round(ih*${y}))\\,round(ih*${ch}))):x=min(iw-1\\,round(iw*${x})):y=min(ih-1\\,round(ih*${y})):exact=1`);
      }
      chain.push(...chroma.filter(c),...colorFilter(c));
      chain.push(...effectFilters(c),...masks.filter(c));
      if(c.flipX)chain.push('hflip');if(c.flipY)chain.push('vflip');
      if(c.keyframes?.scale?.length)chain.push(`scale=w=max(2\\,round(${w}*(${expr('scale','t',100)})/200)*2):h=max(2\\,round(${h}*(${expr('scale','t',100)})/200)*2):force_original_aspect_ratio=decrease:eval=frame`);
      else chain.push(`scale=${sw}:${sh}:force_original_aspect_ratio=decrease`);
      chain.push('setsar=1');
      if(c.keyframes?.scale?.length){
        const maxScale=Math.max(c.scale,...c.keyframes.scale.map(p=>p.value))/100,pw=Math.ceil(w*maxScale/2)*2,ph=Math.ceil(h*maxScale/2)*2;
        // Downstream filters must see a constant frame size during animated scaling.
        chain.push('format=rgba',`pad=${pw}:${ph}:(ow-iw)/2:(oh-ih)/2:color=black@0:eval=frame`);
      }
      if(c.keyframes?.rotation?.length){
        const maxScale=Math.max(c.scale,...(c.keyframes?.scale||[]).map(p=>p.value))/100,bound=Math.ceil(Math.hypot(w,h)*maxScale/2)*2;
        chain.push(`rotate=${expr('rotation')}*PI/180:ow=${bound}:oh=${bound}:c=none`);
      }else if(c.rotation)chain.push(`rotate=${c.rotation}*PI/180:ow=rotw(${c.rotation}*PI/180):oh=roth(${c.rotation}*PI/180):c=none`);
      if(c.keyframes?.opacity?.length||c._transitionIn||c._transitionOut)chain.push(`format=rgba,geq=r=r(X\\,Y):g=g(X\\,Y):b=b(X\\,Y):a=alpha(X\\,Y)*(${expr('opacity','T',100)})/100*(${escaped(transitionExpression(c,false,'T'))})`);
      else chain.push(`colorchannelmixer=aa=${opacity}`);
      if(c.fadeIn > 0) chain.push(`fade=t=in:st=0:d=${Math.min(c.fadeIn,d)}:alpha=1`);
      if(c.fadeOut > 0) chain.push(`fade=t=out:st=${Math.max(0,d-c.fadeOut)}:d=${Math.min(c.fadeOut,d)}:alpha=1`);
      chain.push(`setpts=PTS+${c.start}/TB`);
      filters.push(`[${input}:v]${chain.join(',')}[v${input}]`);
      const placement=`x=(W-w)/2+(${expr('x',`(t-${c.start})`)})*${w/project.width}:y=(H-h)/2+(${expr('y',`(t-${c.start})`)})*${h/project.height}:enable='gte(t,${c.start})*lt(t,${c.start+d})':eof_action=pass:repeatlast=0`;
      if(blendExpressions[c.blendMode]){
        filters.push(`color=c=black@0:s=${w}x${h}:r=${fps}:d=${total},format=rgba[clear${input}]`);
        filters.push(`[clear${input}][v${input}]overlay=${placement}:format=rgb,format=gbrap,split[top${input}][alpha${input}]`);
        filters.push(`[alpha${input}]alphaextract[mask${input}]`);
        filters.push(`[base${layer}]format=gbrp,split[bottom${input}][original${input}]`);
        filters.push(`[bottom${input}][top${input}]blend=all_expr='${blendExpressions[c.blendMode]}':shortest=1[mix${input}]`);
        filters.push(`[mix${input}][mask${input}]alphamerge[composite${input}]`);
        filters.push(`[original${input}][composite${input}]overlay=format=rgb:shortest=1[base${layer+1}]`);
      }else filters.push(`[base${layer}][v${input}]overlay=${placement}:format=auto[base${layer+1}]`);
      layer++;
    }
    if (audible) {
      if(vocal.needsRender(c,a))throw new Error(`Reapply or bypass vocal filters on ${c.name} before exporting.`);
      let audioInput=input;if(!audioOnly&&c.type!=='audio'&&processed){args.push('-ss',String(Math.max(0,c.in)),'-t',String(Math.max(1/fps,Math.min(d*speed-Math.max(0,-c.in),(a.duration||Infinity)-Math.max(0,c.in)))),'-i',processed.path);audioInput=input+1;extraAudio=true;}
      // Even at 1x, atempo can resynthesize speech transients and drop samples.
      const tempo = speed === 1 ? 'anull' : speed < .5 ? `atempo=0.5,atempo=${speed/.5}` : speed > 2 ? `atempo=2,atempo=${speed/2}` : `atempo=${speed}`;
      const chain = [`asetpts=PTS-STARTPTS`,tempo,'aresample=48000','asetpts=N/SR/TB',...(prefix?[`adelay=${Math.round(prefix*1000)}:all=1`]:[]),`apad=whole_len=${Math.round(d*48000)}`,`atrim=end_sample=${Math.round(d*48000)}`,'asetpts=N/SR/TB',(c.keyframes?.volume?.length||c._transitionIn||c._transitionOut)?`volume=(${escaped(keyframeExpression(c,'volume','t',100))})/100*(${escaped(transitionExpression(c,true))}):eval=frame`:`volume=${c.volume/100}`];
      chain.push(`volume=${Math.pow(10,clamp(c.audioGainDb,-60,96,0)/20)}`);
      const audioIn=c.audioFadeIn??c.fadeIn,audioOut=c.audioFadeOut??c.fadeOut;
      if(audioIn>0) chain.push(`afade=t=in:d=${Math.min(audioIn,d)}`);
      if(audioOut>0) chain.push(`afade=t=out:st=${Math.max(0,d-audioOut)}:d=${Math.min(audioOut,d)}`);
      chain.push(`adelay=${Math.round(c.start*1000)}:all=1`);
      filters.push(`[${audioInput}:a]${chain.join(',')}[a${input}]`); audio.push(`[a${input}]`);
    }
    input+=extraAudio?2:1;
  }
  if(!audioOnly)filters.push(`[base${layer}]format=${options.transparent?'yuva420p':'yuv420p'}[outv]`);
  if(audio.length) filters.push(`${audio.join('')}amix=inputs=${audio.length}:duration=longest:normalize=0,apad=whole_len=${Math.round(total*48000)},atrim=end_sample=${Math.round(total*48000)},asetpts=N/SR/TB[outa]`);
  if(audioOnly){
    if(!audio.length)throw new Error('No audible clips in this export range. Unmute an audio or video clip and raise its volume.');
    args.push('-filter_complex',filters.join(';'),'-map','[outa]','-vn','-c:a',settings.codec,'-ar','48000','-ac','2',...(settings.format==='wav'?['-rf64','auto']:['-b:a',`${settings.bitrate}k`]),...(settings.format==='m4a'?['-movflags','+faststart']:[]),'-ss',String(settings.start),'-t',String(settings.duration),'-progress','pipe:1');
    return {args,total:settings.duration};
  }
  args.push('-filter_complex', filters.join(';'), '-map','[outv]');
  if(audio.length) args.push('-map','[outa]','-c:a',options.transparent?'libopus':'aac','-b:a','192k');
  if(options.transparent)args.push('-c:v','libvpx-vp9','-lossless','1','-auto-alt-ref','0','-row-mt','1','-r',String(fps),'-ss',String(settings.start),'-t',String(settings.duration),'-progress','pipe:1');
  else args.push('-c:v',settings.codec==='hevc'?'libx265':'libx264','-preset','veryfast',...(settings.bitrate?['-b:v',`${settings.bitrate}M`,'-maxrate',`${settings.bitrate*1.5}M`,'-bufsize',`${settings.bitrate*2}M`]:['-crf',options.quality==='high'?'18':'23']),...(settings.codec==='hevc'?['-tag:v','hvc1','-x265-params','log-level=error:pools=2']:[]),'-r',String(fps),'-ss',String(settings.start),'-t',String(settings.duration),'-movflags','+faststart','-progress','pipe:1');
  return { args, total:settings.duration };
}
async function renderProject(ffmpeg, project, options, destination, onProgress, onProcess) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(),'capcut-render-'));
  try {
    const paths = {};
    for (const [id,data] of Object.entries(options.textImages || {})) { if(!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error('Invalid text clip'); paths[id]=path.join(tmp,`${id}.png`); await fs.writeFile(paths[id],Buffer.from((typeof data==='string'?data:data.png).replace(/^data:image\/png;base64,/,''),'base64')); }
    const {args,total}=buildExport(project,options,paths);
    // Keep large filter graphs out of the Windows command line.
    if(process.platform==='win32' && args.join(' ').length>20000){
      const index=args.indexOf('-filter_complex');
      if(index>=0){
        const graph=path.join(tmp,'filters.txt');
        await fs.writeFile(graph,args[index+1]);
        args.splice(index,2,'-filter_complex_script',graph);
      }
    }
    await new Promise((resolve,reject)=>{ const proc=spawn(ffmpeg,[...args,destination],{windowsHide:true}); onProcess(proc); let err=''; proc.stderr.on('data',d=>{err=(err+d).slice(-5000);}); proc.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g)) onProgress(Math.min(99,Number(m[1])/1e6/total*100));}); proc.on('error',reject); proc.on('exit',code=>code===0?resolve():reject(new Error(code===null?'Export cancelled':`Export failed: ${err.slice(-1600)}`))); });
    onProgress(100);
  } finally { onProcess(null); await fs.rm(tmp,{recursive:true,force:true}); }
}
module.exports={buildExport,renderProject};
