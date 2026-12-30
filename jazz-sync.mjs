#!/usr/bin/env node
// ──────────────────────────────────────────────────────────────────────────
// jazz-sync — la rue de la famille, sur le PC de la maison.
//
//   node jazz-sync.mjs
//   node jazz-sync.mjs oublier-code "Prénom"     (quelqu'un a oublié son code)
//
// Il sert l'application, et garde dans jazz-donnees/ ce que la famille
// partage : les profils et leur code, les magasins, les ventes, les lettres,
// l'album et les images. Chaque appareil de la maison voit la même rue.
//
// Aucune dépendance : Node 18+ suffit. Rien ne sort du réseau de la maison.
// ──────────────────────────────────────────────────────────────────────────

import http from 'node:http';
import https from 'node:https';
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { hostname, networkInterfaces } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI        = dirname(fileURLToPath(import.meta.url));
const PORT       = Number(process.env.PORT || 8802);
const HTTPS_PORT = PORT + 1;
const DONNEES    = resolve(process.env.JAZZ_DONNEES || join(ICI, 'jazz-donnees'));
const DOSSIERS   = ['magasins', 'ventes', 'lettres', 'images', 'corbeille', 'copies'];
const QUIET      = process.env.JAZZ_QUIET === '1';
const GARDE_JOURS = 30;
const MAX_JSON   = 3 * 1024 * 1024;
const MAX_IMAGE  = 16 * 1024 * 1024;
const SESSION    = 12 * 3600 * 1000;
const log   = (...a) => { if (!QUIET) console.log(...a); };
const heure = () => new Date().toLocaleTimeString('fr-CA');
const chemin = (...p) => join(DONNEES, ...p);

for (const d of DOSSIERS) mkdirSync(chemin(d), { recursive: true });

// ---------- Fichiers ----------

