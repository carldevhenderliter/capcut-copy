import test from 'node:test';import assert from 'node:assert/strict';
import {commands,commandsFor,eventChord,shortcutAction,shortcutErrors,validShortcutOverrides} from '../src/commands.js';
test('CapCut defaults and custom mappings route consistently',()=>{
 assert.equal(shortcutAction({key:'a'}),'selectionTool');assert.equal(shortcutAction({key:'p'}),'magnetic');assert.equal(shortcutAction({key:'~',shiftKey:true}),'linkedSelection');assert.equal(shortcutAction({key:'+',metaKey:true,shiftKey:true}),'zoomIn');
 const custom=commandsFor({split:'Mod+J'});assert.equal(shortcutAction({key:'j',metaKey:true},custom),'split');assert.equal(shortcutAction({key:'b',metaKey:true},custom),undefined);assert.equal(eventChord({key:'Shift',shiftKey:true}),null);
});
test('shortcut settings reject conflicts, system keys and malformed values',()=>{
 assert.deepEqual(shortcutErrors({}),{});const conflict=shortcutErrors({split:'Mod+C'});assert.ok(conflict.split&&conflict.copy);
 assert.ok(shortcutErrors({split:'Mod+Q'}).split);assert.ok(shortcutErrors({split:'Escape'}).split);assert.deepEqual(validShortcutOverrides({split:123}),{});
 assert.deepEqual(validShortcutOverrides({split:'Mod+J',unknown:'K'}),{split:'Mod+J'});assert.equal(commandsFor({split:null}).find(c=>c.id==='split').key,null);
});
test('C toggles preview captions and respects custom shortcuts and copy',()=>{
 assert.equal(shortcutAction({key:'c'}),'previewCaptions');
 assert.equal(shortcutAction({key:'c',metaKey:true}),'copy');
 const list=commandsFor(validShortcutOverrides({split:'S',bladeTool:'C'}));
 assert.equal(shortcutAction({key:'c'},list),'bladeTool');
 assert.equal(shortcutAction({key:'s'},list),'split');
 assert.equal(list.find(c=>c.id==='previewCaptions').key,null);
});
