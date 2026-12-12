# Model Educ Studio

Atelier de modélisation 3D pour l’impression 3D, dans une interface « à ruban » : menu Fichier, onglets d’outils, fenêtre Propriétés, arborescence du projet, vue 3D avec cube de vues, volet de contrôle d’impression.

**Outil pédagogique, pas un logiciel professionnel.** Il ne remplace ni un logiciel de CAO, ni un trancheur.

## Ce qu’on y fait

- **Créer** : poser sur le plateau des éléments issus de huit méthodes de modélisation — solides (pavé, cylindre, cône, sphère, tore, prisme), courbes NURBS (révolution), **profil tourné** (tournage), maillage polygonal, subdivision de surface, surfaces implicites (boules, gyroïde), voxels, pièces paramétriques (équerre, boîte, roue dentée).
- **Régler** : nom, rôle, couleur, position, rotation et forme dans la fenêtre Propriétés ; points de contrôle, faces et cubes directement dans la vue.
- **Modifier** : dupliquer, supprimer, percer (un élément « perçage » enlève de la matière), **répéter en cercle ou en ligne**, fusionner, poser, centrer, tourner.
- **Onglet Jeu** : tous les outils d’une pièce de jeu réunis dans l’ordre du travail — tourner, ajouter, creuser, répéter, mesurer, finir (poser, centrer, fusionner, exporter), plus le jeu d’échecs d’exemple. Ce sont les outils existants, rassemblés.
- **Mesurer** (onglets Jeu et Vue) : deux clics dans la vue, avec accrochage au sommet le plus proche de la facette visée ; distance, écarts X / Y / Z et distance à plat, affichés dans Propriétés, dans la barre d’état et dessinés dans la vue.
- **Boîte englobante** (onglets Jeu et Vue) : montrer ou cacher l’encombrement de la pièce — la plus petite boîte qui la contient — avec ses trois cotes.
- **Tourner une pièce** (onglets Jeu et Créer › Tournage) : un profil qui **passe par ses points** — on lit les cotes directement. Chaque segment se trace comme dans une esquisse : **droite**, **arc de cercle** (par son bombé), **demi-cercle** (qui le reste quand les points bougent), **arc par 3 points** (point de passage attrapable à la souris) ou **spline** de Catmull-Rom ; **congé** réglable à chaque sommet entre deux droites. L’**axe de révolution** se choisit (vertical, couché en X ou en Y) et l’**épaisseur de peau** transforme la pièce en **coque** ouverte par le dessous (décalage avec coupe d’onglet) ; sinon, simple **évidement sous la base**. C’est la méthode du tour : pieds, boutons, barreaux, bouchons, et les pièces de jeu. Calculs dans `js/a8-tournage.js` (essais : `node _src/essai-tournage.js`, 45 contrôles).
- **Répéter** (onglets Jeu et Modifier › Répéter) : recopier un élément **en cercle** ou **en ligne** à pas régulier. Pour le cercle, l’axe se choisit : vertical, horizontal (sens X ou Y), ou **repris d’une pièce existante** — son axe propre est lu dans sa rotation, qu’il soit vertical, horizontal ou incliné ; le point de passage se tape ou se prend sur la pièce choisie. Les copies gardent le rôle de l’original : un perçage répété creuse autant de fois.
- **Voir** : une à quatre fenêtres de vue redimensionnables ; dans chacune, un menu déroulant choisit la vue — 3D, plan (dessus), face, arrière, côté droit, côté gauche, section (coupe verticale réglable) ; styles ombré, arêtes, filaire ; surplombs en rouge.
- **Imprimer** : contrôle d’imprimabilité (étanchéité, dimensions, surplombs, contact, morceaux), aperçu des couches, export STL en millimètres.
- **Importer** : insérer un fichier `.stl` (binaire ou texte, jusqu’à 400 000 triangles) : la pièce arrive centrée sur le plateau, son échelle se règle.
- **Visserie normalisée** (onglet Créer › Visserie) : vis à tête hexagonale (ISO 4017 / 8676), à tête cylindrique six pans creux (ISO 4762), tige filetée (DIN 976-1), écrou hexagonal (ISO 4032 / 8673) et écrou bas (ISO 4035 / 8675), de M2 à M24 ; profil ISO 68-1, pas gros et fins de l’ISO 261, longueurs normales, filet à droite ou à gauche, jeu pour l’impression, désignation normalisée. Calculs dans `js/visserie.js` (essais : `node _src/essai-visserie.js`).
- **Éditer un maillage (mode Édition, touche Tab)** : tout élément devient un maillage éditable (« Volume → maillage ») ; on choisit sommets, arêtes ou faces (1, 2, 3) et on applique les outils de Blender : Extruder (E), Insérer (I), Couper en boucle (Ctrl R), Biseauter (Ctrl B), Remplir (F), Relier (J), Couteau (K), Dissoudre (Ctrl X), Fusionner (M) et fusion automatique, Glisser (G G), Déplacer (G), Échelle (S), Tourner (R), Supprimer (X), Recalculer les normales (Maj N). Valeur tapée au clavier, axes X Y Z, bloc « Ajuster » pour corriger la dernière opération. Calculs dans `js/edition.js` (essais : `node _src/essai-edition.js`), interface dans `js/edition-ui.js`.
- **Réparer** : diagnostic d’un maillage importé (arêtes ouvertes, triangles en trop, faces à l’envers, dessinés dans la vue) ; réparation : recoudre les sommets en T, ôter les objets en double, retourner les faces, boucher les petits trous. Essais : `node _src/essai-reparer.js`.
- **Laboratoire de physique** (onglet Physique) : neuf expériences animées sur les pièces du projet, avec le matériau au choix (PLA, PETG, ABS, TPU, bois, acier, aluminium, béton, verre). **Tout à la fois** fait agir tous les principes en même temps sur toutes les pièces, grâce à un moteur de corps rigides (enveloppes convexes, contacts, frottement de Coulomb, rebond, inertie, vent, rupture au choc) : elles tombent, se heurtent, s’empilent, glissent, basculent et roulent. Les autres isolent un principe : gravité et équilibre (centre de gravité, polygone d’appui, basculement), chute et choc (vitesse, énergie, force, rebonds, rupture en deux morceaux), soufflerie (F = ½ ρ v² Cx S, glissement, basculement, échelle 1/1 à 1/200 — la poussée est divisée par l’échelle, comme dans un vrai essai sur maquette), poulies et palans, engrenages (module, entraxe, rapport, sens, couple), vissage et serrage (toutes les paires vis / écrou du projet), flexion (deux appuis, console ou encastrée aux deux bouts, poids propre compris, contraintes en couleurs, rupture fragile ou ductile), inertie en rotation. Calculs dans `js/physique.js` (essais : `node _src/essai-physique.js`), laboratoire dans `js/physique-ui.js`. Le projet n’est pas modifié par une expérience.
- **Fichier** : nouveau, ouvrir, enregistrer (fichier `.modeleduc.json`), exemples — dont **Jeu d’échecs** : les six pièces (pion 32 mm → roi 56 mm) modélisées entièrement avec ces outils, prêtes à exporter en STL.

