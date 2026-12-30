// Jouer au magasin : panier, caisse et reçu.
// Attention : ce fichier est copié tel quel dans la page envoyée aux amis.
// Il ne doit donc rien importer.

export function argent(montant, monnaie) {
  const rond = Number.isInteger(montant);
  const n = montant.toLocaleString('fr-CA', { minimumFractionDigits: rond ? 0 : 2, maximumFractionDigits: 2 });
  return `${n}\u00a0${monnaie}`;
}

/** Ce qu'une ligne vend : sa première image, son premier texte (le nom), tout le reste (la description) et son prix. */
export function articleDe(ligne) {
  const vente = ligne.boites.find((b) => b.prix !== null);
  if (!vente) return null;
  const [nom, ...detail] = ligne.boites.flatMap((b) => b.texte.split('\n')).map((t) => t.trim()).filter(Boolean);
  return {
    id: ligne.id, nom: nom || 'Article mystère', detail: detail.join('\n'), prix: vente.prix,
    image: ligne.boites.find((b) => b.image)?.id,
    epuise: ligne.boites.some((b) => b.badge === 'epuise'),
  };
}

const net = (s) => { const e = document.createElement('i'); e.textContent = s; return e.innerHTML; };

/** L'article tel qu'on le voit dans le panier. */
export const htmlArticle = (a, vignette, monnaie, fin = '') =>
  `<div class="v-article"><div class="v-vignette">${vignette || '🎁'}</div>`
  + `<div class="v-infos"><b>${net(a.nom)}</b>${a.detail ? `<p>${net(a.detail)}</p>` : ''}<div class="v-bas"><span>${a.prix === 0 ? 'Gratuit' : net(argent(a.prix, monnaie))}</span>${fin}</div></div></div>`;

let audio;
let muet = false;
export const couperSon = (v) => { muet = v; };

function note(freq, debut, duree, forme = 'triangle', volume = 0.12) {
  const t = audio.currentTime + debut;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = forme;
  o.frequency.value = freq;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + duree);
}

const melodies = {
  pop: () => note(620, 0, 0.09),
  cloche: () => { note(1319, 0, 0.5); note(1047, 0.16, 0.7); },
  caisse: () => { note(200, 0, 0.06, 'square', 0.05); note(1568, 0.1, 0.35); note(2093, 0.18, 0.8); },
};

export function son(nom) {
  if (muet) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    melodies[nom]();
  } catch { /* pas de son, pas grave */ }
}

