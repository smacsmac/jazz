// Le serveur de la maison et la fusion, sans navigateur :  node tests/test-pc.mjs
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fusion } from '../js/fusion.js';
import * as M from '../js/modele.js';

let faits = 0;
const essai = async (nom, f) => { try { await f(); faits++; console.log('  ok   ', nom); } catch (e) { console.log('  RATÉ ', nom, '\n', e); process.exitCode = 1; } };

// ---------- La fusion : deux personnes dans le même magasin ----------

const base = M.nouveauMagasin('Essai', 'bonbon');
const deux = () => [M.copie(base), M.copie(base)];
const unir = (b, moi, eux) => M.normaliser(fusion(b, moi, eux));
const ids = (m) => m.lignes.map((l) => l.id);

await essai('chacun change une boîte : on garde les deux', () => {
  const [moi, eux] = deux();
  moi.lignes[1].boites[0].texte = 'Gâteau';
  eux.lignes[1].boites[0].image = { t: 'img', id: '00000000000000aa', dessin: false, k: null };
  eux.lignes[1].boites[1].texte = 'Vanille';
  const [a, b] = unir(base, moi, eux).lignes[1].boites;
  assert.deepEqual([a.texte, a.image.id, b.texte], ['Gâteau', '00000000000000aa', 'Vanille']);
});
await essai('deux lignes ajoutées à des endroits différents', () => {
  const [moi, eux] = deux(), a = M.nouvelleLigne(2), b = M.nouvelleLigne(3);
  moi.lignes.splice(1, 0, a);
  eux.lignes.push(b);
  assert.deepEqual(ids(unir(base, moi, eux)), [ids(base)[0], a.id, ids(base)[1], ids(base)[2], b.id]);
});
await essai('une ligne enlevée part, sauf si l’autre y a travaillé', () => {
  const [moi, eux] = deux();
  moi.lignes.splice(1, 1);
  assert.equal(unir(base, moi, eux).lignes.length, 2);
  eux.lignes[1].boites[0].texte = 'Mon travail';
  assert.equal(unir(base, moi, eux).lignes.length, 3);
});
await essai('déplacer des lignes garde le texte de l’autre', () => {
  const [moi, eux] = deux();
  moi.lignes.reverse();
  eux.lignes[0].boites[0].texte = 'Neuf';
  for (const r of [unir(base, moi, eux), unir(base, eux, moi)]) {
    assert.deepEqual(ids(r), ids(base).reverse());
    assert.equal(r.lignes[2].boites[0].texte, 'Neuf');
  }
});
await essai('jamais deux prix dans une ligne', () => {
  const [moi, eux] = deux();
  moi.lignes[1].boites[0].prix = 3;
  eux.lignes[1].boites[2].prix = 4;
  for (const l of unir(base, moi, eux).lignes) assert.ok(l.boites.filter((b) => b.prix !== null).length <= 1);
});

// ---------- Le serveur ----------

const dossier = mkdtempSync(join(tmpdir(), 'jazz-'));
const PORT = 18802, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT, JAZZ_DONNEES: dossier, JAZZ_CERT: '', JAZZ_FAMILLE: 'Chef,Un,Deux', JAZZ_CHEF: 'Chef', JAZZ_QUIET: '1' };
const serveur = new URL('../jazz-sync.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1');
const processus = spawn(process.execPath, [serveur], { env, stdio: ['ignore', 'ignore', 'inherit'] });
for (let i = 0; i < 50; i++) { try { await fetch(`${BASE}/health`); break; } catch { await new Promise((r) => { setTimeout(r, 100); }); } }

const demander = async (methode, chemin, corps, cle) => {
  const r = await fetch(`${BASE}/api/${chemin}`, { method: methode, headers: { 'content-type': 'application/json', ...(cle && { 'x-cle': cle }) }, body: corps && (corps instanceof Uint8Array ? corps : JSON.stringify(corps)) });
  return { code: r.status, ...await r.json() };
};
const entrer = async (qui, code, premier = true) => (await demander('POST', 'entrer', { qui, code, premier })).cle;
const [chef, un, deuxieme] = [await entrer('p1', '9999'), await entrer('p2', '1234'), await entrer('p3', '5678')];
const m = { ...M.nouveauMagasin('À Un', 'chat'), maj: 1 };

