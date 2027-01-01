// Guarda la app en el dispositivo para que abra sin internet.
// Al publicar cambios hay que subir VERSION: así cada dispositivo baja la versión nueva completa.
const VERSION = "9";
const PRE = "centro-de-mando-", CACHE = PRE + VERSION;
const ARCHIVOS = ["./", "index.html", "privacidad.html", "manifest.webmanifest", "css/estilos.css", "css/temas.css",
  "js/app.js", "js/borradores.js", "js/tema.js", "js/tema-arranque.js", "js/util.js", "js/datos.js", "js/estado.js", "js/calculos.js", "js/pomodoro.js", "js/unir.js", "js/config.js", "js/organizador.js", "js/dia.js", "js/fotos.js", "js/oraciones.js",
  "js/conexiones/index.js", "js/conexiones/google.js", "js/conexiones/drive.js", "js/conexiones/ronda.js", "js/conexiones/sincro.js", "js/conexiones/api.js", "js/conexiones/calendar.js", "js/conexiones/conciliar.js", "js/conexiones/calendario.js", "js/conexiones/fotos-drive.js",
  "fondos/rosa-estampado.webp", "fondos/monte-vertical.webp", "fondos/monte-horizontal.webp",
  "fuentes/geist.woff2", "fuentes/geist-mono.woff2", "iconos/icono.svg", "iconos/icono-192.png", "iconos/icono-512.png", "iconos/icono-maskable-512.png", "iconos/apple-touch-icon.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, {cache: "reload"}))))));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PRE) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", e => { if (e.data === "activar") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, {ignoreSearch: true})).then(r => r || fetch(e.request)));
});
self.addEventListener("notificationclick", e => { e.notification.close();
  e.waitUntil(self.clients.matchAll({type: "window"}).then(cs => { const c = cs.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow("./#pomodoro"); })); });
