function keyframeExpression(clip,key,variable='t',fallback=0){
 const points=clip.keyframes?.[key];if(!points?.length)return String(clip[key]??fallback);
 const t=`(${variable}+${clip.keyframeOffset||0})`;let expression=String(points.at(-1).value);
 for(let i=points.length-2;i>=0;i--){const a=points[i],b=points[i+1],u=`((${t}-${a.time})/${b.time-a.time})`;
  const curve=a.easing==='hold'?'0':a.easing==='ease-in'?`(${u}*${u})`:a.easing==='ease-out'?`(1-(1-${u})*(1-${u}))`:a.easing==='ease-in-out'?`(${u}*${u}*(3-2*${u}))`:u;
  expression=`if(lt(${t},${b.time}),${a.value}+(${b.value-a.value})*${curve},${expression})`;
 }
 return `if(lte(${t},${points[0].time}),${points[0].value},${expression})`;
}
const escaped=expression=>expression.replaceAll(',',String.fromCharCode(92)+',');
module.exports={keyframeExpression,escaped};