await essai('sert l’appli, jamais le serveur ni les données', async () => {
  assert.match(await (await fetch(`${BASE}/`)).text(), /name="version" content="\d{4}-/);
  assert.equal((await fetch(`${BASE}/js/app.js`)).status, 200);
  for (const f of ['jazz-sync.mjs', '.git/HEAD', 'jazz-donnees/secret', '.gitignore', 'README.md', 'js/%2e%2e/jazz-sync.mjs', 'tests/test-pc.mjs']) assert.equal((await fetch(`${BASE}/${f}`)).status, 404, f);
});
await essai('dit au hub que c’est elle', async () => { const h = await (await fetch(`${BASE}/health`)).json(); assert.deepEqual([h.ok, h.app], [true, 'jazz']); });
await essai('un code choisi ne se remplace pas, et cinq erreurs font attendre', async () => {
  assert.equal((await demander('POST', 'entrer', { qui: 'p3', code: '0000', premier: true })).code, 409);
  for (let i = 0; i < 4; i++) assert.equal((await demander('POST', 'entrer', { qui: 'p3', code: '0000' })).code, 403);
  assert.equal((await demander('POST', 'entrer', { qui: 'p3', code: '0000' })).code, 429);
  assert.equal((await demander('POST', 'entrer', { qui: 'p3', code: '5678' })).code, 429);
});
await essai('chacun modifie son magasin; le chef, tous', async () => {
  const la = `magasins/${m.id}`;
  assert.equal((await demander('PUT', la, m)).code, 401);
  assert.deepEqual(await demander('PUT', la, m, un), { code: 200, rev: 1, a: 'p2' });
  assert.equal((await demander('PUT', `${la}?rev=1`, m, deuxieme)).code, 403);
  assert.equal((await demander('DELETE', la, undefined, deuxieme)).code, 403);
  assert.deepEqual(await demander('PUT', `${la}?rev=1`, { ...m, a: null }, chef), { code: 200, rev: 2, a: 'p2' });
  assert.equal((await demander('PUT', `${la}?rev=2`, { ...m, a: 'p3' }, un)).a, 'p2'); // seul le chef peut donner
  assert.equal((await demander('PUT', `${la}?rev=3`, { ...m, a: 'p3' }, chef)).a, 'p3');
  assert.equal((await demander('PUT', `${la}?rev=4`, { ...m, a: 'p2' }, chef)).a, 'p2');
});
await essai('une version dépassée n’écrase rien', async () => {
  const r = await demander('PUT', `magasins/${m.id}?rev=1`, m, un);
  assert.deepEqual([r.code, r.actuel.rev], [409, 5]);
});
await essai('la caisse : le chef regarde sans effacer la surprise', async () => {
  await demander('POST', `magasins/${m.id}/ventes`, { client: 'Deux', total: 3, articles: [{ nom: 'Chat', n: 1, prix: 3 }] }, deuxieme);
  assert.equal((await demander('GET', `magasins/${m.id}/ventes`, undefined, deuxieme)).code, 403);
  assert.equal((await demander('GET', `magasins/${m.id}/ventes`, undefined, chef)).liste.length, 1);
  assert.equal((await demander('GET', 'rue', undefined, un)).nouvelles[m.id], 1);
  await demander('GET', `magasins/${m.id}/ventes`, undefined, un);
  assert.deepEqual((await demander('GET', 'rue', undefined, un)).nouvelles, {});
});
await essai('une lettre à deux se lit seulement à deux', async () => {
  assert.equal((await demander('POST', 'lettres/p2-p3', { id: '00000000000000ab', texte: 'Allo!' }, un)).code, 200);
  await demander('POST', 'lettres/p2-p3', { id: '00000000000000ab', texte: 'Allo!' }, un); // renvoyée après une coupure
  assert.equal((await demander('GET', 'lettres/p2-p3', undefined, deuxieme)).messages.length, 1);
  assert.equal((await demander('GET', 'lettres/p2-p3', undefined, chef)).code, 403);
  assert.equal((await demander('GET', 'lettres', undefined, deuxieme)).fils.find((f) => f.fil === 'p2-p3').nonLus, 1);
});
await essai('l’album prend des images, rien d’autre', async () => {
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  assert.equal((await demander('PUT', 'images/00000000000000cc', new TextEncoder().encode('<svg onload=alert(1)>'), un)).code, 415);
  assert.equal((await demander('PUT', 'images/00000000000000cc', png, un)).code, 200);
  assert.equal((await demander('POST', 'album', { id: '00000000000000cc' }, un)).code, 200);
  assert.equal((await fetch(`${BASE}/images/00000000000000cc`)).headers.get('content-type'), 'image/png');
  assert.equal((await demander('DELETE', 'album/00000000000000cc', undefined, deuxieme)).code, 403);
});
await essai('un code effacé par le chef ferme aussi les visites en cours', async () => {
  assert.equal((await demander('DELETE', 'famille/p1/code', undefined, un)).code, 403);
  assert.equal((await demander('DELETE', 'famille/p2/code', undefined, chef)).code, 200);
  assert.equal((await demander('GET', 'album', undefined, un)).code, 401);
  assert.ok(await entrer('p2', '4321'));
});
await essai('oublier-code marche depuis le PC, et aucun code n’est écrit en clair', () => {
  assert.equal(spawnSync(process.execPath, [serveur, 'oublier-code', 'chef'], { env }).status, 0);
  const f = readFileSync(join(dossier, 'famille.json'), 'utf8');
  assert.equal(JSON.parse(f)[0].code, null);
  assert.ok(!/"(9999|1234|4321|5678)"/.test(f));
});

processus.kill();
rmSync(dossier, { recursive: true, force: true });
console.log(process.exitCode ? '\nIl y a des ratés.' : `\n${faits} essais réussis.`);
