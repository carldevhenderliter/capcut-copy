const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number.isFinite(value)?value:min));
export function normalizedCrop(value){const x=clamp(value?.x??0,0,.99),y=clamp(value?.y??0,0,.99);return {x,y,width:clamp(value?.width??1,.01,1-x),height:clamp(value?.height??1,.01,1-y)};}
export function cropPreset(ratio,width,height){if(!ratio)return null;const source=width/height,w=Math.min(1,ratio/source),h=Math.min(1,source/ratio);return {x:(1-w)/2,y:(1-h)/2,width:w,height:h};}
export function sourceCrop(crop,width,height){const c=normalizedCrop(crop);const x=Math.min(width-1,Math.round(c.x*width)),y=Math.min(height-1,Math.round(c.y*height));return {x,y,width:Math.max(1,Math.min(width-x,Math.round(c.width*width))),height:Math.max(1,Math.min(height-y,Math.round(c.height*height)))};}
