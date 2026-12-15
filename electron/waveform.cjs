const {spawn}=require('node:child_process');
// Keep both channels while measuring peaks: a mono downmix can cancel audio
// whose left and right channels have opposite polarity.
function decodePeaks(ffmpeg,file,{sampleRate=24000,peaksPerSecond=240}={}) {
  return new Promise((resolve,reject)=>{
    const proc=spawn(ffmpeg,['-v','error','-i',file,'-vn','-map','0:a:0','-ac','2','-ar',String(sampleRate),'-f','f32le','pipe:1']);
    const samplesPerPeak=sampleRate/peaksPerSecond,peaks=[];
    let carry=Buffer.alloc(0),frame=0,bucket=0,peak=0,stderr='';
    proc.stdout.on('data',chunk=>{
      const bytes=carry.length?Buffer.concat([carry,chunk]):chunk,end=bytes.length-bytes.length%8;
      for(let i=0;i<end;i+=8){
        const next=Math.floor(frame/samplesPerPeak);
        if(next!==bucket){peaks.push(peak);peak=0;bucket=next;}
        peak=Math.max(peak,Math.abs(bytes.readFloatLE(i)),Math.abs(bytes.readFloatLE(i+4)));frame++;
      }
      carry=Buffer.from(bytes.subarray(end));
    });
    proc.stderr.on('data',data=>{stderr=(stderr+data).slice(-1000);});
    proc.on('error',reject);
    proc.on('close',code=>{
      if(code!==0)return reject(new Error('Waveform analysis failed: '+stderr));
      if(frame)peaks.push(peak);
      const output=Buffer.alloc(peaks.length*4);peaks.forEach((value,i)=>output.writeFloatLE(Number.isFinite(value)?value:0,i*4));resolve(output);
    });
  });
}
module.exports={decodePeaks};
