// Deux personnes changent le même magasin en même temps (l'enfant sur sa tablette, un parent qui ajoute
// des photos avec son téléphone) : on garde les changements des deux.
//
// base : la version que les deux avaient au départ. moi, eux : ce que chacun en a fait.
// Si les deux ont changé exactement la même chose, « moi » gagne.

// La forme d'une image (k) se remesure toute seule, et les largeurs bougent d'un cheveu à chaque calcul : ça ne compte pas.
const net = (cle, v) => (cle === 'k' ? undefined : typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
export const egal = (a, b) => JSON.stringify(a, net) === JSON.stringify(b, net);
const estObjet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

export function fusion(base, moi, eux) {
  if (egal(moi, eux) || egal(base, eux)) return moi;
  if (egal(base, moi)) return eux;
  if (Array.isArray(moi) && Array.isArray(eux)) return fusionListe(Array.isArray(base) ? base : [], moi, eux);
  // Une image ou un emoji (t) se remplace d'un bloc.
  if (!estObjet(moi) || !estObjet(eux) || moi.t || eux.t) return moi;
  const r = {};
  for (const c of new Set([...Object.keys(moi), ...Object.keys(eux)])) r[c] = fusion(base?.[c], moi[c], eux[c]);
  return r;
}

/** Des listes de choses qui ont un id : les lignes, et les boîtes d'une ligne. */
function fusionListe(base, moi, eux) {
  const [B, M, E] = [base, moi, eux].map((l) => new Map(l.map((x) => [x.id, x])));
  const ids = (l) => l.map((x) => x.id);
  // L'ordre de celui qui a déplacé des choses; ce que l'autre a ajouté se place après le même voisin.
  const ordre = egal(ids(moi).filter((id) => B.has(id)), ids(base).filter((id) => M.has(id))) ? [ids(eux), ids(moi)] : [ids(moi), ids(eux)];
  const suite = [...ordre[0]];
  ordre[1].forEach((id, i) => { if (!suite.includes(id)) suite.splice(suite.indexOf(ordre[1][i - 1]) + 1, 0, id); });
  return suite.flatMap((id) => {
    const [b, m, e] = [B.get(id), M.get(id), E.get(id)];
    if (m && e) return [fusion(b, m, e)];
    // Enlevé par l'un : ça part, sauf si l'autre y a travaillé entre-temps.
    const reste = m || e;
    return !b || !egal(b, reste) ? [reste] : [];
  });
}
