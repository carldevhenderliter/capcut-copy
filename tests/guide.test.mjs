import test from 'node:test';
import assert from 'node:assert/strict';
import {guideTransform,centerGuide} from '../src/geometry.js';
import {makeClip,blankProject,validateProject,splitClip} from '../src/model.js';
import {animatedPatch,evaluatedClip} from '../src/keyframes.js';

const a={id:'source',name:'Screen',width:1600,height:900,type:'video',duration:10};
const c=makeClip(a),p={...blankProject(),assets:[a],clips:[c]};
const guide={x:.15,y:.35,width:.2,height:.15};
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
test('guide projects to fitted video pixels and stays on the same source through transforms',()=>{
 const base=guideTransform(c,a,p).projectBox(guide);
 close(base.center.x,480);close(base.center.y,459);
 const moved=guideTransform({...c,x:54,y:-78},a,p).projectBox(guide);
 close(moved.center.x,534);close(moved.center.y,381);
 close(moved.width,base.width);close(moved.height,base.height);
 for(const flipX of [true,false])for(const flipY of [true,false])for(const rotation of [0,35,-90]){
   const clip={...c,x:57,y:304,scale:208,flipX,flipY,rotation,crop:{x:.1,y:.2,width:.6,height:.4}};
   const transform=guideTransform(clip,a,p),box=transform.projectBox(guide);
   const drawn=transform.rectangle(box.points[2],box.points[0]);
   for(const k of Object.keys(guide))close(drawn[k],guide[k]);
   const {x,y}=centerGuide(box.center,p);
   const centered=guideTransform({...clip,x:clip.x+x,y:clip.y+y},a,p).projectBox(guide);
   close(centered.center.x,960);close(centered.center.y,540);
 }
});
test('snaps the rectangle center on either or both axes and preserves other keyframes',()=>{
 for(const [dx,dy,axes] of [[4,33,['x']],[60,-7,['y']],[-5,6,['x','y']],[20,30,[]]]){
   const snap=centerGuide({x:960+dx,y:540+dy},p,8);
   assert.deepEqual(snap.guides.map(g=>g.axis),axes);
   close(snap.x,axes.includes('x')?-dx:0);close(snap.y,axes.includes('y')?-dy:0);
 }
 const animated={...c,keyframes:{x:[{time:0,value:0,easing:'linear'},{time:2,value:100,easing:'linear'}]}};
 const at=evaluatedClip(animated,1);
 const {x,y}=centerGuide(guideTransform(at,a,p).projectBox(guide).center,p);
 const changed=animatedPatch(animated,{x:at.x+x,y:at.y+y},1,p.fps);
 close(evaluatedClip(changed,1).x,480);close(evaluatedClip(changed,2).x,100);
});
test('guide survives project reload and splitting and rejects invalid coordinates',()=>{
 const marked={...c,framingGuide:guide};
 const saved=validateProject(JSON.parse(JSON.stringify({...p,clips:splitClip(marked,3)})));
 assert.deepEqual(saved.clips.map(c=>c.framingGuide),[guide,guide]);
 assert.throws(()=>validateProject({...p,clips:[{...c,framingGuide:{...guide,x:.99}}]}),/guide/);
});
