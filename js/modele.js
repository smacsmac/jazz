// Le « plan » d'un magasin : sa forme, ses valeurs permises, ses thèmes.
// Tout ce qui est lu (sauvegarde ou fichier reçu d'une amie) passe par
// normaliser(), donc le reste du code peut faire confiance aux données.

export const MAX_BOITES = 8;
export const LARGEUR_MIN = 0.07; // part minimale d'une boîte dans sa ligne
export const HAUTEUR_MIN = 60; // en millièmes de la largeur de la page
export const HAUTEUR_MAX = 1400;

export const COULEURS = [
  '#ffffff', '#fff1c9', '#ffe066', '#ffb52e', '#ff7a3d', '#f0452e', '#e8306f', '#ff9ec4', '#ffd9e8',
  '#e3d3ff', '#a77bf3', '#5b3fd1', '#1b1747', '#2f6fed', '#5bc3f0', '#d3f0fa', '#bdeedd', '#1fa187',
  '#8ed14f', '#1d7a46', '#e6d2b8', '#8a5637', '#9aa3b5', '#23304d',
];

export const POLICES = {
  gommette: { nom: 'Gommette', famille: 'Sour Gummy', fichier: 'sour-gummy.woff2', poids: '400 800', titre: 800 },
  affiche: { nom: 'Affiche', famille: 'Lilita One', fichier: 'lilita-one.woff2', poids: '400', titre: 400 },
  cursive: { nom: 'Cursive', famille: 'Pacifico', fichier: 'pacifico.woff2', poids: '400', titre: 400 },
  cahier: { nom: 'Cahier', famille: 'Patrick Hand', fichier: 'patrick-hand.woff2', poids: '400', titre: 400 },
  conte: { nom: 'Conte de fées', famille: 'Emilys Candy', fichier: 'emilys-candy.woff2', poids: '400', titre: 400 },
  bulles: { nom: 'Bulles', famille: 'Rubik Bubbles', fichier: 'rubik-bubbles.woff2', poids: '400', titre: 400 },
  pixel: { nom: 'Pixel', famille: 'Silkscreen', fichier: 'silkscreen.woff2', poids: '400', titre: 400 },
  monstre: { nom: 'Monstre', famille: 'Creepster', fichier: 'creepster.woff2', poids: '400', titre: 400 },
};

// Le 7 de Sour Gummy ressemble trop à un 1 pour des prix : ses chiffres viennent d'un autre fichier.
export const CHIFFRES = { famille: 'Sour Gummy', fichier: 'chiffres.woff2', poids: '400 800', portee: 'U+30-39' };

export const MOTIFS = {
  uni: 'Uni', pois: 'Pois', rayures: 'Rayures', carreaux: 'Carreaux', coeurs: 'Cœurs', etoiles: 'Étoiles',
  vagues: 'Vagues', zigzag: 'Zigzag', confettis: 'Confettis', arcenciel: 'Arc-en-ciel', emoji: 'Emoji',
};
export const TAILLES = { s: 'Petit', m: 'Moyen', l: 'Grand', xl: 'Géant' };
export const BADGES = { nouveau: 'Nouveau', solde: 'Solde', vedette: 'Vedette', epuise: 'Épuisé' };
export const FORMES_LOGO = { plein: 'Remplir l’enseigne', rond: 'Rond', carre: 'Carré', libre: 'Au complet' };
export const MONNAIES = ['$', '€', '⭐', '🍪', '💎', '🐚'];
export const ETIQUETTES = { carton: 'Étiquette', eclat: 'Éclat', ticket: 'Ticket', bulle: 'Bulle' };
export const STYLES_BORD = { solid: 'Plein', dashed: 'Tirets', dotted: 'Points', double: 'Double' };
export const EFFETS = ['❄️', '💗', '⭐', '🌸', '🍬', '🎈', '🦋'];

const theme = (nom, fond, motif, motifCouleur, auvent1, auvent2, boite, bord, accent, plus = {}) => ({
  nom,
  decor: {
    fond: { couleur: fond, motif, motifCouleur, emoji: plus.emoji || '🐾', image: null },
    auvent: true, auvent1, auvent2, accent,
    police: plus.police || 'gommette',
    boite: { fond: boite, bord, epais: plus.epais ?? 4, style: plus.style || 'solid', rond: plus.rond ?? 24 },
    etiquette: plus.etiquette || 'carton',
    effet: plus.effet || null,
  },
});

