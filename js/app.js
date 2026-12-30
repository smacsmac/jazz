// Point de départ : choisit la bonne page selon l'adresse (#/, #/m/…, #/m/…/ouvert, #/lettres/…, #/album).
import { argent, confettis, couperSon, installerVisite, son } from './visite.js';
import { esc, htmlMagasin } from './rendu.js';
import { icone } from './icones.js';
import { ouvrirAtelier } from './editeur.js';
import { ouvrirRue } from './rue.js';
import { ouvrirFeuille, confirmer, message } from './feuille.js';
import { fabriquerFichier, telecharger } from './partage.js';
import { boutonEcran, installerEcran } from './ecran.js';
import { adresseImage, ajouterVente, chargerImages, lireMagasin, lireVentes, menage, pousser, reprendreSecours, viderVentes } from './stockage.js';
import { aMoi, ecouterMaison, etat, installerMaison, maison, membre, peutModifier } from './maison.js';
import { ouvrirPorte, visage } from './profils.js';
import { compterLettres, ecrire, ouvrirLettres, visages } from './lettres.js';
import { ouvrirAlbum } from './album.js';
import { pageDemenager } from './demenager.js';

const racine = document.getElementById('app');
// La page à l'écran : son nom, comment la ranger, et quoi faire des nouvelles de la maison.
let vue = {};
let visiteur = 0;

