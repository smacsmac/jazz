// Envoyer un magasin (une page web dans un seul fichier) et ouvrir celui qu'on a reçu.
// Le même fichier sert de copie de sécurité.
import { CHIFFRES, POLICES, imagesDe, normaliser, nouvelId } from './modele.js';
import { esc, htmlMagasin } from './rendu.js';
import { chargerDonnees, donneesImage, garderImage, garderMagasin, imageValide } from './stockage.js';

const texteDe = async (chemin) => {
  const r = await fetch(chemin);
  if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
  return r.text();
};
async function policeEnData(p) {
  const r = await fetch(`polices/${p.fichier}`);
  if (!r.ok) throw new Error(`${p.fichier} : ${r.status}`);
  const octets = new Uint8Array(await r.arrayBuffer());
  let s = '';
  for (let i = 0; i < octets.length; i += 8192) s += String.fromCharCode(...octets.subarray(i, i + 8192));
  return `@font-face{font-family:'${p.famille}';font-weight:${p.poids};src:url(data:font/woff2;base64,${btoa(s)}) format('woff2')${p.portee ? `;unicode-range:${p.portee}` : ''}}`;
}

const nomFichier = (m) => (m.nom || 'mon magasin').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mon-magasin';

export async function fabriquerFichier(m) {
  await chargerDonnees(m);
  const polices = [...new Set([POLICES.gommette, CHIFFRES, POLICES[m.decor.police]])];
  const [css, js, ...fontes] = await Promise.all([texteDe('css/magasin.css'), texteDe('js/visite.js'), ...polices.map(policeEnData)]);
  const donnees = JSON.stringify(m).replace(/</g, '\\u003c');
  const script = js.replace(/^export /gm, '')
    + "\ndocument.body.classList.remove('sans-js');\ninstallerVisite(document.body, JSON.parse(document.getElementById('magasin-donnees').textContent));\n";
  const page = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.nom || 'Mon magasin')}</title>
<style>${fontes.join('\n')}\nbody{margin:0}\n${css}</style></head>
<body class="sans-js">${htmlMagasin(m, { src: donneesImage })}
<script type="application/json" id="magasin-donnees">${donnees}</script>
<script type="module">${script}</script>
</body></html>`;
  return new File([page], `${nomFichier(m)}.html`, { type: 'text/html' });
}

export function telecharger(fichier) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier);
  a.download = fichier.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/** Lit un fichier reçu. Retourne { magasin, images } ou null si ce n'est pas un magasin. */
export async function lireFichier(fichier) {
  try {
    const page = new DOMParser().parseFromString(await fichier.text(), 'text/html');
    const brut = page.getElementById('magasin-donnees');
    if (!brut) return null;
    const magasin = normaliser(JSON.parse(brut.textContent));
    const images = new Map([...page.querySelectorAll('img[data-img]')].map((i) => [i.dataset.img, i.getAttribute('src')]).filter(([, src]) => imageValide(src)));
    return { magasin, images };
  } catch (e) {
    console.error(e);
    return null;
  }
}

/** Installe un magasin reçu sur l'appareil, avec de nouveaux identifiants pour ne rien remplacer. */
export async function installer({ magasin, images }, visite) {
  const ids = new Map();
  for (const id of new Set(imagesDe(magasin))) {
    if (!images.has(id)) continue;
    ids.set(id, nouvelId());
    await garderImage(ids.get(id), images.get(id));
  }
  const refaire = (img) => (img?.t !== 'img' ? img : ids.has(img.id) ? { ...img, id: ids.get(img.id) } : null);
  magasin.logo = refaire(magasin.logo);
  magasin.decor.fond.image = refaire(magasin.decor.fond.image);
  for (const l of magasin.lignes) for (const b of l.boites) b.image = refaire(b.image);
  Object.assign(magasin, { id: nouvelId(), a: null, visite, cree: Date.now(), maj: Date.now() });
  await garderMagasin(magasin);
  return magasin;
}
