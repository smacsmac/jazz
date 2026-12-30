// La façade d'un magasin, comme on la voit dans la rue.
import { esc, htmlImage, styleMagasin, styleMotif } from './rendu.js';
import { icone } from './icones.js';
import { adresseImage } from './stockage.js';
import { aMoi, maison, membre } from './maison.js';
import { visage } from './profils.js';

export const lienDe = (m) => `#/m/${m.id}${aMoi(m) ? '' : '/ouvert'}`;

/** plus : { menu } montre le bouton des options, { ventes } le nombre de ventes pas encore vues. */
export function devanture(m, { menu = false, ventes = 0 } = {}) {
  const f = m.decor.fond;
  const mur = f.image ? '' : styleMotif(f.motif, f.motifCouleur, f.emoji);
  const nom = m.nom || 'Mon magasin', proprio = maison && membre(m.a);
  return `<a class="devanture" href="${lienDe(m)}" style="${styleMagasin(m)}">
      <span class="d-nom">${esc(nom)}</span>
      <span class="d-mur" style="${mur}"><span class="auvent"><i></i></span>
        <span class="d-bas"><span class="d-vitre">${m.logo ? htmlImage(m.logo, adresseImage) : ''}</span><span class="d-porte"><i>${!maison && m.visite ? 'AMI' : ''}</i></span></span></span>
      ${ventes ? `<span class="d-ventes">${ventes} vente${ventes > 1 ? 's' : ''}!</span>` : ''}
      ${proprio ? `<span class="d-proprio">${visage(proprio)}<b>${esc(proprio.nom)}</b></span>` : ''}
    </a>${menu ? `<button type="button" class="rond d-menu" data-menu="${m.id}" aria-label="Options de ${esc(nom)}">${icone('points')}</button>` : ''}`;
}
