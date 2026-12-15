import {useEffect,useRef,useState} from 'react';

export function useFullscreen(total,playing,notify){
  const panel=useRef(null);
  const [active,setActive]=useState(false);
  const [idle,setIdle]=useState(false);
  useEffect(()=>{
    const changed=()=>{
      const entered=document.fullscreenElement===panel.current;
      setActive(entered);
      if(entered)panel.current.focus({preventScroll:true});
    };
    document.addEventListener('fullscreenchange',changed);
    return ()=>document.removeEventListener('fullscreenchange',changed);
  },[]);
  useEffect(()=>{
    setIdle(false);
    if(!active||!playing)return;
    let timer;
    const wake=()=>{
      clearTimeout(timer);
      setIdle(false);
      timer=setTimeout(()=>setIdle(true),2300);
    };
    wake();
    window.addEventListener('pointermove',wake);
    window.addEventListener('keydown',wake);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener('pointermove',wake);
      window.removeEventListener('keydown',wake);
    };
  },[active,playing]);
  async function toggle(){
    try{
      if(document.fullscreenElement===panel.current)await document.exitFullscreen();
      else if(total>0)await panel.current.requestFullscreen();
    }catch(error){
      notify('Fullscreen preview unavailable. '+error.message);
    }
  }
  return {panel,active,idle,toggle};
}
