// Fenêtres (dialog) et petits messages.
import { icone } from './icones.js';
import { esc } from './rendu.js';

/** Ouvre une fenêtre. Retourne { el, fermer, fini } ; fini se résout avec la valeur passée à fermer(). */
export function ouvrirFeuille({ titre, html, classe = '' }) {
  const el = document.createElement('dialog');
  el.className = `feuille ${classe}`;
  el.setAttribute('aria-label', titre);
  el.innerHTML = `<div class="feuille-tete"><h2>${esc(titre)}</h2><button type="button" class="rond" data-fermer aria-label="Fermer">${icone('fermer')}</button></div><div class="feuille-corps">${html}</div>`;
  document.body.append(el);
  let resultat, finir;
  const fini = new Promise((ok) => { finir = ok; });
  const fermer = (v) => { resultat = v; el.close(); };
  el.addEventListener('close', () => { el.remove(); finir(resultat); });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-fermer]')) fermer(); });
  el.showModal();
  return { el, fermer, fini };
}

export async function confirmer({ titre, texte, oui, non = 'Non, je le garde' }) {
  const f = ouvrirFeuille({
    titre, classe: 'petite',
    html: `<p>${esc(texte)}</p><div class="rangee-fin"><button type="button" class="btn" data-fermer>${esc(non)}</button><button type="button" class="btn danger" data-oui>${esc(oui)}</button></div>`,
  });
  f.el.querySelector('[data-oui]').onclick = () => f.fermer(true);
  return !!(await f.fini);
}

let minuterie;
export function message(texte, action) {
  document.querySelector('.message')?.remove();
  clearTimeout(minuterie);
  const el = document.createElement('div');
  el.className = 'message';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(texte)}</span>${action ? `<button type="button">${esc(action.nom)}</button>` : ''}`;
  if (action) el.querySelector('button').onclick = () => { el.remove(); action.faire(); };
  // Une fenêtre ouverte passe devant tout : le message doit être dedans pour se voir.
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(el);
  minuterie = setTimeout(() => el.remove(), action ? 6000 : 3500);
}
