import React from 'react';
import {FlipHorizontal2,FlipVertical2,RotateCcw} from 'lucide-react';
import {normalizedCrop,cropPreset} from './crop.js';
export default function CropControls({clip,asset,onChange,NumberField}){
 const crop=normalizedCrop(clip.crop),presets=[['16:9',16/9],['9:16',9/16],['1:1',1],['4:3',4/3],['2.35:1',2.35]];
 const presetValue=!clip.crop?'original':presets.find(([,ratio])=>{const preset=cropPreset(ratio,asset?.width||1920,asset?.height||1080);return Object.keys(crop).every(k=>Math.abs(crop[k]-preset[k])<1e-6);})?.[1]??'custom';
 return <section className="crop-controls"><div className="section-title"><b>Crop & flip</b><button className="icon-button" aria-label="Reset crop and flip" onClick={()=>onChange({crop:null,flipX:false,flipY:false})}><RotateCcw size={14}/></button></div>
 <label className="number-field"><span>Crop preset</span><select aria-label="Crop preset" value={presetValue} onChange={e=>onChange({crop:cropPreset(Number(e.target.value),asset?.width||1920,asset?.height||1080)})}><option value="original">Original</option><option value="custom" disabled>Freeform</option>{presets.map(([label,value])=><option key={label} value={value}>{label}</option>)}</select></label>
 <div className="crop-fields">{[['Left','x',100-crop.width*100],['Top','y',100-crop.height*100],['Width','width',(1-crop.x)*100],['Height','height',(1-crop.y)*100]].map(([label,key,max])=><NumberField key={key} label={`Crop ${label.toLowerCase()}`} value={crop[key]*100} suffix="%" min={['width','height'].includes(key)?1:0} max={max} step={.1} onChange={value=>onChange({crop:normalizedCrop({...crop,[key]:value/100})})}/>)}</div>
 <div className="align-buttons"><button title="Flip horizontally" aria-label="Flip horizontally" aria-pressed={!!clip.flipX} className={clip.flipX?'active':''} onClick={()=>onChange({flipX:!clip.flipX})}><FlipHorizontal2 size={16}/></button><button title="Flip vertically" aria-label="Flip vertically" aria-pressed={!!clip.flipY} className={clip.flipY?'active':''} onClick={()=>onChange({flipY:!clip.flipY})}><FlipVertical2 size={16}/></button></div></section>;
}
