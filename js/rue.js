// La rue : tous les magasins, côte à côte. Sur la copie d'Internet, ceux de cet appareil;
// avec le PC de la maison, ceux de toute la famille.
import { THEMES, nouveauMagasin, copie, nouvelId } from './modele.js';
import { esc } from './rendu.js';
import { icone } from './icones.js';
import { listerMagasins, chargerImages, garderMagasin, effacerMagasin, proteger, ventesNeuves } from './stockage.js';
import { ouvrirFeuille, confirmer, message } from './feuille.js';
import { miniTheme } from './editeur.js';
import { lireFichier, installer } from './partage.js';
import { son, couperSon } from './visite.js';
import { avantFichier, boutonEcran } from './ecran.js';
import { devanture, lienDe } from './devanture.js';
import { aMoi, etat, maison, membre, peutModifier, sortir } from './maison.js';
import { monProfil, visage } from './profils.js';
import { compterLettres } from './lettres.js';
import { demenager } from './demenager.js';

const aller = (h) => { location.hash = h; };
const pastille = (n) => (n ? `<i class="pastille-nombre">${n}</i>` : '');

const bandeau = () => (etat.moi
  ? `<nav class="bandeau"><button type="button" class="btn moi-bouton" data-moi>${visage(etat.moi)}<span>${esc(etat.moi.nom)}</span></button><span class="espace"></span>
      <a class="btn" href="#/album">${icone('album')}<span>Album</span></a>
      <a class="btn${etat.nonLus ? ' principal' : ''}" href="#/lettres">${icone('lettre')}<span>Lettres</span>${pastille(etat.nonLus)}</a></nav>`
  : `<nav class="bandeau"><span class="espace"></span><button type="button" class="btn principal" data-entrer>${icone('cadenas')}<span>Entrer chez moi</span></button></nav>`);

/** Est-on encore dans la rue? (et pas déjà rendu ailleurs, ou à la porte) */
const ici = () => !/^#\/./.test(location.hash) && (!maison || etat.moi || etat.visiteur);
let tours = 0;

export async function ouvrirRue(racine) {
  const tour = ++tours;
  let magasins = await listerMagasins();
  if (maison) {
    if (etat.moi) await compterLettres();
    // Les miens d'abord, puis maison par maison.
    const rang = (m) => (aMoi(m) ? -1 : etat.famille.findIndex((p) => p.id === m.a));
    magasins.sort((a, b) => rang(a) - rang(b));
  }
  await Promise.all(magasins.map(chargerImages));
  if (tour !== tours || !ici()) return; // trop tard : quelqu'un d'autre a pris la page
  const muet = localStorage.getItem('mon-magasin-muet') === '1';
  const miens = magasins.filter((m) => !maison || aMoi(m)), autres = magasins.filter((m) => !miens.includes(m));
  const terrain = (m) => `<div class="terrain">${devanture(m, { menu: !maison || peutModifier(m), ventes: ventesNeuves[m.id] })}</div>`;
  const phrase = maison && !etat.moi ? (magasins.length ? 'Tu visites. Choisis un magasin!' : 'Personne n’a encore construit de magasin.')
    : miens.length ? 'Choisis un magasin, ou construis-en un autre.' : 'Le terrain est libre. Construis ton premier magasin!';

  racine.innerHTML = `<div class="rue">
    <div class="ciel"><i class="soleil"></i><i class="nuage n1"></i><i class="nuage n2"></i><i class="nuage n3"></i></div>
    ${maison ? bandeau() : ''}
    <header class="rue-tete"><h1>${maison ? 'Notre rue' : 'Ma rue'}</h1><p>${phrase}</p></header>
    <main class="terrains">${miens.map(terrain).join('')}
      ${maison && !etat.moi ? '' : `<div class="terrain"><button type="button" class="chantier" data-nouveau><span class="affiche">${icone('plus')}<span>Construire un magasin</span></span></button></div>`}
      ${autres.map(terrain).join('')}
    </main>
    <footer class="rue-pied">
      ${boutonEcran('btn')}
      ${maison && !etat.moi ? '' : `<button type="button" class="btn" data-recu>${icone('ouvrir')}<span>Ouvrir un magasin reçu</span></button>`}
      ${maison && etat.moi ? `<button type="button" class="btn" data-demenager>${icone('camion')}<span>Apporter mes anciens magasins</span></button>` : ''}
      <button type="button" class="btn" data-son aria-pressed="${!muet}"><span>Sons : ${muet ? 'non' : 'oui'}</span></button>
      <button type="button" class="btn" data-parents>${icone('parents')}<span>Pour les parents</span></button>
    </footer></div>`;

  racine.firstElementChild.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('nouveau' in b.dataset) construire();
    else if ('recu' in b.dataset) recevoir();
    else if ('parents' in b.dataset) (maison ? parentsMaison : parents)();
    else if ('entrer' in b.dataset) sortir(); // la porte d'entrée
    else if ('moi' in b.dataset) { await monProfil(); if (ici()) ouvrirRue(racine).catch(console.error); }
    else if ('demenager' in b.dataset) demenagement(racine);
    else if ('son' in b.dataset) {
      const non = localStorage.getItem('mon-magasin-muet') !== '1';
      localStorage.setItem('mon-magasin-muet', non ? '1' : '0');
      couperSon(non);
      son('cloche');
      b.setAttribute('aria-pressed', !non);
      b.textContent = `Sons : ${non ? 'non' : 'oui'}`;
    } else if (b.dataset.menu) {
      const m = magasins.find((x) => x.id === b.dataset.menu);
      if (await options(m) && ici()) ouvrirRue(racine);
    }
  });
}

