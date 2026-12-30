// Ajouter une photo. Certains navigateurs (Silk sur les tablettes Fire, par exemple) peuvent
// ignorer le choix de fichiers sans rien dire. On offre donc plusieurs chemins :
// la caméra dans l'appli, le choix d'images, puis le choix de fichiers sans filtre.
import { ouvrirFeuille, message } from './feuille.js';
import { icone } from './icones.js';
import { garderFichier } from './images.js';
import { avantFichier } from './ecran.js';
import { etat, maison } from './maison.js';
import { montrerAlbum } from './album.js';

export const cameraIci = () => !!navigator.mediaDevices?.getUserMedia;
// Le vrai champ couvre tout le bouton : c'est lui que le doigt touche, pas du code qui clique à sa place.
const champ = (plus) => `<input type="file" ${plus}>`;

/** Retourne { t:'img', id } ou null. */
export async function choisirPhoto() {
  const f = ouvrirFeuille({
    titre: 'Ajouter une photo', classe: 'petite',
    html: `${maison && etat.moi ? '<div class="album-choix"></div><h3>Ou une nouvelle photo</h3>' : ''}<div class="sources photo-choix">
        ${cameraIci()
    ? `<button type="button" data-camera>${icone('photo')}<span>Prendre une photo</span></button>`
    : `<label>${icone('photo')}<span>Prendre une photo</span>${champ('accept="image/*" capture="environment"')}</label>`}
        <label>${icone('image')}<span>Choisir une image</span>${champ('accept="image/*"')}</label>
      </div>
      <details class="aide"><summary>Rien ne s’ouvre?</summary>
        <label class="btn">${icone('ouvrir')}<span>Chercher dans les fichiers</span>${champ('')}</label>
        <p><b>Pour les parents :</b> le navigateur n’a peut-être pas la permission. Dans les paramètres de la tablette, ouvrez les applications, puis le navigateur (Silk sur une Fire), puis Autorisations. Permettez l’appareil photo et le stockage, et rechargez la page.</p>
        <p><b>Profil enfant sur une Fire :</b> Amazon bloque la caméra et les photos dans le navigateur des enfants. ${maison
    ? 'Ouvrez plutôt cette rue sur votre téléphone et ajoutez les photos dans « Album » : elles apparaissent ici, juste au-dessus.'
    : 'Les photos marchent dans un profil adulte, ou avec la rue de la famille (voyez « Pour les parents »). Les dessins et les emojis marchent partout.'}</p>
      </details>`,
  });
  const album = f.el.querySelector('.album-choix');
  if (album) montrerAlbum(album, (img) => f.fermer(img));
  const aide = f.el.querySelector('.aide');
  const aider = () => { aide.open = true; aide.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };

  for (const c of f.el.querySelectorAll('input')) {
    let attente, debut;
    const ouvert = () => clearTimeout(attente);
    c.addEventListener('click', () => {
      avantFichier();
      debut = Date.now();
      clearTimeout(attente);
      // Si un choix de fichiers s'ouvre, la page passe à l'arrière-plan. Sinon, on montre l'aide.
      attente = setTimeout(() => { if (f.el.open) aider(); }, 2500);
      addEventListener('blur', ouvert, { once: true });
      document.addEventListener('visibilitychange', ouvert, { once: true });
    });
    c.addEventListener('cancel', (e) => {
      e.stopPropagation(); // sinon la fenêtre croit qu'on veut la fermer
      ouvert();
      if (Date.now() - debut < 700) aider(); // refusé d'office, pas par l'enfant
    });
    c.addEventListener('change', async () => {
      ouvert();
      const fichier = c.files[0];
      const img = fichier && await garderFichier(fichier);
      c.value = '';
      if (img) f.fermer(img);
    });
  }

  f.el.querySelector('[data-camera]')?.addEventListener('click', async () => {
    const { image, erreur } = await prendrePhoto();
    if (image) f.fermer(image);
    if (erreur) { message(erreur); aider(); }
  });
  return (await f.fini) || null;
}

const PANNES = {
  NotAllowedError: 'La caméra n’est pas permise ici. Demande à un parent.',
  NotFoundError: 'Je ne trouve pas de caméra sur cet appareil.',
  NotReadableError: 'La caméra est déjà prise par une autre appli.',
};

/** La caméra dans l'appli. Retourne { image } si on garde la photo, { erreur } si la caméra ne part pas. */
export async function prendrePhoto() {
  const f = ouvrirFeuille({
    titre: 'Prendre une photo', classe: 'camera',
    html: `<div class="viseur"><video autoplay playsinline muted></video><canvas hidden></canvas><p>La caméra s’allume… Si on te le demande, touche « Autoriser ».</p></div>
      <div class="rangee" data-viser><button type="button" class="btn" data-tourner>${icone('tourner')}<span>Tourner la caméra</span></button><button type="button" class="declencheur" data-clic disabled aria-label="Prendre la photo"></button></div>
      <div class="rangee" data-revoir hidden><button type="button" class="btn" data-encore>${icone('photo')}<span>Recommencer</span></button><button type="button" class="btn principal" data-garder>${icone('ok')}<span>Garder</span></button></div>`,
  });
  const $ = (s) => f.el.querySelector(s);
  const video = $('video'), toile = $('canvas'), declencheur = $('[data-clic]');
  let flux = null, cote = 'environment', erreur;

  const eteindre = () => { flux?.getTracks().forEach((t) => t.stop()); flux = null; };
  async function allumer() {
    eteindre();
    declencheur.disabled = true;
    try {
      const nouveau = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: cote, width: { ideal: 1280 }, height: { ideal: 960 } } });
      if (!f.el.open) { nouveau.getTracks().forEach((t) => t.stop()); return; } // fenêtre fermée entre-temps
      flux = nouveau;
      video.srcObject = flux;
      // Comme un miroir quand on se voit soi-même.
      video.classList.toggle('miroir', flux.getVideoTracks()[0].getSettings().facingMode === 'user');
      await video.play();
      $('.viseur p').hidden = true;
      declencheur.disabled = false;
    } catch (e) {
      console.warn(e);
      if (!f.el.open) return;
      erreur = PANNES[e.name] || 'La caméra ne veut pas s’allumer.';
      f.fermer();
    }
  }
  const montrer = (photo) => {
    video.hidden = photo;
    toile.hidden = !photo;
    $('[data-viser]').hidden = photo;
    $('[data-revoir]').hidden = !photo;
  };

  $('[data-tourner]').onclick = () => { cote = cote === 'user' ? 'environment' : 'user'; allumer(); };
  declencheur.onclick = () => {
    toile.width = video.videoWidth;
    toile.height = video.videoHeight;
    toile.getContext('2d').drawImage(video, 0, 0);
    montrer(true);
  };
  $('[data-encore]').onclick = () => montrer(false);
  $('[data-garder]').onclick = () => toile.toBlob(async (b) => { const img = await garderFichier(b); if (img) f.fermer(img); }, 'image/jpeg', 0.92);

  allumer();
  const image = await f.fini;
  eteindre();
  return { image, erreur };
}
