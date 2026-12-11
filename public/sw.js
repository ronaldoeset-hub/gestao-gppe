/* EduConecta GPPE — service worker mínimo (PWA instalável).
   Regra de segurança: NUNCA cachear páginas autenticadas, HTML de navegação,
   respostas de API ou chamadas ao Supabase. Cache apenas de assets públicos
   estáticos (ícones, manifest, brasão). Navegação é sempre network-first
   sem gravar no cache. */
const CACHE = "educonecta-gppe-static-v1";
const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/brasao-aguas-lindas.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url) {
  return STATIC_ASSETS.includes(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Nunca interceptar: outra origem (Supabase/API/fonts), rotas de API/auth
  // e navegação (HTML, inclusive autenticado) — vai direto para a rede.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;
  if (request.mode === "navigate") return;

  // Assets públicos estáticos: cache-first com atualização em segundo plano.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
  // Demais requisições (JS/CSS do Next etc.): rede, sem cache neste SW.
});
