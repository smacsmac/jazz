# Mon magasin

Un jeu pour construire son propre magasin en ligne : un logo, un nom, des lignes, et dans chaque ligne autant de boîtes qu'on veut (jusqu'à 8). Chaque boîte peut contenir une photo, un dessin, un emoji, un texte, un prix, ou un peu de tout ça.

Une ligne = une chose à vendre. Elle a un seul prix, montré dans la boîte de son choix. Dans le panier, on voit la première image de la ligne, son premier texte (le nom), le reste des textes (la description) et le prix. Une ligne sans prix sert à décorer ou à dire bonjour.

Tout est pour jouer : aucun vrai argent, aucun compte, aucun serveur.

## Mettre en ligne (une seule fois)

1. Dans GitHub, ouvrir **Settings → Pages**.
2. Sous **Branch**, choisir la branche, le dossier `/ (root)`, puis **Save**.
3. Après une ou deux minutes, l'appli est à https://smacsmac.github.io/jazz/.

## Installer sur l'iPad ou le téléphone de l'enfant

Ouvrir l'adresse dans Safari, toucher **Partager → Sur l'écran d'accueil**, et toujours utiliser cette icône. À faire **avant** de construire un magasin : l'icône et Safari ne partagent pas leurs données, et Safari peut effacer celles d'un site après sept jours sans visite.

### Tablette Amazon Fire

Ouvrir l'adresse dans Silk, l'ajouter aux favoris, puis toucher **Plein écran** dans la rue. Si la caméra ou les photos ne s'ouvrent pas, vérifier les autorisations de Silk dans les paramètres de la tablette.

Dans un **profil enfant**, Amazon bloque souvent la caméra et les photos du navigateur, et l'appli n'y peut rien. À essayer : dans le profil de l'enfant, menu des adultes → Paramètres → Autres paramètres → activer l'appareil photo et la galerie. Sinon, les photos marchent dans un profil adulte; les dessins et les emojis marchent partout.

## Où sont les données?

Dans le navigateur de chaque appareil, et nulle part ailleurs. Deux enfants sur deux appareils ont donc chacune leur rue de magasins. Sur un même appareil, chacune peut construire son magasin dans la même rue.

Le bouton **Envoyer** fabrique une page web complète dans un seul fichier. Elle sert à montrer le magasin à des amis, et aussi de copie de sécurité : **Ouvrir un magasin reçu** la remet dans la rue.

## Le code

Pas d'installation ni de compilation : ce sont des fichiers HTML, CSS et JavaScript simples. Pour l'essayer sur un ordinateur :

```bash
python3 -m http.server 8000
```

puis ouvrir http://localhost:8000.

| Fichier | Rôle |
| --- | --- |
| `js/modele.js` | La forme d'un magasin, les thèmes, les couleurs, les polices. Pour ajouter un thème, c'est ici. |
| `js/rendu.js` + `css/magasin.css` | Dessine le magasin. Partagé par l'atelier, le magasin ouvert et le fichier envoyé. |
| `js/editeur.js` | L'atelier : panneau, poignées, annuler et refaire. |
| `js/visite.js` | Le panier, la caisse et le reçu. |
| `js/dessin.js`, `js/camera.js`, `js/images.js` | La table à dessin, les photos et les emojis. |
| `js/ecran.js` | Le bouton plein écran. |
| `js/rue.js` | La page d'accueil. |
| `js/partage.js` | Envoyer et recevoir un magasin. |
| `js/stockage.js` | La sauvegarde dans le navigateur. |
| `sw.js` | Permet de jouer sans Internet. Un nouveau fichier doit être ajouté à sa liste. |
