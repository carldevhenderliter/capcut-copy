import fs from 'node:fs/promises';
import path from 'node:path';

export const filtered = name=>!['.DS_Store','__pycache__'].includes(path.basename(name)) && !path.basename(name).startsWith('._') && !name.endsWith('.pyc');

export async function installResources(resources,dist,metadata){
  const {version}=metadata;
  await fs.rm(path.join(resources,'default_app.asar'),{force:true});
  const copy = (from,to)=>fs.cp(from,path.join(resources,to),{recursive:true,filter:filtered});
  await copy('build/icon.png','icon.png');
  for(const file of ['ggml-base.bin','LICENSE','README.md']) await copy('models/'+file,'models/'+file);
  for(const file of ['LICENSE','LICENSES.chromium.html']) await copy(path.join(dist,file),'licenses/electron/'+file);
  for(const name of ['react','react-dom','scheduler','lucide-react']) await copy('node_modules/'+name+'/LICENSE','licenses/'+name+'/LICENSE');
  for(const item of ['enhance.py','resemble_voice.py','models/resemble-stage2.pt','vendor/resemble_enhance','dist','electron','src/model.js','src/commands.js','src/keyframes.js'])
    await copy(item,'app/'+item);
  const {name,productName,type,main} = metadata;
  await fs.writeFile(path.join(resources,'app/package.json'),JSON.stringify({name,productName,version,type,main}));
}
