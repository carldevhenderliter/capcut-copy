import test from 'node:test';import assert from 'node:assert/strict';
import {defaultWorkspace,workspaceSizes,resizeWorkspace} from '../src/workspace.js';
test('workspace resizing preserves usable panels at limits and smaller windows',()=>{
 for(const width of [1040,1500,2500])for(const axis of ['media','inspector','timeline'])for(const delta of [-10000,-50,50,10000]){
  const next=resizeWorkspace(defaultWorkspace,axis,delta,width,800),s=workspaceSizes(next,width,800);
  assert.ok(s.media>=280);assert.ok(s.inspector>=270);assert.ok(s.width-s.media-s.inspector>=309.99);assert.ok(s.timeline>=230);assert.ok(s.height-s.timeline>=280);
 }
 const s=workspaceSizes({media:NaN,timeline:'bad'},1500,900);assert.ok(Object.values(s).every(Number.isFinite));
});
