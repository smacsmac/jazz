// Plein écran : cache la barre du navigateur, là où il le permet.
import { icone } from './icones.js';

const racine = document.documentElement;
const actif = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
// Inutile dans l'appli installée sur l'écran d'accueil : elle n'a déjà pas de barre.
const possible = () => (document.fullscreenEnabled || document.webkitFullscreenEnabled) && !matchMedia('(display-mode: standalone)').matches;

const contenu = () => `${icone(actif() ? 'reduire' : 'agrandir')}<span>${actif() ? 'Petit écran' : 'Plein écran'}</span>`;
export const boutonEcran = (classe) =>
  (possible() ? `<button type="button" class="${classe} b-ecran" data-ecran aria-label="Plein écran" aria-pressed="${actif()}">${contenu()}</button>` : '');

const entrer = () => (racine.requestFullscreen ? racine.requestFullscreen({ navigationUI: 'hide' }) : racine.webkitRequestFullscreen());
const sortir = () => (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());

let aReprendre = false;
/** Le navigateur quitte le plein écran quand il ouvre le choix de fichiers : on y revient au toucher suivant. */
export const avantFichier = () => { if (actif()) aReprendre = true; };

export function installerEcran() {
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-ecran]')) {
      aReprendre = false;
      Promise.resolve(actif() ? sortir() : entrer()).catch(console.error);
    } else if (aReprendre && !actif() && !document.querySelector('dialog[open]')) {
      aReprendre = false;
      Promise.resolve(entrer()).catch(console.error);
    }
  });
  const maj = () => {
    for (const b of document.querySelectorAll('[data-ecran]')) { b.innerHTML = contenu(); b.setAttribute('aria-pressed', actif()); }
  };
  document.addEventListener('fullscreenchange', maj);
  document.addEventListener('webkitfullscreenchange', maj);
}
