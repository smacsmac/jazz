// Le lien avec le PC de la maison (jazz-sync.mjs) : qui est là, les appels, les nouvelles.
// Sur la copie d'Internet, `maison` est faux : rien d'ici ne sert, et l'appli reste sur l'appareil.
import { nouvelId } from './modele.js';

const VERSION = document.querySelector('meta[name=version]')?.content || '';
export const maison = !!VERSION && !VERSION.startsWith('__');

/** moi : le profil ouvert (ou null). visiteur : on regarde la rue sans profil. neuve : le PC a une version plus récente. */
export const etat = { moi: null, visiteur: false, famille: [], nonLus: 0, neuve: false, version: VERSION };
export const membre = (id) => etat.famille.find((p) => p.id === id);
/** Est-ce mon magasin? */
export const aMoi = (m) => (maison ? !!etat.moi && m.a === etat.moi.id : !m.visite);
/** Le chef a les clés de toute la rue. */
export const peutModifier = (m) => aMoi(m) || !!etat.moi?.chef;

const APPAREIL = nouvelId();
// Dans sessionStorage : la clé s'oublie quand on ferme la page. Il faut donc son code à chaque visite.
const CLE = 'ma-rue-cle', VU = 'ma-rue-vu', VISITEUR = 'ma-rue-visiteur';
const PAUSE = 30 * 60 * 1000; // une demi-heure sans toucher à rien : la porte se referme

// ---------- Les nouvelles ----------

const oreilles = new Set();
/** f({ quoi, … }) à chaque nouvelle de la maison. */
export const ecouterMaison = (f) => { oreilles.add(f); };
export const dire = (n) => { for (const f of oreilles) f(n); };

let dernier = 0;
function brancher() {
  const flux = new EventSource('api/flux');
  flux.onmessage = async (e) => {
    const n = JSON.parse(e.data);
    const revient = n.quoi === 'bonjour' && dernier;
    dernier = Date.now();
    if (n.version && n.version !== VERSION) { etat.neuve = true; dire({ quoi: 'version' }); }
    if (n.quoi === 'toc' || n.quoi === 'bonjour') { if (revient) dire({ quoi: 'retour' }); return; }
    if (n.par === APPAREIL) return; // c'est nous
    if (n.quoi === 'famille') await quiEstLa().catch(() => {});
    dire(n);
  };
  // Si la ligne reste muette, on redemande soi-même de temps en temps.
  setInterval(() => { if (!document.hidden && Date.now() - dernier > 70000) { dernier = Date.now(); dire({ quoi: 'retour' }); } }, 15000);
}

// ---------- Parler au PC ----------

/** Appelle le PC. L'erreur a .absent si le PC ne répond pas, sinon .code (403, 404…). */
export async function appel(methode, chemin, corps) {
  const headers = { 'x-appareil': APPAREIL };
  const cle = sessionStorage.getItem(CLE);
  if (cle) headers['x-cle'] = cle;
  const blob = corps instanceof Blob;
  if (corps !== undefined && !blob) headers['content-type'] = 'application/json';
  const arret = new AbortController(), minuterie = setTimeout(() => arret.abort(), 20000);
  let r, o;
  try {
    r = await fetch(`api/${chemin}`, { method: methode, headers, signal: arret.signal, body: blob ? corps : corps && JSON.stringify(corps) });
    o = await r.json();
  } catch {
    throw Object.assign(new Error('Le PC ne répond pas.'), { absent: true });
  } finally { clearTimeout(minuterie); }
  if (r.ok) return o;
  if (r.status === 401 && cle) sortir();
  throw Object.assign(new Error(o.erreur || 'Oups, ça n’a pas marché.'), { ...o, code: r.status });
}

// ---------- Les profils ----------

export async function quiEstLa() {
  const r = await appel('GET', 'famille');
  etat.famille = r.famille;
  etat.moi = membre(r.moi) || null;
  if (r.version !== VERSION) etat.neuve = true;
}
export async function entrer(qui, code, premier) {
  const r = await appel('POST', 'entrer', { qui, code, premier });
  sessionStorage.setItem(CLE, r.cle);
  toucher(true);
  etat.visiteur = false;
  await quiEstLa();
}
export async function changerCode(ancien, nouveau) {
  sessionStorage.setItem(CLE, (await appel('POST', 'code', { ancien, nouveau })).cle);
}
export async function changerProfil(plus) {
  await appel('PUT', 'moi', plus);
  await quiEstLa();
}
export function sortir() {
  sessionStorage.removeItem(CLE);
  sessionStorage.removeItem(VISITEUR);
  Object.assign(etat, { moi: null, visiteur: false, nonLus: 0 });
  dire({ quoi: 'sorti' });
}
export function visiter() {
  sessionStorage.setItem(VISITEUR, '1');
  etat.visiteur = true;
}

let vu = 0;
function toucher(force) {
  if (!force && Date.now() - vu < 10000) return;
  vu = Date.now();
  sessionStorage.setItem(VU, vu);
}
const tropLong = () => Date.now() - Number(sessionStorage.getItem(VU) || 0) > PAUSE;
function verrouiller() {
  // Un dessin en cours n'est encore gardé nulle part : on ne le ferme jamais.
  if (etat.moi && tropLong() && !document.querySelector('dialog.dessin[open]')) sortir();
}

/** Au départ. Lance une erreur .absent si le PC dort. */
export async function installerMaison() {
  if (sessionStorage.getItem(CLE) && tropLong()) sessionStorage.removeItem(CLE);
  etat.visiteur = sessionStorage.getItem(VISITEUR) === '1';
  await quiEstLa();
  toucher(true);
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => toucher(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verrouiller(); });
  setInterval(verrouiller, 60000);
  brancher();
}
