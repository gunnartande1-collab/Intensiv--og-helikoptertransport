// Migration only: dismantle earlier duty-app offline caching, not other OPSIX apps.
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith("opsix-dutytid-"))await caches.delete(key);
  await self.clients.claim();
  await self.registration.unregister();
})()));