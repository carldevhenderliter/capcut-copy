import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {MediaPlayback} from '../src/playback.js';
const {mediaResponse}=createRequire(import.meta.url)('../electron/media-response.cjs');

test('media responses support ranged reads, suffixes, HEAD, and unsatisfiable ranges',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'capcut-range-'));const file=path.join(dir,'video.mp4');await fs.writeFile(file,'0123456789');
 const request=(range,method='GET')=>new Request('https://asset/test',{method,headers:range?{Range:range}:{}});
 try{
  const partial=await mediaResponse(request('bytes=3-6'),file);assert.equal(partial.status,206);assert.equal(partial.headers.get('Content-Range'),'bytes 3-6/10');assert.equal(partial.headers.get('Content-Length'),'4');assert.equal(partial.headers.get('Accept-Ranges'),'bytes');assert.equal(await partial.text(),'3456');
  const tail=await mediaResponse(request('bytes=-3'),file);assert.equal(await tail.text(),'789');
  const open=await mediaResponse(request('bytes=7-'),file);assert.equal(await open.text(),'789');
  const head=await mediaResponse(request(null,'HEAD'),file);assert.equal(head.headers.get('Content-Length'),'10');assert.equal(await head.text(),'');
  const invalid=await mediaResponse(request('bytes=10-'),file);assert.equal(invalid.status,416);assert.equal(invalid.headers.get('Content-Range'),'bytes */10');
  // Sparse file: verifies offsets above 32-bit limits without allocating GBs.
  const handle=await fs.open(file,'w');const offset=3_485_347_670;await handle.write(Buffer.from('ending'),0,6,offset);await handle.close();
  const large=await mediaResponse(request(`bytes=${offset}-`),file);assert.equal(large.status,206);assert.equal(await large.text(),'ending');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

function fakeMedia(){let currentTime=0;return{readyState:0,seeking:false,paused:true,ended:false,duration:120,seekCount:0,playCount:0,addEventListener(){},get currentTime(){return currentTime;},set currentTime(value){currentTime=value;this.seeking=true;this.seekCount++;},play(){this.playCount++;this.paused=false;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){},load(){}};}
test('playback waits for metadata and seek completion instead of continually restarting seeks',async()=>{
 const el=fakeMedia(),controller=new MediaPlayback(el);const options={playing:true,speed:1,volume:1};
 assert.equal(controller.sync(10,options),false);assert.equal(el.seekCount,0);
 el.readyState=4;assert.equal(controller.sync(10,options),false);assert.equal(el.seekCount,1);
 for(let i=0;i<60;i++)controller.sync(10+i/30,options);
 assert.equal(el.seekCount,1);assert.equal(el.playCount,0);
 el.seeking=false;assert.equal(controller.sync(10,options),true);assert.equal(el.playCount,1);assert.equal(el.volume,1);
 controller.sync(10,{...options,playing:false});assert.equal(el.paused,true);
});
test('playback failures are reported once instead of silently retrying forever',async()=>{
 const el=fakeMedia();el.readyState=4;el.play=()=>Promise.reject(new Error('Unsupported codec'));const errors=[];const c=new MediaPlayback(el,e=>errors.push(e.message));const options={playing:true,speed:1,volume:1};
 c.sync(0,options);await new Promise(resolve=>setImmediate(resolve));c.sync(0,options);assert.deepEqual(errors,['Unsupported codec']);
});

test('stalled audio reloads once at the edit point, then allows a manual retry',()=>{
 const el=fakeMedia(),errors=[],c=new MediaPlayback(el,e=>errors.push(e.message));
 const options={playing:true,speed:1,volume:1};
 let loads=0;
 el.load=()=>{loads++;el.readyState=0;el.paused=true;};
 for(const now of [0,2499])assert.equal(c.sync(42,options,now),false);
 assert.equal(loads,0);
 c.sync(42,options,2600);
 assert.equal(loads,1);
 el.readyState=4;
 c.sync(42,options,2700);
 assert.equal(el.currentTime,42);
 el.seeking=false;
 for(const now of [2750,2800,8500])c.sync(42,options,now);
 assert.deepEqual(errors,[]);
 for(const now of [8601,11000])c.sync(42,options,now);
 assert.equal(errors.length,1);
 assert.match(errors[0],/stalled/);
 assert.equal(loads,1);
 c.sync(42,{...options,playing:false},12000);
 c.sync(42,options,13000);
 assert.equal(loads,2);
 el.readyState=4;
 assert.equal(c.sync(42,options,13100),true);
});

test('preloaded audio, advancing playback and retired decoders never trigger recovery',()=>{
 const el=fakeMedia(),errors=[],c=new MediaPlayback(el,e=>errors.push(e.message));
 let loads=0;
 el.load=()=>loads++;
 const options={playing:false,speed:1,volume:1};
 for(const now of [0,6000,14000])c.sync(0,options,now);
 options.playing=true;el.readyState=4;
 for(let i=0;i<10;i++){
  el.currentTime=i*.1;el.seeking=false;
  assert.equal(c.sync(el.currentTime,options,15000+i*2000),true);
 }
 assert.equal(loads,0);
 c.dispose();
 c.fail(new Error('Delayed error'));
 c.sync(0,options,50000);
 assert.equal(loads,1);
 assert.deepEqual(errors,[]);
});

import {visualWindow} from '../src/visual-playback.js';
test('only active layers and the next two nearby sources of each kind are prepared',()=>{
 const clips=Array.from({length:60},(_,i)=>({type:'video',id:i,start:i,duration:1}));
 clips.push({id:'overlap',type:'video',start:.7,duration:.6},
  ...[1,2,3].map(start=>({id:'image'+start,type:'image',start,duration:1})),
  {id:'audio',type:'audio',start:0,duration:60},
  {id:'disabled',type:'video',disabled:true,start:0,duration:60});
 const at=t=>visualWindow(clips,t).map(c=>c.id);
 assert.deepEqual(at(.8),[0,'overlap',1,2,'image1','image2']);
 assert.deepEqual(at(1),[1,'overlap','image1',2,3,'image2','image3']);
 assert.deepEqual(at(45),[45,46,47]);
 assert.deepEqual(at(0),[0,'overlap',1,'image1','image2']);
 assert.deepEqual(visualWindow([clips[12]],0),[]);
});

test('a prepared source can start just after the cut without another seek, but scrubbing remains precise',()=>{
 const el=fakeMedia(),controller=new MediaPlayback(el);
 el.readyState=4;
 const options={playing:false,speed:1,volume:0};
 controller.sync(1.3,options);
 el.seeking=false;
 assert.equal(controller.sync(1.3,options),true);
 assert.equal(controller.sync(1.317,{...options,playing:true}),true);
 assert.equal(el.playCount,1);
 assert.equal(el.seekCount,1);
 assert.equal(controller.sync(1.317,options),false);
 assert.equal(el.seekCount,2);
});