async function construire() {
  const f = ouvrirFeuille({
    titre: 'Nouveau magasin', classe: 'large',
    html: `<form><label class="champ">Comment s’appelle ton magasin?<input type="text" name="nom" maxlength="40" autocomplete="off" placeholder="La boutique de…"></label>
      <fieldset><legend>Choisis un décor (tu pourras tout changer après)</legend><div class="themes">${Object.keys(THEMES).map((k, i) => `<label class="theme-choix"><input type="radio" name="theme" value="${k}"${i ? '' : ' checked'}><span>${miniTheme(k)}</span></label>`).join('')}</div></fieldset>
      <div class="rangee-fin"><button type="submit" class="btn principal gros">Construire!</button></div></form>`,
  });
  f.el.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const m = nouveauMagasin(d.get('nom').trim() || 'Mon magasin', d.get('theme'));
    await garderMagasin(m);
    proteger();
    f.fermer();
    aller(`#/m/${m.id}`);
  });
}

async function options(m) {
  const f = ouvrirFeuille({
    titre: m.nom || 'Mon magasin', classe: 'petite',
    html: `<div class="pile">${aMoi(m) || !peutModifier(m) ? '' : `<button type="button" class="btn principal" data-v="modifier">${icone('modifier')}<span>Modifier</span></button>`}${etat.moi?.chef ? `<button type="button" class="btn" data-v="donner">${icone('parents')}<span>Donner à quelqu’un</span></button>` : ''}${m.visite ? '' : `<button type="button" class="btn" data-v="copier">${icone('copier')}<span>Faire une copie</span></button>`}<button type="button" class="btn danger" data-v="effacer">${icone('poubelle')}<span>Effacer ce magasin</span></button></div>`,
  });
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) f.fermer(b.dataset.v); });
  const v = await f.fini;
  if (v === 'modifier') aller(`#/m/${m.id}`);
  if (v === 'donner') return donner(m);
  if (v === 'copier') {
    await garderMagasin({ ...copie(m), id: nouvelId(), a: null, nom: `${m.nom} 2`.slice(0, 40), cree: Date.now(), maj: Date.now() });
    return true;
  }
  if (v === 'effacer' && await confirmer({ titre: 'Effacer pour toujours?', texte: `« ${m.nom || 'Mon magasin'} » va disparaître de ${maison ? 'la rue' : 'cet appareil'}. On ne peut pas revenir en arrière.`, oui: 'Oui, effacer' })) {
    try { await effacerMagasin(m.id); } catch (e) { message(e.message); return false; }
    return true;
  }
  return false;
}

/** Le chef change la propriétaire d'un magasin. */
async function donner(m) {
  const f = ouvrirFeuille({
    titre: 'À qui est ce magasin?', classe: 'petite',
    html: `<div class="inviter">${etat.famille.map((p) => `<button type="button" data-v="${p.id}" aria-pressed="${p.id === m.a}">${visage(p)}<span>${esc(p.nom)}</span></button>`).join('')}</div>`,
  });
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) f.fermer(b.dataset.v); });
  const a = await f.fini;
  if (!a || a === m.a) return false;
  await garderMagasin({ ...copie(m), a, maj: Date.now() });
  message(`« ${m.nom || 'Mon magasin'} » est maintenant à ${membre(a).nom}.`);
  return true;
}

function recevoir() {
  const champ = document.createElement('input');
  champ.type = 'file';
  champ.accept = '.html,text/html';
  champ.className = 'hors-vue'; // pas « hidden » : certains navigateurs n'ouvrent rien pour un champ caché
  document.body.append(champ);
  champ.addEventListener('cancel', () => champ.remove());
  champ.addEventListener('change', async () => {
    champ.remove();
    const recu = champ.files[0] && await lireFichier(champ.files[0]);
    if (!recu) { message('Ce fichier n’est pas un magasin.'); return; }
    let v = 'moi'; // dans la rue de la famille, un magasin est toujours à quelqu'un
    if (!maison) {
      const f = ouvrirFeuille({
        titre: recu.magasin.nom || 'Magasin reçu', classe: 'petite',
        html: `<p>À qui est ce magasin?</p><div class="pile"><button type="button" class="btn" data-v="ami">${icone('panier')}<span>À quelqu’un d’autre : je le visite</span></button><button type="button" class="btn" data-v="moi">${icone('modifier')}<span>À moi : je veux le modifier</span></button></div>`,
      });
      f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) f.fermer(b.dataset.v); });
      v = await f.fini;
      if (!v) return;
    }
    const m = await installer(recu, v === 'ami');
    proteger();
    aller(lienDe(m));
  });
  avantFichier();
  champ.click();
}

