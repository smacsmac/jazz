// L'album de la famille : les photos prises avec n'importe quel appareil, à choisir de partout.
// C'est ce qui permet d'avoir des photos dans un profil enfant, où Amazon bloque la caméra.
import { esc } from './rendu.js';
import { icone } from './icones.js';
import { adresseImage, pousser } from './stockage.js';
import { ouvrirFeuille, confirmer, message } from './feuille.js';
import { garderFichier } from './images.js';
import { cameraIci, prendrePhoto } from './camera.js';
import { avantFichier } from './ecran.js';
import { appel, etat, membre } from './maison.js';
import { visage } from './profils.js';

const vignettes = (photos) => photos.map((x) => `<button type="button" class="photo" data-photo="${x.id}" aria-label="Photo de ${esc(membre(x.de)?.nom || 'la famille')}"><img src="${adresseImage(x.id)}" alt="" loading="lazy" decoding="async">${visage(membre(x.de))}</button>`).join('');

/** Les photos à choisir, dans la fenêtre « Ajouter une photo ». prendre(image) quand on en touche une. */
export async function montrerAlbum(el, prendre) {
  try {
    const { photos } = await appel('GET', 'album');
    el.innerHTML = photos.length
      ? `<h3>L’album de la famille</h3><div class="photos">${vignettes(photos)}</div>`
      : '<p class="note">L’album de la famille est vide. Quelqu’un peut y mettre des photos avec son téléphone : elles apparaîtront ici.</p>';
    el.onclick = (e) => { const b = e.target.closest('[data-photo]'); if (b) prendre({ t: 'img', id: b.dataset.photo }); };
  } catch (e) { el.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
}

export async function ouvrirAlbum(racine) {
  let photos = [];
  racine.innerHTML = `<div class="page-maison"><div class="barre"><a class="btn" href="#/">${icone('retour')}<span>La rue</span></a><h1>L’album</h1></div>
    <main class="album"><div class="album-ajout">${cameraIci()
    ? `<button type="button" class="btn principal gros" data-camera>${icone('photo')}<span>Prendre des photos</span></button>`
    : `<label class="btn principal gros">${icone('photo')}<span>Prendre une photo</span><input type="file" accept="image/*" capture="environment"></label>`}
        <label class="btn gros">${icone('image')}<span>Choisir des photos</span><input type="file" accept="image/*" multiple></label></div>
      <p class="album-mot"></p><div class="photos"></div></main></div>`;
  const grille = racine.querySelector('.photos'), mot = racine.querySelector('.album-mot');

  async function charger() {
    ({ photos } = await appel('GET', 'album'));
    grille.innerHTML = vignettes(photos);
    mot.textContent = photos.length
      ? 'Ces photos sont prêtes pour tous les magasins, les messages et les profils.'
      : 'L’album est vide. Ajoute des photos avec un téléphone ou l’ordinateur : tout le monde pourra les mettre dans son magasin, même sur une tablette qui bloque la caméra.';
  }

  async function mettre(img) {
    await pousser(); // la photo doit être arrivée avant d'entrer dans l'album
    await appel('POST', 'album', { id: img.id });
  }
  for (const champ of racine.querySelectorAll('input')) {
    champ.addEventListener('click', avantFichier);
    champ.addEventListener('change', async () => {
      const fichiers = [...champ.files];
      champ.value = '';
      const bouton = champ.parentElement, texte = bouton.querySelector('span'), avant = texte.textContent;
      bouton.classList.add('occupe');
      try {
        for (const [i, fichier] of fichiers.entries()) {
          texte.textContent = `Photo ${i + 1} sur ${fichiers.length}…`;
          const img = await garderFichier(fichier);
          if (img) await mettre(img);
        }
      } catch (e) { console.error(e); message(e.message); }
      texte.textContent = avant;
      bouton.classList.remove('occupe');
      await charger().catch((e) => message(e.message));
    });
  }
  // Une photo après l'autre, jusqu'à ce qu'on ferme la caméra.
  racine.querySelector('[data-camera]')?.addEventListener('click', async () => {
    try {
      for (;;) {
        const { image, erreur } = await prendrePhoto();
        if (erreur) message(erreur);
        if (!image) break;
        await mettre(image);
        message('Dans l’album! Prends-en une autre, ou ferme.');
      }
    } catch (e) { console.error(e); message(e.message); }
    await charger().catch((e) => message(e.message));
  });

  grille.addEventListener('click', async (e) => {
    const x = photos.find((p) => p.id === e.target.closest('[data-photo]')?.dataset.photo);
    if (!x) return;
    const permis = x.de === etat.moi.id || etat.moi.chef;
    const f = ouvrirFeuille({
      titre: `Photo de ${membre(x.de)?.nom || 'la famille'}`, classe: 'grande-image',
      html: `<img src="${adresseImage(x.id)}" alt="">${permis ? `<div class="rangee-fin"><button type="button" class="btn" data-enlever>${icone('poubelle')}<span>Enlever de l’album</span></button></div>` : ''}`,
    });
    f.el.querySelector('[data-enlever]')?.addEventListener('click', async () => {
      if (!await confirmer({ titre: 'Enlever cette photo?', texte: 'Elle ne sera plus dans l’album. Les magasins qui l’utilisent déjà la gardent.', oui: 'Oui, enlever' })) return;
      await appel('DELETE', `album/${x.id}`).then(charger, (err) => message(err.message));
      f.fermer();
    });
  });
  await charger();
  return { nouvelle: (n) => { if (n.quoi === 'album' || n.quoi === 'retour') charger().catch(() => {}); } };
}
