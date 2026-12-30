// La boîte aux lettres : une conversation avec chaque personne de la maison, et une avec tout le monde.
// Les messages restent pour toujours sur le PC : on peut remonter dans le temps.
import { nouvelId } from './modele.js';
import { esc } from './rendu.js';
import { icone } from './icones.js';
import { adresseImage, listerMagasins, pousser } from './stockage.js';
import { ouvrirFeuille, message } from './feuille.js';
import { choisirEmoji } from './images.js';
import { choisirPhoto } from './camera.js';
import { dessiner } from './dessin.js';
import { appel, etat, membre } from './maison.js';
import { visage } from './profils.js';
import { devanture } from './devanture.js';
import { son } from './visite.js';

const filDe = (qui) => (qui === 'tous' ? 'tous' : [etat.moi.id, qui].sort().join('-'));
const autreDe = (fil) => (fil === 'tous' ? 'tous' : fil.split('-').find((x) => x !== etat.moi.id));
const nomDe = (qui) => (qui === 'tous' ? 'Toute la famille' : membre(qui)?.nom || 'Quelqu’un');
export const visages = (qui) => (qui === 'tous' ? `<span class="visages">${etat.famille.map(visage).join('')}</span>` : visage(membre(qui)));

/** Met à jour etat.nonLus et retourne les conversations. */
export async function compterLettres() {
  const { fils } = await appel('GET', 'lettres');
  etat.nonLus = fils.reduce((s, f) => s + f.nonLus, 0);
  return fils;
}

const jourDe = (t) => new Date(t).toDateString();
function nomDuJour(t) {
  const d = new Date(t), hier = new Date();
  if (jourDe(t) === hier.toDateString()) return 'Aujourd’hui';
  hier.setDate(hier.getDate() - 1);
  if (jourDe(t) === hier.toDateString()) return 'Hier';
  return d.toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
const heureDe = (t) => new Date(t).toLocaleTimeString('fr-CA', { hour: 'numeric', minute: '2-digit' });
/** Un ou deux ou trois emojis tout seuls s'affichent en géant. */
const rienQueEmojis = (t) => /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\s){1,24}$/u.test(t) && [...new Intl.Segmenter('fr').segment(t.replace(/\s/g, ''))].length <= 3;

function resume(x) {
  if (!x) return 'Dis allo!';
  const qui = x.de === etat.moi.id ? 'Toi : ' : '';
  return qui + (x.texte || (x.magasin ? 'une invitation' : x.image?.dessin ? 'un dessin' : 'une photo'));
}

/** Envoie un message. L'image est poussée au PC avant, pour que personne ne reçoive un cadre vide. */
export async function ecrire(qui, contenu) {
  await pousser();
  return (await appel('POST', `lettres/${filDe(qui)}`, contenu)).message;
}