function demenagement(racine) {
  const f = ouvrirFeuille({
    titre: 'Apporter mes anciens magasins', classe: 'petite',
    html: `<p>Tu avais déjà des magasins sur cet appareil, avant la rue de la famille? Une autre page va s’ouvrir. Choisis tes magasins, et ils arrivent ici.</p>
      <div class="pile"><button type="button" class="btn principal" data-aller>${icone('camion')}<span>Ouvrir l’autre page</span></button></div>
      <p class="petit">Fais-le sur l’appareil et dans le profil où tu les as construits.</p>`,
  });
  f.el.querySelector('[data-aller]').onclick = () => { demenager(() => { if (ici()) ouvrirRue(racine); }); f.fermer(); };
}

function parents() {
  ouvrirFeuille({
    titre: 'Pour les parents',
    html: `<div class="prose">
      <h3>Où sont les magasins?</h3><p>Seulement dans ce navigateur, sur cet appareil. Rien n’est envoyé sur Internet : ni les photos, ni les noms. Chaque appareil a donc sa propre rue.</p>
      <h3>Une rue pour toute la famille</h3><p>L’appli peut aussi tourner sur un ordinateur de la maison. Tous les appareils partagent alors la même rue, avec un profil pour chacun, un album de photos et des messages. Le mode d’emploi est sur github.com/smacsmac/jazz.</p>
      <h3>À faire en premier sur iPad ou iPhone</h3><p>Dans Safari, touchez Partager, puis « Sur l’écran d’accueil », et utilisez toujours cette icône. Sinon, Safari peut effacer les magasins après sept jours sans visite. Faites-le avant de commencer : l’icône a sa propre rue, séparée de celle de Safari.</p>
      <h3>Garder une copie</h3><p>Dans un magasin, « Envoyer » crée un fichier. Il sert aussi de copie de sécurité : « Ouvrir un magasin reçu » le remet dans la rue, ici ou sur un autre appareil. Effacer les données du navigateur efface les magasins.</p>
      <h3>Envoyer à des amis</h3><p>Le fichier contient tout ce qu’on voit dans le magasin, photos comprises. Regardez-le avant de l’envoyer. Le lien de cette appli, lui, ne montre pas les magasins de votre enfant : il ouvre une rue vide.</p>
      <h3>L’argent</h3><p>Tout est pour jouer. Aucun paiement n’est possible.</p></div>`,
  });
}

function parentsMaison() {
  const chefs = etat.famille.filter((p) => p.chef).map((p) => p.nom).join(' et ');
  ouvrirFeuille({
    titre: 'Pour les parents',
    html: `<div class="prose">
      <h3>Où est tout ça?</h3><p>Sur l’ordinateur de la maison, dans le dossier « jazz-donnees » : magasins, photos, messages et profils. Rien ne va sur Internet. Si l’ordinateur est éteint, la rue dort. Une copie est faite chaque jour et gardée trente jours.</p>
      <h3>Des photos sur une tablette d’enfant</h3><p>Amazon bloque la caméra dans les profils d’enfants. Ouvrez cette même rue sur un téléphone : l’enfant peut y entrer avec son code, ouvrir son magasin et prendre ses photos. Ou mettez des photos dans « Album » : elles se trouvent ensuite sous « Photo », sur toutes les tablettes.</p>
      <h3>Les codes</h3><p>Chacun choisit le sien la première fois. Il est redemandé quand on ferme la page, ou après une demi-heure sans y toucher.</p>
      <h3>Les clés de toute la rue</h3><p>${esc(chefs)} peut tout faire avec son propre code : modifier n’importe quel magasin, y mettre des images, le donner ou l’effacer. Pour un code oublié, il faut toucher son nom en haut de la rue, puis « Quelqu’un a oublié son code? ».</p>
      <h3>Les messages</h3><p>Une conversation à deux se lit seulement avec le code d’une des deux personnes. Les codes gardent les chicanes loin, pas les voleurs : quelqu’un qui a accès à l’ordinateur peut tout lire.</p>
      <h3>Envoyer à des amis</h3><p>Dans un magasin, « Envoyer » peut aussi en faire un fichier, photos comprises. Regardez-le avant de l’envoyer.</p>
      <h3>L’argent</h3><p>Tout est pour jouer. Aucun paiement n’est possible.</p>
      <p class="petit">Version du ${esc(etat.version)}</p></div>`,
  });
}
