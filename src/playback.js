/** One playback lifecycle per decoder, independent of React renders. */
export class MediaPlayback {
  constructor(element, onError) {
    this.element=element;
    this.onError=onError;
    this.playRequest=null;
    this.failed=false;
    this.lastProgress=null;
    this.retried=false;
    element.addEventListener('error',()=>this.fail(new Error(element.error?.message || 'The media could not be decoded.')));
  }
  fail(error) {
    if(this.failed||this.disposed)return;
    this.failed=true;
    this.onError?.(error);
  }
  sync(target, {playing, speed, volume}, now=performance.now()) {
    const el=this.element;
    if(this.disposed)return false;
    if(!playing&&!el.paused)el.pause();
    el.playbackRate=speed;
    el.volume=Math.max(0,Math.min(1,volume));
    if(this.failed){
      if(!playing)this.retryOnPlay=true;
      else if(this.retryOnPlay){
        this.retryOnPlay=false;
        this.failed=false;
        this.playRequest=null;
        this.lastProgress=null;
        this.retried=false;
        el.load();
      }
      return false;
    }
    const advanced=!el.seeking&&!el.paused&&el.readyState>=3&&el.currentTime>this.lastPosition+.001;
    if(!playing){
      this.lastProgress=null;
      this.retried=false;
    }else if(this.lastProgress===null||Math.abs(target-this.lastTarget)>.3||advanced){
      if(advanced)this.retried=false;
      this.lastProgress=now;
      this.lastPosition=el.currentTime;
      this.lastTarget=target;
    }else if(now-this.lastProgress>(this.retried?6000:2500)){
      if(this.retried){
        this.fail(new Error('Playback stalled. Check the source file and try playing again.'));
      }else{
        this.retried=true;
        this.lastProgress=now;
        this.lastPosition=target;
        this.playRequest=null;
        el.load();
      }
      return false;
    }
    // Never replace a pending seek: doing that every animation frame prevents
    // the decoder from producing frames or delivering audio.
    if(el.readyState<1||el.seeking)return false;
    const limit=Number.isFinite(el.duration)?Math.max(0,el.duration-.001):Infinity;
    const destination=Math.max(0,Math.min(target,limit));
    // The first animation tick after a cut often lands just past the
    // preloaded frame. Keep it instead of triggering another decoder seek.
    const tolerance=playing ? (el.paused ? .035 : .25) : .01;
    if(Math.abs(el.currentTime-destination)>tolerance){
      this.lastPosition=destination;
      el.currentTime=destination;
      return false;
    }
    if(playing&&el.paused&&!el.ended&&!this.playRequest){
      const request=el.play().catch(error=>{if(this.playRequest===request&&error.name!=='AbortError')this.fail(error);}).finally(()=>{if(this.playRequest===request)this.playRequest=null;});
      this.playRequest=request;
    }
    return el.ended||el.readyState>=(playing?3:2)&&(!playing||!el.paused);
  }
  pause(){this.lastProgress=null;this.retried=false;if(!this.element.paused)this.element.pause();}
  dispose(){this.disposed=true;this.pause();this.element.removeAttribute('src');this.element.load();}
}
