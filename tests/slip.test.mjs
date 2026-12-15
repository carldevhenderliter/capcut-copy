import test from 'node:test';
import assert from 'node:assert/strict';
import {blankProject,makeClip} from '../src/model.js';
import {prepareSlip} from '../src/slip.js';
import {commandsFor,shortcutAction,validShortcutOverrides} from '../src/commands.js';
const a={type:'video',id:'a',duration:12,name:'Recording'};
const c={...makeClip(a,4),duration:3,in:2,id:'video',linkId:'pair',groupId:'group',keyframeOffset:2};
const peer={...c,id:'audio',type:'audio',track:2,in:1,speed:2};
const neighbor={...c,id:'other',start:7,linkId:null};
const p={...blankProject(),magneticMain:true,assets:[a],clips:[c,peer,neighbor]};
test('slip changes only source in, keeping placement, keyframes, neighbors and linked sync',()=>{
 const edit=prepareSlip(p,c);
 assert.deepEqual(edit.at(-15).project.clips,[{...c,in:2.5},{...peer,in:2},neighbor]);
 assert.deepEqual(edit.at(15).project.clips,[{...c,in:1.5},{...peer,in:0},neighbor]);
 assert.equal(edit.at(0).project,p);
 assert.equal(c.in,2);
});
test('slip stops at the nearest linked media limit and honors linked selection',()=>{
 const edit=prepareSlip(p,c);
 assert.equal(edit.at(450).clip.in,1.5);
 assert.equal(edit.at(-450).clip.in,4.5);
 const next=prepareSlip({...p,linkedSelection:false},c).at(-450);
 assert.equal(next.clip.in,9);
 assert.equal(next.project.clips[1],peer);
 assert.equal(prepareSlip(next.project,next.clip).at(-1).project,next.project);
});
test('locked tracks, missing footage, stills and clips without handles are protected',()=>{
 assert.match(prepareSlip({...p,tracks:[{},{},{locked:true}]},c).error,/Unlock/);
 assert.match(prepareSlip({...p,assets:[]},c).error,/Relink/);
 assert.match(prepareSlip(p,{...c,type:'image'}).error,/Select/);
 const full=makeClip(a);
 assert.match(prepareSlip({...p,clips:[full]},full).error,/Trim/);
});
test('arrow nudges preserve one-second seek and existing custom shortcuts',()=>{
 assert.equal(shortcutAction({key:'ArrowLeft',altKey:true}),'slipLeft');
 assert.equal(shortcutAction({key:'ArrowRight',altKey:true}),'slipRight');
 assert.equal(shortcutAction({key:'ArrowRight',shiftKey:true}),'forwardSecond');
 const keys=commandsFor(validShortcutOverrides({split:'S',marker:'Alt+ArrowLeft'}));
 assert.equal(shortcutAction({key:'ArrowLeft',altKey:true},keys),'marker');
 assert.equal(shortcutAction({key:'s'},keys),'split');
});
test('slider spans the shared range and reaches fractional source limits',()=>{
 const edit=prepareSlip(p,c);
 assert.equal(edit.position,75);
 assert.equal(edit.maximum,90);
 assert.equal(edit.at(-edit.position).project.clips[1].in,6);
 assert.equal(edit.at(edit.maximum-edit.position).project.clips[1].in,0);
 const cut={...c,in:.017,duration:11.95};
 const partial=prepareSlip({...p,clips:[cut]},cut);
 assert.equal(partial.position,1);
 assert.equal(partial.maximum,2);
 assert.equal(partial.at(1).clip.in,0);
 assert.equal(partial.at(-1).clip.in+cut.duration,12);
});
