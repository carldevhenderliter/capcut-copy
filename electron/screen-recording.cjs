const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {execFile}=require('node:child_process');
const exec=require('node:util').promisify(execFile);

// Each take has one writer. The renderer receives an opaque token, never a
// writable path. Long recordings stay on disk even if the renderer crashes.
class ScreenTakes {
  constructor({directory,ffmpeg,importPaths}){
    Object.assign(this,{directory,ffmpeg,importPaths});
    this.active=null;
  }
  async start(){
    if(this.active)throw Error('A screen recording is already in progress.');
    const id=randomUUID(),stamp=new Date().toISOString().slice(0,19).replace(/[T:]/g,'-');
    const base=path.join(this.directory,'Screen '+stamp+' '+id.slice(0,6));
    const take=this.active={id,source:base+'.capture.webm',output:base+'.webm',size:0,pending:Promise.resolve()};
    try{
      await fs.mkdir(this.directory,{recursive:true});
      take.handle=await fs.open(take.source,'wx',0o600);
      return id;
    }catch(e){this.active=null;throw e;}
  }
  get(id){
    const t=this.active;
    if(!t||t.id!==id||!t.handle||t.closing)throw Error('This screen recording is no longer active.');
    return t;
  }
  write(id,bytes){
    const t=this.get(id);
    if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>16*1024*1024)throw Error('Invalid recording chunk.');
    t.pending=t.pending.then(async()=>{
      await t.handle.writeFile(bytes);
      t.size+=bytes.byteLength;
    });
    return t.pending;
  }
  async end(id,cancel=false){
    const t=this.get(id);t.closing=true;
    try{
      try{await t.pending;}finally{await t.handle.close();}
      if(!t.size||cancel){
        if(!t.size)await fs.unlink(t.source);
        if(cancel)return null;
        throw Error('No video arrived. Choose a visible screen or window and try again.');
      }
      // MediaRecorder streams have no final index. Remux without recompressing
      // so both Chromium and the export pipeline can seek immediately.
      await exec(this.ffmpeg,['-nostdin','-v','error','-n','-i',t.source,'-map','0:v:0','-map','0:a:0?','-c','copy','-f','webm',t.output]);
      const [asset]=await this.importPaths([t.output]);
      if(!asset||asset.type!=='video'||!asset.width||!(asset.duration>0))throw Error('Could not read the screen recording.');
      await fs.unlink(t.source).catch(()=>{});
      return asset;
    }catch(e){
      if(t.size)throw Error('Could not finish the take. The original capture is in '+this.directory+'. '+e.message);
      throw e;
    }finally{this.active=null;}
  }
}
module.exports={ScreenTakes};
