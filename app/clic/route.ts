import {getDb} from "@/lib/db";
import {threadTarget} from "@/lib/message-target";
import {getIp,rateLimit} from "@/lib/rate-limit";
import {pushKeys,signal,encodeThread,validKeys,pushOrigin} from "@/lib/push";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex"};
const rows=[{id:"demo-android-a",name:"A · Camille"},{id:"demo-ios-b",name:"B · Robin"}];
export function GET(req:Request){
  const p=new URL(req.url).searchParams;
  if(p.has("manifest")) return Response.json({id:"/clic",short_name:"AI Darasa",name:"AI Darasa",start_url:"/clic",scope:"/",display:"standalone",
    icons:[{src:"/darasa-192.png",sizes:"192x192",type:"image/png"}]},{headers});
  const row=rows.find(r=>r.id===threadTarget(rows,p.get("thread")||""));
  return new Response(`<!doctype html><html lang="fr"><head><title>AI Darasa</title><meta name="viewport" content="width=device-width,initial-scale=1">
  <link rel="manifest" href="/clic?manifest"><link rel="apple-touch-icon" href="/darasa-180.png">
  <style>body{background:#0b203a;color:white;font:18px system-ui;margin:28px 18px}button{padding:13px;background:#ff903d;color:#0b203a;font:bold 17px system-ui;border:0;border-radius:14px;margin:6px}h2{color:#67ffbf}</style></head>
  <body><h3>AI Darasa · Test du clic</h3><p>Deux fils fictifs du même cours</p>
  <p>A · Camille &nbsp; / &nbsp; B · Robin</p>
  <h2>${row?"Fil ouvert : "+row.name:"Aucun fil ouvert"}</h2>
  <button id="go" disabled>Activer les alertes</button><p id="state">Installation…</p>
  <button id="end">Désabonner</button><script>
  const out=document.querySelector('#state'),btn=document.querySelector('#go');
  let reg,key,sub;
  async function init(){
    await navigator.serviceWorker.register('/push-sw.js',{scope:'/',updateViaCache:'none'});
    reg=await navigator.serviceWorker.ready;
    const d=await (await fetch('/api/push')).json();
    key=Uint8Array.from(atob(d.publicKey.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
    sub=await reg.pushManager.getSubscription();
    btn.disabled=false;out.textContent='Prêt';
    if(sub)btn.textContent='Programmer une alerte';
  }
  btn.onclick=async()=>{try{
    if(!sub){
      if(Notification.permission!=='granted' && await Notification.requestPermission()!=='granted')throw Error('Permission refusée');
      sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
      btn.textContent='Programmer une alerte';out.textContent='Autorisé';return;
    }
    btn.disabled=true;
    const r=await fetch('/clic',{method:'POST',headers:{'X-Probe':'1'},body:JSON.stringify(sub)});
    if(!r.ok)throw Error('HTTP '+r.status);
    out.textContent='Dans 18 s · Fil '+await r.text();
  }catch(e){out.textContent=String(e);btn.disabled=false}};
  document.querySelector('#end').onclick=async()=>{if(sub)await sub.unsubscribe();out.textContent='Terminé';btn.disabled=true};
  init().catch(e=>out.textContent=String(e));
  </script></body></html>`,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'self'; script-src 'unsafe-inline'; worker-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
}
export async function POST(req:Request){
  if(req.headers.get("origin")!=="https://aidarasa.com" ||req.headers.get("x-probe")!=="1" ||
    Number(req.headers.get("content-length"))>4096 || !rateLimit("clic:"+getIp(req),6,1200000) || !rateLimit("clic-max",15,1200000))return new Response(null,{status:403});
  const {endpoint,keys}=await req.json();
  const origin=pushOrigin(endpoint);
  const db=getDb();
  if(!db || !validKeys(keys) || (origin!=="https://web.push.apple.com" && origin!=="https://fcm.googleapis.com"))return new Response(null,{status:400});
  const row=rows[origin==="https://web.push.apple.com"?1:0];
  const body=encodeThread(keys,row.id),auth=await pushKeys(db);
  setTimeout(()=>void signal(endpoint,auth,body).catch(()=>{}),18000);
  return new Response(row.name,{headers});
}
