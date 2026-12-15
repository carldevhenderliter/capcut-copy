const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const exec = promisify(execFile);

class TimelineMedia {
  constructor({ffmpeg,cacheDir,concurrency=2}) {
    this.ffmpeg=ffmpeg;this.cacheDir=cacheDir;this.concurrency=concurrency;
    this.active=0;this.queue=[];this.audioActive=0;this.audioQueue=[];this.pending=new Map();this.memory=new Map();
  }
  async schedule(job,lane) {
    if(lane==='audio'){if(this.audioActive)await new Promise(resolve=>this.audioQueue.push(resolve));this.audioActive++;try{return await job();}finally{this.audioActive--;this.audioQueue.shift()?.();}}
    if(this.active>=this.concurrency)await new Promise(resolve=>this.queue.push(resolve));
    this.active++;
    try{return await job();}finally{this.active--;this.queue.shift()?.();}
  }
  async identity(file) {
    const stat=await fs.stat(file);
    if(!stat.isFile())throw new Error('Media is not a file.');
    return `${file}:${stat.size}:${stat.mtimeMs}`;
  }
  async cached(key,extension,generate,lane) {
    const hash=createHash('sha256').update(key).digest('hex');
    if(this.memory.has(hash)){const value=this.memory.get(hash);this.memory.delete(hash);this.memory.set(hash,value);return value;}
    if(this.pending.has(hash))return this.pending.get(hash);
    const task=this.schedule(async()=>{
      const dest=path.join(this.cacheDir,hash+extension);let data;
      try{data=await fs.readFile(dest);}catch(error){if(error.code!=='ENOENT')throw error;data=await generate();await fs.mkdir(this.cacheDir,{recursive:true});await fs.writeFile(dest,data);}
      this.memory.set(hash,data);while(this.memory.size>256)this.memory.delete(this.memory.keys().next().value);
      return data;
    },lane);
    this.pending.set(hash,task);
    try{return await task;}finally{this.pending.delete(hash);}
  }
  async waveform(file){
    const identity=await this.identity(file),peaksPerSecond=240;
    const data=await this.cached(`wave-v1:${identity}`,'.peaks',()=>require('./waveform.cjs').decodePeaks(this.ffmpeg,file),'audio');
    const peaks=new Float32Array(data.length/4);for(let i=0;i<peaks.length;i++)peaks[i]=data.readFloatLE(i*4);
    return {peaksPerSecond,peaks};
  }
  async thumbnails(file,{times,width=128}) {
    if(!Array.isArray(times)||times.length>48||times.some(t=>!Number.isFinite(t)||t<0))throw new Error('Invalid thumbnail times.');
    width=Math.max(32,Math.min(320,Math.round(width/2)*2));
    const identity=await this.identity(file);
    return Promise.all(times.map(async time=>{
      const at=Math.round(time*1000)/1000;
      const data=await this.cached(`thumb-v1:${identity}:${at}:${width}`,'.jpg',async()=>{
        const {stdout}=await exec(this.ffmpeg,['-v','error','-ss',String(at),'-i',file,'-frames:v','1','-an','-vf',`scale=${width}:-2`,'-f','image2pipe','-vcodec','mjpeg','pipe:1'],{encoding:'buffer',maxBuffer:2*1024*1024,timeout:20000});
        if(!stdout.length)throw new Error('No frame at the requested time.');return stdout;
      });
      return {time,url:`data:image/jpeg;base64,${data.toString('base64')}`};
    }));
  }
}
module.exports={TimelineMedia};
