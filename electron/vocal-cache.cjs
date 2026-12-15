const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const vocal=require('./vocal.cjs');
async function processVocal({ffmpeg,file,asset,options,cacheDir,signal,onProgress=()=>{}}){
 if(!asset.hasAudio&&asset.type!=='audio')throw new Error('This media has no audio stream.');
 signal?.throwIfAborted();const settings=vocal.settings(options),chain=vocal.filters(settings);if(!chain.length)throw new Error('Enable at least one vocal filter.');
 // Preserve the 1.0.20 Basic cache key. The engine only matters when speech is enabled.
 const {useResemble,...basicSettings}=settings;
 const resemble=settings.enhanceSpeech&&useResemble;
 const stat=await fs.stat(file),key=crypto.createHash('sha256').update(JSON.stringify([file,stat.size,stat.mtimeMs,basicSettings,resemble?"resemble-stage2-v1":settings.enhanceSpeech?3:2])).digest('hex');
 const dir=path.join(cacheDir,key),output=path.join(dir,'voice.wav'),manifest=path.join(dir,'complete.json');
 const metadata={key,sourcePath:file,sourceSize:stat.size,sourceMtimeMs:stat.mtimeMs,sourceAssetId:asset.id,sourceRevision:asset.revision||0,duration:asset.duration};
 try{await fs.access(manifest);await fs.access(output);return {...metadata,path:output,cached:true};}catch{}
 await fs.mkdir(dir,{recursive:true});
 const enhanced=path.join(dir,'enhanced.wav');
 const progress=percent=>onProgress({phase:'Applying vocal filters',percent});
 try{
  signal?.throwIfAborted();
  if(settings.enhanceSpeech){
   await fs.rm(enhanced,{force:true});
   await require('./speech-enhancer.cjs').enhanceSpeech({file,output:enhanced,resemble,strength:settings.speechStrength,ffmpeg,signal,progress});
   progress(95);
   signal?.throwIfAborted();
  }
  await new Promise((resolve,reject)=>{
   const proc=spawn(ffmpeg,['-v','error','-nostdin','-y','-i',settings.enhanceSpeech?enhanced:file,'-map','0:a:0','-vn','-af',`aresample=48000,${chain.join(',')},apad=whole_dur=${asset.duration},atrim=duration=${asset.duration}`,'-ar','48000','-ac','2','-c:a','pcm_f32le','-rf64','auto','-progress','pipe:1',output]);let error='';
   const cancel=()=>proc.kill('SIGTERM');signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
   proc.stderr.on('data',d=>error=(error+d).slice(-2500));proc.stdout.on('data',d=>{for(const m of d.toString().matchAll(/out_time_us=(\d+)/g))progress(Math.min(99,(settings.enhanceSpeech?95:0)+Number(m[1])/1e6/asset.duration*(settings.enhanceSpeech?5:100)));});
   proc.on('error',e=>{signal?.removeEventListener('abort',cancel);reject(e);});proc.on('close',code=>{signal?.removeEventListener('abort',cancel);code===0&&!signal?.aborted?resolve():reject(new Error(signal?.aborted?'Vocal processing cancelled':error||'Vocal processing failed'));});
  });
  if(settings.enhanceSpeech)await fs.rm(enhanced,{force:true});
  signal?.throwIfAborted();
  await fs.writeFile(manifest,JSON.stringify(metadata));return {...metadata,path:output};
 }catch(e){await fs.rm(dir,{recursive:true,force:true});throw e;}
}
async function registerVocal(project,media,checkMissing){for(const c of [project.clips,...(project.timelines||[]).map(t=>t.clips||[])].flat()){const r=c.vocal?.render;if(!r)continue;media.set('vocal-'+r.key,r.path);r.url=`media://asset/vocal-${r.key}`;if(checkMissing){try{await fs.access(r.path);r.missing=false;const stat=await fs.stat(r.sourcePath);r.stale=stat.size!==r.sourceSize||stat.mtimeMs!==r.sourceMtimeMs;}catch{r.missing=true;}}}}
module.exports={processVocal,registerVocal};
