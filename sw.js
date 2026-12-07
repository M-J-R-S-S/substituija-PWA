// Service worker: guarda o "esqueleto" do app para abrir rápido e funcionar offline.
// Chamadas à API nunca são cacheadas (dados sempre frescos).
const VERSAO = "substituija-v1";
const ARQUIVOS = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/config.js",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(VERSAO).then((cache) => cache.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c !== VERSAO).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const req = evento.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // API fica de fora

  // Navegação: tenta a rede e cai para o index em cache quando estiver offline.
  if (req.mode === "navigate") {
    evento.respondWith(fetch(req).catch(() => caches.match("/index.html")));
    return;
  }

  // Arquivos estáticos: cache primeiro, atualizando em segundo plano.
  evento.respondWith(
    caches.match(req).then((emCache) => {
      const rede = fetch(req)
        .then((resposta) => {
          if (resposta.ok) {
            const copia = resposta.clone();
            caches.open(VERSAO).then((cache) => cache.put(req, copia));
          }
          return resposta;
        })
        .catch(() => emCache);
      return emCache || rede;
    }),
  );
});
