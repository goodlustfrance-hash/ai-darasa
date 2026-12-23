// Pas de cache des pages ni des conversations.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
// Met à niveau uniquement un abonnement déjà enregistré pour cette session.
async function syncKeys() {
  try {
    const sub=await self.registration.pushManager.getSubscription();
    if(sub) await fetch("/api/push",{method:"POST",headers:{"Content-Type":"application/json","X-Darasa-Push":"1"},
      body:JSON.stringify({action:"status",endpoint:sub.endpoint,keys:sub.toJSON().keys})});
  } catch { /* nouvel essai à l'ouverture de la messagerie */ }
}
self.addEventListener("activate", event => event.waitUntil(Promise.all([self.clients.claim(),syncKeys()])));
const validThread=id=>typeof id==="string" && /^[\w-]{1,36}$/.test(id);
self.addEventListener("push", event => {
  const messages = {fr:"Nouveau message",en:"New message",es:"Nuevo mensaje",pt:"Nova mensagem",ar:"رسالة جديدة"};
  const lang = self.navigator.language.split("-")[0];
  let thread;
  try {thread=event.data?.json()?.thread;} catch { /* ancien signal */ }
  if(!validThread(thread))thread=null;
  event.waitUntil(self.registration.showNotification("AI Darasa", {
    body:messages[lang] || messages.fr, icon:"/darasa-192.png",
    tag:thread?"aidarasa-"+thread:"aidarasa-messages", data:{thread}, renotify:true
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const thread=event.notification.data?.thread;
  event.waitUntil(self.clients.openWindow("/api/push/open"+(validThread(thread)?"?thread="+encodeURIComponent(thread):"")));
});
