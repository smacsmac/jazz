// L'atelier : la page où on construit le magasin.
import * as M from './modele.js';
import { esc, htmlMagasin, htmlLigne, htmlCase, htmlEnseigne, htmlFond, htmlAuvent, htmlPrix, htmlApercu, styleMagasin, styleMotif } from './rendu.js';
import { icone } from './icones.js';
import { garderMagasin, garderEnUrgence, adresseImage, lireMagasin, mesurerLogo } from './stockage.js';
import { egal, fusion } from './fusion.js';
import { choisirEmoji, garderFichier } from './images.js';
import { choisirPhoto } from './camera.js';
import { boutonEcran } from './ecran.js';
import { dessiner } from './dessin.js';
import { message } from './feuille.js';

const LARGE = matchMedia('(min-width: 960px)');

// ---------- Morceaux du panneau ----------

const v = (x) => esc(JSON.stringify(x));
const bouton = (chemin, valeur, actuel, contenu, classe = '') =>
  `<button type="button" class="${classe}" data-r="${chemin}" data-v="${v(valeur)}" aria-pressed="${JSON.stringify(valeur) === JSON.stringify(actuel)}">${contenu}</button>`;
const choix = (chemin, options, actuel) => `<div class="choix">${options.map(([val, c]) => bouton(chemin, val, actuel, c)).join('')}</div>`;
const nuancier = (chemin, actuel, auto = false) =>
  `<div class="teintes">${auto ? bouton(chemin, null, actuel, 'Auto', 'pastille auto') : ''}`
  + M.COULEURS.map((c) => `<button type="button" class="pastille" style="--c:${c}" data-r="${chemin}" data-v="${v(c)}" aria-pressed="${c === actuel}" aria-label="Couleur ${c}"></button>`).join('')
  + `<label class="pastille autre" aria-label="Autre couleur"${actuel && !M.COULEURS.includes(actuel) ? ` style="--c:${actuel}" data-pris` : ''}>${icone('plus')}<input type="color" data-champ="${chemin}" value="${actuel || '#00c2a8'}"></label></div>`;
const section = (titre, corps, cle = '') => `<section${cle ? ` data-section="${cle}"` : ''}><h3>${titre}</h3>${corps}</section>`;
const sourcesImage = (actuelle) => `<div class="sources">
  <button type="button" data-a="photo">${icone('photo')}<span>Photo</span></button>
  <button type="button" data-a="dessin">${icone('dessin')}<span>${actuelle?.dessin ? 'Continuer' : 'Dessin'}</span></button>
  <button type="button" data-a="emoji">${icone('emoji')}<span>Emoji</span></button>
  ${actuelle ? `<button type="button" data-a="sans-image">${icone('poubelle')}<span>Enlever</span></button>` : ''}</div>`;

export function miniTheme(id) {
  const t = M.THEMES[id], d = t.decor;
  return `<span class="mini" style="${styleMagasin({ decor: d })}${styleMotif(d.fond.motif, d.fond.motifCouleur, d.fond.emoji)}"><i class="mini-auvent"></i><i class="mini-boites"><i></i><i></i></i></span><span>${t.nom}</span>`;
}

function panneauPrix(m, b, ligne) {
  const ou = M.boitePrix(ligne);
  if (!ou) {
    return section('Prix de la ligne', `<button type="button" class="btn" data-r="prix" data-v="5">${icone('prix')}<span>Mettre un prix</span></button>
      <p class="petit">Une ligne, c’est une chose à vendre. Elle a un seul prix.</p>`, 'prix');
  }
  return section('Prix de la ligne', `<div class="rangee"><div class="compteur"><button type="button" data-a="prix-moins" aria-label="Moins cher">${icone('moins')}</button><input inputmode="decimal" data-champ="prix" aria-label="Prix" value="${String(ou.prix).replace('.', ',')}"><span class="monnaie">${esc(m.monnaie)}</span><button type="button" data-a="prix-plus" aria-label="Plus cher">${icone('plus')}</button></div>
      <button type="button" class="btn" data-r="prix" data-v="null">Sans prix</button></div>
      ${ou === b ? '' : `<button type="button" class="btn" data-a="prix-ici">${icone('prix')}<span>Montrer le prix dans cette boîte</span></button>`}`, 'prix')
    + section('Dans le panier', `<div class="apercu">${htmlApercu(ligne, m, adresseImage)}</div>`);
}

function panneauBoite(m, b, ligne) {
  const i = ligne.boites.indexOf(b), n = ligne.boites.length;
  const premier = ligne.boites.find((x) => x.texte.trim());
  return `<div class="rangee actions">
      <button type="button" class="rond" data-a="reculer" ${i === 0 ? 'disabled' : ''} aria-label="Déplacer à gauche">${icone('gauche')}</button>
      <button type="button" class="rond" data-a="avancer" ${i === n - 1 ? 'disabled' : ''} aria-label="Déplacer à droite">${icone('droite')}</button>
      <button type="button" class="btn" data-a="doubler" ${n >= M.MAX_BOITES ? 'disabled' : ''}>${icone('copier')}<span>Copier</span></button>
      <button type="button" class="btn" data-a="enlever">${icone('poubelle')}<span>Enlever</span></button>
    </div>`
    + section('Image', sourcesImage(b.image) + (b.image?.t === 'img' ? choix('b.cadrage', [['remplir', 'Remplir la boîte'], ['entier', 'Voir au complet']], b.cadrage) : ''), 'image')
    + section('Texte', `<textarea data-champ="b.texte" rows="3" maxlength="600" placeholder="${premier && premier !== b ? 'Une description…' : 'Le nom, puis une description en dessous…'}">${esc(b.texte)}</textarea>`
      + choix('b.taille', Object.entries(M.TAILLES), b.taille), 'texte')
    + panneauPrix(m, b, ligne)
    + section('Autocollant', choix('b.badge', [[null, 'Aucun'], ...Object.entries(M.BADGES)], b.badge))
    + section('Couleur de la boîte', nuancier('b.fond', b.fond, true))
    + section('Couleur du bord', nuancier('b.bord', b.bord, true))
    + section('Couleur du texte', nuancier('b.encre', b.encre, true));
}

