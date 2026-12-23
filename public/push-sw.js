// Pas de cache des pages ni des conversations.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("push", event => {
  const messages = {fr:"Nouveau message",en:"New message",es:"Nuevo mensaje",pt:"Nova mensagem",ar:"رسالة جديدة"};
  const lang = self.navigator.language.split("-")[0];
  event.waitUntil(self.registration.showNotification("AI Darasa", {
    body:messages[lang] || messages.fr, icon:"/darasa-192.png",
    tag:"aidarasa-messages", renotify:true
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/api/push/open"));
});
