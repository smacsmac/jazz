// Le déménagement : les magasins faits sur la copie d'Internet vont dans la rue de la famille.
// Ils dorment dans le navigateur de cet appareil, où le PC ne peut pas les lire. Alors la page de la maison
// ouvre celle d'Internet, et les deux se parlent d'une fenêtre à l'autre. Rien ne passe par Internet.
import { imagesDe, normaliser } from './modele.js';
import { esc } from './rendu.js';
import { icone } from './icones.js';
import { chargerDonnees, donneesImage, imageValide, listerMagasins } from './stockage.js';
import { message } from './feuille.js';
import { installer } from './partage.js';

const INTERNET = 'https://smacsmac.github.io/jazz/';
// Seulement une adresse de la maison peut demander les magasins, et l'enfant doit dire oui.
const DE_LA_MAISON = /^https?:\/\/(localhost|127\.0\.0\.1|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})(:\d+)?$/;

/** Dans la rue de la famille : ouvre l'autre page et installe ce qu'elle envoie. fini() après. */
export function demenager(fini) {
  const autre = window.open(`${INTERNET}#/demenager`);
  if (!autre) { message('Le navigateur bloque l’autre page. Permets les fenêtres, puis réessaie.'); return; }
  const recevoir = async (e) => {
    if (e.source !== autre || e.origin !== new URL(INTERNET).origin) return;
    if (e.data?.quoi === 'pret') autre.postMessage({ quoi: 'magasins?' }, e.origin);
    if (e.data?.quoi !== 'magasins' || !Array.isArray(e.data.liste)) return;
    removeEventListener('message', recevoir);
    try {
      for (const { magasin, images } of e.data.liste) {
        await installer({ magasin: normaliser(magasin), images: new Map(images.filter(([, src]) => imageValide(src))) }, false);
      }
      const n = e.data.liste.length;
      message(n > 1 ? `${n} magasins sont arrivés dans ta rue!` : 'Ton magasin est arrivé dans ta rue!');
    } catch (err) { console.error(err); message('Le déménagement n’a pas marché. Réessaie.'); }
    fini();
  };
  addEventListener('message', recevoir);
}

/** Sur la copie d'Internet : choisir les magasins à envoyer à la page qui nous a ouverts. */
export async function pageDemenager(racine) {
  const magasins = (await listerMagasins()).filter((m) => !m.visite);
  const montrer = (html) => { racine.innerHTML = `<div class="panne demenage">${icone('camion')}${html}</div>`; };
  if (!window.opener) { montrer('<h1>Déménager</h1><p>Ouvre d’abord la rue de la famille, puis touche « Apporter mes anciens magasins ».</p><p><a class="btn" href="#/">Ma rue</a></p>'); return; }
  if (!magasins.length) { montrer('<h1>Rien à déménager</h1><p>Il n’y a pas de magasin dans ce navigateur. Tu peux fermer cette page.</p>'); return; }
  const recevoir = (e) => {
    if (e.source !== window.opener || !DE_LA_MAISON.test(e.origin) || e.data?.quoi !== 'magasins?') return;
    removeEventListener('message', recevoir);
    montrer(`<h1>On déménage?</h1><p>Choisis les magasins à apporter dans la rue de la famille. Ils restent ici aussi.</p>
      <form class="pile">${magasins.map((m) => `<label class="cocher"><input type="checkbox" value="${m.id}" checked><span>${esc(m.nom || 'Mon magasin')}</span></label>`).join('')}<button type="submit" class="btn principal gros">C’est parti!</button></form>`);
    racine.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const choisis = new Set([...racine.querySelectorAll(':checked')].map((x) => x.value));
      if (!choisis.size) return;
      const liste = [];
      for (const m of magasins.filter((x) => choisis.has(x.id))) {
        await chargerDonnees(m);
        liste.push({ magasin: m, images: [...new Set(imagesDe(m))].map((id) => [id, donneesImage(id)]) });
      }
      window.opener.postMessage({ quoi: 'magasins', liste }, e.origin);
      montrer('<h1>C’est envoyé!</h1><p>Retourne à la rue de la famille : tes magasins y sont. Tu peux fermer cette page.</p>');
      setTimeout(() => window.close(), 1500);
    });
  };
  montrer('<h1>Déménager</h1><p>J’attends la rue de la famille…</p>');
  addEventListener('message', recevoir);
  window.opener.postMessage({ quoi: 'pret' }, '*'); // ne dit rien de plus que « je suis là »
}