function panneauEnseigne(m) {
  const d = m.decor;
  return section('Logo', sourcesImage(m.logo)
      + (m.logo ? choix('m.logoTaille', [['s', 'Petit'], ['m', 'Moyen'], ['l', 'Grand']], m.logoTaille) : '')
      + (m.logo?.t === 'img' ? choix('m.logoForme', Object.entries(M.FORMES_LOGO), m.logoForme) : '')
      + (m.logo ? choix('m.logoSeul', [[false, 'Avec le nom'], [true, 'Sans le nom']], m.logoSeul) : ''))
    + section('Nom du magasin', `<input type="text" data-champ="m.nom" maxlength="40" aria-label="Nom du magasin" value="${esc(m.nom)}">`)
    + section('Petite phrase', `<input type="text" data-champ="m.slogan" maxlength="80" aria-label="Petite phrase" placeholder="Les meilleurs biscuits du quartier!" value="${esc(m.slogan)}">`)
    + section('Lettres', `<div class="polices">${Object.entries(M.POLICES).map(([k, p]) => bouton('m.decor.police', k, d.police, `<span style="font-family:'${p.famille}';font-weight:${p.titre}">${p.nom}</span>`)).join('')}</div>`)
    + section('Auvent rayé', choix('m.decor.auvent', [[true, 'Avec'], [false, 'Sans']], d.auvent)
      + (d.auvent ? nuancier('m.decor.auvent1', d.auvent1) + '<hr>' + nuancier('m.decor.auvent2', d.auvent2) : ''));
}

const ONGLETS = { themes: 'Thèmes', fond: 'Fond', boites: 'Boîtes', prix: 'Prix', magie: 'Magie' };
function panneauDecor(m, onglet) {
  const d = m.decor, f = d.fond;
  const corps = {
    themes: () => `<div class="themes">${Object.keys(M.THEMES).map((k) => `<button type="button" data-theme="${k}">${miniTheme(k)}</button>`).join('')}</div>`,
    fond: () => section('Couleur', nuancier('m.decor.fond.couleur', f.couleur))
      + section('Motif', `<div class="motifs">${Object.entries(M.MOTIFS).map(([k, nom]) => `<button type="button" data-a="motif" data-motif="${k}" aria-pressed="${!f.image && f.motif === k}"><i style="background-color:${f.couleur};${styleMotif(k, f.motifCouleur, f.emoji)}"></i><span>${nom}</span></button>`).join('')}</div>`)
      + (f.image || ['uni', 'emoji', 'arcenciel'].includes(f.motif) ? '' : section('Couleur du motif', nuancier('m.decor.fond.motifCouleur', f.motifCouleur)))
      + (!f.image && f.motif === 'emoji' ? `<button type="button" class="btn" data-a="motif-emoji">${icone('emoji')}<span>Changer l’emoji ${esc(f.emoji)}</span></button>` : '')
      + section('Ou une image', `<div class="sources"><button type="button" data-a="fond-photo">${icone('photo')}<span>Photo</span></button><button type="button" data-a="fond-dessin">${icone('dessin')}<span>${f.image?.dessin ? 'Continuer' : 'Dessin'}</span></button>${f.image ? `<button type="button" data-a="fond-sans">${icone('poubelle')}<span>Enlever</span></button>` : ''}</div>`),
    boites: () => section('Couleur des boîtes', nuancier('m.decor.boite.fond', d.boite.fond))
      + section('Couleur des bords', nuancier('m.decor.boite.bord', d.boite.bord))
      + section('Épaisseur du bord', choix('m.decor.boite.epais', [[0, 'Aucun'], [2, 'Mince'], [4, 'Moyen'], [8, 'Épais'], [14, 'Énorme']], d.boite.epais))
      + section('Style du bord', choix('m.decor.boite.style', Object.entries(M.STYLES_BORD).map(([k, nom]) => [k, `<i class="trait" style="border-top-style:${k}"></i>${nom}`]), d.boite.style))
      + section('Coins', choix('m.decor.boite.rond', [[0, 'Pointus'], [10, 'Doux'], [24, 'Ronds'], [44, 'Très ronds']], d.boite.rond))
      + `<button type="button" class="btn" data-a="meme-couleurs">Remettre toutes les boîtes pareilles</button>`,
    prix: () => section('Mon argent', choix('m.monnaie', M.MONNAIES.map((x) => [x, x]), m.monnaie))
      + section('Forme de l’étiquette', `<div class="etiquettes">${Object.entries(M.ETIQUETTES).map(([k, nom]) => bouton('m.decor.etiquette', k, d.etiquette, `<span class="magasin-mini magasin" data-etiquette="${k}" style="${styleMagasin(m)}">${htmlPrix(5, m.monnaie)}</span><span>${nom}</span>`)).join('')}</div>`)
      + section('Couleur de l’étiquette', nuancier('m.decor.accent', d.accent))
      + section('Merci écrit sur le reçu', `<input type="text" data-champ="m.merci" maxlength="80" aria-label="Merci écrit sur le reçu" value="${esc(m.merci)}">`),
    magie: () => section('Qu’est-ce qui flotte dans l’air?', `<div class="choix gros">${bouton('m.decor.effet', null, d.effet, 'Rien')}${M.EFFETS.map((e) => bouton('m.decor.effet', e, d.effet, e)).join('')}${d.effet && !M.EFFETS.includes(d.effet) ? bouton('m.decor.effet', d.effet, d.effet, esc(d.effet)) : ''}<button type="button" data-a="effet-emoji">Autre…</button></div>`),
  }[onglet]();
  return `<div class="onglets" role="tablist">${Object.entries(ONGLETS).map(([k, nom]) => `<button type="button" role="tab" data-onglet="${k}" aria-selected="${k === onglet}">${nom}</button>`).join('')}</div>${corps}`;
}