export const THEMES = {
  bonbon: theme('Bonbon', '#ffd9e8', 'rayures', '#ffc4dc', '#e8306f', '#ffffff', '#ffffff', '#e8306f', '#e8306f'),
  ocean: theme('Océan', '#bfeaf5', 'vagues', '#99dcec', '#0b6e99', '#ffffff', '#ffffff', '#0b6e99', '#ff7a3d', { police: 'affiche', etiquette: 'bulle' }),
  citron: theme('Citron', '#ffe066', 'pois', '#fff1c9', '#ff7a3d', '#ffffff', '#ffffff', '#23304d', '#23304d', { police: 'affiche', rond: 10, etiquette: 'eclat' }),
  jungle: theme('Jungle', '#d4efb4', 'emoji', '#8ed14f', '#1d7a46', '#ffe066', '#fffbe8', '#1d7a46', '#f0452e', { emoji: '🌿', police: 'cahier', style: 'dashed' }),
  licorne: theme('Licorne', '#e3d3ff', 'arcenciel', '#a77bf3', '#a77bf3', '#ffd9e8', '#ffffff', '#a77bf3', '#5b3fd1', { police: 'conte', rond: 44, style: 'double', epais: 8 }),
  galaxie: theme('Galaxie', '#1b1747', 'etoiles', '#5b4fae', '#5b3fd1', '#5bc3f0', '#2c2668', '#5bc3f0', '#ffe066', { police: 'bulles', etiquette: 'eclat' }),
  chocolat: theme('Chocolat', '#f1dcc4', 'carreaux', '#e6c8a8', '#5b3222', '#ff9ec4', '#fffaf3', '#5b3222', '#b8325f', { police: 'cursive', style: 'dotted' }),
  chat: theme('Chat', '#bdeedd', 'emoji', '#1fa187', '#23304d', '#ffb52e', '#ffffff', '#23304d', '#1fa187', { emoji: '🐾', rond: 32 }),
  hiver: theme('Hiver', '#d3f0fa', 'uni', '#ffffff', '#2f6fed', '#ffffff', '#ffffff', '#5bc3f0', '#2f6fed', { effet: '❄️', rond: 32 }),
  volcan: theme('Volcan', '#3a1620', 'zigzag', '#5c1f28', '#f0452e', '#ffb52e', '#54222b', '#ffb52e', '#ffb52e', { police: 'monstre', rond: 4, etiquette: 'ticket' }),
};

export const copie = (x) => JSON.parse(JSON.stringify(x));

export function nouvelId() {
  const o = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(o, (n) => n.toString(16).padStart(2, '0')).join('');
}

export function nouvelleBoite(plus = {}) {
  return {
    id: nouvelId(), w: 1, h: 300,
    image: null, cadrage: 'remplir', texte: '', taille: 'm', prix: null, badge: null, fond: null, bord: null, encre: null,
    ...plus,
  };
}

export function nouvelleLigne(nombre) {
  const h = [0, 380, 340, 320, 280, 230, 200, 180, 160][nombre] || 160;
  return egaliser({ id: nouvelId(), l: 1, boites: Array.from({ length: nombre }, () => nouvelleBoite({ h })) });
}

export function nouveauMagasin(nom, idTheme) {
  const accueil = nouvelleLigne(1);
  Object.assign(accueil.boites[0], { h: 110, texte: 'Bienvenue dans mon magasin!', taille: 'l' });
  return normaliser({
    id: nouvelId(), nom, slogan: '', logo: null,
    decor: copie((THEMES[idTheme] || THEMES.bonbon).decor),
    lignes: [accueil, nouvelleLigne(3), nouvelleLigne(2)],
    cree: Date.now(), maj: Date.now(),
  });
}

/** Les largeurs d'une ligne font toujours 1 au total : rien ne peut déborder. */
export function equilibrer(ligne) {
  const total = ligne.boites.reduce((s, b) => s + b.w, 0) || 1;
  for (const b of ligne.boites) b.w = b.w / total;
  return ligne;
}

export function egaliser(ligne) {
  const h = Math.max(...ligne.boites.map((b) => b.h));
  for (const b of ligne.boites) Object.assign(b, { w: 1 / ligne.boites.length, h });
  return ligne;
}

/** Une ligne = une chose à vendre. Son prix est dans une seule de ses boîtes. */
export const boitePrix = (ligne) => ligne.boites.find((b) => b.prix !== null);

/** Sépare une ligne qui a plusieurs prix : chaque article garde ses boîtes, à la même taille, sur sa propre ligne. */
function unPrixParLigne(ligne) {
  const groupes = [[]];
  for (const b of ligne.boites) {
    groupes.at(-1).push(b);
    if (b.prix !== null) groupes.push([]);
  }
  const reste = groupes.pop(); // les boîtes après le dernier prix
  if (groupes.length) groupes.at(-1).push(...reste); else groupes.push(reste);
  return groupes.map((boites, i) => ({
    id: i ? nouvelId() : ligne.id,
    l: Math.max(0.2, ligne.l * boites.reduce((s, b) => s + b.w, 0)),
    boites,
  })).map(equilibrer);
}

export const estVide = (b) => !b.image && !b.texte.trim() && b.prix === null;

