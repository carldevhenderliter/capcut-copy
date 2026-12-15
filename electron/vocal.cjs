// Shared settings for local processing, project validation, preview, and export.
const bands=[100,300,1000,3000,8000];
const defaults={enhanceSpeech:false,useResemble:false,speechStrength:90,pitchEnabled:false,semitones:0,limiter:false,ceilingDb:-1,eqEnabled:false,eq:[0,0,0,0,0],denoise:false,reduction:12,noiseFloor:-50,trackNoise:true,highpass:false,cutoff:80,lowpass:false,ceiling:12000,deesser:false,deess:40,compressor:false,threshold:-18,ratio:3,attack:10,release:180,makeup:0,gate:false,gateThreshold:-45,gateRelease:150};
const limits={speechStrength:[1,100],semitones:[-12,12],ceilingDb:[-12,0],reduction:[1,40],noiseFloor:[-80,-20],cutoff:[20,400],ceiling:[1500,20000],deess:[0,100],threshold:[-60,0],ratio:[1,20],attack:[.1,200],release:[10,2000],makeup:[0,24],gateThreshold:[-80,-10],gateRelease:[10,2000]};
function settings(value={}){value=value&&typeof value==='object'?value:{};const s={...defaults,eq:bands.map((_,i)=>Math.max(-18,Math.min(18,Number(value.eq?.[i])||0)))};for(const k of Object.keys(defaults)){if(typeof defaults[k]==='boolean')s[k]=value[k]===undefined?defaults[k]:value[k]===true;else if(limits[k]){const [lo,hi]=limits[k];s[k]=Number.isFinite(value[k])?Math.max(lo,Math.min(hi,value[k])):defaults[k];}}return s;}
const studio={highpass:true,cutoff:65,denoise:true,reduction:8,eqEnabled:true,eq:[2,-2,0,2,1],deesser:true,deess:35,compressor:true,threshold:-20,ratio:3,attack:12,release:160,makeup:3,limiter:true,ceilingDb:-1};
const presets={
 enhance:{label:'Enhance speech · Basic',settings:{enhanceSpeech:true}},
 resemble:{label:'Enhance speech · Resemble',settings:{enhanceSpeech:true,useResemble:true}},
 deep:{label:'Deep voice',description:'Lower pitch with a fuller tone.',settings:{pitchEnabled:true,semitones:-3,highpass:true,cutoff:50,eqEnabled:true,eq:[2,0,0,0,-1],limiter:true}},
 studio:{label:'Studio voice',description:'Clean, balanced speech with controlled peaks.',settings:studio},
 deepStudio:{label:'Deep studio',description:'A deeper voice with studio-style cleanup and polish.',settings:{...studio,pitchEnabled:true,semitones:-2.5}},
 radio:{label:'Radio presenter',description:'A lower, more compressed broadcast tone.',settings:{...studio,pitchEnabled:true,semitones:-1.5,eq:[3,-2,1,3,0],threshold:-24,ratio:4,makeup:4}},
 clean:{label:'Clean speech',settings:{highpass:true,denoise:true,reduction:12,deesser:true,deess:35,compressor:true,threshold:-20,ratio:3}},
 warm:{label:'Warm voice',settings:{highpass:true,eqEnabled:true,eq:[3,1,0,-1,-2],compressor:true,ratio:2}},
 clear:{label:'Vocal clarity',settings:{highpass:true,eqEnabled:true,eq:[-2,-3,0,3,2],deesser:true,deess:40}},
 podcast:{label:'Podcast',settings:{highpass:true,denoise:true,reduction:10,eqEnabled:true,eq:[1,-2,1,2,0],deesser:true,compressor:true,threshold:-22,ratio:4,makeup:3,gate:true,gateThreshold:-50}},
 telephone:{label:'Telephone',settings:{highpass:true,cutoff:400,lowpass:true,ceiling:3200,eqEnabled:true,eq:[-12,-6,3,0,-12],compressor:true,ratio:5,threshold:-24}},
};
const gain=db=>Math.pow(10,db/20);
function filters(value){const s=settings(value),f=[];// The speech enhancer returns mono. Preserve its level in both editor channels.
 if(s.enhanceSpeech)f.push('pan=stereo|c0=c0|c1=c0');
 if(s.highpass)f.push(`highpass=f=${s.cutoff}:p=2`);if(s.lowpass)f.push(`lowpass=f=${s.ceiling}:p=2`);if(s.denoise)f.push(`afftdn=nr=${s.reduction}:nf=${s.noiseFloor}:tn=${+s.trackNoise}:gs=6`);if(s.pitchEnabled&&s.semitones){const rate=Math.round(48000*Math.pow(2,s.semitones/12));f.push('aresample=48000',`asetrate=${rate}`,'aresample=48000',`atempo=${48000/rate}`);}if(s.gate)f.push(`agate=threshold=${gain(s.gateThreshold)}:ratio=4:attack=5:release=${s.gateRelease}:range=0.01`);if(s.eqEnabled)s.eq.forEach((g,i)=>{if(g)f.push(`equalizer=f=${bands[i]}:t=q:w=1:g=${g}`);});if(s.deesser)f.push(`deesser=i=${s.deess/100}:m=0.5:f=0.5`);if(s.compressor)f.push(`acompressor=threshold=${gain(s.threshold)}:ratio=${s.ratio}:attack=${s.attack}:release=${s.release}:makeup=${gain(s.makeup)}`);if(s.limiter)f.push(`alimiter=limit=${gain(s.ceilingDb)}:attack=5:release=80:level=0:latency=1`);return f;}
function activeRender(c,a){const v=c.vocal,r=v?.render;return v&&!v.bypass&&r&&!r.missing&&!r.stale&&r.sourceAssetId===a?.id&&r.sourcePath===a?.path&&(r.sourceRevision||0)===(a?.revision||0)?r:null;}
function needsRender(c,a){return !!c.vocal&&!c.vocal.bypass&&filters(c.vocal.settings).length>0&&!activeRender(c,a);}
function validate(c){if(!c.vocal)return;const v=c.vocal;if(!v.settings||typeof v.settings!=='object'||Object.entries(settings(v.settings)).some(([k,value])=>Object.hasOwn(v.settings,k)&&(Array.isArray(value)?!Array.isArray(v.settings[k])||v.settings[k].length!==value.length||value.some((n,i)=>n!==v.settings[k][i]):value!==v.settings[k])))throw new Error('Invalid vocal filter settings.');const r=v.render;if(r&&(!/^[a-f0-9]{64}$/.test(r.key)||typeof r.path!=='string'||typeof r.sourcePath!=='string'||typeof r.sourceAssetId!=='string'))throw new Error('Invalid processed vocal audio.');}
module.exports={bands,defaults,limits,settings,presets,filters,activeRender,needsRender,validate};
