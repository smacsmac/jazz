// Garder les magasins. Deux façons, selon d'où vient l'appli :
// – la copie sur Internet : tout reste dans le navigateur (IndexedDB), rien n'est envoyé;
// – servie par le PC de la maison : tout va sur le PC. IndexedDB devient la salle d'attente :
//   on y dépose d'abord, on envoie ensuite, et on n'enlève que ce que le PC a bien reçu.
import { normaliser, imagesDe } from './modele.js';
import { appel, dire, etat, maison } from './maison.js';
import { fusion } from './fusion.js';

let base;
function ouvrir() {
  base ||= new Promise((ok, non) => {
    const r = indexedDB.open(maison ? 'ma-rue-maison' : 'ma-rue', 1);
    r.onupgradeneeded = () => {
      for (const s of ['magasins', 'images', maison ? 'bases' : 'ventes']) r.result.createObjectStore(s, { keyPath: 'id' });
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

const lire = (ou, id) => faire(ou, 'readonly', (s) => s.get(id));
const oter = (ou, id) => faire(ou, 'readwrite', (s) => s.delete(id));

// ---------- La salle d'attente (seulement avec le PC de la maison) ----------

// id du magasin → { id, rev, m } : la dernière version du PC que cet appareil connaît.
// C'est elle qui dit, après coup, qui a changé quoi (voir fusion.js).
const bases = new Map();
const noterBase = (r) => { bases.set(r.id, { id: r.id, rev: r.rev, m: normaliser(r) }); };
let envoi = null, encore = false, reprise;

/** Envoie au PC tout ce qui attend. L'erreur a .absent si le PC dort; on réessaie alors tout seul. */
export function pousser() {
  encore = true;
  envoi ||= (async () => {
    clearTimeout(reprise);
    try { while (encore) { encore = false; await unTour(); } } catch (e) {
      if (e.absent) reprise = setTimeout(() => pousser().catch(() => {}), 5000);
      throw e;
    } finally { envoi = null; }
  })();
  return envoi;
}
async function unTour() {
  if (!etat.moi) return;
  // Ce que le PC refuse pour de bon n'y sera jamais accepté : on l'enlève, sinon il bloquerait le reste.
  const refuse = (e) => { if (e.absent || e.code === 401 || e.code >= 500) throw e; console.error(e); };
  for (const id of await faire('images', 'readonly', (s) => s.getAllKeys())) {
    await appel('PUT', `images/${id}`, enBlob((await lire('images', id)).data)).catch(refuse);
    await oter('images', id);
  }
  for (const m of await faire('magasins', 'readonly', (s) => s.getAll())) {
    if (m.a !== etat.moi.id && !etat.moi.chef) continue; // attend que sa propriétaire revienne
    const base = bases.get(m.id) || await lire('bases', m.id);
    try {
      const r = await appel('PUT', `magasins/${m.id}?rev=${base?.rev || 0}`, m);
      noterBase({ ...m, ...r });
    } catch (e) {
      if (e.code === 409) { await fusionner(m, base?.m, e.actuel); encore = true; continue; }
      refuse(e);
    }
    if ((await lire('magasins', m.id))?.maj === m.maj) { await oter('magasins', m.id); await oter('bases', m.id); }
  }
}
/** Quelqu'un d'autre a changé ce magasin entre-temps : on garde le travail des deux, puis on renvoie. */
function fusionner(envoye, base, actuel) {
  noterBase(actuel);
  const neuf = { ...normaliser(fusion(base, envoye, normaliser(actuel))), maj: Date.now() };
  dire({ quoi: 'fusion', id: envoye.id, envoye, neuf }); // l'atelier l'intègre tout de suite, avant de garder autre chose
  return faire('magasins', 'readwrite', (s) => {
    const r = s.get(envoye.id);
    // L'enfant a peut-être continué pendant l'envoi : son travail passe par-dessus la fusion.
    r.onsuccess = () => {
      s.put(r.result && r.result.maj !== envoye.maj ? { ...normaliser(fusion(envoye, r.result, neuf)), maj: Date.now() } : neuf);
    };
  });
}

// ---------- Magasins ----------

/** Les ventes que la propriétaire n'a pas encore vues : id du magasin → nombre. */
export let ventesNeuves = {};

export async function listerMagasins() {
  let tous = await faire('magasins', 'readonly', (s) => s.getAll());
  if (maison) {
    const r = await appel('GET', 'rue');
    ventesNeuves = r.nouvelles;
    // Ce qui attend encore ici passe devant ce que le PC connaît.
    tous = [...r.magasins.filter((m) => !tous.some((x) => x.id === m.id)), ...tous];
  }
  return tous.map(normaliser).sort((a, b) => a.cree - b.cree);
}
export async function lireMagasin(id) {
  if (maison) await pousser().catch(() => {});
  let m = await lire('magasins', id); // avec le PC : seulement ce qui n'est pas encore parti
  if (maison && !m) {
    try { m = await appel('GET', `magasins/${id}`); } catch (e) { if (e.code === 404) return undefined; throw e; }
    noterBase(m);
  }
  return m && normaliser(m);
}
export async function garderMagasin(m) {
  if (maison) {
    m.a ||= etat.moi?.id;
    if (bases.has(m.id)) faire('bases', 'readwrite', (s) => s.put(bases.get(m.id))).catch(console.error);
  }
  await faire('magasins', 'readwrite', (s) => s.put(m));
  // Le PC dort, ou la session est finie : rien n'est perdu, ça partira plus tard.
  if (maison) await pousser().catch((e) => { if (e.absent) dire({ quoi: 'absent' }); else if (e.code !== 401) throw e; });
}

// Quand la page se ferme, IndexedDB n'a pas toujours le temps de finir.
// localStorage, lui, écrit tout de suite : on y laisse une copie, reprise au prochain démarrage.
const SECOURS = 'mon-magasin-secours';
export function garderEnUrgence(m) {
  try { localStorage.setItem(SECOURS, JSON.stringify({ ...m, base: bases.get(m.id) })); } catch (e) { console.error(e); }
}
export async function reprendreSecours() {
  const brut = localStorage.getItem(SECOURS);
  if (!brut) return;
  const { base: depart, ...reste } = JSON.parse(brut);
  const m = normaliser(reste);
  const garde = await lireMagasin(m.id);
  if (garde && m.maj > garde.maj) {
    if (depart) { bases.set(m.id, depart); await faire('bases', 'readwrite', (s) => s.put(depart)); }
    await faire('magasins', 'readwrite', (s) => s.put(m));
  }
  localStorage.removeItem(SECOURS);
}

export async function effacerMagasin(id) {
  if (maison) await appel('DELETE', `magasins/${id}`).catch((e) => { if (e.code !== 404) throw e; });
  await oter('magasins', id);
  await oter(maison ? 'bases' : 'ventes', id);
  bases.delete(id);
}

// ---------- Ventes ----------

export async function lireVentes(id) {
  return (maison ? await appel('GET', `magasins/${id}/ventes`) : await lire('ventes', id))?.liste || [];
}
export async function ajouterVente(id, vente) {
  if (maison) { await appel('POST', `magasins/${id}/ventes`, vente); return; }
  const liste = [...await lireVentes(id), vente].slice(-500);
  await faire('ventes', 'readwrite', (s) => s.put({ id, liste }));
}
export const viderVentes = (id) => (maison ? appel('DELETE', `magasins/${id}/ventes`) : oter('ventes', id));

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
  if (maison) await pousser().catch((e) => { if (!e.absent && e.code !== 401) throw e; });
}

export async function chargerImages(m) {
  if (!maison) await Promise.all([...new Set(imagesDe(m))].filter((id) => !adresses.has(id)).map(async (id) => {
    const r = await faire('images', 'readonly', (s) => s.get(id));
    if (r) enMemoire(id, r.data);
  }));
  await mesurerLogo(m);
}

/** Pour mettre un magasin dans un fichier : toutes ses images, en « data: ». */
export async function chargerDonnees(m) {
  await chargerImages(m);
  if (!maison) return;
  await Promise.all([...new Set(imagesDe(m))].filter((id) => !donnees.has(id)).map(async (id) => {
    const r = await fetch(`images/${id}`);
    if (!r.ok) return; // image perdue : l'export montre du vide, comme la page
    const blob = await r.blob();
    donnees.set(id, await new Promise((ok, non) => {
      const l = new FileReader();
      l.onload = () => ok(l.result);
      l.onerror = () => non(l.error);
      l.readAsDataURL(blob);
    }));
  }));
}

/** Trouve la forme du logo (largeur ÷ hauteur), pour que l'enseigne la suive. */
export async function mesurerLogo(m) {
  if (m.logo?.t !== 'img' || m.logo.k || (!maison && !adresses.has(m.logo.id))) return;
  const img = new Image();
  img.src = adresseImage(m.logo.id);
  await img.decode().catch(() => {});
  if (img.naturalHeight) m.logo.k = img.naturalWidth / img.naturalHeight;
}

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
export const adresseImage = (id) => adresses.get(id) || (maison ? `images/${id}` : PIXEL);
export const donneesImage = (id) => donnees.get(id) || PIXEL;

/** Enlève les images qui ne servent plus à aucun magasin (au démarrage seulement, pour ne pas casser « Annuler »). */
export async function menage() {
  const utiles = new Set((await listerMagasins()).flatMap((m) => [...imagesDe(m)]));
  const cles = await faire('images', 'readonly', (s) => s.getAllKeys());
  await faire('images', 'readwrite', (s) => { for (const c of cles) if (!utiles.has(c)) s.delete(c); });
}

/** Demande au navigateur de ne pas effacer les magasins quand il manque de place. */
export const proteger = () => navigator.storage?.persist?.().catch(() => false);
