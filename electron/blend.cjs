const modes={normal:'Normal',multiply:'Multiply',screen:'Screen',overlay:'Overlay',darken:'Darken',lighten:'Lighten',difference:'Difference',exclusion:'Exclusion'};
const expressions={multiply:'A*B/255',screen:'255-(255-A)*(255-B)/255',overlay:'if(lte(A,127.5),2*A*B/255,255-2*(255-A)*(255-B)/255)',darken:'min(A,B)',lighten:'max(A,B)',difference:'abs(A-B)',exclusion:'A+B-2*A*B/255'};
function value(mode,a,b){if(mode==='multiply')return a*b;if(mode==='screen')return 1-(1-a)*(1-b);if(mode==='overlay')return a<=.5?2*a*b:1-2*(1-a)*(1-b);if(mode==='darken')return Math.min(a,b);if(mode==='lighten')return Math.max(a,b);if(mode==='difference')return Math.abs(a-b);if(mode==='exclusion')return a+b-2*a*b;return b;}
module.exports={modes,expressions,value};
