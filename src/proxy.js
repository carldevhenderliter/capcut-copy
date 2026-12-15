export const mediaUrl=(asset,project)=>project.useProxies&&asset?.proxy?.url&&!asset.proxy.missing&&!asset.proxy.stale?asset.proxy.url:asset?.url;
export function attachProxy(project,id,proxy){return {...project,useProxies:true,assets:project.assets.map(a=>a.id===id?{...a,proxy}:a)};}
