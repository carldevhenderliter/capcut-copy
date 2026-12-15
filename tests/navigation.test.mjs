import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTimecode,zoomScrollLeft,edgeVelocity} from '../src/navigation.js';
test('timecode seeks frame boundaries and rejects invalid fields',()=>{
 assert.equal(parseTimecode('01:02:03:15'),3723.5);assert.equal(parseTimecode('02:03.5'),123.5);assert.equal(parseTimecode('1.5',60),1.5);assert.equal(parseTimecode('00:00:00:59',60),59/60);
 for(const value of ['','-1','00:60:00:00','00:00:00:30','a','1:2:3:4:5','1:90'])assert.equal(parseTimecode(value),null,value);
});
test('zoom holds the requested source time at the same screen position',()=>{
 for(const anchor of [80,400,1000]){const left=zoomScrollLeft(500,45,90,anchor);assert.equal((500+anchor-80)/45,(left+anchor-80)/90);}
 assert.equal(zoomScrollLeft(0,45,.01,80),0);
});
test('edge scrolling accelerates near edges and stops in the center',()=>{
 assert.equal(edgeVelocity(500,80,1000),0);assert.ok(edgeVelocity(90,80,1000)<0);assert.ok(edgeVelocity(980,80,1000)>0);assert.equal(edgeVelocity(2000,80,1000),900);
});
