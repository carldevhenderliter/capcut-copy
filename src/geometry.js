import {sourceCrop} from './crop.js';
const rotate=(p,r)=>({x:p.x*Math.cos(r)-p.y*Math.sin(r),y:p.x*Math.sin(r)+p.y*Math.cos(r)});
export function clipGeometry(c,asset,project,textSize){
 let width=asset?.width||project.width,height=asset?.height||project.height;
 if(c.type==='text'){width=textSize?.width||Math.max(1,...(c.text||'Text').split('\n').map(s=>s.length))*(c.fontSize||80)*.6;height=textSize?.height||(c.text||'Text').split('\n').length*(c.fontSize||80)*1.25;}
 else{const crop=sourceCrop(c.crop,width,height);width=crop.width;height=crop.height;const fit=Math.min(project.width/width,project.height/height);width*=fit;height*=fit;}
 width*=c.scale/100;height*=c.scale/100;
 const center={x:project.width/2+c.x,y:project.height/2+c.y},rotation=c.rotation*Math.PI/180;
 const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>{const p=rotate({x:x*width/2,y:y*height/2},rotation);return {x:center.x+p.x,y:center.y+p.y};});
 return {center,width,height,rotation,points,left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),top:Math.min(...points.map(p=>p.y)),bottom:Math.max(...points.map(p=>p.y))};
}
export function containsPoint(g,p){const local=rotate({x:p.x-g.center.x,y:p.y-g.center.y},-g.rotation);return Math.abs(local.x)<=g.width/2&&Math.abs(local.y)<=g.height/2;}
export function resizeCorner(c,g,index,point,project){
 const anchor=g.points[(index+2)%4],original=g.points[index],v={x:original.x-anchor.x,y:original.y-anchor.y};
 const f=((point.x-anchor.x)*v.x+(point.y-anchor.y)*v.y)/(v.x*v.x+v.y*v.y);
 const scale=Math.max(1,Math.min(300,c.scale*f)),factor=scale/c.scale;
 return {scale,x:anchor.x+v.x*factor/2-project.width/2,y:anchor.y+v.y*factor/2-project.height/2};
}
export function snapTranslation(geometry,targets,threshold){
 const own={x:[geometry.left,geometry.center.x,geometry.right],y:[geometry.top,geometry.center.y,geometry.bottom]},result={x:0,y:0,guides:[]};
 for(const axis of ['x','y']){let distance=threshold,chosen=null;for(const target of targets[axis])for(const value of own[axis]){const delta=target-value;if(Math.abs(delta)<distance){distance=Math.abs(delta);result[axis]=delta;chosen=target;}}if(chosen!==null)result.guides.push({axis,position:chosen});}
 return result;
}

// Store the guide in the original source's coordinate system. Reproject it
// from the current transform every frame, including animated properties.
export function guideTransform(clip,asset,project){
 const g=clipGeometry(clip,asset,project);
 const w=asset?.width||project.width,h=asset?.height||project.height;
 const crop=sourceCrop(clip.crop,w,h),sx=clip.flipX?-1:1,sy=clip.flipY?-1:1;
 function toSource(point){
   const p=rotate({x:point.x-g.center.x,y:point.y-g.center.y},-g.rotation);
   const clamp=v=>Math.max(0,Math.min(1,v));
   return {x:(crop.x+clamp(.5+sx*p.x/g.width)*crop.width)/w,
           y:(crop.y+clamp(.5+sy*p.y/g.height)*crop.height)/h};
 }
 function toPreview(x,y){
   const p=rotate({x:((x*w-crop.x)/crop.width-.5)*sx*g.width,
                   y:((y*h-crop.y)/crop.height-.5)*sy*g.height},g.rotation);
   return {x:g.center.x+p.x,y:g.center.y+p.y};
 }
 function rectangle(start,end){
   const a=toSource(start),b=toSource(end);
   return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)};
 }
 function projectBox({x,y,width,height}){
   return {points:[toPreview(x,y),toPreview(x+width,y),toPreview(x+width,y+height),toPreview(x,y+height)],
     center:toPreview(x+width/2,y+height/2),width:width*w*g.width/crop.width,height:height*h*g.height/crop.height};
 }
 return {rectangle,projectBox};
}

// A marked area replaces the layer bounds as the alignment target.
// Distances and guide positions here are in project pixels.
export function centerGuide(center,project,threshold=Infinity){
 const result={x:0,y:0,guides:[]};
 for(const axis of ['x','y']){
   const position=(axis==='x'?project.width:project.height)/2;
   const delta=position-center[axis];
   if(Math.abs(delta)>threshold)continue;
   result[axis]=delta;
   result.guides.push({axis,position});
 }
 return result;
}