/** Lit un JSON. Un fichier absent donne `defaut`; un fichier abîmé lève une erreur, pour ne jamais l'écraser. */
async function lire(nom, defaut) {
  try { return JSON.parse(await readFile(chemin(nom), 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') return defaut;
    throw new Error(`${nom} est illisible : ${e.message}`);
  }
}

/** À côté, puis renommé : une coupure ne laisse jamais un fichier à moitié écrit. */
async function ecrire(nom, contenu) {
  const cible = chemin(nom), tmp = `${cible}.tmp-${process.pid}`;
  await writeFile(tmp, typeof contenu === 'string' || Buffer.isBuffer(contenu) ? contenu : JSON.stringify(contenu));
  for (let essai = 0; ; essai++) {
    try { await rename(tmp, cible); return; } catch (e) {
      // Sous Windows, l'antivirus tient parfois le fichier un court instant.
      if (essai >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) { await unlink(tmp).catch(() => {}); throw e; }
      await new Promise((r) => setTimeout(r, 40 * (essai + 1)));
    }
  }
}

// Une écriture à la fois : deux requêtes ne se croisent jamais.
let file = Promise.resolve();
const enFile = (f) => { const p = file.then(f); file = p.catch(() => {}); return p; };

const jour = () => new Date().toLocaleDateString('fr-CA'); // 2026-12-30
let copieFaite = '';
/** Une copie par jour de tout ce qui n'est pas une image, gardée trente jours. */
async function copieDuJour() {
  const j = jour();
  if (copieFaite === j) return;
  copieFaite = j;
  try {
    if (!existsSync(chemin('copies', j))) {
      for (const d of ['magasins', 'ventes', 'lettres']) {
        await mkdir(chemin('copies', j, d), { recursive: true });
        for (const f of await readdir(chemin(d))) if (f.endsWith('.json')) await copyFile(chemin(d, f), chemin('copies', j, d, f));
      }
      for (const f of ['famille.json', 'album.json']) if (existsSync(chemin(f))) await copyFile(chemin(f), chemin('copies', j, f));
    }
    const vieux = (await readdir(chemin('copies'))).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().slice(0, -GARDE_JOURS);
    for (const d of vieux) await rm(chemin('copies', d), { recursive: true, force: true });
  } catch (e) { console.warn('  ! copie du jour impossible :', e.message); }
}

/** Garde la version d'avant d'un magasin (au plus une par dix minutes, les trente dernières). */
async function garderAvant(m) {
  const d = chemin('copies', 'magasins', m.id);
  await mkdir(d, { recursive: true });
  const liste = (await readdir(d)).sort();
  if (liste.length && Date.now() - parseInt(liste.at(-1), 10) < 10 * 60 * 1000) return;
  await writeFile(join(d, `${Date.now()}.json`), JSON.stringify(m));
  for (const f of liste.slice(0, Math.max(0, liste.length - 29))) await unlink(join(d, f)).catch(() => {});
}

// ---------- La famille et les codes ----------

const TEINTES = ['#2f6fed', '#e8306f', '#1fa187', '#a77bf3'];
const VISAGES = ['🐻', '🦄', '🐱', '🦉'];

async function famille() {
  let f = await lire('famille.json', null);
  const noms = (process.env.JAZZ_FAMILLE || 'Profil 1,Profil 2,Profil 3,Profil 4').split(',').map((n) => n.trim()).filter(Boolean);
  // Tant que personne n'a choisi de code, les noms suivent la configuration. Après, chacun est maître du sien.
  if (!f || (process.env.JAZZ_FAMILLE && f.every((p) => !p.code) && noms.join() !== f.map((p) => p.nom).join())) {
    // Qui a les clés de toute la rue : modifier n'importe quel magasin, effacer un code oublié…
    const chefs = (process.env.JAZZ_CHEF || noms[0]).split(',').map((n) => n.trim());
    f = noms.slice(0, 8).map((nom, i) => ({
      id: `p${i + 1}`, nom: nom.slice(0, 20), couleur: TEINTES[i % 4], visage: { t: 'emoji', v: VISAGES[i % 4] },
      chef: chefs.includes(nom), code: null,
    }));
    await ecrire('famille.json', f);
  }
  return f;
}

// La clé qui signe les sessions : propre à ce PC, jamais envoyée.
const SECRET = (() => {
  const f = chemin('secret');
  if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 });
  return readFileSync(f, 'utf8');
})();
const brouille = (code, sel) => scryptSync(code, sel, 32).toString('hex');
const egal = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const nouveauCode = (code) => { const sel = randomBytes(16).toString('hex'); return { sel, hache: brouille(code, sel) }; };
// Changer de code rend toutes les anciennes sessions invalides : il entre dans la signature.
const signer = (p, fin) => createHmac('sha256', SECRET).update(`${p.id}.${fin}.${p.code?.hache}`).digest('hex');
const nouvelleCle = (p) => { const fin = Date.now() + SESSION; return `${p.id}.${fin}.${signer(p, fin)}`; };

async function quiEstLa(req) {
  const [id, fin, sig] = String(req.headers['x-cle'] || '').split('.');
  if (!sig || Number(fin) < Date.now()) return null;
  const p = (await famille()).find((x) => x.id === id);
  return p?.code && egal(sig, signer(p, fin)) ? p : null;
}

const essais = new Map(); // profil → { rates, jusqua }
const vueDe = (p) => ({ id: p.id, nom: p.nom, couleur: p.couleur, visage: p.visage, chef: !!p.chef, code: !!p.code });

// ---------- Vérifier ce qui arrive ----------

