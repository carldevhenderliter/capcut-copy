const fs=require('node:fs/promises'),path=require('node:path'),{spawn}=require('node:child_process'),{createHash}=require('node:crypto');
function run(binary,args,signal,onProgress){return new Promise((resolve,reject)=>{let error='';const proc=spawn(binary,args,{signal});proc.stdout.on('data',()=>{});proc.stderr.on('data',d=>{error=(error+d).slice(-4000);const m=d.toString().match(/progress\s*=\s*(\d+)%/);if(m)onProgress?.(`Transcribing… ${m[1]}%`);});proc.on('error',reject);proc.on('exit',code=>code===0?resolve():reject(new Error(signal?.aborted?'Transcription cancelled':error||'Transcription failed')));});}
// Whisper can split a single printed word across tokens (e.g. Cap + C + ut).
// Keep the first token's onset and attach punctuation to its word.
function speechWords(result){
 const words=[];
 for(const segment of result.transcription||[]){
   let word=null;
   for(const token of segment.tokens||[]){
     if(token.id>=50257||!token.text)continue;
     const from=token.offsets?.from;
     for(const part of token.text.match(/\s+|\S+/gu)||[]){
       if(/^\s/u.test(part)){word=null;continue;}
       if(!word){
         word={text:part,start:(Number.isFinite(from)&&from>=0?from:segment.offsets.from)/1000};
         words.push(word);
       }else word.text+=part;
     }
   }
 }
 return words;
}

async function transcribe({ffmpeg,whisper,model,file,options,cacheDir,signal,onProgress=()=>{}}){
 await fs.access(model).catch(()=>{throw new Error('The local speech model is missing. Reinstall the editor transcription component.');});
 const start=Math.max(0,Number(options.in)||0),length=Number(options.length),speed=Number(options.speed)||1,language=/^(auto|[a-z]{2,3})$/.test(options.language)?options.language:'auto';
 if(!Number.isFinite(length)||length<=0||length>24*3600||speed<.25||speed>4)throw new Error('Choose a valid audio range.');
 const stat=await fs.stat(file),modelStat=await fs.stat(model);
 const key=createHash('sha256').update(JSON.stringify([file,stat.size,stat.mtimeMs,start,length,speed,language,modelStat.size,3])).digest('hex');
 const dir=path.join(cacheDir,key),output=path.join(dir,'complete.json');
 const select=result=>options.words?result:result.text;
 try{return select(JSON.parse(await fs.readFile(output,'utf8')));}catch{}
 await fs.mkdir(dir,{recursive:true});
 const audio=path.join(dir,'audio.wav'),prefix=path.join(dir,'captions');
 try{
   onProgress('Preparing audio…');
   const tempo=speed<.5?`atempo=0.5,atempo=${speed/.5}`:speed>2?`atempo=2,atempo=${speed/2}`:`atempo=${speed}`;
   await run(ffmpeg,['-hide_banner','-v','error','-y','-ss',String(start),'-t',String(length),'-i',file,'-vn','-af',tempo,'-ar','16000','-ac','1','-c:a','pcm_s16le',audio],signal);
   onProgress('Transcribing speech locally…');
   await run(whisper,['-m',model,'-f',audio,'-l',language,'-osrt','-ojf','-of',prefix,'-ml','42','-sow','-t','4','-pp','-ng'],signal,onProgress);
   const text=await fs.readFile(prefix+'.srt','utf8');
   const words=speechWords(JSON.parse(await fs.readFile(prefix+'.json','utf8')));
   const result={text,words};
   await fs.writeFile(output,JSON.stringify(result));
   await Promise.all([audio,prefix+'.srt',prefix+'.json'].map(f=>fs.rm(f,{force:true})));
   return select(result);
 }catch(e){await fs.rm(dir,{recursive:true,force:true});throw e;}
}
module.exports={transcribe,speechWords};

// Mix just the requested track so speech follows the cuts, speeds and gaps.
// The mix and decoder files are temporary and never enter the media library.
async function transcribeTrack({project,track,language,signal,onProgress=()=>{},...tools}){
 const clips=project.clips.filter(c=>c.track===track&&!c.disabled&&!c.muted&&
   (c.type==='audio'||c.type==='video'&&project.assets.find(a=>a.id===c.assetId)?.hasAudio));
 if(!Number.isInteger(track)||!clips.length||project.tracks?.[track]?.muted)throw new Error('Choose a track with audible speech.');
 const offset=Math.min(...clips.map(c=>c.start));
 const length=Math.max(...clips.map(c=>c.start+c.duration))-offset;
 if(!(length>0)||length>86400)throw new Error('Choose a track up to 24 hours long.');
 const audio={...project,clips:clips.map(c=>({...c,start:c.start-offset}))};
 const dir=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'cc-caption-track-'));
 const file=path.join(dir,'track.wav');
 let child;
 const stop=()=>child?.kill('SIGTERM');
 signal?.addEventListener('abort',stop);
 try{
   signal?.throwIfAborted();
   onProgress('Mixing the selected track…');
   await require('./export.cjs').renderProject(tools.ffmpeg,audio,{audioOnly:true,audioFormat:'wav'},file,
     n=>onProgress('Mixing track… '+Math.round(n)+'%'),proc=>{child=proc;if(signal?.aborted)stop();});
   signal?.throwIfAborted();
   const result=await transcribe({...tools,cacheDir:dir,file,signal,onProgress,options:{length,language,words:true}});
   return {...result,offset,length};
 }catch(error){
   if(signal?.aborted)throw new Error('Transcription cancelled.');
   throw error;
 }finally{
   signal?.removeEventListener('abort',stop);
   await fs.rm(dir,{recursive:true,force:true});
 }
}
module.exports.transcribeTrack=transcribeTrack;
