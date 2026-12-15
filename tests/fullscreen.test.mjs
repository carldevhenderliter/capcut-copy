import test from 'node:test';
import assert from 'node:assert/strict';
import {configurePermissions} from '../electron/permissions.cjs';
import {shortcutAction,validShortcutOverrides,commandsFor} from '../src/commands.js';

test('fullscreen is scoped to the editor and does not enable camera or other permissions',()=>{
 let check,request;
 const editor={session:{setPermissionCheckHandler:f=>check=f,setPermissionRequestHandler:f=>request=f}};
 configurePermissions(editor);
 function allowed(permission,details={},contents=editor){
  let result;
  request(contents,permission,v=>result=v,{isMainFrame:true,...details});
  return result;
 }
 assert.equal(check(editor,'fullscreen','',{}),true);
 assert.equal(allowed('fullscreen'),true);
 assert.equal(allowed('fullscreen',{isMainFrame:false}),false);
 assert.equal(allowed('fullscreen',{},{}),false);
 assert.equal(allowed('media',{mediaTypes:['audio']}),true);
 assert.equal(allowed('media',{mediaTypes:['video','audio']}),false);
 assert.equal(allowed('notifications'),false);
});
test('F toggles fullscreen unless already assigned to a custom command',()=>{
 assert.equal(shortcutAction({key:'f'}),'fullscreenPreview');
 const prior=commandsFor(validShortcutOverrides({split:'F',bladeTool:'S'}));
 assert.equal(shortcutAction({key:'f'},prior),'split');
 assert.equal(shortcutAction({key:'s'},prior),'bladeTool');
});