export async function ouvrirLettres(racine, demande) {
  const adresse = location.hash;
  let fils = await compterLettres();
  // Sans choix précis : d'abord ce qui n'est pas lu, sinon la conversation la plus récente.
  const parDate = fils.filter((f) => f.dernier).sort((a, b) => b.dernier.quand - a.dernier.quand);
  const qui = demande || autreDe((parDate.find((f) => f.nonLus) || parDate[0] || { fil: 'tous' }).fil);
  if (qui !== 'tous' && (qui === etat.moi.id || !membre(qui))) { location.replace('#/lettres'); return null; }
  const fil = filDe(qui);
  const magasins = await listerMagasins().catch(() => []);
  if (location.hash !== adresse) return null; // déjà parti ailleurs

  let messages = [], encore = false, lu = {}, piece = null, ferme = false, brouillon = null;
  racine.innerHTML = `<div class="page-maison lettres"><div class="barre"><a class="btn" href="#/">${icone('retour')}<span>La rue</span></a><h1>Mes lettres</h1></div>
    <nav class="fils" aria-label="Conversations"></nav>
    <section class="fil" aria-label="${esc(nomDe(qui))}"><div class="courrier" tabindex="-1"></div>
      <form class="plume"><div class="piece" hidden></div>
        <div class="plume-outils"><button type="button" class="rond" data-dessin aria-label="Faire un dessin">${icone('dessin')}</button><button type="button" class="rond" data-photo aria-label="Mettre une photo">${icone('photo')}</button><button type="button" class="rond" data-emoji aria-label="Mettre un emoji">${icone('emoji')}</button></div>
        <textarea rows="1" maxlength="2000" aria-label="Ton message" placeholder="Écris à ${esc(qui === 'tous' ? 'toute la famille' : nomDe(qui))}…"></textarea>
        <button type="submit" class="btn principal" aria-label="Envoyer">${icone('envoyer')}<span>Envoyer</span></button></form></section></div>`;
  const $ = (s) => racine.querySelector(s);
  const courrier = $('.courrier'), champ = $('textarea'), form = $('form'), cadre = $('.piece');

  const montrerFils = () => {
    $('.fils').innerHTML = fils.map((f) => {
      const a = autreDe(f.fil);
      return `<a href="#/lettres/${a}"${f.fil === fil ? ' aria-current="page"' : ''}>${visages(a)}<span class="fil-nom"><b>${esc(nomDe(a))}</b><small>${esc(resume(f.dernier))}</small></span>${f.nonLus && f.fil !== fil ? `<i class="pastille-nombre">${f.nonLus}</i>` : ''}</a>`;
    }).join('');
    $('.fils [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  };

  function bulle(x, i) {
    const avant = messages[i - 1], moi = x.de === etat.moi.id, p = membre(x.de);
    const suite = avant?.de === x.de && jourDe(avant.quand) === jourDe(x.quand) && x.quand - avant.quand < 10 * 60000;
    const boutique = x.magasin && magasins.find((m) => m.id === x.magasin);
    const geant = x.texte && !x.image && rienQueEmojis(x.texte);
    return (avant && jourDe(avant.quand) === jourDe(x.quand) ? '' : `<p class="jour"><span>${nomDuJour(x.quand)}</span></p>`)
      + `<div class="mot${moi ? ' de-moi' : ''}${suite ? ' suite' : ''}" style="--c:${esc(p?.couleur || '#9aa3b5')}">${moi ? '' : visage(p)}<div class="bulle${geant ? ' geant' : ''}">
        ${!moi && qui === 'tous' && !suite ? `<b class="de">${esc(p?.nom || '')}</b>` : ''}
        ${x.image ? `<button type="button" class="b-image" data-image="${x.image.id}" aria-label="Voir ${x.image.dessin ? 'le dessin' : 'la photo'} en grand"><img src="${adresseImage(x.image.id)}" alt="" decoding="async"></button>` : ''}
        ${x.magasin ? (boutique ? `<p>Viens voir ${boutique.a === x.de ? 'mon' : 'ce'} magasin!</p><div class="terrain">${devanture(boutique)}</div>` : '<p>Ce magasin a fermé pour toujours.</p>') : ''}
        ${x.texte ? `<p>${esc(x.texte)}</p>` : ''}<time>${heureDe(x.quand)}</time></div></div>`;
  }
  function vuPar() {
    const x = messages.at(-1);
    if (x?.de !== etat.moi.id) return '';
    const lecteurs = etat.famille.filter((p) => p.id !== etat.moi.id && (qui === 'tous' || p.id === qui) && lu[p.id] >= x.quand);
    if (!lecteurs.length) return '';
    return `<p class="vu">Lu${qui === 'tous' ? ` par ${esc(lecteurs.map((p) => p.nom).join(', '))}` : ''}</p>`;
  }
  const enBas = () => courrier.scrollHeight - courrier.scrollTop - courrier.clientHeight < 80;
  function montrer(position) {
    courrier.innerHTML = messages.length
      ? `${encore ? `<button type="button" class="btn" data-avant>${icone('haut')}<span>Plus vieux messages</span></button>` : ''}${messages.map(bulle).join('')}${vuPar()}`
      : `<div class="vide-courrier">${visages(qui)}<p>Rien encore ici. Écris le premier message${qui === 'tous' ? ' à toute la famille' : ` à ${esc(nomDe(qui))}`}!</p></div>`;
    if (position === 'bas') {
      courrier.scrollTop = courrier.scrollHeight;
      // Les images arrivent après : on reste collé au dernier message.
      for (const img of courrier.querySelectorAll('.bulle img')) if (!img.complete) img.addEventListener('load', () => { if (!ferme) courrier.scrollTop = courrier.scrollHeight; }, { once: true });
    }
  }
  const marquerLu = () => {
    const x = messages.at(-1);
    if (x && !document.hidden && x.de !== etat.moi.id && !(lu[etat.moi.id] >= x.quand)) {
      lu[etat.moi.id] = x.quand;
      appel('POST', `lettres/${fil}/lu`, { jusqua: x.quand }).then(rafraichirFils).catch(() => {});
    }
  };
  async function rafraichirFils() { fils = await compterLettres(); if (!ferme) montrerFils(); }

  async function charger() {
    const r = await appel('GET', `lettres/${fil}`);
    if (ferme) return;
    const colle = !messages.length || enBas() || r.messages.at(-1)?.de === etat.moi.id;
    // On garde les vieux messages déjà remontés, et on ajoute ce qui est neuf.
    const vieux = messages.filter((x) => r.messages.length && x.quand < r.messages[0].quand);
    if (!vieux.length) encore = r.encore;
    messages = [...vieux, ...r.messages];
    lu = r.lu;
    montrer(colle ? 'bas' : '');
    marquerLu();
  }

  const montrerPiece = () => {
    cadre.hidden = !piece;
    cadre.innerHTML = piece ? `<img src="${adresseImage(piece.id)}" alt="Image à envoyer"><button type="button" class="rond" data-sans aria-label="Enlever l’image">${icone('fermer')}</button>` : '';
  };
  const grandir = () => { champ.style.height = 'auto'; champ.style.height = `${Math.min(champ.scrollHeight + 4, 160)}px`; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texte = champ.value.trim();
    if (!texte && !piece) { champ.focus(); return; }
    // Le même numéro si on réessaie après une coupure : le PC ne l'écrira qu'une fois.
    const contenu = { texte, image: piece };
    if (brouillon?.cle !== JSON.stringify(contenu)) brouillon = { cle: JSON.stringify(contenu), id: nouvelId() };
    const bouton = form.querySelector('[type=submit]');
    bouton.disabled = true;
    try {
      const x = await ecrire(qui, { id: brouillon.id, ...contenu });
      brouillon = piece = null;
      champ.value = '';
      grandir();
      montrerPiece();
      if (!messages.some((y) => y.id === x.id)) messages.push(x);
      montrer('bas');
      son('pop');
      rafraichirFils().catch(() => {});
    } catch (err) { console.error(err); message(err.absent ? 'Le PC ne répond pas. Ton message est encore là : réessaie dans un instant.' : err.message); }
    bouton.disabled = false;
  });
  champ.addEventListener('input', grandir);
  champ.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); }
  });
  racine.firstElementChild.addEventListener('click', async (e) => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if (d.image) {
      ouvrirFeuille({ titre: 'En grand', classe: 'grande-image', html: `<img src="${adresseImage(d.image)}" alt="">` });
    } else if ('avant' in d) {
      const hauteur = courrier.scrollHeight;
      try {
        const r = await appel('GET', `lettres/${fil}?avant=${messages[0].quand}`);
        messages = [...r.messages, ...messages];
        encore = r.encore;
        montrer();
        courrier.scrollTop = courrier.scrollHeight - hauteur; // on reste au même endroit
      } catch (err) { message(err.message); }
    } else if ('sans' in d) { piece = null; montrerPiece(); } else if ('emoji' in d) {
      const x = await choisirEmoji();
      if (!x) return;
      champ.setRangeText(x, champ.selectionStart, champ.selectionEnd, 'end');
      grandir();
    } else if ('dessin' in d || 'photo' in d) {
      const x = await ('dessin' in d ? dessiner({ depart: piece?.dessin ? adresseImage(piece.id) : null, proportion: 1.35 }) : choisirPhoto());
      if (x) { piece = x; montrerPiece(); }
    }
  });
  const revenir = () => { if (!document.hidden) marquerLu(); };
  document.addEventListener('visibilitychange', revenir);

  montrerFils();
  await charger();
  return {
    fil,
    nouvelle: (n) => {
      if (n.quoi === 'lettres' && n.fil === fil) { charger().catch(() => {}); if (n.de !== etat.moi.id) son('pop'); }
      if (n.quoi === 'lettres' || n.quoi === 'retour') rafraichirFils().catch(() => {});
      if (n.quoi === 'retour') charger().catch(() => {});
      if (n.quoi === 'lu' && n.fil === fil && n.de !== etat.moi.id) charger().catch(() => {});
    },
    ranger: () => { ferme = true; document.removeEventListener('visibilitychange', revenir); },
  };
}