// ---------- L'atelier ----------

/** Retourne { ranger, nouvelle }. chez : chez qui on travaille, dans la barre. changePar(id) : quelqu'un d'autre a changé ce magasin. */
export function ouvrirAtelier(racine, m, { envoyer, caisse, ouvrir, chez = '', changePar = () => {} }) {
  const opts = { edit: true, src: adresseImage };
  const fin = new AbortController();
  const ecouter = (cible, type, f, o = {}) => cible.addEventListener(type, f, { signal: fin.signal, ...o });
  let sel = null; // null | { type:'boite', id } | { type:'enseigne' } | { type:'decor' }
  let onglet = 'themes';

  const avecReglages = (l, i) => `<div class="bloc" data-bloc="${l.id}">
    <div class="reglages" role="group" aria-label="Ligne ${i + 1}">
      <div class="compteur"><button type="button" data-l-a="moins" aria-label="Une boîte de moins"${l.boites.length < 2 ? ' disabled' : ''}>${icone('moins')}</button><output>${l.boites.length} boîte${l.boites.length > 1 ? 's' : ''}</output><button type="button" data-l-a="plus" aria-label="Une boîte de plus"${l.boites.length >= M.MAX_BOITES ? ' disabled' : ''}>${icone('plus')}</button></div>
      <span class="outils-ligne"><button type="button" data-l-a="egal" title="Toutes pareilles" aria-label="Boîtes toutes pareilles">${icone('egal')}</button><button type="button" data-l-a="haut" title="Monter la ligne" aria-label="Monter la ligne"${i === 0 ? ' disabled' : ''}>${icone('haut')}</button><button type="button" data-l-a="bas" title="Descendre la ligne" aria-label="Descendre la ligne"${i === m.lignes.length - 1 ? ' disabled' : ''}>${icone('bas')}</button><button type="button" data-l-a="copier" title="Copier la ligne" aria-label="Copier la ligne">${icone('copier')}</button><button type="button" data-l-a="poubelle" title="Enlever la ligne" aria-label="Enlever la ligne">${icone('poubelle')}</button></span>
    </div>${htmlLigne(l, m, opts)}</div>`;
  const htmlConstruction = () => m.lignes.map(avecReglages).join('')
    + `<div class="ajout"><p>Ajouter une ligne<small>Une ligne = une chose à vendre. Combien de boîtes?</small></p><div class="ajout-choix">${[1, 2, 3, 4, 5, 6].map((n) => `<button type="button" data-ajout="${n}" aria-label="${n} boîte${n > 1 ? 's' : ''}"><i>${'<b></b>'.repeat(n)}</i><span>${n}</span></button>`).join('')}</div></div>`;

  racine.innerHTML = `<div class="atelier">
    <div class="barre${chez ? ' chez-autre' : ''}">
      <a class="btn" href="#/" aria-label="Ma rue">${icone('retour')}<span>Ma rue</span></a>
      <button type="button" class="rond" data-a="annuler" aria-label="Annuler">${icone('annuler')}</button>
      <button type="button" class="rond" data-a="refaire" aria-label="Refaire">${icone('refaire')}</button>
      ${boutonEcran('rond')}${chez}
      <span class="espace"></span>
      <button type="button" class="btn large" data-a="caisse">${icone('caisse')}<span>Ma caisse</span></button>
      <button type="button" class="btn large" data-a="envoyer">${icone('envoyer')}<span>Envoyer</span></button>
      <button type="button" class="pancarte-btn" data-a="ouvrir"><span class="mini-pancarte">FERMÉ</span><span>Ouvrir<span class="long"> le magasin</span></span></button>
    </div>
    <div class="scene">${htmlMagasin(m, opts)}</div>
    <aside class="panneau" aria-label="Outils"></aside>
    <nav class="quai">
      <button type="button" data-a="decor">${icone('decor')}<span>Décor</span></button>
      <button type="button" data-a="enseigne">${icone('enseigne')}<span>Enseigne</span></button>
      <button type="button" data-a="caisse">${icone('caisse')}<span>Ma caisse</span></button>
      <button type="button" data-a="envoyer">${icone('envoyer')}<span>Envoyer</span></button>
    </nav></div>`;
  const atelier = racine.firstElementChild;
  const scene = atelier.querySelector('.scene');
  const vue = scene.firstElementChild;
  const panneau = atelier.querySelector('.panneau');
  const lignesEl = vue.querySelector('.lignes');

  // ---------- Trouver ----------
  const trouver = (id) => {
    for (const ligne of m.lignes) { const i = ligne.boites.findIndex((b) => b.id === id); if (i >= 0) return { ligne, i, b: ligne.boites[i] }; }
    return null;
  };
  const caseDe = (id) => lignesEl.querySelector(`.case[data-b="${id}"]`);

  // ---------- Annuler / garder ----------
  const photo = () => JSON.stringify(m);
  const pile = [photo()];
  let pos = 0, attenteGarde, attentePhoto;
  let aIntegrer = null; // les changements de quelqu'un d'autre, reçus pendant qu'un doigt tire une poignée
  const garder = () => {
    clearTimeout(attenteGarde);
    if (aIntegrer) { attenteGarde = setTimeout(garder, 250); return Promise.resolve(); } // d'abord finir le geste
    attenteGarde = null;
    m.maj = Date.now();
    return garderMagasin(M.copie(m)).catch((e) => { console.error(e); message('Oups, le magasin ne s’est pas sauvegardé. Il manque peut-être de place sur l’appareil.'); });
  };
  function boutonsHistoire() {
    atelier.querySelector('.barre [data-a=annuler]').disabled = pos === 0;
    atelier.querySelector('.barre [data-a=refaire]').disabled = pos === pile.length - 1;
  }
  const sansDate = (s) => s.replace(/"maj":\d+/, '');
  function valider() {
    clearTimeout(attentePhoto);
    attentePhoto = null;
    const p = photo();
    if (sansDate(p) === sansDate(pile[pos])) return;
    pile.splice(pos + 1, Infinity, p);
    if (pile.length > 80) pile.shift();
    pos = pile.length - 1;
    boutonsHistoire();
    clearTimeout(attenteGarde);
    attenteGarde = setTimeout(garder, 250);
  }
  const validerBientot = () => { clearTimeout(attentePhoto); attentePhoto = setTimeout(valider, 500); };
  function voyager(d) {
    valider();
    if (pos + d < 0 || pos + d >= pile.length) return;
    pos += d;
    Object.assign(m, JSON.parse(pile[pos]));
    if (sel?.type === 'boite' && !trouver(sel.id)) sel = null;
    boutonsHistoire();
    tout();
    garder();
  }

  // ---------- Redessiner ----------
  const derniers = new Map();
  function poser(cle, el, html) { if (derniers.get(cle) !== html) { derniers.set(cle, html); el.innerHTML = html; } }
  function redessinerVue() {
    const actif = document.activeElement?.closest?.('[data-bloc]') && document.activeElement;
    const cle = actif && { bloc: actif.closest('[data-bloc]').dataset.bloc, a: actif.dataset.lA };
    vue.setAttribute('style', styleMagasin(m));
    vue.dataset.etiquette = m.decor.etiquette;
    poser('fond', vue.querySelector('.fond'), htmlFond(m, opts));
    const auvent = htmlAuvent(m), ici = vue.querySelector('.auvent');
    if (auvent && !ici) vue.querySelector('.fond').insertAdjacentHTML('afterend', auvent);
    if (!auvent && ici) ici.remove();
    vue.querySelector('.enseigne').outerHTML = htmlEnseigne(m, opts);
    lignesEl.innerHTML = htmlConstruction();
    if (cle?.a) lignesEl.querySelector(`[data-bloc="${cle.bloc}"] [data-l-a="${cle.a}"]`)?.focus({ preventScroll: true });
    marquerChoix();
  }
  function redessinerLigne(ligne) {
    const el = lignesEl.querySelector(`.ligne[data-l="${ligne.id}"]`);
    if (el) el.outerHTML = htmlLigne(ligne, m, opts);
    marquerChoix();
  }
  const POIGNEES = [['gauche', 'Élargir ou rétrécir par la gauche'], ['droite', 'Élargir ou rétrécir par la droite'], ['bas', 'Changer la hauteur'], ['coin', 'Changer la taille'], ['bouger', 'Échanger de place avec une autre boîte']];
  function marquerChoix() {
    for (const el of vue.querySelectorAll('.choisie')) el.classList.remove('choisie');
    for (const el of vue.querySelectorAll('.poignee')) el.remove();
    if (sel?.type === 'enseigne') vue.querySelector('.enseigne').classList.add('choisie');
    if (sel?.type !== 'boite') return;
    const el = caseDe(sel.id);
    if (!el) return;
    el.classList.add('choisie');
    el.insertAdjacentHTML('beforeend', POIGNEES.map(([p, nom]) => `<button type="button" class="poignee p-${p}" data-p="${p}" aria-label="${nom}"><i>${p === 'bouger' ? icone('bouger') : ''}</i></button>`).join(''));
  }

  function redessinerPanneau() {
    const s = sel || (LARGE.matches ? { type: 'decor' } : null);
    atelier.classList.toggle('panneau-ouvert', !!s);
    if (!s) { panneau.innerHTML = ''; return; }
    const cle = s.type + (s.id || '') + (s.type === 'decor' ? onglet : '');
    const haut = panneau.dataset.cle === cle ? panneau.querySelector('.panneau-corps')?.scrollTop : 0;
    const t = s.type === 'boite' && trouver(s.id);
    const titre = { boite: 'Ma boîte', enseigne: 'Mon enseigne', decor: 'Mon décor' }[s.type];
    const corps = { boite: () => panneauBoite(m, t.b, t.ligne), enseigne: () => panneauEnseigne(m), decor: () => panneauDecor(m, onglet) }[s.type]();
    panneau.dataset.cle = cle;
    panneau.innerHTML = `<div class="panneau-tete"><h2>${titre}</h2>${sel ? `<button type="button" class="btn principal" data-a="fini">${icone('ok')}<span>OK</span></button>` : `<button type="button" class="btn" data-a="enseigne">${icone('enseigne')}<span>Enseigne</span></button>`}</div><div class="panneau-corps">${corps}</div>`;
    panneau.querySelector('.panneau-corps').scrollTop = haut || 0;
  }
  const tout = () => { redessinerVue(); redessinerPanneau(); };

  // ---------- Quelqu'un d'autre change le même magasin ----------
  /** avant : ce que l'atelier avait au moment de demander. neuf : la version du PC. Retourne vrai si ça change quelque chose. */
  function integrer(avant, neuf) {
    if (atelier.classList.contains('tire')) { aIntegrer = [aIntegrer?.[0] || avant, neuf]; return true; }
    const suite = (x) => ({ ...M.normaliser(fusion(avant, x, neuf)), maj: m.maj });
    const r = suite(m);
    if (egal(r, { ...m })) return false;
    // « Annuler » ne défait que mes gestes : chaque étape retenue reçoit aussi les changements des autres.
    for (let i = 0; i < pile.length; i++) pile[i] = JSON.stringify(suite(JSON.parse(pile[i])));
    Object.assign(m, r);
    if (sel?.type === 'boite' && !trouver(sel.id)) sel = null;
    redessinerVue();
    if (m.logo?.t === 'img' && !m.logo.k) mesurerLogo(m).then(redessinerVue);
    // On ne touche pas au panneau pendant que l'enfant y écrit.
    if (!panneau.contains(document.activeElement) || !document.activeElement.matches('input, textarea') || !sel) redessinerPanneau();
    return true;
  }
  async function nouvelle(n) {
    if (n.quoi === 'fusion' && n.id === m.id) integrer(n.envoye, n.neuf);
    if (n.quoi !== 'retour' && !(n.quoi === 'rue' && n.id === m.id)) return;
    valider();
    if (attenteGarde) await garder();
    const avant = M.copie(m);
    const neuf = await lireMagasin(m.id).catch(() => m);
    if (fin.signal.aborted) return;
    if (!neuf) {
      location.hash = '#/';
      addEventListener('hashchange', () => message('Ce magasin n’est plus dans la rue.'), { once: true }); // après le changement de page, qui efface les messages
    } else if (integrer(avant, neuf)) changePar(n.de);
  }

  function choisir(nouveau) {
    if (attentePhoto) valider();
    const pareil = JSON.stringify(nouveau) === JSON.stringify(sel);
    sel = nouveau;
    marquerChoix();
    if (!pareil) redessinerPanneau();
    montrerChoix();
  }
  /** Sur petit écran, le panneau couvre le bas : on remonte la boîte choisie au-dessus. */
  function montrerChoix() {
    if (!sel || LARGE.matches || sel.type === 'decor') return;
    const el = sel.type === 'boite' ? caseDe(sel.id) : vue.querySelector('.enseigne');
    const r = el.getBoundingClientRect(), haut = 74, bas = innerHeight - panneau.offsetHeight - 24;
    if (r.bottom > bas || r.top < haut) scrollBy({ top: r.height > bas - haut ? r.top - haut : r.bottom > bas ? r.bottom - bas : r.top - haut, behavior: 'smooth' });
  }

  // ---------- Changer une valeur ----------
  function regler(chemin, valeur) {
    const [racineChemin, ...suite] = chemin.split('.');
    if (racineChemin === 'm') {
      const derniere = suite.pop();
      suite.reduce((o, k) => o[k], m)[derniere] = valeur;
      redessinerVue();
      return;
    }
    const t = trouver(sel?.id);
    if (!t) return;
    // Un changement dans une boîte peut en toucher d'autres de sa ligne : on redessine seulement celles-là.
    const dessins = () => t.ligne.boites.map((b) => htmlCase(b, t.ligne, m, opts));
    const avant = dessins();
    if (racineChemin === 'prix') (M.boitePrix(t.ligne) || t.b).prix = valeur;
    else t.b[suite[0]] = valeur;
    dessins().forEach((html, i) => { if (html !== avant[i]) caseDe(t.ligne.boites[i].id).outerHTML = html; });
    marquerChoix();
    const apercu = panneau.querySelector('.apercu');
    if (apercu) apercu.innerHTML = htmlApercu(t.ligne, m, adresseImage);
  }

  async function changerImage(comment, actuelle, proportion) {
    if (comment === 'photo') return choisirPhoto();
    if (comment === 'dessin') return dessiner({ depart: actuelle?.dessin ? adresseImage(actuelle.id) : null, proportion });
    const e = await choisirEmoji();
    return e ? { t: 'emoji', v: e } : null;
  }
  async function imageChoisie(comment) {
    if (sel?.type === 'enseigne') {
      const img = await changerImage(comment, m.logo, 1);
      if (!img) return;
      m.logo = img;
      await mesurerLogo(m);
    } else {
      const { id } = sel, r = caseDe(id).getBoundingClientRect();
      const img = await changerImage(comment, trouver(id).b.image, r.width / r.height);
      const t = trouver(id);
      if (!img || !t) return;
      t.b.image = img;
    }
    valider();
    tout();
    montrerChoix();
  }
  async function fondImage(comment) {
    const img = await changerImage(comment, m.decor.fond.image, innerWidth / innerHeight);
    if (!img) return;
    m.decor.fond.image = img;
    valider();
    tout();
  }

  // ---------- Actions ----------
  const deplacer = (liste, i, d) => { const [x] = liste.splice(i, 1); liste.splice(i + d, 0, x); };
  const memeRangee = (d) => {
    const { ligne, i } = trouver(sel.id);
    const [a, b] = [ligne.boites[i], ligne.boites[i + d]];
    if (b) deplacer(ligne.boites, i, d);
    return a;
  };
  const changerPrix = (d) => { const b = M.boitePrix(trouver(sel.id).ligne); b.prix = Math.max(0, Math.round((b.prix + d) * 100) / 100); };
  const actions = {
    annuler: () => voyager(-1),
    refaire: () => voyager(1),
    envoyer: async () => { valider(); await garder(); envoyer(m); },
    caisse: () => caisse(m),
    ouvrir: async () => { valider(); await garder(); ouvrir(m); },
    decor: () => choisir({ type: 'decor' }),
    enseigne: () => choisir({ type: 'enseigne' }),
    fini: () => choisir(null),
    photo: () => imageChoisie('photo'),
    dessin: () => imageChoisie('dessin'),
    emoji: () => imageChoisie('emoji'),
    'sans-image': () => { if (sel.type === 'enseigne') m.logo = null; else trouver(sel.id).b.image = null; return true; },
    reculer: () => { memeRangee(-1); return true; },
    avancer: () => { memeRangee(1); return true; },
    doubler: () => {
      const { ligne, i, b } = trouver(sel.id);
      const c = { ...M.copie(b), id: M.nouvelId(), prix: null }; // un seul prix par ligne
      ligne.boites.splice(i + 1, 0, c);
      M.equilibrer(ligne);
      sel = { type: 'boite', id: c.id };
      return true;
    },
    enlever: () => {
      const { ligne, i } = trouver(sel.id);
      if (ligne.boites.length > 1) { ligne.boites.splice(i, 1); M.equilibrer(ligne); } else m.lignes.splice(m.lignes.indexOf(ligne), 1);
      sel = null;
      message('Boîte enlevée.', { nom: 'Annuler', faire: () => voyager(-1) });
      return true;
    },
    'prix-moins': () => { changerPrix(-1); return true; },
    'prix-plus': () => { changerPrix(1); return true; },
    'prix-ici': () => {
      const { ligne, b } = trouver(sel.id), ou = M.boitePrix(ligne);
      [b.prix, ou.prix] = [ou.prix, null];
      return true;
    },
    'motif-emoji': async () => { const e = await choisirEmoji(); if (e) { m.decor.fond.emoji = e; valider(); tout(); } },
    'effet-emoji': async () => { const e = await choisirEmoji(); if (e) { m.decor.effet = e; valider(); tout(); } },
    'fond-photo': () => fondImage('photo'),
    'fond-dessin': () => fondImage('dessin'),
    'fond-sans': () => { m.decor.fond.image = null; return true; },
    'meme-couleurs': () => { for (const l of m.lignes) for (const b of l.boites) b.fond = b.bord = b.encre = null; return true; },
  };
  const actionsLigne = {
    plus: (l) => {
      const n = l.boites.length;
      l.boites.push(M.nouvelleBoite({ w: 1 / n, h: Math.max(...l.boites.map((b) => b.h)) }));
      M.equilibrer(l);
    },
    moins: (l) => {
      // On enlève d'abord une boîte vide, s'il y en a une.
      let i = l.boites.map(M.estVide).lastIndexOf(true);
      const pleine = i < 0;
      if (pleine) i = l.boites.length - 1;
      const [b] = l.boites.splice(i, 1);
      M.equilibrer(l);
      if (sel?.id === b.id) sel = null;
      if (pleine) message('Boîte enlevée.', { nom: 'Annuler', faire: () => voyager(-1) });
    },
    egal: (l) => M.egaliser(l),
    haut: (l, i) => deplacer(m.lignes, i, -1),
    bas: (l, i) => deplacer(m.lignes, i, 1),
    copier: (l, i) => {
      const c = M.copie(l);
      c.id = M.nouvelId();
      for (const b of c.boites) b.id = M.nouvelId();
      m.lignes.splice(i + 1, 0, c);
    },
    poubelle: (l, i) => {
      m.lignes.splice(i, 1);
      if (sel?.type === 'boite' && !trouver(sel.id)) sel = null;
      if (l.boites.some((b) => !M.estVide(b))) message('Ligne enlevée.', { nom: 'Annuler', faire: () => voyager(-1) });
    },
  };

  let tire = false; // vrai juste après avoir tiré une poignée : on ignore le clic qui suit
  ecouter(atelier, 'click', (e) => {
    const b = e.target.closest('button');
    if (tire && vue.contains(e.target)) { tire = false; return; }
    if (b?.dataset.p) return;
    if (b?.dataset.a === 'motif') {
      m.decor.fond.motif = b.dataset.motif;
      m.decor.fond.image = null;
    } else if (b?.dataset.a) {
      if (actions[b.dataset.a]() !== true) return;
    } else if (b?.dataset.r) {
      regler(b.dataset.r, JSON.parse(b.dataset.v));
    } else if (b?.dataset.onglet) {
      onglet = b.dataset.onglet;
      redessinerPanneau();
      return;
    } else if (b?.dataset.theme) {
      const garde = m.decor.fond.image;
      m.decor = M.copie(M.THEMES[b.dataset.theme].decor);
      if (garde) message('Ta photo de fond a été remplacée.', { nom: 'Annuler', faire: () => voyager(-1) });
    } else if (b?.dataset.lA) {
      const i = m.lignes.findIndex((l) => l.id === b.closest('[data-bloc]').dataset.bloc);
      actionsLigne[b.dataset.lA](m.lignes[i], i);
    } else if (b?.dataset.ajout) {
      const l = M.nouvelleLigne(+b.dataset.ajout);
      m.lignes.push(l);
      valider();
      tout();
      lignesEl.querySelector('.ajout').scrollIntoView({ block: 'end', behavior: 'smooth' });
      return;
    } else {
      const c = e.target.closest('.case');
      if (c) {
        const nouvelle = sel?.id !== c.dataset.b;
        choisir({ type: 'boite', id: c.dataset.b });
        // Une boîte vide marquée « Prix » ouvre les outils directement au prix.
        const but = nouvelle && c.dataset.idee && panneau.querySelector(`[data-section="${c.dataset.idee}"]`);
        if (but) { const corps = panneau.querySelector('.panneau-corps'); corps.scrollTop += but.getBoundingClientRect().top - corps.getBoundingClientRect().top - 14; }
      }
      else if (e.target.closest('.enseigne')) choisir({ type: 'enseigne' });
      else if (e.target.closest('.scene') && !e.target.closest('.reglages, .ajout')) choisir(null);
      return;
    }
    const duPanneau = b.closest('.panneau'); // à lire avant de redessiner
    valider();
    tout();
    if (duPanneau) montrerChoix();
  });

  ecouter(atelier, 'input', (e) => {
    const chemin = e.target.dataset.champ;
    if (!chemin) return;
    let val = e.target.value;
    if (chemin === 'prix') {
      val = parseFloat(val.replace(',', '.').replace(/[^\d.]/g, ''));
      val = Number.isFinite(val) ? Math.min(999999, Math.round(val * 100) / 100) : 0;
    }
    regler(chemin, val);
    validerBientot();
    if (e.target.type === 'color') {
      const pastille = e.target.closest('.pastille');
      for (const p of pastille.parentElement.querySelectorAll('[aria-pressed=true]')) p.setAttribute('aria-pressed', 'false');
      pastille.style.setProperty('--c', val);
      pastille.dataset.pris = '';
    }
  });
  ecouter(atelier, 'change', (e) => {
    if (!e.target.dataset.champ) return;
    valider();
    // Ne pas redessiner le panneau ici : le toucher sur « OK » qui suit serait perdu.
    if (e.target.dataset.champ === 'prix') {
      const t = trouver(sel?.id), ou = t && M.boitePrix(t.ligne);
      e.target.value = String(ou?.prix ?? '').replace('.', ',');
    }
  });

  ecouter(document, 'keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    const champ = e.target.closest?.('input, textarea');
    if ((e.ctrlKey || e.metaKey) && !champ && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      voyager(e.key.toLowerCase() === 'y' || e.shiftKey ? 1 : -1);
    } else if (e.key === 'Escape') {
      choisir(null);
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.case, .enseigne')) {
      e.preventDefault();
      e.target.click();
    } else if (e.target.dataset?.p && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const p = e.target.dataset.p, pas = 12;
      const dx = { ArrowLeft: -pas, ArrowRight: pas }[e.key] || 0, dy = { ArrowUp: -pas, ArrowDown: pas }[e.key] || 0;
      const t = trouver(sel.id);
      if (p === 'bouger') { if (dx) memeRangee(Math.sign(dx)); } else mesure(t, p)(dx, dy, false);
      validerBientot();
      redessinerLigne(t.ligne);
      caseDe(sel.id)?.querySelector(`[data-p=${p}]`)?.focus();
    }
  });

  // ---------- Tirer les poignées ----------

  /** Prépare un changement de taille ; la fonction retournée s'appelle avec le déplacement du doigt, en pixels. */
  function mesure({ ligne, i, b }, p) {
    const el = lignesEl.querySelector(`.ligne[data-l="${ligne.id}"]`);
    const n = ligne.boites.length;
    const pleine = lignesEl.clientWidth, trous = parseFloat(getComputedStyle(el).columnGap) * (n - 1);
    const libre = el.getBoundingClientRect().width - trous;
    const u = pleine / 952;
    const w0 = ligne.boites.map((x) => x.w), l0 = ligne.l, h0 = caseDe(b.id).querySelector('.boite').getBoundingClientRect().height / u;
    const sens = p === 'gauche' ? -1 : 1, voisin = i + sens;
    const caler = (val, reperes, jeu) => reperes.find((r) => Math.abs(r - val) < jeu);
    return (dx, dy, aimant = true) => {
      let cale = false;
      if (p !== 'bas') {
        const d = dx * sens;
        if (ligne.boites[voisin]) {
          // Une boîte grandit, sa voisine rapetisse d'autant : la ligne ne déborde jamais.
          const somme = w0[i] + w0[voisin], min = Math.min(M.LARGEUR_MIN / l0, somme / 2);
          let w = Math.min(somme - min, Math.max(min, w0[i] + d / libre));
          const r = aimant && caler(w, [somme / 2, 1 / n, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4], 0.012);
          if (r && r >= min && r <= somme - min) { w = r; cale = true; }
          b.w = w;
          ligne.boites[voisin].w = somme - w;
        } else {
          // Au bord de la ligne : seule cette boîte change, et la ligne reste centrée.
          const autres = (1 - w0[i]) * l0;
          let l = Math.min(1, Math.max(autres + M.LARGEUR_MIN, 0.2, l0 + (2 * d) / pleine));
          const r = aimant && caler(l, [1, 3 / 4, 2 / 3, 1 / 2, 1 / 3, 1 / 4], 0.015);
          if (r && r >= autres + M.LARGEUR_MIN) { l = r; cale = true; }
          ligne.l = l;
          ligne.boites.forEach((x, k) => { x.w = k === i ? (l - autres) / l : (w0[k] * l0) / l; });
        }
      }
      if (p === 'bas' || p === 'coin') {
        let h = Math.min(M.HAUTEUR_MAX, Math.max(M.HAUTEUR_MIN, h0 + dy / u));
        const r = aimant && caler(h, ligne.boites.filter((x) => x !== b).map((x) => x.h), 10);
        if (r) { h = r; cale = true; }
        b.h = Math.round(h);
      }
      return cale;
    };
  }

  function appliquerTailles(ligne) {
    const el = lignesEl.querySelector(`.ligne[data-l="${ligne.id}"]`);
    el.style.setProperty('--l', ligne.l);
    const max = Math.max(...ligne.boites.map((b) => b.h));
    for (const b of ligne.boites) {
      const c = caseDe(b.id);
      c.style.setProperty('--w', b.w);
      c.style.setProperty('--h', b.h);
      c.classList.toggle('haute', b.h >= max);
    }
  }

  ecouter(vue, 'pointerdown', (e) => {
    const poignee = e.target.closest('.poignee');
    if (!poignee || e.button > 0) return;
    e.preventDefault();
    const p = poignee.dataset.p, t = trouver(sel.id), depart = { x: e.clientX, y: e.clientY + scrollY };
    poignee.setPointerCapture(e.pointerId);
    atelier.classList.add('tire');
    const geste = p === 'bouger' ? gesteBouger(t, e) : gesteTaille(t, p, poignee, depart);
    const bouge = (ev) => { if (ev.pointerId === e.pointerId) geste.bouge(ev); };
    const lache = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      for (const [type, f] of [['pointermove', bouge], ['pointerup', lache], ['pointercancel', lache]]) poignee.removeEventListener(type, f);
      atelier.classList.remove('tire');
      tire = true;
      setTimeout(() => { tire = false; }, 60);
      geste.lache(ev.type === 'pointerup');
      valider();
      if (aIntegrer) { const [avant, neuf] = aIntegrer; aIntegrer = null; integrer(avant, neuf); }
    };
    poignee.addEventListener('pointermove', bouge);
    poignee.addEventListener('pointerup', lache);
    poignee.addEventListener('pointercancel', lache);
  });

  function gesteTaille(t, p, poignee, depart) {
    const changer = mesure(t, p);
    return {
      bouge(ev) {
        poignee.classList.toggle('cale', changer(ev.clientX - depart.x, ev.clientY + scrollY - depart.y));
        appliquerTailles(t.ligne);
      },
      lache() { redessinerLigne(t.ligne); },
    };
  }

  function gesteBouger(t, e) {
    const source = caseDe(t.b.id), r = source.getBoundingClientRect();
    const fantome = source.cloneNode(true);
    fantome.className += ' fantome';
    for (const x of fantome.querySelectorAll('.poignee')) x.remove();
    fantome.style.cssText += `;--l:${t.ligne.l};left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    vue.append(fantome);
    let cible = null, dernier = e, defile = 0;
    const viser = () => {
      fantome.style.transform = `translate(${dernier.clientX - e.clientX}px, ${dernier.clientY - e.clientY}px) rotate(2deg)`;
      const c = document.elementFromPoint(dernier.clientX, dernier.clientY)?.closest('.lignes .case');
      if (c !== cible) { cible?.classList.remove('cible'); cible = c && c !== source ? c : null; cible?.classList.add('cible'); }
    };
    const rouler = () => {
      const bas = LARGE.matches ? innerHeight : innerHeight - panneau.offsetHeight;
      const vite = dernier.clientY < 120 ? -9 : dernier.clientY > bas - 60 ? 9 : 0;
      if (vite) { scrollBy(0, vite); viser(); }
      defile = requestAnimationFrame(rouler);
    };
    defile = requestAnimationFrame(rouler);
    return {
      bouge(ev) { dernier = ev; viser(); },
      lache(bien) {
        cancelAnimationFrame(defile);
        fantome.remove();
        const autre = bien && cible && trouver(cible.dataset.b);
        cible?.classList.remove('cible');
        if (!autre) return;
        // On échange le contenu ; chaque place garde sa taille.
        const [a, b] = [t.b, autre.b];
        t.ligne.boites[t.i] = { ...b, w: a.w, h: a.h };
        autre.ligne.boites[autre.i] = { ...a, w: b.w, h: b.h };
        // Jamais deux prix dans une ligne : s'il y en avait un des deux côtés, chacun reste dans la sienne.
        if ([t.ligne, autre.ligne].some((l) => l.boites.filter((x) => x.prix !== null).length > 1)) {
          t.ligne.boites[t.i].prix = a.prix;
          autre.ligne.boites[autre.i].prix = b.prix;
        }
        valider();
        tout();
      },
    };
  }

  // ---------- Glisser une image de l'ordinateur sur une boîte ----------
  ecouter(vue, 'dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  ecouter(vue, 'drop', async (e) => {
    const fichier = e.dataTransfer?.files[0];
    if (!fichier) return;
    e.preventDefault();
    const id = e.target.closest('.case')?.dataset.b, logo = e.target.closest('.enseigne');
    if (!id && !logo) return;
    const img = await garderFichier(fichier);
    if (!img) return;
    if (logo) { m.logo = img; await mesurerLogo(m); } else if (trouver(id)) trouver(id).b.image = img;
    valider();
    tout();
  });

  // ---------- Vie de la page ----------
  // Le clavier de la tablette ne doit pas cacher le panneau.
  const clavier = () => {
    const vv = window.visualViewport;
    atelier.style.setProperty('--clavier', `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`);
  };
  if (window.visualViewport) { ecouter(visualViewport, 'resize', clavier); ecouter(visualViewport, 'scroll', clavier); }
  ecouter(LARGE, 'change', redessinerPanneau);
  const vite = () => {
    valider();
    if (!attenteGarde) return;
    garder();
    garderEnUrgence(m);
  };
  ecouter(document, 'visibilitychange', () => { if (document.hidden) vite(); });
  ecouter(window, 'pagehide', vite);

  boutonsHistoire();
  tout();
  return { ranger: () => { vite(); fin.abort(); }, nouvelle };
}