## Fonctionnement

Page statique, sans aucune bibliothèque : elle marche en ligne (GitHub Pages) et hors ligne, en ouvrant `index.html`. Le projet en cours est gardé dans le navigateur ; rien n’est envoyé sur Internet.

Les moteurs de géométrie (`js/moteur.js`, `maillage.js`, `csg.js`, `cage.js`, `a1` à `a7`) viennent de [Model Educ](https://github.com/JPA31000/Model_Educ). `js/types.js` décrit les éléments du ruban, `js/studio.js` est l’application.

## Limites connues

- Perçages et fusion : calculés jusqu’à 4 500 triangles ; au-delà, l’application le dit et n’applique pas l’opération.
- Le contrôle ne vérifie ni l’épaisseur des parois, ni les faces qui se traversent. La masse est un ordre de grandeur.
- Laboratoire de physique : pièces supposées pleines, valeurs des matériaux en ordres de grandeur, contacts calculés sur l’enveloppe convexe des pièces (un creux ne retient pas une autre pièce) ; ce n’est pas un logiciel de calcul de structure.
- Deux éléments pleins qui se recouvrent sont exportés comme deux coques (le trancheur les soude) ; « Fusionner » donne un maillage unique.

Sur une idée de Jean-Philippe Amat, lycée Urbain Vitry (Toulouse) · Créateur : Claude · Licence CC BY-NC-SA 4.0.