export function confettis(ou) {
  const boite = document.createElement('div');
  boite.className = 'v-confetti';
  const teintes = ['#f0452e', '#ffb52e', '#ffe066', '#1fa187', '#2f6fed', '#a77bf3', '#ff9ec4'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:${teintes[i % 7]};animation-delay:${Math.random() * 0.7}s;--dx:${Math.random() * 160 - 80}px;--rot:${Math.random() * 1200 - 600}deg`;
    boite.append(p);
  }
  ou.append(boite);
  setTimeout(() => boite.remove(), 3600);
}

/**
 * Rend un magasin « ouvert » jouable. vendu(vente) est appelé à chaque achat payé; prenom est déjà écrit dans le panier.
 * Retourne une fonction qui range tout.
 */
export function installerVisite(racine, magasin, vendu = () => {}, prenom = '') {
  const enPrix = (n) => argent(n, magasin.monnaie);
  const vignette = (a) => racine.querySelector(`[data-b="${a.image}"] .image`)?.innerHTML;
  const signe = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const PLUS = signe('M12 5v14M5 12h14'), MOINS = signe('M5 12h14'), X = signe('m6 6 12 12M18 6 6 18'), PANIER = signe('M3 9h18l-2 11H5zM8 9l3-5M16 9l-3-5');

  const articles = new Map(magasin.lignes.map(articleDe).filter((a) => a && !a.epuise).map((a) => [a.id, a]));
  const panier = new Map(); // id de la ligne → quantité
  const total = () => [...panier].reduce((s, [id, n]) => s + Math.round(articles.get(id).prix * 100) * n, 0) / 100;
  const nombre = () => [...panier.values()].reduce((s, n) => s + n, 0);

  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'v-panier';
  bouton.hidden = true;
  const feuille = document.createElement('dialog');
  feuille.className = 'v-feuille';
  feuille.setAttribute('aria-label', 'Panier');
  racine.querySelector('.magasin').append(bouton, feuille);

  function majBouton() {
    const n = nombre();
    bouton.hidden = n === 0;
    bouton.innerHTML = `${PANIER}<span>${n} · ${net(enPrix(total()))}</span>`;
    bouton.setAttribute('aria-label', `Ouvrir le panier : ${n} article${n > 1 ? 's' : ''}`);
  }

  function montrerPanier() {
    const client = feuille.querySelector('input')?.value ?? prenom;
    const lignes = [...panier].map(([id, n]) => {
      const a = articles.get(id);
      return htmlArticle(a, vignette(a), magasin.monnaie, `<div class="v-nombre"><button type="button" data-moins="${id}" aria-label="Un de moins">${MOINS}</button><output>${n}</output><button type="button" data-plus="${id}" aria-label="Un de plus">${PLUS}</button></div>`);
    }).join('');
    feuille.className = 'v-feuille';
    feuille.innerHTML = `<button type="button" class="v-fermer" data-fermer aria-label="Fermer">${X}</button><div class="v-corps"><h2>Ton panier</h2>`
      + (lignes
        ? `${lignes}<div class="v-total"><span>Total</span><span>${net(enPrix(total()))}</span></div>`
          + '<label>Ton prénom, si tu veux<input maxlength="24" autocomplete="off"></label>'
          + '<button type="button" class="v-payer" data-payer>Payer</button><p class="v-jeu">C’est un jeu : aucun vrai argent.</p>'
        : '<p>Ton panier est vide.</p><button type="button" class="v-payer" data-fermer>Continuer à magasiner</button>')
      + '</div>';
    if (lignes) feuille.querySelector('input').value = client;
    if (!feuille.open) feuille.showModal();
  }

  function payer() {
    const vente = {
      date: Date.now(),
      client: feuille.querySelector('input').value.trim(),
      total: total(),
      articles: [...panier].map(([id, n]) => ({ nom: articles.get(id).nom, n, prix: articles.get(id).prix })),
    };
    vendu(vente);
    son('caisse');
    const quand = new Date(vente.date).toLocaleString('fr-CA', { dateStyle: 'long', timeStyle: 'short' });
    feuille.className = 'v-feuille recu';
    feuille.innerHTML = `<div class="v-ticket"><h2>${net(magasin.nom || 'Mon magasin')}</h2><p>${net(quand)}</p>`
      + (vente.client ? `<p>Pour ${net(vente.client)}</p>` : '')
      + `<ul>${vente.articles.map((a) => `<li><span>${a.n} × ${net(a.nom)}</span><span>${net(enPrix(a.prix * a.n))}</span></li>`).join('')}</ul>`
      + `<div class="v-total"><span>Total</span><span>${net(enPrix(vente.total))}</span></div><p class="v-merci">${net(magasin.merci)}</p></div>`
      + '<button type="button" class="v-payer" data-fermer>Terminé</button>';
    panier.clear();
    majBouton();
    confettis(feuille);
  }

  const ajouter = (id, d) => {
    const n = (panier.get(id) || 0) + d;
    if (n > 0) panier.set(id, Math.min(n, 99)); else panier.delete(id);
    majBouton();
  };

  function clic(e) {
    const achat = e.target.closest('[data-achat]');
    if (!achat || !articles.has(achat.dataset.achat)) return;
    ajouter(achat.dataset.achat, 1);
    son('pop');
    achat.textContent = 'Ajouté!';
    clearTimeout(achat.minuterie);
    achat.minuterie = setTimeout(() => { achat.textContent = 'Acheter'; }, 1100);
    bouton.classList.remove('saute');
    void bouton.offsetWidth;
    bouton.classList.add('saute');
  }

  feuille.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target === feuille || b?.matches('[data-fermer]')) feuille.close();
    else if (b?.dataset.plus) { ajouter(b.dataset.plus, 1); montrerPanier(); }
    else if (b?.dataset.moins) { ajouter(b.dataset.moins, -1); montrerPanier(); }
    else if (b?.matches('[data-payer]')) payer();
  });
  bouton.addEventListener('click', montrerPanier);
  racine.addEventListener('click', clic);
  return () => racine.removeEventListener('click', clic);
}
