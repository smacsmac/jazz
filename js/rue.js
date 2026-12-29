// Ma rue : tous les magasins de cet appareil, côte à côte.
import { THEMES, nouveauMagasin, copie, nouvelId } from './modele.js';
import { esc, htmlImage, styleMagasin, styleMotif } from './rendu.js';
import { icone } from './icones.js';
import { listerMagasins, chargerImages, adresseImage, garderMagasin, effacerMagasin, proteger } from './stockage.js';
import { ouvrirFeuille, confirmer, message } from './feuille.js';
import { miniTheme } from './editeur.js';
import { lireFichier, installer } from './partage.js';
import { son, couperSon } from './visite.js';
import { avantFichier, boutonEcran } from './ecran.js';

const aller = (h) => { location.hash = h; };
const lienDe = (m) => `#/m/${m.id}${m.visite ? '/ouvert' : ''}`;

function devanture(m) {
  const f = m.decor.fond;
  const mur = f.image ? '' : styleMotif(f.motif, f.motifCouleur, f.emoji);
  return `<div class="terrain"><a class="devanture" href="${lienDe(m)}" style="${styleMagasin(m)}">
      <span class="d-nom">${esc(m.nom || 'Mon magasin')}</span>
      <span class="d-mur" style="${mur}"><span class="auvent"><i></i></span>
        <span class="d-bas"><span class="d-vitre">${m.logo ? htmlImage(m.logo, adresseImage) : ''}</span><span class="d-porte"><i>${m.visite ? 'AMI' : ''}</i></span></span></span>
    </a><button type="button" class="rond d-menu" data-menu="${m.id}" aria-label="Options de ${esc(m.nom || 'Mon magasin')}">${icone('points')}</button></div>`;
}

export async function ouvrirRue(racine) {
  let magasins = await listerMagasins();
  await Promise.all(magasins.map(chargerImages));
  const muet = localStorage.getItem('mon-magasin-muet') === '1';
  racine.innerHTML = `<div class="rue">
    <div class="ciel"><i class="soleil"></i><i class="nuage n1"></i><i class="nuage n2"></i><i class="nuage n3"></i></div>
    <header class="rue-tete"><h1>Ma rue</h1><p>${magasins.length ? 'Choisis un magasin, ou construis-en un autre.' : 'Le terrain est libre. Construis ton premier magasin!'}</p></header>
    <main class="terrains">${magasins.map(devanture).join('')}
      <div class="terrain"><button type="button" class="chantier" data-nouveau><span class="affiche">${icone('plus')}<span>Construire un magasin</span></span></button></div>
    </main>
    <footer class="rue-pied">
      ${boutonEcran('btn')}
      <button type="button" class="btn" data-recu>${icone('ouvrir')}<span>Ouvrir un magasin reçu</span></button>
      <button type="button" class="btn" data-son aria-pressed="${!muet}"><span>Sons : ${muet ? 'non' : 'oui'}</span></button>
      <button type="button" class="btn" data-parents>${icone('parents')}<span>Pour les parents</span></button>
    </footer></div>`;

  racine.firstElementChild.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('nouveau' in b.dataset) construire();
    else if ('recu' in b.dataset) recevoir();
    else if ('parents' in b.dataset) parents();
    else if ('son' in b.dataset) {
      const non = localStorage.getItem('mon-magasin-muet') !== '1';
      localStorage.setItem('mon-magasin-muet', non ? '1' : '0');
      couperSon(non);
      son('cloche');
      b.setAttribute('aria-pressed', !non);
      b.textContent = `Sons : ${non ? 'non' : 'oui'}`;
    } else if (b.dataset.menu) {
      const m = magasins.find((x) => x.id === b.dataset.menu);
      if (await options(m)) ouvrirRue(racine);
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
    html: `<div class="pile">${m.visite ? '' : `<button type="button" class="btn" data-v="copier">${icone('copier')}<span>Faire une copie</span></button>`}<button type="button" class="btn danger" data-v="effacer">${icone('poubelle')}<span>Effacer ce magasin</span></button></div>`,
  });
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) f.fermer(b.dataset.v); });
  const v = await f.fini;
  if (v === 'copier') {
    await garderMagasin({ ...copie(m), id: nouvelId(), nom: `${m.nom} 2`.slice(0, 40), cree: Date.now() });
    return true;
  }
  if (v === 'effacer' && await confirmer({ titre: 'Effacer pour toujours?', texte: `« ${m.nom || 'Mon magasin'} » va disparaître de cet appareil. On ne peut pas revenir en arrière.`, oui: 'Oui, effacer' })) {
    await effacerMagasin(m.id);
    return true;
  }
  return false;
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
    const f = ouvrirFeuille({
      titre: recu.magasin.nom || 'Magasin reçu', classe: 'petite',
      html: `<p>À qui est ce magasin?</p><div class="pile"><button type="button" class="btn" data-v="ami">${icone('panier')}<span>À quelqu’un d’autre : je le visite</span></button><button type="button" class="btn" data-v="moi">${icone('modifier')}<span>À moi : je veux le modifier</span></button></div>`,
    });
    f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) f.fermer(b.dataset.v); });
    const v = await f.fini;
    if (!v) return;
    const m = await installer(recu, v === 'ami');
    proteger();
    aller(lienDe(m));
  });
  avantFichier();
  champ.click();
}

function parents() {
  ouvrirFeuille({
    titre: 'Pour les parents',
    html: `<div class="prose">
      <h3>Où sont les magasins?</h3><p>Seulement dans ce navigateur, sur cet appareil. Rien n’est envoyé sur Internet : ni les photos, ni les noms. Chaque appareil a donc sa propre rue.</p>
      <h3>À faire en premier sur iPad ou iPhone</h3><p>Dans Safari, touchez Partager, puis « Sur l’écran d’accueil », et utilisez toujours cette icône. Sinon, Safari peut effacer les magasins après sept jours sans visite. Faites-le avant de commencer : l’icône a sa propre rue, séparée de celle de Safari.</p>
      <h3>Garder une copie</h3><p>Dans un magasin, « Envoyer » crée un fichier. Il sert aussi de copie de sécurité : « Ouvrir un magasin reçu » le remet dans la rue, ici ou sur un autre appareil. Effacer les données du navigateur efface les magasins.</p>
      <h3>Envoyer à des amis</h3><p>Le fichier contient tout ce qu’on voit dans le magasin, photos comprises. Regardez-le avant de l’envoyer. Le lien de cette appli, lui, ne montre pas les magasins de votre enfant : il ouvre une rue vide.</p>
      <h3>L’argent</h3><p>Tout est pour jouer. Aucun paiement n’est possible.</p></div>`,
  });
}
