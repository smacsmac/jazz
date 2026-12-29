// Transforme un magasin en HTML. Le même rendu sert à l'atelier (édition),
// au magasin ouvert et au fichier qu'on envoie aux amis.
import { POLICES, BADGES, encreSur, estVide } from './modele.js';
import { argent, articleDe, htmlArticle } from './visite.js';
import { icone } from './icones.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Motifs ----------

const COEUR = 'M0 7C-9 0-7-8-3-8-1-8 0-6 0-5 0-6 1-8 3-8 7-8 9 0 0 7z';
const ETOILE = 'M0-9 2.6-3 9-2.5 4 1.8 5.6 8.5 0 5-5.6 8.5-4 1.8-9-2.5-2.6-3z';
const tuile = (l, h, corps) => ({ l, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}">${corps}</svg>` });

function dessinMotif(motif, c, emoji) {
  switch (motif) {
    case 'pois': return tuile(56, 56, `<g fill="${c}"><circle cx="14" cy="14" r="8"/><circle cx="42" cy="42" r="8"/></g>`);
    case 'rayures': return tuile(56, 56, `<path fill="${c}" d="M0 0h28v56H0z"/>`);
    case 'carreaux': return tuile(56, 56, `<g fill="${c}"><path fill-opacity=".55" d="M0 0h28v56H0z"/><path fill-opacity=".55" d="M0 0h56v28H0z"/></g>`);
    case 'coeurs': return tuile(68, 68, `<g fill="${c}"><path transform="translate(17 18) rotate(-12)" d="${COEUR}"/><path transform="translate(51 52) rotate(10) scale(1.35)" d="${COEUR}"/></g>`);
    case 'etoiles': return tuile(96, 96, `<g fill="${c}"><path transform="translate(22 24) rotate(10)" d="${ETOILE}"/><path transform="translate(70 66) rotate(-14) scale(1.5)" d="${ETOILE}"/><circle cx="72" cy="18" r="2.5"/><circle cx="24" cy="74" r="3"/></g>`);
    case 'vagues': return tuile(72, 36, `<path fill="none" stroke="${c}" stroke-width="7" d="M-18 18C-9 6 9 6 18 18s27 12 36 0 27-12 36 0"/>`);
    case 'zigzag': return tuile(48, 40, `<path fill="none" stroke="${c}" stroke-width="9" d="m-12 32 24-24 24 24 24-24"/>`);
    case 'confettis': return tuile(90, 90, `<g fill="${c}"><path transform="translate(16 18) rotate(30)" d="M0 0h14v6H0z"/><path transform="translate(62 12) rotate(-40)" d="M0 0h14v6H0z"/><circle cx="44" cy="44" r="5"/><path transform="translate(18 66) rotate(-20)" d="M0 0h14v6H0z"/><path transform="translate(70 58) rotate(70)" d="M0 0h14v6H0z"/><circle cx="82" cy="34" r="4"/><circle cx="48" cy="80" r="4"/></g>`);
    case 'arcenciel': {
      const arc = (x, y) => ['#ff8f8f', '#ffc46b', '#fff08a', '#a4e59a', '#8fc9ff'].map((k, i) => `<path fill="none" stroke="${k}" stroke-width="4.5" d="M${x - 24 + i * 4.5} ${y}a${24 - i * 4.5} ${24 - i * 4.5} 0 0 1 ${48 - i * 9} 0"/>`).join('');
      return tuile(130, 110, arc(34, 42) + arc(98, 98));
    }
    case 'emoji': return tuile(110, 110, `<g font-size="30" text-anchor="middle" font-family="Apple Color Emoji,Segoe UI Emoji,Noto Color Emoji,sans-serif" opacity=".55"><text transform="translate(30 40) rotate(-14)">${esc(emoji)}</text><text transform="translate(84 94) rotate(12)">${esc(emoji)}</text></g>`);
    default: return null;
  }
}

/** Valeur CSS de background-image + background-size pour un motif. */
export function styleMotif(motif, c, emoji) {
  const t = dessinMotif(motif, c, emoji);
  if (!t) return '';
  const url = encodeURIComponent(t.svg).replace(/['()]/g, (x) => `%${x.charCodeAt(0).toString(16)}`);
  return `background-image:url('data:image/svg+xml,${url}');background-size:${t.l}px ${t.h}px;`;
}

// ---------- Morceaux ----------

export function htmlImage(img, src) {
  if (!img) return '';
  if (img.t === 'emoji') return `<span class="emo">${esc(img.v)}</span>`;
  return `<img data-img="${img.id}" src="${src(img.id)}" alt="" draggable="false">`;
}

export const htmlPrix = (prix, monnaie) => `<span class="prix"><b>${prix === 0 ? 'Gratuit' : esc(argent(prix, monnaie))}</b></span>`;

function htmlTexte(b, ligne, article) {
  if (!b.texte.trim()) return '';
  // Le premier texte d'une ligne à vendre est le nom de l'article : il est en gras, comme dans le panier.
  const nomme = article ? ligne.boites.find((x) => x.texte.trim()) === b : b.image;
  if (!nomme) return `<p class="texte t-${b.taille}">${esc(b.texte)}</p>`;
  const [premiere, ...reste] = b.texte.trimStart().split('\n');
  return `<p class="texte t-${b.taille}"><strong>${esc(premiere)}</strong>${reste.length ? `\n${esc(reste.join('\n'))}` : ''}</p>`;
}

/** Ce qu'il manque à la ligne pour être un article complet, réparti entre ses boîtes vides. */
const BESOINS = [
  { cle: 'image', icone: 'photo', nom: 'Image', a: (b) => b.image },
  { cle: 'texte', icone: 'texte', nom: 'Texte', a: (b) => b.texte.trim() },
  { cle: 'prix', icone: 'prix', nom: 'Prix', a: (b) => b.prix !== null },
];
function idee(b, ligne) {
  const manque = BESOINS.filter((x) => !ligne.boites.some(x.a));
  const vides = ligne.boites.filter(estVide), i = vides.indexOf(b);
  const pour = i === vides.length - 1 ? manque.slice(i) : manque.slice(i, i + 1);
  if (!pour.length || pour.length > 2) return { icone: 'plus', nom: 'Remplir' };
  return { cle: pour[0].cle, icone: pour[0].icone, nom: pour.length > 1 ? `${pour[0].nom} et ${pour[1].nom.toLowerCase()}` : pour[0].nom };
}

export function htmlCase(b, ligne, m, { edit = false, src }) {
  const vide = estVide(b), article = articleDe(ligne), manque = vide && edit && idee(b, ligne);
  const fond = b.fond || m.decor.boite.fond;
  const couleurs = `--bf:${fond};--bb:${b.bord || m.decor.boite.bord};--be:${b.encre || encreSur(fond)};`;
  const haute = b.h >= Math.max(...ligne.boites.map((x) => x.h));
  const seule = b.image && !b.texte.trim() && b.prix === null;
  const contenu = vide
    ? edit ? `<span class="a-remplir">${icone(manque.icone)}<span>${manque.nom}</span></span>` : ''
    : (b.image ? `<div class="image ${b.image.t === 'emoji' ? 'emoji' : b.cadrage}${seule ? ' seule' : ''}">${htmlImage(b.image, src)}</div>` : '')
      + htmlTexte(b, ligne, article)
      + (b.prix !== null ? `<div class="vente">${htmlPrix(b.prix, m.monnaie)}${article.epuise ? '' : `<button type="button" class="acheter" data-achat="${ligne.id}"${edit ? ' tabindex="-1"' : ''}>Acheter</button>`}</div>` : '');
  const nom = b.texte.trim().split('\n')[0] || (vide ? `Boîte vide (${manque.nom})` : 'Boîte');
  return `<div class="case${haute ? ' haute' : ''}${vide ? ' vide' : ''}${article?.epuise ? ' epuisee' : ''}" data-b="${b.id}"${manque?.cle ? ` data-idee="${manque.cle}"` : ''} style="--w:${b.w.toFixed(5)};--h:${Math.round(b.h)};${couleurs}"${edit ? ` tabindex="0" role="button" aria-label="Modifier : ${esc(nom)}"` : ''}>`
    + `<div class="boite">${contenu}</div>`
    + (b.badge && !vide ? `<span class="badge b-${b.badge}">${BADGES[b.badge]}</span>` : '')
    + '</div>';
}

/** L'article de cette ligne, comme les clients le verront dans leur panier. */
export function htmlApercu(ligne, m, src) {
  const a = articleDe(ligne);
  return a ? htmlArticle(a, htmlImage(ligne.boites.find((b) => b.id === a.image)?.image, src), m.monnaie) : '';
}

export function htmlLigne(ligne, m, opts) {
  return `<section class="ligne" data-l="${ligne.id}" style="--l:${ligne.l.toFixed(4)}">${ligne.boites.map((b) => htmlCase(b, ligne, m, opts)).join('')}</section>`;
}

export function htmlEnseigne(m, { edit = false, src }) {
  const plein = m.logo && (m.logo.t === 'emoji' || m.logoForme === 'plein');
  const seul = m.logo && m.logoSeul;
  const logo = m.logo
    ? `<div class="logo f-${plein ? 'plein' : m.logoForme} l-${m.logoTaille} ${m.logo.t}">${htmlImage(m.logo, src)}</div>`
    : edit ? `<div class="logo f-rond l-${m.logoTaille} a-choisir">${icone('photo')}<span>Mon logo</span></div>` : '';
  // Une image très longue ou très haute est coupée un peu, pour que l'enseigne garde une forme d'enseigne.
  const forme = plein ? ` pleine l-${m.logoTaille}" style="--k:${Math.min(4, Math.max(0.6, m.logo.k || 1)).toFixed(4)}` : '';
  return `<header class="enseigne${seul ? ' sans-nom' : ''}${forme}"${edit ? ' tabindex="0" role="button" aria-label="Modifier le logo et le nom"' : ''}>${logo}`
    + `<div class="noms"><h1>${esc(m.nom || (edit ? 'Mon magasin' : ''))}</h1>${m.slogan ? `<p class="slogan">${esc(m.slogan)}</p>` : ''}</div></header>`;
}

export function htmlFond(m, { src }) {
  const f = m.decor.fond;
  const fond = f.image
    ? `<img class="photo-fond" data-img="${f.image.id}" src="${src(f.image.id)}" alt="">`
    : `<div class="motif" style="${styleMotif(f.motif, f.motifCouleur, f.emoji)}"></div>`;
  let effet = '';
  if (m.decor.effet) {
    const monte = ['🎈', '🫧', '🚀', '🦋'].includes(m.decor.effet);
    effet = `<div class="effet${monte ? ' monte' : ''}">${Array.from({ length: 14 }, (_, i) => {
      const x = (i * 61.8 + 4) % 97, duree = 11 + ((i * 7) % 9), depart = -((i * 5.3) % duree), t = 18 + ((i * 11) % 22);
      return `<span style="left:${x.toFixed(1)}%;font-size:${t}px;animation-duration:${duree}s;animation-delay:${depart.toFixed(1)}s">${esc(m.decor.effet)}</span>`;
    }).join('')}</div>`;
  }
  return fond + effet;
}

export function styleMagasin(m) {
  const d = m.decor, p = POLICES[d.police];
  return `--fond:${d.fond.couleur};--a1:${d.auvent1};--a2:${d.auvent2};--accent:${d.accent};--sur-accent:${encreSur(d.accent)};`
    + `--bf:${d.boite.fond};--bb:${d.boite.bord};--be:${encreSur(d.boite.fond)};--e:${d.boite.epais};--r:${d.boite.rond};--sb:${d.boite.style};`
    + `--police:'${p.famille}';--gras:${p.titre};`;
}

export const htmlAuvent = (m) => (m.decor.auvent ? '<div class="auvent"><i></i></div>' : '');

// Une ligne complètement vide disparaît pour les clients.
export const htmlLignes = (m, opts) => m.lignes.filter((l) => l.boites.some((b) => !estVide(b))).map((l) => htmlLigne(l, m, opts)).join('');

/** Le magasin complet, tel que les clients le voient. */
export function htmlMagasin(m, opts) {
  return `<div class="magasin" data-etiquette="${m.decor.etiquette}" style="${styleMagasin(m)}">`
    + `<div class="fond">${htmlFond(m, opts)}</div>${htmlAuvent(m)}`
    + `<div class="page">${htmlEnseigne(m, opts)}<main class="lignes">${htmlLignes(m, opts)}</main></div></div>`;
}