class Refus extends Error { constructor(code, message, plus) { super(message); this.code = code; this.plus = plus; } }
const ID = /^[0-9a-f]{16}$/;
const objet = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const texte = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const nombre = (v, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0);
const emoji = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 24 && !/[<>&"'\\\s\w]/.test(v) ? v : null);
function visage(v) {
  if (v?.t === 'emoji' && emoji(v.v)) return { t: 'emoji', v: v.v };
  if (v?.t === 'img' && ID.test(v.id)) return { t: 'img', id: v.id };
  return null;
}
const codeValide = (c) => typeof c === 'string' && /^\d{4}$/.test(c);
const besoinDe = (moi) => { if (!moi) throw new Refus(401, 'Il faut entrer son code.'); return moi; };

function corps(req, max) {
  return new Promise((ok, non) => {
    let taille = 0;
    const morceaux = [];
    req.on('data', (c) => {
      taille += c.length;
      if (taille <= max) morceaux.push(c); else morceaux.length = 0;
    });
    req.on('end', () => (taille > max ? non(new Refus(413, 'trop gros')) : ok(Buffer.concat(morceaux))));
    req.on('error', non);
  });
}
async function corpsJson(req) {
  // Exiger ce type empêche une autre page web d'écrire ici à l'insu de la famille.
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Refus(415, 'JSON attendu');
  let o;
  try { o = JSON.parse((await corps(req, MAX_JSON)).toString('utf8') || '{}'); } catch (e) { throw e instanceof Refus ? e : new Refus(400, 'JSON invalide'); }
  if (!objet(o)) throw new Refus(400, 'objet attendu');
  return o;
}

// ---------- Images ----------

const FORMATS = [
  ['png', 'image/png', (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))],
  ['jpg', 'image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['gif', 'image/gif', (b) => b.subarray(0, 4).toString('latin1') === 'GIF8'],
  ['webp', 'image/webp', (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'],
];
function trouverImage(id) {
  for (const [ext, type] of FORMATS) { const f = chemin('images', `${id}.${ext}`); if (existsSync(f)) return { f, type }; }
  return null;
}

/** Au démarrage : enlève les images qui ne servent plus nulle part (copies comprises) depuis trente jours. */
async function menageImages() {
  const utiles = new Set();
  const fouiller = async (d) => {
    for (const x of await readdir(d, { withFileTypes: true })) {
      if (x.isDirectory()) { if (x.name !== 'images') await fouiller(join(d, x.name)); } else if (x.name.endsWith('.json')) {
        for (const id of (await readFile(join(d, x.name), 'utf8')).match(/[0-9a-f]{16}/g) || []) utiles.add(id);
      }
    }
  };
  await fouiller(DONNEES);
  for (const f of await readdir(chemin('images'))) {
    if (!utiles.has(f.split('.')[0]) && Date.now() - (await stat(chemin('images', f))).mtimeMs > GARDE_JOURS * 864e5) await unlink(chemin('images', f));
  }
}

// ---------- Magasins ----------

const magasins = new Map();
async function chargerMagasins() {
  for (const f of await readdir(chemin('magasins'))) {
    if (!/^[0-9a-f]{16}\.json$/.test(f)) continue;
    try { const m = JSON.parse(await readFile(chemin('magasins', f), 'utf8')); magasins.set(m.id, m); } catch (e) { console.warn(`  ! ${f} illisible, laissé de côté :`, e.message); }
  }
}
function monMagasin(id, moi) {
  const m = magasins.get(id);
  if (!m) throw new Refus(404, 'ce magasin n’existe plus');
  if (m.a !== besoinDe(moi).id && !moi.chef) throw new Refus(403, 'ce magasin est à quelqu’un d’autre');
  return m;
}

// ---------- Prévenir les appareils ----------

const flux = new Set();
const dire = (o) => { for (const r of flux) r.write(`data: ${JSON.stringify(o)}\n\n`); };
// Un signe de vie : un appareil qui n'entend plus rien sait que la ligne est coupée.
setInterval(() => dire({ quoi: 'toc' }), 25000).unref();

// ---------- L'application ----------

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
// Seulement les fichiers de l'appli : ni ce serveur, ni ses données, ni .git.
const SERVIS = ['index.html', 'manifest.webmanifest', 'sw.js'], SERVIS_DOSSIERS = ['css', 'js', 'polices', 'icones'];
function fichierServi(p) {
  let rel;
  try { rel = decodeURIComponent(p).replace(/^\/+/, '') || 'index.html'; } catch { return null; }
  if (/[\0\\]/.test(rel) || !TYPES[extname(rel).toLowerCase()]) return null;
  const bouts = rel.split('/');
  if (bouts.some((b) => !b || b.startsWith('.'))) return null;
  if (bouts.length === 1 ? !SERVIS.includes(rel) : !SERVIS_DOSSIERS.includes(bouts[0])) return null;
  const abs = resolve(ICI, rel);
  return abs.startsWith(ICI + sep) ? abs : null;
}

let versionGardee = { quand: 0, v: '' };
/** La version de l'appli : la date de son fichier le plus récent. Les appareils la comparent à la leur. */
async function version() {
  if (Date.now() - versionGardee.quand < 4000) return versionGardee.v;
  let max = 0;
  const voir = async (f) => { max = Math.max(max, (await stat(f)).mtimeMs); };
  for (const f of SERVIS) await voir(join(ICI, f)).catch(() => {});
  for (const d of SERVIS_DOSSIERS) for (const f of await readdir(join(ICI, d)).catch(() => [])) await voir(join(ICI, d, f)).catch(() => {});
  versionGardee = { quand: Date.now(), v: new Date(max).toLocaleString('fr-CA', { dateStyle: 'short', timeStyle: 'medium', hour12: false }) };
  return versionGardee.v;
}
let annoncee = '';
setInterval(async () => {
  const v = await version();
  if (annoncee && v !== annoncee) dire({ quoi: 'version', version: v });
  annoncee = v;
}, 30000).unref();

// ---------- Réponses ----------

function repondre(res, code, contenu, type, entetes = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...entetes });
  res.end(contenu);
}
const json = (res, o, code = 200, entetes) => repondre(res, code, JSON.stringify(o), 'application/json; charset=utf-8', entetes);

// ---------- Les routes ----------

const filPermis = (fil, moi, ids) => {
  if (fil === 'tous') return true;
  const [a, b] = fil.split('-');
  return a < b && ids.includes(a) && ids.includes(b) && (a === moi.id || b === moi.id);
};
const nonLus = (f, moi) => f.messages.filter((x) => x.de !== moi.id && x.quand > (f.lu[moi.id] || 0)).length;
const VIDE = () => ({ messages: [], lu: {} });

const ROUTES = [
  ['GET', /^\/api\/famille$/, async ({ res, moi }) => json(res, { famille: (await famille()).map(vueDe), moi: moi?.id || null, version: await version() })],

  // Entrer chez soi. La première fois, le code envoyé devient le sien.
  ['POST', /^\/api\/entrer$/, async ({ req, res }) => {
    const { qui, code, premier } = await corpsJson(req);
    if (!codeValide(code)) throw new Refus(400, 'Il faut quatre chiffres.');
    await enFile(async () => {
      const f = await famille(), p = f.find((x) => x.id === qui);
      if (!p) throw new Refus(404, 'profil inconnu');
      if (!p.code) {
        if (!premier) throw new Refus(409, 'Ce profil n’a pas encore de code.');
        p.code = nouveauCode(code);
        await ecrire('famille.json', f);
        dire({ quoi: 'famille' });
        log(`  ${heure()}  ${p.nom} a choisi son code`);
      } else {
        if (premier) throw new Refus(409, 'Ce profil a déjà un code.');
        const e = essais.get(p.id) || { rates: 0, jusqua: 0 };
        if (e.jusqua > Date.now()) throw new Refus(429, 'Trop d’essais.', { attendre: Math.ceil((e.jusqua - Date.now()) / 1000) });
        if (!egal(p.code.hache, brouille(code, p.code.sel))) {
          e.rates++;
          if (e.rates >= 5) { e.jusqua = Date.now() + 60000; e.rates = 0; }
          essais.set(p.id, e);
          throw new Refus(e.jusqua > Date.now() ? 429 : 403, 'Ce n’est pas le bon code.', e.jusqua > Date.now() ? { attendre: 60 } : undefined);
        }
        essais.delete(p.id);
      }
      json(res, { cle: nouvelleCle(p), moi: vueDe(p) });
    });
  }],

  ['POST', /^\/api\/code$/, async ({ req, res, moi }) => {
    besoinDe(moi);
    const { ancien, nouveau } = await corpsJson(req);
    if (!codeValide(nouveau)) throw new Refus(400, 'Il faut quatre chiffres.');
    await enFile(async () => {
      const f = await famille(), p = f.find((x) => x.id === moi.id);
      if (!codeValide(ancien) || !egal(p.code.hache, brouille(ancien, p.code.sel))) throw new Refus(403, 'Ce n’est pas le bon code.');
      p.code = nouveauCode(nouveau);
      await ecrire('famille.json', f);
      json(res, { cle: nouvelleCle(p) });
    });
  }],

  // Le chef efface le code oublié de quelqu'un, qui en choisit un nouveau.
  ['DELETE', /^\/api\/famille\/(p\d)\/code$/, async ({ res, moi, a: [id] }) => {
    if (!besoinDe(moi).chef) throw new Refus(403, 'Seulement le chef de la rue peut faire ça.');
    await enFile(async () => {
      const f = await famille(), p = f.find((x) => x.id === id);
      if (!p) throw new Refus(404, 'profil inconnu');
      p.code = null;
      essais.delete(id);
      await ecrire('famille.json', f);
      dire({ quoi: 'famille' });
      json(res, { ok: true });
    });
  }],

  ['PUT', /^\/api\/moi$/, async ({ req, res, moi }) => {
    besoinDe(moi);
    const o = await corpsJson(req);
    await enFile(async () => {
      const f = await famille(), p = f.find((x) => x.id === moi.id);
      if (texte(o.nom, 20).trim()) p.nom = texte(o.nom, 20).trim();
      if (/^#[0-9a-f]{6}$/i.test(o.couleur)) p.couleur = o.couleur;
      p.visage = visage(o.visage) || p.visage;
      await ecrire('famille.json', f);
      dire({ quoi: 'famille' });
      json(res, { moi: vueDe(p) });
    });
  }],

  // ── la rue ──
  ['GET', /^\/api\/rue$/, async ({ res, moi }) => {
    const liste = [...magasins.values()], nouvelles = {};
    if (moi) {
      for (const m of liste.filter((x) => x.a === moi.id)) {
        const v = await lire(`ventes/${m.id}.json`, null);
        const n = v ? v.liste.filter((x) => x.date > (v.vu || 0) && x.de !== moi.id).length : 0;
        if (n) nouvelles[m.id] = n;
      }
    }
    json(res, { magasins: liste, nouvelles, famille: (await famille()).map(vueDe) });
  }],
  ['GET', /^\/api\/magasins\/([0-9a-f]{16})$/, async ({ res, a: [id] }) => {
    if (!magasins.has(id)) throw new Refus(404, 'ce magasin n’existe plus');
    json(res, magasins.get(id));
  }],
  ['PUT', /^\/api\/magasins\/([0-9a-f]{16})$/, async ({ req, res, moi, url, a: [id] }) => {
    besoinDe(moi);
    const m = await corpsJson(req);
    if (m.id !== id || !Array.isArray(m.lignes) || !objet(m.decor)) throw new Refus(400, 'ce n’est pas un magasin');
    await enFile(async () => {
      const avant = magasins.get(id);
      if (avant) monMagasin(id, moi);
      await copieDuJour();
      // Quelqu'un d'autre l'a changé entre-temps : l'appareil reçoit cette version, fusionne et renvoie.
      if (avant && Number(url.searchParams.get('rev') || 0) !== avant.rev) throw new Refus(409, 'le magasin a changé', { actuel: avant });
      if (avant) await garderAvant(avant);
      // Il reste à sa propriétaire. Seulement le chef peut le donner à quelqu'un.
      const donne = moi.chef && (await famille()).some((p) => p.id === m.a);
      m.a = donne ? m.a : avant?.a || moi.id;
      m.rev = (avant?.rev || 0) + 1;
      await ecrire(`magasins/${id}.json`, m);
      magasins.set(id, m);
      dire({ quoi: 'rue', id, de: moi.id, par: req.headers['x-appareil'] });
      json(res, { rev: m.rev, a: m.a });
    });
  }],
  ['DELETE', /^\/api\/magasins\/([0-9a-f]{16})$/, async ({ req, res, moi, a: [id] }) => {
    await enFile(async () => {
      monMagasin(id, moi);
      await copieDuJour();
      await rename(chemin('magasins', `${id}.json`), chemin('corbeille', `${id}.json`));
      magasins.delete(id);
      dire({ quoi: 'rue', id, par: req.headers['x-appareil'] });
      json(res, { ok: true });
    });
  }],

  // ── la caisse ──
  ['POST', /^\/api\/magasins\/([0-9a-f]{16})\/ventes$/, async ({ req, res, moi, a: [id] }) => {
    const o = await corpsJson(req);
    if (!magasins.has(id)) throw new Refus(404, 'ce magasin n’existe plus');
    await enFile(async () => {
      const v = await lire(`ventes/${id}.json`, { vu: 0, liste: [] });
      v.liste.push({
        date: Date.now(), de: moi?.id || null, client: texte(o.client, 24), total: nombre(o.total, 1e9),
        articles: (Array.isArray(o.articles) ? o.articles : []).slice(0, 200).map((a) => ({ nom: texte(a?.nom, 200), n: nombre(a?.n, 99), prix: nombre(a?.prix, 999999) })),
      });
      v.liste = v.liste.slice(-500);
      await ecrire(`ventes/${id}.json`, v);
      dire({ quoi: 'ventes', id, a: magasins.get(id).a, de: moi?.id || null });
      json(res, { ok: true });
    });
  }],
  ['GET', /^\/api\/magasins\/([0-9a-f]{16})\/ventes$/, async ({ res, moi, a: [id] }) => {
    monMagasin(id, moi);
    await enFile(async () => {
      const v = await lire(`ventes/${id}.json`, { vu: 0, liste: [] });
      if (magasins.get(id).a === moi.id && v.liste.length && v.vu < v.liste.at(-1).date) { v.vu = Date.now(); await ecrire(`ventes/${id}.json`, v); }
      json(res, { liste: v.liste });
    });
  }],
  ['DELETE', /^\/api\/magasins\/([0-9a-f]{16})\/ventes$/, async ({ res, moi, a: [id] }) => {
    monMagasin(id, moi);
    await enFile(async () => { await copieDuJour(); await ecrire(`ventes/${id}.json`, { vu: Date.now(), liste: [] }); json(res, { ok: true }); });
  }],

  // ── les images et l'album ──
  ['PUT', /^\/api\/images\/([0-9a-f]{16})$/, async ({ req, res, moi, a: [id] }) => {
    besoinDe(moi);
    const b = await corps(req, MAX_IMAGE);
    const format = FORMATS.find(([, , est]) => est(b));
    if (!format) throw new Refus(415, 'ce n’est pas une image');
    if (!trouverImage(id)) await ecrire(`images/${id}.${format[0]}`, b);
    json(res, { ok: true });
  }],
  ['GET', /^\/api\/album$/, async ({ res, moi }) => { besoinDe(moi); json(res, { photos: await lire('album.json', []) }); }],
  ['POST', /^\/api\/album$/, async ({ req, res, moi }) => {
    besoinDe(moi);
    const { id } = await corpsJson(req);
    if (!ID.test(id) || !trouverImage(id)) throw new Refus(400, 'image inconnue');
    await enFile(async () => {
      const l = await lire('album.json', []);
      if (!l.some((x) => x.id === id)) { l.unshift({ id, de: moi.id, quand: Date.now() }); await ecrire('album.json', l); dire({ quoi: 'album' }); }
      json(res, { ok: true });
    });
  }],
  ['DELETE', /^\/api\/album\/([0-9a-f]{16})$/, async ({ res, moi, a: [id] }) => {
    besoinDe(moi);
    await enFile(async () => {
      const l = await lire('album.json', []), x = l.find((p) => p.id === id);
      if (x && x.de !== moi.id && !moi.chef) throw new Refus(403, 'cette photo est à quelqu’un d’autre');
      await copieDuJour();
      await ecrire('album.json', l.filter((p) => p !== x));
      dire({ quoi: 'album' });
      json(res, { ok: true });
    });
  }],

  // ── les lettres ──
  ['GET', /^\/api\/lettres$/, async ({ res, moi }) => {
    besoinDe(moi);
    const fils = [];
    for (const fil of ['tous', ...(await famille()).filter((p) => p.id !== moi.id).map((p) => [p.id, moi.id].sort().join('-'))]) {
      const f = await lire(`lettres/${fil}.json`, VIDE());
      fils.push({ fil, dernier: f.messages.at(-1) || null, nonLus: nonLus(f, moi) });
    }
    json(res, { fils });
  }],
  ['GET', /^\/api\/lettres\/(tous|p\d-p\d)$/, async ({ res, moi, url, a: [fil] }) => {
    if (!filPermis(fil, besoinDe(moi), (await famille()).map((p) => p.id))) throw new Refus(403, 'cette conversation n’est pas à toi');
    const f = await lire(`lettres/${fil}.json`, VIDE());
    const avant = Number(url.searchParams.get('avant')) || Infinity;
    const tous = f.messages.filter((x) => x.quand < avant);
    json(res, { messages: tous.slice(-60), encore: tous.length > 60, lu: f.lu });
  }],
  ['POST', /^\/api\/lettres\/(tous|p\d-p\d)$/, async ({ req, res, moi, a: [fil] }) => {
    if (!filPermis(fil, besoinDe(moi), (await famille()).map((p) => p.id))) throw new Refus(403, 'cette conversation n’est pas à toi');
    const o = await corpsJson(req);
    const x = { id: ID.test(o.id) ? o.id : randomBytes(8).toString('hex'), de: moi.id, quand: Date.now() };
    if (texte(o.texte, 2000).trim()) x.texte = texte(o.texte, 2000).trim();
    if (visage(o.image)?.t === 'img') x.image = { ...visage(o.image), dessin: !!o.image.dessin };
    if (ID.test(o.magasin)) x.magasin = o.magasin;
    if (!x.texte && !x.image && !x.magasin) throw new Refus(400, 'message vide');
    await enFile(async () => {
      await copieDuJour();
      const f = await lire(`lettres/${fil}.json`, VIDE());
      if (!f.messages.some((y) => y.id === x.id)) { // le même message renvoyé après une coupure ne compte qu'une fois
        if (f.messages.length && x.quand <= f.messages.at(-1).quand) x.quand = f.messages.at(-1).quand + 1;
        f.messages.push(x);
        f.lu[moi.id] = x.quand;
        await ecrire(`lettres/${fil}.json`, f);
        dire({ quoi: 'lettres', fil, de: moi.id });
      }
      json(res, { message: x });
    });
  }],
  ['POST', /^\/api\/lettres\/(tous|p\d-p\d)\/lu$/, async ({ req, res, moi, a: [fil] }) => {
    if (!filPermis(fil, besoinDe(moi), (await famille()).map((p) => p.id))) throw new Refus(403, 'cette conversation n’est pas à toi');
    const { jusqua } = await corpsJson(req);
    await enFile(async () => {
      const f = await lire(`lettres/${fil}.json`, VIDE());
      if (f.messages.length && nombre(jusqua, Date.now() + 1000) > (f.lu[moi.id] || 0)) {
        f.lu[moi.id] = nombre(jusqua, Date.now() + 1000);
        await ecrire(`lettres/${fil}.json`, f);
        dire({ quoi: 'lu', fil, de: moi.id });
      }
      json(res, { ok: true });
    });
  }],
];

async function traiter(req, res) {
  const url = new URL(req.url, 'http://maison');
  const p = url.pathname;

  if (p === '/health') {
    const sur = !!req.socket.encrypted;
    return json(res, { ok: true, app: 'jazz', name: hostname(), secure: sur, build: await version(), magasins: magasins.size, addresses: adresses(sur), https: adresses(true) }, 200, { 'Access-Control-Allow-Origin': '*' });
  }
  if (p === '/api/flux' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.write(`retry: 3000\ndata: ${JSON.stringify({ quoi: 'bonjour', version: await version() })}\n\n`);
    flux.add(res);
    req.on('close', () => flux.delete(res));
    return undefined;
  }
  if (p.startsWith('/api/')) {
    for (const [methode, motif, faire] of ROUTES) {
      const a = p.match(motif);
      if (a && methode === req.method) return faire({ req, res, url, a: a.slice(1), moi: await quiEstLa(req) });
    }
    throw new Refus(404, 'introuvable');
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new Refus(405, 'méthode non permise');

  const img = p.match(/^\/images\/([0-9a-f]{16})$/);
  if (img) {
    const x = trouverImage(img[1]);
    if (!x) throw new Refus(404, 'image introuvable');
    return repondre(res, 200, req.method === 'HEAD' ? '' : await readFile(x.f), x.type, { 'Cache-Control': 'public, max-age=31536000, immutable' });
  }

  const f = fichierServi(p);
  const etat = f && await stat(f).catch(() => null);
  if (!etat?.isFile()) throw new Refus(404, 'introuvable');
  const page = f === join(ICI, 'index.html');
  // La page dit à l'appli qu'elle vient du PC, et de quelle version : c'est ce qui allume la rue de la famille.
  const contenu = page ? (await readFile(f, 'utf8')).replace('content="__VERSION__"', `content="${await version()}"`) : null;
  const etag = `"${createHash('sha1').update(contenu || `${etat.size}-${etat.mtimeMs}`).digest('hex').slice(0, 16)}"`;
  const entetes = { ETag: etag, 'Cache-Control': f.endsWith('.woff2') ? 'public, max-age=604800' : 'no-cache' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, entetes); return res.end(); }
  return repondre(res, 200, req.method === 'HEAD' ? '' : contenu ?? await readFile(f), TYPES[extname(f).toLowerCase()], entetes);
}

const guichet = (req, res) => traiter(req, res).catch((e) => {
  if (!(e instanceof Refus)) console.error(`  ! ${heure()} ${req.method} ${req.url} :`, e.message);
  if (!res.headersSent) json(res, { erreur: e.message, ...e.plus }, e instanceof Refus ? e.code : 500);
  else res.end();
});

// ---------- Adresses et certificat ----------

const adressesLan = () => Object.values(networkInterfaces()).flat().filter((n) => n?.family === 'IPv4' && !n.internal).map((n) => n.address);
const adresses = (sur) => adressesLan().map((h) => (sur ? `https://${h}:${HTTPS_PORT}` : `http://${h}:${PORT}`));

// Un téléphone n'installe une application que depuis une adresse https. Comme
// l'Armurerie, on relit le certificat de noter, déjà accepté, sans rien y écrire.
function dossierCert() {
  const essai = [process.env.JAZZ_CERT && resolve(process.env.JAZZ_CERT), join(ICI, 'noter-cert'), join(ICI, '..', 'noter-cert'), join(ICI, '..', 'noter', 'noter-cert')];
  return essai.find((d) => d && existsSync(join(d, 'server.crt')) && existsSync(join(d, 'server.key'))) || null;
}
const lireCert = (d) => ({ cert: readFileSync(join(d, 'server.crt'), 'utf8'), key: readFileSync(join(d, 'server.key'), 'utf8'), quand: statSync(join(d, 'server.crt')).mtimeMs });

function ouvrirHttps() {
  const d = dossierCert();
  if (!d) { log('  ! certificat de noter introuvable : pas de https, donc pas d’installation sur un téléphone'); return false; }
  try {
    const c = lireCert(d);
    const sur = https.createServer({ cert: c.cert, key: c.key }, guichet);
    sur.on('error', (e) => console.warn(`  ! https (${HTTPS_PORT}) indisponible :`, e.message));
    sur.listen(HTTPS_PORT, '0.0.0.0');
    setInterval(() => { // noter refait parfois son certificat
      try { const n = lireCert(d); if (n.quand !== c.quand) { sur.setSecureContext({ cert: n.cert, key: n.key }); c.quand = n.quand; } } catch { /* on garde l'ancien */ }
    }, 3600 * 1000).unref();
    return true;
  } catch (e) { console.warn('  ! certificat de noter illisible :', e.message); return false; }
}

// ---------- Départ ----------

if (process.argv[2] === 'oublier-code') {
  const f = await famille(), p = f.find((x) => x.nom.toLowerCase() === String(process.argv[3] || '').toLowerCase());
  if (!p) { console.error(`Personne ne s’appelle « ${process.argv[3] || ''} ». Il y a : ${f.map((x) => x.nom).join(', ')}.`); process.exit(1); }
  p.code = null;
  await ecrire('famille.json', f);
  console.log(`Le code de ${p.nom} est effacé. À sa prochaine visite, ${p.nom} en choisit un nouveau.`);
  process.exit(0);
}

await famille();
await chargerMagasins();
await menageImages().catch((e) => console.warn('  ! ménage des images impossible :', e.message));

const serveur = http.createServer(guichet);
serveur.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `\n  Le port ${PORT} est déjà pris : la rue est sans doute déjà ouverte.\n` : `\n  ${e.message}\n`);
  process.exit(1);
});
serveur.listen(PORT, '0.0.0.0', async () => {
  log(`\n  jazz-sync — la rue de la famille\n  ${'─'.repeat(52)}`);
  log(`  données    ${DONNEES}  (${magasins.size} magasin${magasins.size > 1 ? 's' : ''})`);
  const sur = ouvrirHttps();
  log(`\n  SUR CE PC\n      http://localhost:${PORT}`);
  if (sur) log(`  HUB ET TÉLÉPHONE ANDROID  (application installable)\n${adresses(true).map((u) => `      ${u}`).join('\n')}`);
  log(`  TABLETTES FIRE\n${adresses(false).map((u) => `      ${u}`).join('\n')}\n`);
  annoncee = await version();
});

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0));
