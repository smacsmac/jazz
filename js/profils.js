// Les personnes de la maison : « Qui est là? », le code secret à quatre chiffres, et mon profil.
import { COULEURS, encreSur } from './modele.js';
import { esc, htmlImage } from './rendu.js';
import { icone } from './icones.js';
import { adresseImage } from './stockage.js';
import { ouvrirFeuille, confirmer, message } from './feuille.js';
import { choisirEmoji } from './images.js';
import { choisirPhoto } from './camera.js';
import { dessiner } from './dessin.js';
import { appel, changerCode, changerProfil, entrer, etat, membre, quiEstLa, sortir, visiter } from './maison.js';
import { boutonEcran } from './ecran.js';
import { son } from './visite.js';

/** La frimousse de quelqu'un, dans sa couleur. */
export const visage = (p) => (p
  ? `<span class="visage" style="--c:${esc(p.couleur)}">${htmlImage(p.visage, adresseImage)}</span>`
  : '<span class="visage" style="--c:#9aa3b5"><span class="emo">👤</span></span>');

// ---------- Qui est là? ----------

const maisonDe = (p) => `<button type="button" class="chez" data-qui="${p.id}" style="--c:${esc(p.couleur)};--e:${encreSur(p.couleur)}">
    <span class="toit"></span><span class="mur"><span class="hublot">${visage(p)}</span><span class="porte"></span></span>
    <span class="plaque">${esc(p.nom)}${p.code ? '' : '<i>Nouveau</i>'}</span></button>`;

/** La page d'entrée : on touche sa maison, puis on fait son code. apres() est appelé une fois entré. */
export function ouvrirPorte(racine, apres) {
  racine.innerHTML = `<div class="rue porte-entree">
    <div class="ciel"><i class="soleil"></i><i class="nuage n1"></i><i class="nuage n2"></i><i class="nuage n3"></i></div>
    <header class="rue-tete"><h1>Qui est là?</h1><p>Touche ta maison pour entrer.</p></header>
    <main class="maisons">${etat.famille.map(maisonDe).join('')}</main>
    <footer class="rue-pied">${boutonEcran('btn')}<button type="button" class="btn" data-visiter>${icone('panier')}<span>Juste visiter la rue</span></button></footer></div>`;
  racine.firstElementChild.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('visiter' in b.dataset) { visiter(); apres(); return; }
    if (!b.dataset.qui) return;
    son('cloche');
    await quiEstLa().catch(() => {}); // quelqu'un a peut-être choisi son code entre-temps
    const p = membre(b.dataset.qui), premier = !p.code;
    if (!await (premier ? choisirCode(p) : faireCode(p))) return;
    await apres();
    if (premier) monProfil(true);
  });
}

// ---------- Le code ----------

/**
 * Le pavé à quatre chiffres. essayer(code) retourne null si c'est bon,
 * ou { titre, texte, erreur } pour recommencer avec autre chose à l'écran.
 */
function pave({ p, titre, texte, essayer }) {
  const f = ouvrirFeuille({
    titre, classe: 'code',
    html: `<div class="code-qui">${visage(p)}<p></p></div><div class="points" role="status" aria-label="Chiffres entrés"><i></i><i></i><i></i><i></i></div>
      <div class="pave">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}<span></span><button type="button" data-n="0">0</button><button type="button" data-effacer aria-label="Effacer un chiffre">${icone('retour')}</button></div>`,
  });
  const phrase = f.el.querySelector('p'), points = f.el.querySelector('.points');
  phrase.textContent = texte;
  let code = '', occupe = false;
  const montrer = () => { [...points.children].forEach((x, i) => x.classList.toggle('plein', i < code.length)); };
  async function taper(n) {
    if (occupe || code.length === 4) return;
    code += n;
    montrer();
    son('pop');
    if (code.length < 4) return;
    occupe = true;
    let suite;
    try { suite = await essayer(code); } catch (e) {
      const attendre = e.attendre ? ` Attends ${e.attendre} secondes.` : '';
      suite = { texte: e.absent ? 'Le PC de la maison ne répond pas. Réessaie dans un instant.' : e.message + attendre, erreur: true };
    }
    if (!suite) { f.fermer(true); return; }
    if (suite.titre) f.el.querySelector('h2').textContent = suite.titre;
    phrase.textContent = suite.texte;
    phrase.classList.toggle('erreur', !!suite.erreur);
    if (suite.erreur) { points.classList.remove('non'); void points.offsetWidth; points.classList.add('non'); }
    await new Promise((ok) => { setTimeout(ok, suite.erreur ? 350 : 150); });
    code = '';
    occupe = false;
    montrer();
  }
  const effacer = () => { if (!occupe) { code = code.slice(0, -1); montrer(); } };
  f.el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.n) taper(b.dataset.n); else if (b && 'effacer' in b.dataset) effacer();
  });
  f.el.addEventListener('keydown', (e) => {
    if (/^\d$/.test(e.key)) { e.preventDefault(); taper(e.key); } else if (e.key === 'Backspace') effacer();
  });
  return f.fini;
}

