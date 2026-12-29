const version='stereolab-1.0.0'
const assets=['./','index.html','app.mjs','art.mjs','mesh.mjs','sirds.mjs','icons.mjs','worker.mjs','style.css','app.webmanifest','logo.svg','icon-192.png','icon-512.png','LUCIDE-LICENSE.txt']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('stereolab-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
  if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))
    e.respondWith(caches.open(version).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)))
})