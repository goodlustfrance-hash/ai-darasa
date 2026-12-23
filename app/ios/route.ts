import {registerProbe,pushOrigin} from "@/lib/push";
import {getIp,rateLimit} from "@/lib/rate-limit";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex"};
export function GET(req:Request){
  if(new URL(req.url).searchParams.has("manifest")) return Response.json({
    id:"/ios",name:"AI Darasa",short_name:"AI Darasa",start_url:"/ios",scope:"/",display:"standalone",
    icons:[{src:"/darasa-192.png",sizes:"192x192",type:"image/png"}]
  },{headers});
  return new Response(`<!doctype html><html lang="fr"><head><title>AI Darasa</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <link rel="manifest" href="/ios?manifest=1"><link rel="apple-touch-icon" href="/darasa-180.png">
  <style>body{background:#0b203a;color:white;font:18px system-ui;margin:44px 20px}
  button{padding:15px;background:#ff903d;color:#0b203a;font: bold 17px system-ui;border:0;border-radius:14px}
  pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:21px}</style></head>
  <body><h2>AI Darasa · iOS</h2><p>Deux alertes de test sans accès aux comptes. Durée maximale de 20 minutes.</p>
  <button disabled id="start">Activer les alertes de test</button><pre id="state">Installation…</pre>
  <button id="stop">Désabonner</button>
  <script>
  const out=document.querySelector('#state'),btn=document.querySelector('#start');
  let reg,key;
  async function report(sub){
    const r=await fetch('/ios',{method:'POST',headers:{'X-Probe':'1'},body:sub.endpoint});
    if(!r.ok)throw Error('HTTP '+r.status);
    const d=await r.json(); out.textContent=d.code+' / '+d.results.join(' / ');btn.textContent='Actualiser';
  }
  async function init(){
    if(!navigator.standalone){out.textContent='Safari → Partager → Sur l’écran d’accueil';return}
    await navigator.serviceWorker.register('/push-sw.js',{scope:'/',updateViaCache:'none'});
    reg=await navigator.serviceWorker.ready;
    const d=await (await fetch('/api/push')).json();
    key=Uint8Array.from(atob(d.publicKey.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
    btn.disabled=false;out.textContent='Prêt';
    const s=await reg.pushManager.getSubscription();if(s)await report(s)
  }
  btn.onclick=async()=>{try{
    if(Notification.permission!=='granted' && await Notification.requestPermission()!=='granted')throw Error('Permission refusée');
    await report(await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key}))
  }catch(e){out.textContent=String(e)}};
  document.querySelector('#stop').onclick=async()=>{const s=await reg.pushManager.getSubscription();if(s)await s.unsubscribe();out.textContent='Terminé'};
  init().catch(e=>out.textContent=String(e));
  </script></body></html>`,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'self'; script-src 'unsafe-inline'; worker-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
}
export async function POST(req:Request){
  if(req.headers.get("origin")!=="https://aidarasa.com" ||req.headers.get("x-probe")!=="1" ||
    Number(req.headers.get("content-length"))>4096 || !rateLimit("probe:"+getIp(req),30,600000))return new Response(null,{status:403});
  const endpoint=await req.text();
  if(pushOrigin(endpoint)!=="https://web.push.apple.com")return new Response(null,{status:400});
  return Response.json(registerProbe(endpoint),{headers});
}
