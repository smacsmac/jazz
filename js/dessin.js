// La table à dessin : crayons, arc-en-ciel, efface, seau de peinture.
import { nouvelId } from './modele.js';
import { garderImage } from './stockage.js';
import { ouvrirFeuille, confirmer } from './feuille.js';
import { icone } from './icones.js';

const TEINTES = ['#23304d', '#ffffff', '#f0452e', '#ff7a3d', '#ffc92e', '#8ed14f', '#1d7a46', '#5bc3f0', '#2f6fed', '#a77bf3', '#e8306f', '#ff9ec4', '#8a5637', '#ffd9b8'];
const GROSSEURS = [8, 20, 44, 90];

/** Remplit une zone. Mord un peu sous le trait pour ne pas laisser de liseré. */
function remplir(ctx, x0, y0, hex) {
  const { width: L, height: H } = ctx.canvas;
  const img = ctx.getImageData(0, 0, L, H), p = img.data;
  const [R, V, B] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const d = (y0 * L + x0) * 4, cible = [p[d], p[d + 1], p[d + 2], p[d + 3]];
  if (cible[3] === 255 && cible[0] === R && cible[1] === V && cible[2] === B) return;
  const pareil = (i) => {
    const a = p[i + 3];
    if (cible[3] < 20) return a < 90;
    return Math.abs(a - cible[3]) < 80 && Math.abs(p[i] - cible[0]) + Math.abs(p[i + 1] - cible[1]) + Math.abs(p[i + 2] - cible[2]) < 90;
  };
  const vu = new Uint8Array(L * H), pile = [y0 * L + x0];
  vu[pile[0]] = 1;
  while (pile.length) {
    const n = pile.pop(), x = n % L;
    for (const v of [x > 0 ? n - 1 : -1, x < L - 1 ? n + 1 : -1, n - L, n + L]) {
      if (v >= 0 && v < L * H && !vu[v] && pareil(v * 4)) { vu[v] = 1; pile.push(v); }
    }
  }
  for (let tour = 2; tour <= 3; tour++) {
    for (let n = 0; n < L * H; n++) {
      if (vu[n]) continue;
      const x = n % L;
      if ([x > 0 && vu[n - 1], x < L - 1 && vu[n + 1], n >= L && vu[n - L], n < L * (H - 1) && vu[n + L]].some((v) => v && v < tour)) vu[n] = tour;
    }
  }
  for (let n = 0; n < L * H; n++) {
    if (!vu[n]) continue;
    const i = n * 4;
    if (vu[n] === 1) { p[i] = R; p[i + 1] = V; p[i + 2] = B; p[i + 3] = 255; continue; }
    const a = p[i + 3] / 255; // sous le bord du trait
    p[i] = p[i] * a + R * (1 - a); p[i + 1] = p[i + 1] * a + V * (1 - a); p[i + 2] = p[i + 2] * a + B * (1 - a); p[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** Ouvre la table à dessin. proportion = largeur / hauteur. Retourne { t:'img', id, dessin:true } ou null. */
export async function dessiner({ depart = null, proportion = 1 } = {}) {
  let L, H, image;
  if (depart) {
    image = new Image();
    image.src = depart;
    await image.decode();
    [L, H] = [image.naturalWidth, image.naturalHeight];
  } else {
    const k = Math.min(2.2, Math.max(0.6, proportion));
    [L, H] = k >= 1 ? [1000, Math.round(1000 / k)] : [Math.round(1000 * k), 1000];
  }

  const f = ouvrirFeuille({
    titre: 'Table à dessin', classe: 'dessin',
    html: `<div class="feuille-dessin"><canvas width="${L}" height="${H}" style="--k:${(L / H).toFixed(4)}"></canvas></div>
      <div class="outils">
        <div class="teintes">${TEINTES.map((c) => `<button type="button" class="pastille" data-c="${c}" style="--c:${c}" aria-label="Couleur ${c}"></button>`).join('')}<button type="button" class="pastille arc" data-c="arc" aria-label="Arc-en-ciel"></button><label class="pastille autre" aria-label="Autre couleur">${icone('plus')}<input type="color" value="#00c2a8"></label></div>
        <div class="rangee">
          <div class="choix grosseurs">${GROSSEURS.map((g, i) => `<button type="button" data-g="${g}" aria-label="Grosseur ${i + 1}"><i class="grosseur" style="--g:${[5, 10, 17, 26][i]}px"></i></button>`).join('')}</div>
          <div class="choix"><button type="button" data-o="crayon" aria-label="Crayon">${icone('dessin')}<span>Crayon</span></button><button type="button" data-o="seau" aria-label="Remplir">${icone('seau')}<span>Remplir</span></button><button type="button" data-o="gomme" aria-label="Efface">${icone('gomme')}<span>Efface</span></button></div>
          <button type="button" class="btn court" data-annuler aria-label="Annuler">${icone('annuler')}<span>Annuler</span></button>
          <button type="button" class="btn court" data-vider aria-label="Recommencer">${icone('poubelle')}<span>Recommencer</span></button>
          <button type="button" class="btn principal" data-fini>${icone('ok')}<span>J’ai fini</span></button>
        </div>
      </div>`,
  });
  const toile = f.el.querySelector('canvas');
  const ctx = toile.getContext('2d', { willReadFrequently: true });
  if (image) ctx.drawImage(image, 0, 0);

  let couleur = '#23304d', grosseur = 20, outil = 'crayon', arc = false, teinte = 0;
  const passe = [];
  const retenir = () => { passe.push(ctx.getImageData(0, 0, L, H)); if (passe.length > 12) passe.shift(); };
  const marquer = () => {
    for (const b of f.el.querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', b.dataset.c === (arc ? 'arc' : couleur));
    for (const b of f.el.querySelectorAll('[data-g]')) b.setAttribute('aria-pressed', +b.dataset.g === grosseur);
    for (const b of f.el.querySelectorAll('[data-o]')) b.setAttribute('aria-pressed', b.dataset.o === outil);
    f.el.querySelector('[data-annuler]').disabled = !passe.length;
  };
  const encre = () => (arc ? `hsl(${teinte} 90% 58%)` : couleur);
  const enHex = () => { ctx.fillStyle = encre(); return ctx.fillStyle; };

  let avant = null, milieu = null, doigt = null;
  const point = (e) => {
    const r = toile.getBoundingClientRect();
    return { x: (e.clientX - r.left) * L / r.width, y: (e.clientY - r.top) * H / r.height };
  };
  const tracer = (p) => {
    const m = { x: (avant.x + p.x) / 2, y: (avant.y + p.y) / 2 };
    teinte = (teinte + Math.hypot(p.x - avant.x, p.y - avant.y) * 0.5) % 360;
    ctx.globalCompositeOperation = outil === 'gomme' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = encre();
    ctx.lineWidth = grosseur;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(milieu.x, milieu.y);
    ctx.quadraticCurveTo(avant.x, avant.y, m.x, m.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    avant = p;
    milieu = m;
  };
  toile.addEventListener('pointerdown', (e) => {
    if (doigt !== null || e.button > 0) return;
    e.preventDefault();
    retenir();
    marquer();
    const p = point(e);
    if (outil === 'seau') {
      const x = Math.floor(p.x), y = Math.floor(p.y);
      if (x >= 0 && y >= 0 && x < L && y < H) remplir(ctx, x, y, enHex());
      if (arc) teinte = (teinte + 47) % 360;
      return;
    }
    doigt = e.pointerId;
    toile.setPointerCapture(doigt);
    avant = milieu = p;
    tracer({ x: p.x + 0.1, y: p.y });
  });
  toile.addEventListener('pointermove', (e) => {
    if (e.pointerId !== doigt) return;
    const suite = e.getCoalescedEvents?.() || [];
    for (const s of suite.length ? suite : [e]) tracer(point(s));
  });
  const lever = (e) => {
    if (e.pointerId !== doigt) return;
    tracer(avant); // rejoint le doigt, sinon un cercle reste ouvert et le seau déborde
    doigt = null;
  };
  toile.addEventListener('pointerup', lever);
  toile.addEventListener('pointercancel', lever);

  f.el.querySelector('input[type=color]').addEventListener('input', (e) => { couleur = e.target.value; arc = false; if (outil === 'gomme') outil = 'crayon'; marquer(); });
  f.el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.c) { arc = b.dataset.c === 'arc'; if (!arc) couleur = b.dataset.c; if (outil === 'gomme') outil = 'crayon'; }
    else if (b.dataset.g) grosseur = +b.dataset.g;
    else if (b.dataset.o) outil = b.dataset.o;
    else if (b.matches('[data-annuler]')) { const i = passe.pop(); if (i) ctx.putImageData(i, 0, 0); }
    else if (b.matches('[data-vider]')) { retenir(); ctx.clearRect(0, 0, L, H); }
    else if (b.matches('[data-fini]')) {
      const id = nouvelId();
      await garderImage(id, toile.toDataURL('image/png'));
      f.fermer({ t: 'img', id, dessin: true });
      return;
    }
    marquer();
  });
  // Fermer sans faire exprès ne doit pas faire perdre le dessin.
  const quitter = async () => {
    if (await confirmer({ titre: 'Quitter la table à dessin?', texte: 'Ton dessin ne sera pas gardé.', oui: 'Quitter', non: 'Continuer mon dessin' })) f.fermer();
  };
  f.el.addEventListener('cancel', (e) => { if (e.target === f.el && passe.length) { e.preventDefault(); quitter(); } });
  f.el.addEventListener('click', (e) => { if (e.target.closest('[data-fermer]') && passe.length) { e.stopPropagation(); quitter(); } }, true);
  marquer();
  return (await f.fini) || null;
}
