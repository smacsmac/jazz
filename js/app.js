// Point de départ : choisit la bonne page selon l'adresse (#/, #/m/…, #/m/…/ouvert).
import { argent, confettis, couperSon, installerVisite, son } from './visite.js';
import { esc, htmlMagasin } from './rendu.js';
import { icone } from './icones.js';
import { ouvrirAtelier } from './editeur.js';
import { ouvrirRue } from './rue.js';
import { ouvrirFeuille, confirmer, message } from './feuille.js';
import { fabriquerFichier, telecharger } from './partage.js';
import { boutonEcran, installerEcran } from './ecran.js';
import { adresseImage, ajouterVente, chargerImages, lireMagasin, lireVentes, menage, reprendreSecours, viderVentes } from './stockage.js';

const racine = document.getElementById('app');
let ranger = null;
let visiteur = 0;

async function router() {
  const tour = ++visiteur;
  const [, id, ouvert] = location.hash.match(/^#\/m\/([0-9a-f]{16})(\/ouvert)?$/) || [];
  ranger?.();
  ranger = null;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  document.querySelector('.message')?.remove();

  const m = id && await lireMagasin(id);
  if (tour !== visiteur) return;
  if (id && !m) { location.replace('#/'); return; }
  if (!m) { document.title = 'Mon magasin'; await ouvrirRue(racine); scrollTo(0, 0); return; }

  await chargerImages(m);
  if (tour !== visiteur) return;
  document.title = m.nom || 'Mon magasin';
  if (ouvert || m.visite) magasinOuvert(m); else ranger = ouvrirAtelier(racine, m, { envoyer, caisse, ouvrir });
  scrollTo(0, 0);
}

function magasinOuvert(m) {
  racine.innerHTML = `<div class="ouvert"><div class="ouvert-barre"><span class="mini-pancarte est-ouvert">OUVERT</span><span class="espace"></span>${boutonEcran('rond')}${m.visite
    ? `<a class="btn" href="#/">${icone('retour')}<span>Ma rue</span></a>`
    : `<a class="btn" href="#/m/${m.id}">${icone('modifier')}<span>Modifier</span></a>`}</div>${htmlMagasin(m, { src: adresseImage })}</div>`;
  ranger = installerVisite(racine, m, (vente) => { if (!m.visite) ajouterVente(m.id, vente).catch(console.error); });
}

/** Tourne la pancarte de FERMÉ à OUVERT, puis montre le magasin. */
async function ouvrir(m) {
  son('cloche');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const el = document.createElement('div');
    el.className = 'bascule';
    el.innerHTML = '<div class="pancarte"><div class="face ferme">FERMÉ</div><div class="face est-ouvert">OUVERT</div></div>';
    document.body.append(el);
    setTimeout(() => { location.hash = `#/m/${m.id}/ouvert`; }, 850);
    setTimeout(() => { el.classList.add('part'); confettis(document.body); }, 1250);
    setTimeout(() => el.remove(), 1650);
  } else location.hash = `#/m/${m.id}/ouvert`;
}

async function envoyer(m) {
  const f = ouvrirFeuille({
    titre: 'Envoyer mon magasin', classe: 'petite',
    html: `<p>On met ton magasin dans un fichier. Tes amis l’ouvrent, regardent tout et jouent à acheter. Si tu changes ton magasin après, envoie-le encore.</p>
      <p class="note">Il y a ta photo ou ton vrai nom dedans? Demande à un parent avant de l’envoyer.</p>
      <div class="pile"><button type="button" class="btn principal" data-partager hidden>${icone('envoyer')}<span>Envoyer à quelqu’un</span></button><button type="button" class="btn" data-telecharger disabled>${icone('telecharger')}<span>Préparation…</span></button></div>`,
  });
  const partager = f.el.querySelector('[data-partager]'), garder = f.el.querySelector('[data-telecharger]');
  try {
    // Prêt d'avance : le partage doit partir tout de suite au toucher, sinon le navigateur le refuse.
    const fichier = await fabriquerFichier(m);
    garder.disabled = false;
    garder.lastElementChild.textContent = 'Garder le fichier sur l’appareil';
    garder.onclick = () => { telecharger(fichier); f.fermer(); message('Fichier enregistré dans les téléchargements.'); };
    if (navigator.canShare?.({ files: [fichier] })) {
      partager.hidden = false;
      partager.onclick = () => navigator.share({ files: [fichier], title: m.nom }).then(() => f.fermer(), (e) => {
        if (e.name !== 'AbortError') message('L’envoi n’a pas marché. Garde le fichier, puis envoie-le toi-même.');
      });
    }
  } catch (e) {
    console.error(e);
    garder.lastElementChild.textContent = 'Le fichier ne s’est pas créé. Ferme et réessaie.';
  }
}

async function caisse(m) {
  const ventes = await lireVentes(m.id);
  const total = ventes.reduce((s, v) => s + v.total, 0);
  const f = ouvrirFeuille({
    titre: 'Ma caisse', classe: 'petite',
    html: ventes.length
      ? `<p class="tiroir"><span>Tu as gagné</span><b>${esc(argent(Math.round(total * 100) / 100, m.monnaie))}</b><span>avec ${ventes.length} vente${ventes.length > 1 ? 's' : ''}</span></p>
        <ul class="ventes">${ventes.slice().reverse().map((v) => `<li><div><b>${esc(v.client || 'Client mystère')}</b><span>${v.articles.map((a) => `${a.n} × ${esc(a.nom)}`).join(', ')}</span></div><b>${esc(argent(v.total, m.monnaie))}</b></li>`).join('')}</ul>
        <button type="button" class="btn" data-vider>${icone('poubelle')}<span>Vider la caisse</span></button>`
      : '<p>Ta caisse est vide. Ouvre ton magasin et invite quelqu’un à acheter : chaque vente s’écrit ici.</p>',
  });
  f.el.querySelector('[data-vider]')?.addEventListener('click', async () => {
    if (!await confirmer({ titre: 'Vider la caisse?', texte: 'Toutes tes ventes seront effacées et tu recommences à zéro.', oui: 'Oui, vider', non: 'Non, je les garde' })) return;
    await viderVentes(m.id);
    f.fermer();
  });
}

couperSon(localStorage.getItem('mon-magasin-muet') === '1');
installerEcran();
addEventListener('hashchange', router);
try {
  await reprendreSecours().catch(console.error); // avant le ménage, qui efface les images inutilisées
  await menage().catch(console.error);
  await router();
} catch (e) {
  console.error(e);
  racine.innerHTML = '<div class="panne"><h1>La rue est bloquée</h1><p>Ce navigateur ne permet pas de garder les magasins. Si tu es en navigation privée, ouvre plutôt une fenêtre normale.</p></div>';
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js');
