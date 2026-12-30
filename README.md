# Mon magasin

Un jeu pour construire son propre magasin en ligne : un logo, un nom, des lignes, et dans chaque ligne autant de boîtes qu'on veut (jusqu'à 8). Chaque boîte peut contenir une photo, un dessin, un emoji, un texte, un prix, ou un peu de tout ça.

Une ligne = une chose à vendre. Elle a un seul prix, montré dans la boîte de son choix. Dans le panier, on voit la première image de la ligne, son premier texte (le nom), le reste des textes (la description) et le prix. Une ligne sans prix sert à décorer ou à dire bonjour.

Tout est pour jouer : aucun vrai argent.

Il y a deux façons de s'en servir :

- **la copie sur Internet**, https://smacsmac.github.io/jazz/ : rien à installer, et tout reste dans le navigateur de l'appareil;
- **la rue de la famille**, servie par un ordinateur de la maison : tous les appareils partagent la même rue.

## La rue de la famille

Sur l'ordinateur, avec Node 18 ou plus récent (aucune dépendance) :

```bash
node jazz-sync.mjs
```

La console donne les adresses à ouvrir sur les autres appareils.

- **Des profils.** Chacun touche sa maison et choisit un code à quatre chiffres la première fois. Ensuite, le code est demandé à chaque visite, et après une demi-heure sans toucher à rien.
- **Une seule rue.** Tout le monde voit tous les magasins. On modifie les siens; ceux des autres sont ouverts, pour magasiner. Chaque achat arrive dans la caisse de la propriétaire.
- **Le chef de la rue** a toutes les clés avec son propre code : modifier n'importe quel magasin, y mettre des images, le donner, l'effacer, et effacer un code oublié.
- **À deux dans le même magasin.** Un parent ajoute des photos avec son téléphone pendant que l'enfant écrit sur sa tablette : les changements des deux sont gardés et se voient en direct.
- **L'album.** Les photos prises avec un téléphone se retrouvent sous « Photo » sur toutes les tablettes, même dans un profil enfant qui bloque la caméra.
- **Les lettres.** Une conversation avec chaque personne et une avec toute la famille, avec textes, emojis, dessins, photos et invitations. Une conversation à deux se lit seulement à deux.
- **Si l'ordinateur s'éteint** pendant qu'on travaille, tout reste sur l'appareil et part tout seul à son retour.
- **Les anciens magasins** de la copie sur Internet s'apportent avec « Apporter mes anciens magasins », au bas de la rue.

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `JAZZ_FAMILLE` | `Profil 1,Profil 2,…` | Les noms des profils, séparés par des virgules (huit au plus). Suivi tant que personne n'a choisi de code. |
| `JAZZ_CHEF` | le premier nom | Qui a les clés de toute la rue. |
| `PORT` | 8802 | Le port http; le https prend le suivant. |
| `JAZZ_DONNEES` | `jazz-donnees/` | Où tout est gardé. |
| `JAZZ_CERT` | | Le dossier d'un certificat (`server.crt`, `server.key`). Sinon, celui de noter. |

**Android :** ouvrir l'adresse en **https** dans Chrome, puis menu → **Installer l'application**. Il faut le https pour que la caméra marche dans l'appli. **Tablette Fire :** ouvrir l'adresse en **http** (elle ne connaît pas le certificat). Dans un profil enfant, ajouter d'abord cette adresse aux sites permis, dans le tableau de bord des parents d'Amazon.

**Un code oublié :** le chef touche son nom en haut de la rue, puis « Quelqu'un a oublié son code? ». Si c'est le code du chef, sur l'ordinateur :

```bash
node jazz-sync.mjs oublier-code "Son nom"
```

Tout est dans `jazz-donnees/`, qui n'est jamais envoyé sur GitHub. `copies/` y garde une copie par jour pendant trente jours et les versions d'avant de chaque magasin; `corbeille/`, les magasins effacés. Les codes sont brouillés, mais le reste se lit en clair sur l'ordinateur : ils gardent les chicanes loin, pas les voleurs.

# La copie sur Internet

## Mettre en ligne (une seule fois)

1. Dans GitHub, ouvrir **Settings → Pages**.
2. Sous **Branch**, choisir la branche, le dossier `/ (root)`, puis **Save**.
3. Après une ou deux minutes, l'appli est à https://smacsmac.github.io/jazz/.

## Installer sur l'iPad ou le téléphone de l'enfant

Ouvrir l'adresse dans Safari, toucher **Partager → Sur l'écran d'accueil**, et toujours utiliser cette icône. À faire **avant** de construire un magasin : l'icône et Safari ne partagent pas leurs données, et Safari peut effacer celles d'un site après sept jours sans visite.

### Tablette Amazon Fire

Ouvrir l'adresse dans Silk, l'ajouter aux favoris, puis toucher **Plein écran** dans la rue. Si la caméra ou les photos ne s'ouvrent pas, vérifier les autorisations de Silk dans les paramètres de la tablette.

Dans un **profil enfant**, Amazon bloque la caméra et les photos du navigateur, et l'appli n'y peut rien. Les dessins et les emojis marchent partout; pour les photos, prendre un profil adulte, ou l'album de la rue de la famille.

## Où sont les données?

Dans le navigateur de chaque appareil, et nulle part ailleurs. Deux enfants sur deux appareils ont donc chacune leur rue de magasins. Sur un même appareil, chacune peut construire son magasin dans la même rue.

Le bouton **Envoyer** fabrique une page web complète dans un seul fichier. Elle sert à montrer le magasin à des amis, et aussi de copie de sécurité : **Ouvrir un magasin reçu** la remet dans la rue.

# Le code

Pas d'installation ni de compilation : ce sont des fichiers HTML, CSS et JavaScript simples. Pour l'essayer sur un ordinateur :

```bash
python3 -m http.server 8000
```

puis ouvrir http://localhost:8000. Pour vérifier le serveur de la maison :

```bash
node tests/test-pc.mjs
```

| Fichier | Rôle |
| --- | --- |
| `js/modele.js` | La forme d'un magasin, les thèmes, les couleurs, les polices. Pour ajouter un thème, c'est ici. |
| `js/rendu.js` + `css/magasin.css` | Dessine le magasin. Partagé par l'atelier, le magasin ouvert et le fichier envoyé. |
| `js/editeur.js` | L'atelier : panneau, poignées, annuler et refaire. |
| `js/visite.js` | Le panier, la caisse et le reçu. |
| `js/dessin.js`, `js/camera.js`, `js/images.js` | La table à dessin, les photos et les emojis. |
| `js/ecran.js` | Le bouton plein écran. |
| `js/rue.js`, `js/devanture.js` | La rue et les façades. |
| `js/partage.js` | Envoyer et recevoir un magasin. |
| `js/stockage.js` | La sauvegarde : dans le navigateur, ou sur l'ordinateur de la maison. |
| `jazz-sync.mjs` | Le serveur de la maison. |
| `js/maison.js` | Le lien avec lui : qui est là, les appels, les nouvelles en direct. |
| `js/fusion.js` | Garder les changements de deux personnes dans le même magasin. |
| `js/profils.js`, `js/lettres.js`, `js/album.js` | « Qui est là? » et les codes, les lettres, l'album. |
| `js/demenager.js` | Apporter les magasins de la copie sur Internet. |
| `sw.js` | Permet de jouer sans Internet. Un nouveau fichier doit être ajouté à sa liste. |
