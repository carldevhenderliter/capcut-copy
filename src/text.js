import {setKeyframe} from './keyframes.js';
export const fontChoices=['Arial','Helvetica','Georgia','Times New Roman','Courier New','Verdana','Trebuchet MS','Impact','Avenir','Avenir Next','Menlo','Palatino','Futura','Gill Sans','Baskerville'];
export function textLayout(ctx,c){const fontSize=c.fontSize||80,spacing=c.letterSpacing||0,lineHeight=(c.lineHeight||1.25)*fontSize,padding=c.textBackground?c.textPadding??16:0,stroke=c.textOutline?c.outlineWidth??3:0;ctx.font=`${c.italic?'italic ':''}${c.bold?'700':'400'} ${fontSize}px "${c.fontFamily||'Arial'}"`;ctx.letterSpacing=`${spacing}px`;const lines=(c.text??'Default text').split('\n'),width=Math.max(1,...lines.map(line=>ctx.measureText(line).width)),height=fontSize+(lines.length-1)*lineHeight;return {lines,width:width+2*(padding+stroke),height:height+2*(padding+stroke),contentWidth:width,contentHeight:height,fontSize,lineHeight,padding,stroke};}
export function drawText(ctx,c,w,h){ctx.save();const layout=textLayout(ctx,c),{lines,width,height,contentWidth,lineHeight,stroke}=layout;ctx.textBaseline='middle';ctx.textAlign=c.textAlign||'center';
 if(c.textBackground){ctx.save();ctx.fillStyle=c.backgroundColor||'#000000';ctx.globalAlpha*=Math.max(0,Math.min(1,(c.backgroundOpacity??70)/100));ctx.beginPath();ctx.roundRect(w/2-width/2,h/2-height/2,width,height,Math.min(c.backgroundRadius??8,height/2,width/2));ctx.fill();ctx.restore();}
 if(c.textShadow!==false){ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=4;ctx.shadowOffsetY=2;}
 const x=w/2+(c.textAlign==='left'?-contentWidth/2:c.textAlign==='right'?contentWidth/2:0);ctx.lineJoin='round';ctx.lineWidth=stroke*2;ctx.strokeStyle=c.outlineColor||'#000000';ctx.fillStyle=c.color||'#ffffff';
 // Use a hard stop in the fill rather than drawing words separately.
 // This keeps kerning, alignment, stroke and the text box still.
 let index=0;
 const base=ctx.fillStyle;
 lines.forEach((line,i)=>{
   const y=h/2+(i-(lines.length-1)/2)*lineHeight;
   const measured=ctx.measureText(line).width;
   const left=x-(ctx.textAlign==='center'?measured/2:ctx.textAlign==='right'?measured:0);
   ctx.fillStyle=base;
   if(c.activeWord>=0&&c.caption&&measured>0){
     for(const match of line.matchAll(/\S+/gu)){
       if(index++!==c.activeWord)continue;
       const start=ctx.measureText(line.slice(0,match.index)).width;
       const end=ctx.measureText(line.slice(0,match.index+match[0].length)).width;
       const fill=ctx.createLinearGradient(left+start-1,y,left+end+1,y);
       const inset=1/(Math.max(0,end-start)+2);
       fill.addColorStop(0,base);fill.addColorStop(inset,base);fill.addColorStop(inset,c.wordColor);
       fill.addColorStop(1-inset,c.wordColor);fill.addColorStop(1-inset,base);fill.addColorStop(1,base);
       ctx.fillStyle=fill;
     }
   }
   if(stroke)ctx.strokeText(line,x,y);
   ctx.fillText(line,x,y);
   if(c.underline)ctx.fillRect(left,y+layout.fontSize*.45,measured,Math.max(1,layout.fontSize*.05));
 });
 ctx.restore();
}
export function textAnimation(clip,preset,duration,fps=30){const d=Math.max(1/fps,Math.min(clip.duration,Number(duration)||.5));let c={...clip,keyframes:{...clip.keyframes}};const set=(key,points)=>{delete c.keyframes[key];for(const [time,value]of points)c=setKeyframe(c,key,time,value,fps,'ease-out');};if(preset==='fade-in')set('opacity',[[0,0],[d,clip.opacity]]);if(preset==='fade-out')set('opacity',[[0,clip.opacity],[clip.duration-d,clip.opacity],[clip.duration,0]]);if(preset==='slide-up'){set('y',[[0,clip.y+120],[d,clip.y]]);set('opacity',[[0,0],[d,clip.opacity]]);}if(preset==='pop')set('scale',[[0,1],[d*.7,Math.min(300,clip.scale*1.15)],[d,clip.scale]]);return c;}