const faireCode = (p) => pave({
  p, titre: `Allo ${p.nom}!`, texte: 'Fais ton code secret.',
  essayer: async (code) => { await entrer(p.id, code, false); return null; },
});

/** Deux fois le même code, puis garder(code). */
function deuxFois(p, titre, texte, garder) {
  let premier = null;
  return pave({
    p, titre, texte,
    essayer: async (code) => {
      if (!premier) { premier = code; return { titre: 'Encore une fois', texte: 'Refais le même code, pour être certain.' }; }
      if (code !== premier) { premier = null; return { titre, texte: 'Ce n’est pas le même. Choisis ton code encore.', erreur: true }; }
      await garder(code);
      return null;
    },
  });
}
const choisirCode = (p) => deuxFois(p, `Bienvenue, ${p.nom}!`, 'Choisis un code secret de quatre chiffres. Tu le feras chaque fois pour entrer chez toi.', (code) => entrer(p.id, code, true));

async function nouveauCode() {
  let ancien;
  const bon = await pave({
    p: etat.moi, titre: 'Changer mon code', texte: 'Fais d’abord ton code de maintenant.',
    essayer: async (code) => { await appel('POST', 'entrer', { qui: etat.moi.id, code }); ancien = code; return null; },
  });
  if (bon && await deuxFois(etat.moi, 'Nouveau code', 'Choisis ton nouveau code secret.', (code) => changerCode(ancien, code))) message('Ton code est changé.');
}

// ---------- Mon profil ----------

const TEINTES = ['#e8306f', '#f0452e', '#ff7a3d', '#ffb52e', '#8ed14f', '#1fa187', '#5bc3f0', '#2f6fed', '#5b3fd1', '#a77bf3', '#ff9ec4', '#8a5637'];

export async function monProfil(bienvenue = false) {
  const corps = () => {
    const p = etat.moi;
    const oublis = p.chef ? etat.famille.filter((x) => x.id !== p.id && x.code) : [];
    return `<div class="moi">${visage(p)}<div class="sources">
          <button type="button" data-dessin>${icone('dessin')}<span>Dessin</span></button><button type="button" data-photo>${icone('photo')}<span>Photo</span></button><button type="button" data-emoji>${icone('emoji')}<span>Emoji</span></button></div></div>
      <h3>Ma couleur</h3><div class="teintes">${[...new Set([...TEINTES, p.couleur])].map((c) => `<button type="button" class="pastille" style="--c:${c}" data-couleur="${c}" aria-pressed="${c === p.couleur}" aria-label="Couleur ${c}"></button>`).join('')}</div>
      <div class="pile">${bienvenue
    ? '<button type="button" class="btn principal gros" data-fermer>C’est moi!</button>'
    : `<button type="button" class="btn" data-code>${icone('cadenas')}<span>Changer mon code</span></button><button type="button" class="btn principal" data-sortir>${icone('sortir')}<span>Changer de personne</span></button>`}</div>
      ${p.chef ? '<p class="note">👑 Tu as les clés de toute la rue : tu peux modifier, donner ou effacer le magasin de n’importe qui.</p>' : ''}
      ${oublis.length && !bienvenue ? `<details class="aide"><summary>Quelqu’un a oublié son code?</summary><p>Son code sera effacé, et cette personne en choisira un nouveau. Ses magasins et ses messages restent là.</p><div class="pile">${oublis.map((x) => `<button type="button" class="btn" data-oubli="${x.id}">${visage(x)}<span>Effacer le code de ${esc(x.nom)}</span></button>`).join('')}</div></details>` : ''}`;
  };
  const f = ouvrirFeuille({ titre: bienvenue ? 'De quoi as-tu l’air?' : etat.moi.nom, classe: 'petite profil', html: corps() });
  const refaire = () => { if (etat.moi) f.el.querySelector('.feuille-corps').innerHTML = corps(); };
  f.el.addEventListener('click', async (e) => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    try {
      let v;
      if (d.couleur) { await changerProfil({ couleur: d.couleur }); refaire(); return; }
      if ('dessin' in d) v = await dessiner({ depart: etat.moi.visage.dessin ? adresseImage(etat.moi.visage.id) : null });
      else if ('photo' in d) v = await choisirPhoto();
      else if ('emoji' in d) { const x = await choisirEmoji(); v = x && { t: 'emoji', v: x }; }
      else if ('code' in d) { f.fermer(); await nouveauCode(); return; }
      else if ('sortir' in d) { f.fermer(); sortir(); return; }
      else if (d.oubli) {
        const x = membre(d.oubli);
        if (!await confirmer({ titre: `Effacer le code de ${x.nom}?`, texte: `${x.nom} en choisira un nouveau la prochaine fois.`, oui: 'Oui, effacer', non: 'Non' })) return;
        await appel('DELETE', `famille/${x.id}/code`);
        await quiEstLa();
        refaire();
        message(`Le code de ${x.nom} est effacé.`);
        return;
      }
      if (v) { await changerProfil({ visage: v }); refaire(); }
    } catch (err) { console.error(err); message(err.message); }
  });
  await f.fini;
}
