// Shared pixel math: the preview and FFmpeg expressions use the same 0–255 RGB space.
const types={monochrome:'Monochrome',sepia:'Sepia',invert:'Invert',posterize:'Posterize',vignette:'Vignette',duotone:'Duotone',solarize:'Solarize',threshold:'Threshold',grain:'Film grain',scanlines:'Scanlines',pixelate:'Pixelate'};
const clamp=(x,a,b,f=a)=>Number.isFinite(Number(x))?Math.max(a,Math.min(b,Number(x))):f;
function normalized(e){return {...e,amount:clamp(e.amount,0,100,100)/100,levels:Math.round(clamp(e.levels,2,32,6))};}
function activeEffects(c,local){const t=local+(c.keyframeOffset||0);return (c.effects||[]).filter(e=>types[e.type]&&e.enabled!==false&&t>=e.start&&t<e.end).map(normalized);}
function processPixels(data,width,height,effects){for(const e of effects){const a=e.amount,n=e.levels-1,source=e.type==='pixelate'?new Uint8ClampedArray(data):null;for(let i=0;i<data.length;i+=4){const r=data[i],g=data[i+1],b=data[i+2];let rr=r,gg=g,bb=b;
 if(e.type==='monochrome')rr=gg=bb=.2126*r+.7152*g+.0722*b;
 if(e.type==='sepia'){rr=Math.min(255,.393*r+.769*g+.189*b);gg=Math.min(255,.349*r+.686*g+.168*b);bb=Math.min(255,.272*r+.534*g+.131*b);}
 if(e.type==='invert'){rr=255-r;gg=255-g;bb=255-b;}
 if(e.type==='posterize'){rr=Math.round(r/255*n)*255/n;gg=Math.round(g/255*n)*255/n;bb=Math.round(b/255*n)*255/n;}
 if(e.type==='vignette'){const x=(i/4)%width,y=Math.floor(i/4/width),v=Math.max(0,1-((2*(x+.5)/width-1)**2+(2*(y+.5)/height-1)**2)/2);rr=r*v;gg=g*v;bb=b*v;}
 if(e.type==='duotone'){const l=(.2126*r+.7152*g+.0722*b)/255;rr=38+217*l;gg=20+175*l;bb=85-25*l;}
 if(e.type==='solarize'){rr=r>128?255-r:r;gg=g>128?255-g:g;bb=b>128?255-b:b;}
 if(e.type==='threshold')rr=gg=bb=(.2126*r+.7152*g+.0722*b)>=128?255:0;
 if(e.type==='grain'){const x=(i/4)%width,y=Math.floor(i/4/width),noise=((x*13+y*17)%23-11)*3;rr=Math.max(0,Math.min(255,r+noise));gg=Math.max(0,Math.min(255,g+noise));bb=Math.max(0,Math.min(255,b+noise));}
 if(e.type==='scanlines'){const v=Math.floor(i/4/width/4)%2?.5:1;rr=r*v;gg=g*v;bb=b*v;}
 if(e.type==='pixelate'){const x=(i/4)%width,y=Math.floor(i/4/width),j=(Math.floor(y/e.levels)*e.levels*width+Math.floor(x/e.levels)*e.levels)*4;rr=source[j];gg=source[j+1];bb=source[j+2];}
 data[i]=Math.floor(r+(rr-r)*a);data[i+1]=Math.floor(g+(gg-g)*a);data[i+2]=Math.floor(b+(bb-b)*a);
 }}return data;}
function effectFilters(c){return (c.effects||[]).filter(e=>types[e.type]&&e.enabled!==false).map(raw=>{const e=normalized(raw),r='r(X,Y)',g='g(X,Y)',b='b(X,Y)',n=e.levels-1;let rgb=[r,g,b];
 if(e.type==='monochrome')rgb=Array(3).fill(`(.2126*${r}+.7152*${g}+.0722*${b})`);
 if(e.type==='sepia')rgb=[`.393*${r}+.769*${g}+.189*${b}`,`.349*${r}+.686*${g}+.168*${b}`,`.272*${r}+.534*${g}+.131*${b}`].map(v=>`min(255,${v})`);
 if(e.type==='invert')rgb=rgb.map(v=>`255-${v}`);
 if(e.type==='posterize')rgb=rgb.map(v=>`floor(${v}/255*${n}+.5)*255/${n}`);
 if(e.type==='vignette')rgb=rgb.map(v=>`${v}*max(0,1-(pow(2*(X+.5)/W-1,2)+pow(2*(Y+.5)/H-1,2))/2)`);
 if(e.type==='duotone'){const l=`(.2126*${r}+.7152*${g}+.0722*${b})/255`;rgb=[`38+217*(${l})`,`20+175*(${l})`,`85-25*(${l})`];}
 if(e.type==='solarize')rgb=rgb.map(v=>`if(gt(${v},128),255-${v},${v})`);
 if(e.type==='threshold')rgb=Array(3).fill(`if(gte(.2126*${r}+.7152*${g}+.0722*${b},128),255,0)`);
 if(e.type==='grain')rgb=rgb.map(v=>`clip(${v}+(mod(X*13+Y*17,23)-11)*3,0,255)`);
 if(e.type==='scanlines')rgb=rgb.map(v=>`${v}*if(mod(floor(Y/4),2),.5,1)`);
 if(e.type==='pixelate')rgb=['r','g','b'].map(v=>`${v}(floor(X/${e.levels})*${e.levels},floor(Y/${e.levels})*${e.levels})`);
 const enabled=`gte(T+${c.keyframeOffset||0},${Number(e.start)})*lt(T+${c.keyframeOffset||0},${Number(e.end)})`;
 return `format=gbrap,geq=${rgb.map((v,i)=>`${['r','g','b'][i]}='if(${enabled},${[r,g,b][i]}+((${v})-${[r,g,b][i]})*${e.amount},${[r,g,b][i]})'`).join(':')}:a='alpha(X,Y)'`;
 });}
function validateEffects(c){if(c.effects!==undefined&&(!Array.isArray(c.effects)||c.effects.length>20||c.effects.some(e=>!e||!types[e.type]||typeof e.id!=='string'||![e.start,e.end,e.amount].every(Number.isFinite)||e.end<=e.start||e.amount<0||e.amount>100)))throw new Error('Invalid clip effects.');}
module.exports={types,activeEffects,processPixels,effectFilters,validateEffects};
