import test from 'node:test';
import assert from 'node:assert/strict';
import {blankProject,makeClip} from '../src/model.js';
import {defaultTracks,trimLinkedClips,moveClips} from '../src/editing.js';
import {alignedGuide,cutPoints,dragSnapper,snapPosition} from '../src/snapping.js';

const asset={type:'video',duration:60,id:'source'};
const clip=(id,start,duration,track,extra={})=>({...makeClip(asset,start,track),id,duration,in:2,...extra});
const a=clip('a',2,3,0),b=clip('b',4,4,1),c=clip('c',8,1.255,1);
const p={...blankProject(),assets:[asset],tracks:defaultTracks,clips:[a,b,c],markers:[{id:'marker',time:15}]};

test('index keeps all stationary cuts including locked tracks, boundaries and markers',()=>{
 const q={...p,tracks:defaultTracks.map(t=>({...t,locked:t.main}))};
 assert.deepEqual(cutPoints(q,new Set(['a']),14),[0,4,8,c.start+c.duration,14,15]);
 const points=cutPoints(q);
 for(const target of [0,2,4,5,8,c.start+c.duration,15])assert.equal(snapPosition(points,target+.04,45).target,target);
});
test('both ends snap to exact cut times at fit and high zoom without a seconds cap',()=>{
 const find=dragSnapper(p,a,[a],null,12);
 assert.equal(find(6.04,100).anchor.side,'left');
 assert.equal(find(3.03,100).anchor.side,'right');
 const hit=find(4.24,180);
 assert.equal(alignedGuide(moveClips(p,['a'],hit.delta),hit),c.start+c.duration);
 assert.equal(find(3.12,100),null);
 assert.equal(snapPosition([5],6.3,5).target,5);
 assert.equal(snapPosition([5],6.7,5),null);
 assert.equal(snapPosition([5],5.04,180).target,5);
 assert.equal(snapPosition([5],5.06,180),null);
});
test('left and right trims respect valid source length, neighboring clips and minimum duration',()=>{
 for(const [side,delta,target] of [['left',1.95,4],['right',2.95,8]]){
   const hit=dragSnapper(p,a,[a],side,13)(delta,45);
   const result=trimLinkedClips(p,a.id,side,hit.delta);
   assert.equal(alignedGuide(result,hit),target);
   if(side==='left')assert.equal(result.clips[0].in,4);
 }
 const limited={...p,assets:[{...asset,duration:7}]};
 assert.equal(dragSnapper(limited,a,[a],'right',13)(2.98,45),null);
 assert.equal(dragSnapper(p,b,[b],'right',13)(1.25,45),null);
 assert.equal(dragSnapper(p,a,[a],'left',5)(3,45),null);
});
test('group edges are excluded only while they move, linked trim follows a shared offset',()=>{
 const one={...a,groupId:'g',linkId:'l'},two={...b,groupId:'g'},audio=clip('audio',2,3,2,{linkId:'l',type:'audio'});
 const q={...p,clips:[one,two,audio]};
 assert.equal(dragSnapper(q,one,q.clips,null,20)(2,45),null);
 const hit=dragSnapper(q,one,q.clips,'left',20)(2.04,45);
 assert.equal(hit.target,4);
 assert.deepEqual(trimLinkedClips(q,one.id,'left',hit.delta).clips.map(c=>c.start),[4,4,4]);
});
test('blade uses valid interior cuts, drop matches either edge and no guide is shown for a blocked placement',()=>{
 assert.equal(snapPosition([0,3,3.02],3,45,0,3.01,7).target,3.02);
 assert.equal(snapPosition([5],2.04,45,3).delta,2);
 const hit=dragSnapper(p,a,[a],null,12)(3,45);
 assert.equal(alignedGuide(p,hit),null);
});
