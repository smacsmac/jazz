// Tout reste dans le navigateur de l'appareil (IndexedDB). Rien n'est envoyé.
import { normaliser, imagesDe } from './modele.js';

let base;
function ouvrir() {
  base ||= new Promise((ok, non) => {
    const r = indexedDB.open('ma-rue', 1);
    r.onupgradeneeded = () => {
      for (const s of ['magasins', 'images', 'ventes']) r.result.createObjectStore(s, { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => non(r.error);
  });
  return base;
}

async function faire(magasin, mode, action) {
  const db = await ouvrir();
  return new Promise((ok, non) => {
    const t = db.transaction(magasin, mode);
    const r = action(t.objectStore(magasin));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => non(t.error);
  });
}

// ---------- Magasins ----------

export async function listerMagasins() {
  const tous = await faire('magasins', 'readonly', (s) => s.getAll());
  return tous.map(normaliser).sort((a, b) => a.cree - b.cree);
}
export async function lireMagasin(id) {
  const m = await faire('magasins', 'readonly', (s) => s.get(id));
  return m && normaliser(m);
}
export const garderMagasin = (m) => faire('magasins', 'readwrite', (s) => s.put(m));

// Quand la page se ferme, IndexedDB n'a pas toujours le temps de finir.
// localStorage, lui, écrit tout de suite : on y laisse une copie, reprise au prochain démarrage.
const SECOURS = 'mon-magasin-secours';
export function garderEnUrgence(m) {
  try { localStorage.setItem(SECOURS, JSON.stringify(m)); } catch (e) { console.error(e); }
}
export async function reprendreSecours() {
  const brut = localStorage.getItem(SECOURS);
  if (!brut) return;
  const m = normaliser(JSON.parse(brut));
  const garde = await lireMagasin(m.id);
  if (garde && m.maj > garde.maj) await garderMagasin(m);
  localStorage.removeItem(SECOURS);
}

export async function effacerMagasin(id) {
  await faire('magasins', 'readwrite', (s) => s.delete(id));
  await faire('ventes', 'readwrite', (s) => s.delete(id));
}

// ---------- Ventes ----------

export async function lireVentes(id) {
  return (await faire('ventes', 'readonly', (s) => s.get(id)))?.liste || [];
}
export async function ajouterVente(id, vente) {
  const liste = [...await lireVentes(id), vente].slice(-500);
  await faire('ventes', 'readwrite', (s) => s.put({ id, liste }));
}
export const viderVentes = (id) => faire('ventes', 'readwrite', (s) => s.delete(id));

// ---------- Images ----------
// Gardées en « data: », montrées avec une adresse « blob: » (plus rapide à réafficher).

const donnees = new Map();
const adresses = new Map();

function enBlob(data) {
  const [tete, corps] = data.split(',');
  const octets = Uint8Array.from(atob(corps), (c) => c.charCodeAt(0));
  return new Blob([octets], { type: tete.slice(5, tete.indexOf(';')) });
}

export const imageValide = (data) => typeof data === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(data);

function enMemoire(id, data) {
  donnees.set(id, data);
  if (!adresses.has(id)) adresses.set(id, URL.createObjectURL(enBlob(data)));
}

export async function garderImage(id, data) {
  if (!imageValide(data)) throw new Error('Image non valide');
  await faire('images', 'readwrite', (s) => s.put({ id, data }));
  enMemoire(id, data);
}

export async function chargerImages(m) {
  await Promise.all([...new Set(imagesDe(m))].filter((id) => !adresses.has(id)).map(async (id) => {
    const r = await faire('images', 'readonly', (s) => s.get(id));
    if (r) enMemoire(id, r.data);
  }));
  await mesurerLogo(m);
}

/** Trouve la forme du logo (largeur ÷ hauteur), pour que l'enseigne la suive. */
export async function mesurerLogo(m) {
  if (m.logo?.t !== 'img' || m.logo.k || !adresses.has(m.logo.id)) return;
  const img = new Image();
  img.src = adresses.get(m.logo.id);
  await img.decode().catch(() => {});
  if (img.naturalHeight) m.logo.k = img.naturalWidth / img.naturalHeight;
}

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
export const adresseImage = (id) => adresses.get(id) || PIXEL;
export const donneesImage = (id) => donnees.get(id) || PIXEL;

/** Enlève les images qui ne servent plus à aucun magasin (au démarrage seulement, pour ne pas casser « Annuler »). */
export async function menage() {
  const utiles = new Set((await listerMagasins()).flatMap((m) => [...imagesDe(m)]));
  const cles = await faire('images', 'readonly', (s) => s.getAllKeys());
  await faire('images', 'readwrite', (s) => { for (const c of cles) if (!utiles.has(c)) s.delete(c); });
}

/** Demande au navigateur de ne pas effacer les magasins quand il manque de place. */
export const proteger = () => navigator.storage?.persist?.().catch(() => false);