export function* imagesDe(m) {
  if (m.logo?.t === 'img') yield m.logo.id;
  if (m.decor.fond.image) yield m.decor.fond.image.id;
  for (const l of m.lignes) for (const b of l.boites) if (b.image?.t === 'img') yield b.image.id;
}

/** Texte foncé ou blanc, selon ce qui se lit le mieux sur cette couleur. */
export function encreSur(hex) {
  const [r, v, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * v + 0.0722 * b;
  return 1.05 / (lum + 0.05) >= 3.2 ? '#ffffff' : '#1d2440';
}

// ---------- Nettoyage ----------

const texte = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const nombre = (v, min, max, defaut) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut);
const parmi = (v, liste, defaut) => (liste.includes(v) ? v : defaut);
const couleur = (v, defaut) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : defaut);
const ident = (v) => (typeof v === 'string' && /^[0-9a-f]{16}$/.test(v) ? v : null);
const court = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 24 && !/[<>&"'\\\s]/.test(v) ? v : null);

function image(v) {
  if (v?.t === 'emoji' && court(v.v)) return { t: 'emoji', v: v.v };
  if (v?.t === 'img' && ident(v.id)) return { t: 'img', id: v.id, dessin: !!v.dessin, k: nombre(v.k, 0.05, 20, null) }; // k : largeur ÷ hauteur
  return null;
}

export function normaliser(m) {
  const base = THEMES.bonbon.decor;
  const d = m?.decor || {};
  const f = d.fond || {};
  const bt = d.boite || {};
  const imageFond = image(f.image);
  return {
    v: 2,
    id: ident(m?.id) || nouvelId(),
    nom: texte(m?.nom, 40),
    slogan: texte(m?.slogan, 80),
    merci: texte(m?.merci, 80) || 'Merci pour ta visite!',
    logo: image(m?.logo),
    // Avant la version 2, le logo était toujours plus petit que l'enseigne.
    logoForme: m?.v >= 2 ? parmi(m.logoForme, Object.keys(FORMES_LOGO), 'plein') : 'plein',
    logoTaille: parmi(m?.logoTaille, ['s', 'm', 'l'], 'm'),
    logoSeul: !!m?.logoSeul,
    monnaie: court(m?.monnaie) || '$',
    visite: !!m?.visite,
    a: /^p\d$/.test(m?.a) ? m.a : null, // le profil à qui il appartient, dans la rue de la famille
    cree: nombre(m?.cree, 0, 1e14, Date.now()),
    maj: nombre(m?.maj, 0, 1e14, Date.now()),
    decor: {
      fond: {
        couleur: couleur(f.couleur, base.fond.couleur),
        motif: parmi(f.motif, Object.keys(MOTIFS), 'uni'),
        motifCouleur: couleur(f.motifCouleur, base.fond.motifCouleur),
        emoji: court(f.emoji) || '🐾',
        image: imageFond?.t === 'img' ? imageFond : null,
      },
      auvent: d.auvent !== false,
      auvent1: couleur(d.auvent1, base.auvent1),
      auvent2: couleur(d.auvent2, base.auvent2),
      accent: couleur(d.accent, base.accent),
      police: parmi(d.police, Object.keys(POLICES), 'gommette'),
      boite: {
        fond: couleur(bt.fond, base.boite.fond),
        bord: couleur(bt.bord, base.boite.bord),
        epais: nombre(bt.epais, 0, 16, 4),
        style: parmi(bt.style, Object.keys(STYLES_BORD), 'solid'),
        rond: nombre(bt.rond, 0, 80, 24),
      },
      etiquette: parmi(d.etiquette, Object.keys(ETIQUETTES), 'carton'),
      effet: court(d.effet),
    },
    lignes: (Array.isArray(m?.lignes) ? m.lignes : []).slice(0, 800)
      .filter((l) => Array.isArray(l?.boites) && l.boites.length)
      .flatMap((l) => unPrixParLigne(equilibrer({
        id: ident(l.id) || nouvelId(),
        l: nombre(l.l, 0.2, 1, 1),
        boites: l.boites.slice(0, MAX_BOITES).map((b) => ({
          id: ident(b?.id) || nouvelId(),
          w: nombre(b?.w, 0.01, 100, 1),
          h: nombre(b?.h, HAUTEUR_MIN, HAUTEUR_MAX, 300),
          image: image(b?.image),
          cadrage: parmi(b?.cadrage, ['remplir', 'entier'], 'remplir'),
          texte: texte(b?.texte, 600),
          taille: parmi(b?.taille, Object.keys(TAILLES), 'm'),
          prix: nombre(b?.prix, 0, 999999, null),
          badge: parmi(b?.badge, Object.keys(BADGES), null),
          fond: couleur(b?.fond, null),
          bord: couleur(b?.bord, null),
          encre: couleur(b?.encre, null),
        })),
      }))),
  };
}