async function router() {
  const tour = ++visiteur;
  const perime = () => tour !== visiteur;
  const [, id, ouvert] = location.hash.match(/^#\/m\/([0-9a-f]{16})(\/ouvert)?$/) || [];
  const [, page, sorte] = location.hash.match(/^#\/(lettres|album|demenager)(?:\/(tous|p\d))?$/) || [];
  vue.ranger?.();
  vue = {};
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  document.querySelector('.message')?.remove();
  document.title = maison ? 'Notre rue' : 'Mon magasin';

  try {
    if (maison && !etat.moi && !etat.visiteur) { ouvrirPorte(racine, entre); vue = { nom: 'porte' }; return; }
    if (page === 'demenager' && !maison) { await pageDemenager(racine); return; }
    if (maison && etat.moi && (page === 'lettres' || page === 'album')) {
      const v = page === 'album' ? await ouvrirAlbum(racine) : await ouvrirLettres(racine, sorte);
      if (perime()) { v?.ranger?.(); return; }
      vue = { nom: page, ...v };
      return;
    }

    const m = id && await lireMagasin(id);
    if (perime()) return;
    if (id && !m) { location.replace('#/'); return; }
    if (!m) { vue = { nom: 'rue' }; await ouvrirRue(racine); if (!perime()) scrollTo(0, 0); return; }

    await chargerImages(m);
    if (perime()) return;
    if (m.nom) document.title = m.nom;
    if (ouvert || !peutModifier(m)) magasinOuvert(m);
    else vue = { nom: 'atelier', id, ...ouvrirAtelier(racine, m, { envoyer, caisse, ouvrir, chez: chezQui(m), changePar }) };
    scrollTo(0, 0);
  } catch (e) {
    if (perime()) return;
    if (e.code === 401) return; // sortir() a déjà ramené à la porte
    if (!e.absent) throw e;
    dodo();
  }
}

/** Quelqu'un vient d'entrer : ce qui l'attendait sur cet appareil part d'abord au PC. */
async function entre() {
  await pousser().catch(() => {});
  await router();
}

/** « Chez Untel », quand on est dans le magasin de quelqu'un d'autre. */
function chezQui(m) {
  const p = maison && !aMoi(m) && membre(m.a);
  return p ? `<span class="chez-qui">${visage(p)}<span>Chez ${esc(p.nom)}</span></span>` : '';
}
let dernierMot = 0;
function changePar(id) {
  if (Date.now() - dernierMot < 60000) return; // une fois suffit : la suite se voit à l'écran
  dernierMot = Date.now();
  message(id && id !== etat.moi?.id ? `${membre(id)?.nom} travaille aussi dans ce magasin.` : 'Ton magasin a changé sur un autre appareil.');
}

function magasinOuvert(m) {
  const deux = !aMoi(m) && peutModifier(m);
  const retour = `<a class="btn" href="#/" aria-label="Retour à la rue">${icone('retour')}<span>${maison ? 'La rue' : 'Ma rue'}</span></a>`;
  const modifier = `<a class="btn" href="#/m/${m.id}" aria-label="Modifier">${icone('modifier')}<span>Modifier</span></a>`;
  racine.innerHTML = `<div class="ouvert"><div class="ouvert-barre${deux ? ' deux-boutons' : ''}"><span class="mini-pancarte est-ouvert">OUVERT</span>${chezQui(m)}<span class="espace"></span>${boutonEcran('rond')}${peutModifier(m) ? modifier : ''}${aMoi(m) ? '' : retour}</div>${htmlMagasin(m, { src: adresseImage })}</div>`;
  const ranger = installerVisite(racine, m, (vente) => { if (!m.visite) ajouterVente(m.id, vente).catch(console.error); }, aMoi(m) ? '' : etat.moi?.nom);
  vue = { nom: 'ouvert', id: m.id, ranger };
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
  const autres = maison ? ['tous', ...etat.famille.filter((p) => p.id !== etat.moi.id).map((p) => p.id)] : [];
  const f = ouvrirFeuille({
    titre: maison ? 'Inviter au magasin' : 'Envoyer mon magasin', classe: 'petite',
    html: `${maison ? `<p>Qui veux-tu inviter? Une lettre avec le magasin arrive dans sa boîte.</p>
      <div class="inviter">${autres.map((q) => `<button type="button" data-inviter="${q}">${visages(q)}<span>${esc(q === 'tous' ? 'Tout le monde' : membre(q).nom)}</span></button>`).join('')}</div>
      <h3>Pour des amis ailleurs</h3>` : ''}<p>On met ton magasin dans un fichier. Tes amis l’ouvrent, regardent tout et jouent à acheter. Si tu changes ton magasin après, envoie-le encore.</p>
      <p class="note">Il y a ta photo ou ton vrai nom dedans? Demande à un parent avant de l’envoyer.</p>
      <div class="pile"><button type="button" class="btn${maison ? '' : ' principal'}" data-partager hidden>${icone('envoyer')}<span>Envoyer à quelqu’un</span></button><button type="button" class="btn" data-telecharger disabled>${icone('telecharger')}<span>Préparation…</span></button></div>`,
  });
  f.el.querySelector('.inviter')?.addEventListener('click', async (e) => {
    const q = e.target.closest('[data-inviter]')?.dataset.inviter;
    if (!q) return;
    try {
      await ecrire(q, { magasin: m.id });
      f.fermer();
      message(q === 'tous' ? 'Toute la famille est invitée!' : `${membre(q).nom} a reçu ton invitation!`);
    } catch (err) { message(err.message); }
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
  let ventes;
  try { ventes = await lireVentes(m.id); } catch (e) { message(e.message); return; }
  const total = ventes.reduce((s, v) => s + v.total, 0);
  const client = (v) => `${maison && membre(v.de) ? visage(membre(v.de)) : ''}<div><b>${esc(v.client || membre(v.de)?.nom || 'Client mystère')}</b><span>${v.articles.map((a) => `${a.n} × ${esc(a.nom)}`).join(', ')}</span></div>`;
  const f = ouvrirFeuille({
    titre: 'Ma caisse', classe: 'petite',
    html: ventes.length
      ? `<p class="tiroir"><span>Tu as gagné</span><b>${esc(argent(Math.round(total * 100) / 100, m.monnaie))}</b><span>avec ${ventes.length} vente${ventes.length > 1 ? 's' : ''}</span></p>
        <ul class="ventes">${ventes.slice().reverse().map((v) => `<li>${client(v)}<b>${esc(argent(v.total, m.monnaie))}</b></li>`).join('')}</ul>
        <button type="button" class="btn" data-vider>${icone('poubelle')}<span>Vider la caisse</span></button>`
      : '<p>Ta caisse est vide. Ouvre ton magasin et invite quelqu’un à acheter : chaque vente s’écrit ici.</p>',
  });
  f.el.querySelector('[data-vider]')?.addEventListener('click', async () => {
    if (!await confirmer({ titre: 'Vider la caisse?', texte: 'Toutes tes ventes seront effacées et tu recommences à zéro.', oui: 'Oui, vider', non: 'Non, je les garde' })) return;
    await viderVentes(m.id).catch((e) => message(e.message));
    f.fermer();
  });
}

// ---------- Avec le PC de la maison ----------

/** Le PC ne répond pas : on attend qu'il se réveille, et la page revient toute seule. */
function dodo() {
  vue = { nom: 'dodo' };
  racine.innerHTML = `<div class="rue dodo"><div class="ciel"><i class="lune"></i><i class="nuage n1"></i><i class="nuage n2"></i></div>
    <header class="rue-tete"><h1>La rue dort</h1><p>L’ordinateur de la maison ne répond pas. Dès qu’il se réveille, la rue s’ouvre toute seule.</p>
      <p><button type="button" class="btn">${icone('recharger')}<span>Réessayer</span></button></p></header></div>`;
  const essayer = () => { clearInterval(tic); if (vue.nom === 'dodo') demarrer(); };
  const tic = setInterval(essayer, 6000);
  racine.querySelector('button').onclick = essayer;
}

/** Refait la rue ou la porte sans déranger : pas pendant qu'une fenêtre est ouverte. */
let aRefaire = false;
function rafraichir() {
  if (document.querySelector('dialog[open]')) { aRefaire = true; return; }
  aRefaire = false;
  if (vue.nom === 'rue') ouvrirRue(racine).catch(console.error);
  else if (vue.nom === 'porte') ouvrirPorte(racine, entre);
}
document.addEventListener('close', () => { if (aRefaire) setTimeout(rafraichir); }, true); // « close » ne remonte pas : on l'attrape en descendant

/** Une version plus récente attend sur le PC. Tout est déjà gardé : recharger ne perd rien. */
function versionNeuve() {
  if (document.querySelector('.neuf')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn neuf';
  b.innerHTML = `${icone('recharger')}<span>Du nouveau! Recharger</span>`;
  b.onclick = () => location.reload();
  document.body.append(b);
}

let absent = false;
async function nouvelle(n) {
  const moi = etat.moi?.id;
  vue.nouvelle?.(n); // tout de suite, avant la moindre attente : une fusion doit entrer dans l'atelier sans délai
  if (n.quoi === 'version') versionNeuve();
  if (n.quoi === 'sorti') { await router(); return; }
  if (n.quoi === 'absent') {
    if (!absent) message('L’ordinateur de la maison ne répond pas. Continue : ton travail est gardé ici et partira tout seul.');
    absent = true;
    return;
  }
  if (n.quoi === 'retour') {
    const envoye = await pousser().then(() => true, () => false);
    if (absent && envoye) { message('L’ordinateur est revenu. Tout est envoyé!'); absent = false; }
  }
  if (['rue', 'famille', 'ventes', 'lettres', 'retour'].includes(n.quoi)) rafraichir();

  if (n.quoi === 'rue' && n.id === vue.id && vue.nom === 'ouvert') message('Ce magasin vient de changer!', { nom: 'Voir', faire: router });
  if (n.quoi === 'ventes' && moi && n.a === moi && n.de !== moi) {
    son('caisse');
    message(`${membre(n.de)?.nom || 'Quelqu’un'} vient d’acheter dans ton magasin!`);
  }
  if (n.quoi === 'lettres' && moi && n.de !== moi && (n.fil === 'tous' || n.fil.split('-').includes(moi)) && vue.fil !== n.fil) {
    await compterLettres().catch(() => {});
    son('cloche');
    message(n.fil === 'tous' ? `${membre(n.de)?.nom} écrit à toute la famille.` : `${membre(n.de)?.nom} t’a écrit!`, { nom: 'Lire', faire: () => { location.hash = `#/lettres/${n.fil === 'tous' ? 'tous' : n.de}`; } });
  }
}

// ---------- Départ ----------

let pret = false;
async function demarrer() {
  try {
    if (maison && !pret) {
      await installerMaison();
      pret = true;
      ecouterMaison(nouvelle);
      if (etat.neuve) versionNeuve();
    }
    await reprendreSecours().catch(console.error); // avant le ménage, qui efface les images inutilisées
    if (!maison) await menage().catch(console.error);
    await router();
  } catch (e) {
    if (e.absent) { dodo(); return; }
    console.error(e);
    racine.innerHTML = '<div class="panne"><h1>La rue est bloquée</h1><p>Ce navigateur ne permet pas de garder les magasins. Si tu es en navigation privée, ouvre plutôt une fenêtre normale.</p></div>';
  }
}

couperSon(localStorage.getItem('mon-magasin-muet') === '1');
installerEcran();
addEventListener('hashchange', router);
await demarrer();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(console.warn);
