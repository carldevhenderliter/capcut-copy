const {createReadStream} = require('node:fs');
const {stat} = require('node:fs/promises');
const {Readable} = require('node:stream');
const path = require('node:path');
const types = {'.mp4':'video/mp4','.m4v':'video/mp4','.mov':'video/quicktime','.webm':'video/webm','.mkv':'video/x-matroska','.avi':'video/x-msvideo','.mp3':'audio/mpeg','.m4a':'audio/mp4','.aac':'audio/aac','.wav':'audio/wav','.ogg':'audio/ogg','.flac':'audio/flac','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.bmp':'image/bmp'};
// Chromium must know the length and receive a genuine 206 response to seek.
// Forwarding Range through net.fetch(file://...) loses both of those properties.
async function mediaResponse(request, filename) {
  if (!filename) return new Response('Media not found', {status:404});
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  let info;
  try { info = await stat(filename); } catch { return new Response('Media not found', {status:404}); }
  if (!info.isFile()) return new Response('Media not found', {status:404});
  const size=info.size;
  const headers={'Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes','Content-Type':types[path.extname(filename).toLowerCase()]||'application/octet-stream','Content-Length':String(size)};
  const range=request.headers.get('range');
  let start=0,end=size-1,status=200;
  if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    const invalid=()=>new Response(null,{status:416,headers:{...headers,'Content-Range':`bytes */${size}`,'Content-Length':'0'}});
    if(!m||(!m[1]&&!m[2])||size===0)return invalid();
    if(!m[1]){const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return invalid();start=Math.max(0,size-suffix);}
    else{start=Number(m[1]);if(m[2])end=Math.min(Number(m[2]),size-1);}
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end)return invalid();
    status=206;headers['Content-Range']=`bytes ${start}-${end}/${size}`;headers['Content-Length']=String(end-start+1);
  }
  if(request.method==='HEAD'||size===0)return new Response(null,{status,headers});
  // The web stream propagates Chromium cancellation to the file stream when
  // a seek abandons a request. No whole-file buffers, even for multi-GB media.
  const stream=createReadStream(filename,{start,end});
  return new Response(Readable.toWeb(stream),{status,headers});
}
module.exports={mediaResponse};
