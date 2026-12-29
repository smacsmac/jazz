// Permet de jouer sans Internet. Le réseau passe toujours en premier,
// donc une nouvelle version de l'appli arrive dès qu'il y a une connexion.
const CACHE = 'mon-magasin-1';
const FICHIERS = [
  './', 'manifest.webmanifest', 'css/polices.css', 'css/magasin.css', 'css/app.css',
  ...['app', 'camera', 'dessin', 'ecran', 'editeur', 'feuille', 'icones', 'images', 'modele', 'partage', 'rendu', 'rue', 'stockage', 'visite'].map((f) => `js/${f}.js`),
  ...['sour-gummy', 'chiffres', 'lilita-one', 'pacifico', 'patrick-hand', 'emilys-candy', 'rubik-bubbles', 'silkscreen', 'creepster'].map((f) => `polices/${f}.woff2`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('mon-magasin-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // « no-cache » : redemande si le fichier a changé, pour ne pas mélanger deux versions de l'appli.
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    } catch (erreur) {
      const garde = await cache.match(e.request, { ignoreSearch: true });
      if (garde) return garde;
      throw erreur;
    }
  })());
});
