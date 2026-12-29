// Choisir une image : photo, dessin ou emoji.
import { nouvelId } from './modele.js';
import { garderImage } from './stockage.js';
import { ouvrirFeuille, message } from './feuille.js';

const COTE_MAX = 1280;

const lire = (blob) => new Promise((ok, non) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = () => non(r.error);
  r.readAsDataURL(blob);
});

/** Réduit la photo et la garde dans l'appareil. Retourne { t:'img', id }, ou null si ce n'est pas une image. */
export async function garderFichier(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    let data;
    if (fichier.type === 'image/gif' && fichier.size < 3e6) {
      data = await lire(fichier); // garde l'animation
    } else {
      const img = new Image();
      img.src = url;
      await img.decode();
      const l = img.naturalWidth || 800, h = img.naturalHeight || 800;
      const k = Math.min(1, COTE_MAX / Math.max(l, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(l * k));
      c.height = Math.max(1, Math.round(h * k));
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, c.width, c.height);
      let transparent = false;
      if (fichier.type !== 'image/jpeg') {
        const p = x.getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < p.length; i += 4) if (p[i] < 250) { transparent = true; break; }
      }
      data = transparent ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
    }
    const id = nouvelId();
    await garderImage(id, data);
    return { t: 'img', id };
  } catch (e) {
    console.error(e);
    message('Cette image ne s’ouvre pas. Essaie avec une autre.');
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function choisirPhoto() {
  return new Promise((ok) => {
    const champ = document.createElement('input');
    champ.type = 'file';
    champ.accept = 'image/*';
    champ.hidden = true;
    document.body.append(champ);
    champ.addEventListener('change', async () => {
      champ.remove();
      ok(champ.files[0] ? await garderFichier(champ.files[0]) : null);
    });
    champ.addEventListener('cancel', () => { champ.remove(); ok(null); });
    champ.click();
  });
}

const EMOJIS = {
  'Animaux': '🦄 🐱 🐶 🐰 🐹 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐥 🦉 🐴 🐝 🐛 🦋 🐌 🐞 🐢 🐍 🦎 🐙 🦀 🐠 🐬 🐳 🦈 🐘 🦒 🦘 🐿️ 🦔 🦖 🐲 🐾',
  'Miam': '🍭 🍬 🍫 🍩 🍪 🧁 🎂 🍰 🥧 🍦 🍧 🍨 🍿 🍓 🍒 🍎 🍉 🍇 🍌 🍍 🥝 🍑 🍋 🥑 🥕 🌽 🍕 🍔 🍟 🌭 🌮 🥞 🧇 🥐 🥨 🍞 🍯 🧃 🥤 🍵 🍋 🥛',
  'Boutique': '🎁 🧸 🪀 🪁 ⚽ 🏀 🎾 🛹 🚲 🎨 🖍️ ✏️ 📚 📒 🎒 👑 💍 📿 👗 👚 👕 👖 🧦 👟 👠 👜 👒 🧢 🕶️ 💄 🧶 🧵 🎀 🎈 🎮 🎲 🧩 🎸 🎹 🎧 📷 ⌚ 🔑 🕯️ 🪴 🛍️ 🛒 💰',
  'Nature': '🌈 ☀️ 🌙 ⭐ ✨ ❄️ ⛄ 🔥 💧 🌊 🌸 🌺 🌻 🌹 🌷 🌼 💐 🍀 🌿 🍁 🍄 🌵 🌴 🎄 🌍 🪐 ☁️ ⚡',
  'Bonshommes': '😀 😍 🥰 😎 🤩 🥳 😜 🤪 😇 🤠 👻 👽 🤖 🎃 💩 🧙‍♀️ 🧚‍♀️ 🧜‍♀️ 🦸‍♀️ 👸 🥷 👩‍🍳 👩‍🎨 👩‍🚀 👋 👍 👏 💪 ✌️ 🙌',
  'Symboles': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💗 💎 🏆 🥇 🎉 🎵 💬 ❗ ❓ ✅ 🚀 🏠 🏰 🏪 🎪 🎡 🚗 ✈️ ⛵',
};

/** Retourne l'emoji choisi, ou undefined. */
export function choisirEmoji() {
  const f = ouvrirFeuille({
    titre: 'Choisis un emoji',
    html: Object.entries(EMOJIS).map(([nom, liste]) =>
      `<h3>${nom}</h3><div class="emojis">${[...new Set(liste.split(' '))].map((e) => `<button type="button" data-e="${e}">${e}</button>`).join('')}</div>`).join(''),
  });
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (b) f.fermer(b.dataset.e); });
  return f.fini;
}
