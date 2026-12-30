// Permet de jouer sans Internet. Le réseau passe toujours en premier,
// donc une nouvelle version de l'appli arrive dès qu'il y a une connexion.
const CACHE = 'mon-magasin-2';
const FICHIERS = [
  './', 'manifest.webmanifest', 'css/polices.css', 'css/magasin.css', 'css/app.css', 'css/maison.css',
  ...['album', 'app', 'camera', 'demenager', 'dessin', 'devanture', 'ecran', 'editeur', 'feuille', 'fusion', 'icones', 'images', 'lettres', 'maison', 'modele', 'partage', 'profils', 'rendu', 'rue', 'stockage', 'visite'].map((f) => `js/${f}.js`),
  ...['sour-gummy', 'chiffres', 'lilita-one', 'pacifico', 'patrick-hand', 'emilys-candy', 'rubik-bubbles', 'silkscreen', 'creepster'].map((f) => `polices/${f}.woff2`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('mon-magasin-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Ce que le PC de la maison garde n'est jamais mis de côté ici : toujours la vraie réponse.
  if (/^\/(api|images)\/|^\/health$/.test(url.pathname)) return;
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
