/* Model Educ Studio — les types d'éléments qu'on peut poser sur le plateau.
   Chaque type s'appuie sur un « moteur » : un objet qui sait construire un maillage à partir
   d'un état (construire), afficher ses réglages (panneau) et, parfois, réagir à la souris.
   Les moteurs des six méthodes viennent tels quels de Model Educ (fichiers a1 à a7) ;
   les solides simples sont définis ici. Chaque élément vit dans son propre repère :
   posé sur z = 0, centré sur l'axe Z. L'application le place ensuite sur le plateau. */
(function (ME) {
  'use strict';
  const M = ME.M, C = ME.CSG;
  const atelier = id => ME.ateliers.find(a => a.id === id);

  function tore(p, rapide) {
    const n = rapide ? Math.min(p.n, 24) : p.n, m = Math.max(8, Math.round(n / 2)), R = p.D / 2, r = p.d / 2, v = [], f = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = 2 * Math.PI * i / n, b = 2 * Math.PI * j / m;
      v.push((R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r + r * Math.sin(b));
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const i2 = (i + 1) % n, j2 = (j + 1) % m, a = i * m + j, b = i2 * m + j, c = i2 * m + j2, d = i * m + j2;
      f.push(a, b, c, a, c, d);
    }
    return { v, f };
  }

  const SOLIDES = {
    pave: { nom: 'Pavé', lissage: 0, defaut: { lx: 40, ly: 30, lz: 20 },
      params: [['lx', 'Longueur (X)', 1, 200, 1, 'mm'], ['ly', 'Largeur (Y)', 1, 200, 1, 'mm'], ['lz', 'Hauteur (Z)', 1, 200, 1, 'mm']],
      polys: p => C.placer(C.pave(p.lx, p.ly, p.lz), [0, 0, p.lz / 2]) },
    cylindre: { nom: 'Cylindre', lissage: 35, defaut: { d: 30, h: 30, n: 48 },
      params: [['d', 'Diamètre', 1, 200, 1, 'mm'], ['h', 'Hauteur', 1, 200, 1, 'mm'], ['n', 'Facettes', 8, 96, 4, '']],
      polys: (p, r) => C.placer(C.cylindre(p.d / 2, p.h, r ? Math.min(p.n, 24) : p.n), [0, 0, p.h / 2]) },
    cone: { nom: 'Cône', lissage: 35, defaut: { d1: 30, d2: 0, h: 30, n: 48 },
      params: [['d1', 'Diamètre du bas', 0, 200, 1, 'mm'], ['d2', 'Diamètre du haut', 0, 200, 1, 'mm'], ['h', 'Hauteur', 1, 200, 1, 'mm'], ['n', 'Facettes', 8, 96, 4, '']],
      note: 'Diamètre du haut à 0 : cône pointu. Les deux diamètres égaux : cylindre.',
      polys: (p, r) => { if (p.d1 <= 0 && p.d2 <= 0) p.d1 = 1; return C.placer(C.cone(p.d1 / 2, p.d2 / 2, p.h, r ? Math.min(p.n, 24) : p.n), [0, 0, p.h / 2]); } },
    sphere: { nom: 'Sphère', lissage: 60, defaut: { d: 30, n: 32 },
      params: [['d', 'Diamètre', 2, 200, 1, 'mm'], ['n', 'Facettes', 8, 64, 4, '']],
      note: 'Une sphère ne touche le plateau qu’en un point : regarde le contrôle d’impression.',
      polys: (p, r) => { const n = r ? Math.min(p.n, 16) : p.n; return C.placer(C.sphere(p.d / 2, n, Math.max(4, Math.round(n / 2))), [0, 0, p.d / 2]); } },
    tore: { nom: 'Tore', lissage: 60, defaut: { D: 40, d: 12, n: 40 },
      params: [['D', 'Diamètre de l’anneau', 6, 200, 1, 'mm'], ['d', 'Diamètre du tube', 2, 60, 1, 'mm'], ['n', 'Facettes', 12, 64, 4, '']],
      maille: (p, r) => { if (p.d > p.D - 2) p.d = Math.max(2, p.D - 2); return tore(p, r); } },
    prisme: { nom: 'Prisme', lissage: 0, defaut: { d: 30, h: 20, n: 6 },
      params: [['d', 'Diamètre du cercle', 2, 200, 1, 'mm'], ['h', 'Hauteur', 1, 200, 1, 'mm'], ['n', 'Nombre de côtés', 3, 12, 1, '']],
      polys: p => C.placer(C.cylindre(p.d / 2, p.h, p.n), [0, 0, p.h / 2]) }
  };

  function solide(cle) {
    const d = SOLIDES[cle];
    return {
      id: 'solides',
      defaut: () => JSON.parse(JSON.stringify(d.defaut)),
      construire(rapide) {
        const p = this.etat, m = d.maille ? d.maille(p, rapide) : C.maillage(d.polys(p, rapide));
        m.lissage = d.lissage; return m;
      },
      panneau(el, ui) {
        ui.note(el, 'Un <b>solide simple</b> : on règle ses cotes. Passe-le en <b>perçage</b> (onglet Modifier) pour qu’il enlève de la matière aux autres éléments.');
        for (const [c, nom, min, max, pas, unite] of d.params) ui.curseur(el, { nom, obj: this.etat, cle: c, min, max, pas, unite });
        if (d.note) ui.aide(el, d.note);
      },
      comprendre: atelier('solides').comprendre
    };
  }

  /* Forme figée : le résultat d'une fusion. Elle n'a plus de paramètres, seulement des triangles. */
  const fige = {
    id: 'fige', fige: true,
    defaut: () => ({ v: [], f: [] }),
    construire() { return { v: this.etat.v, f: this.etat.f, lissage: 30 }; },
    panneau(el, ui) {
      ui.note(el, 'Cette forme vient d’une <b>fusion</b>. Elle est <b>figée</b> : ses éléments d’origine ont été remplacés par un seul maillage, on ne peut plus changer leurs cotes.');
      ui.info(el, (this.etat.f.length / 3).toLocaleString('fr-FR') + ' triangles');
      ui.aide(el, 'C’est ce qui arrive aussi dans un fichier STL : il ne garde que des triangles, pas la recette.');
    },
    comprendre: atelier('solides').comprendre
  };

  /* ---------- la boule à sculpter : une icosphère, des triangles tous de la même taille ----------
     On part d'un icosaèdre (20 triangles) et on recoupe chaque triangle en 4, autant de fois qu'on veut.
     C'est le maillage qui se déforme le mieux : pas de pôles, pas de triangles étirés. */
  ME.icosphere = function (r, niveau) {
    const t = (1 + Math.sqrt(5)) / 2;
    let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let s2 = 0; s2 < (niveau || 3); s2++) {
      const vus = new Map(), g = [];
      const milieu = (a, b) => {
        const k = a < b ? a + ',' + b : b + ',' + a; let i = vus.get(k);
        if (i === undefined) { i = v.length; v.push([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2]); vus.set(k, i); }
        return i;
      };
      for (const [a, b, c] of f) { const ab = milieu(a, b), bc = milieu(b, c), ca = milieu(c, a); g.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
      f = g;
    }
    const V = [], F = [];
    for (const p of v) { const l = Math.hypot(p[0], p[1], p[2]) || 1; V.push(p[0] / l * r, p[1] / l * r, p[2] / l * r + r); }
    for (const q of f) F.push(q[0], q[1], q[2]);
    return { v: V, f: F };
  };

  /* Sculpture : un maillage dense qu'on déforme au pinceau, comme une boule de terre. */
  const sculpture = {
    id: 'sculpture', fige: true, sculptable: true,
    defaut: () => Object.assign(ME.icosphere(25, 4), { rev: 0 }),
    construire() { return { v: this.etat.v, f: this.etat.f, lissage: 60 }; },
    panneau(el, ui) {
      ui.note(el, 'Une <b>sculpture</b> : un maillage dense qu’on déforme au <b>pinceau</b>, comme une boule de terre. Tous ses triangles ont à peu près la même taille, pour que la matière se pousse partout pareil.');
      ui.info(el, (this.etat.f.length / 3).toLocaleString('fr-FR') + ' triangles · ' + (this.etat.v.length / 3).toLocaleString('fr-FR') + ' sommets');
      ui.boutons(el, [['Sculpter…', () => ME.app.sculpter(false), { fort: true }]]);
      ui.aide(el, 'Dans le mode Sculpture : glisse sur la pièce pour la déformer, glisse à côté pour tourner la vue. Maj lisse, Alt creuse.');
    },
    comprendre: `
<p><b>Le principe.</b> On ne donne pas de cotes : on <b>pousse la matière</b> avec un pinceau, comme sur de la terre ou de la cire. Le maillage est <b>dense</b> — des milliers de petits triangles — et le pinceau déplace tous les sommets qui se trouvent sous lui, d’autant plus fort qu’ils sont près du centre.</p>
<p><b>Le détail dynamique.</b> Au départ la boule a ses triangles ; si on tire une longue pointe, ils s’étirent et la matière manque. Le détail dynamique <b>recoupe en deux</b> toute arête devenue plus longue que la finesse demandée, mais seulement <b>sous le pinceau</b>. Le point du milieu est partagé par les deux triangles voisins : aucune fente ne s’ouvre, la pièce reste étanche et imprimable. C’est le <i>dynamesh</i> des logiciels de sculpture.</p>
<p><b>Les brosses.</b> <i>Tirer</i> et <i>Creuser</i> sortent ou rentrent la matière le long de la normale ; <i>Gonfler</i> pousse chaque sommet selon sa propre normale (la forme enfle) ; <i>Lisser</i> ramène chaque sommet vers la moyenne de ses voisins ; <i>Aplatir</i> ramène tout vers un plan ; <i>Pincer</i> resserre la matière vers le centre du pinceau, pour faire une arête ; <i>Déplacer</i> tire une zone entière comme avec le pouce.</p>
<p><b>La symétrie</b> refait le même geste de l’autre côté : indispensable pour un visage, un animal, une pièce symétrique.</p>
<p><b>Points forts.</b> Rapide, intuitif, sans aucun calcul : on voit tout de suite ce qu’on fait. C’est ainsi que se modèlent les personnages, les créatures, les bijoux, les reliefs.</p>
<p><b>Limites.</b> Aucune cote : impossible de dire « 12 mm exactement ». Les fichiers sont lourds (beaucoup de triangles). Pour une pièce mécanique, les autres méthodes sont bien meilleures.</p>
<p><b>Pour l’impression 3D.</b> Une sculpture s’imprime très bien : elle est déjà faite de triangles, comme un STL. Attention aux <b>parties trop fines</b> (moins de 1 mm, elles casseront) et aux <b>surplombs</b> : une forme très creusée demandera des supports.</p>
<p class="logiciels"><b>Dans les vrais logiciels :</b> ZBrush, Blender (mode Sculpture), Mudbox, Nomad Sculpt sur tablette.</p>`
  };

  /* Pièce importée d'un fichier STL : des triangles venus d'un autre logiciel. On ne peut régler que son échelle. */
  const importe = {
    id: 'importe', fige: true,
    defaut: () => ({ v: [], f: [], k: 100, rev: 0 }),
    construire() {
      const k = (this.etat.k || 100) / 100, s = this.etat.v, v = new Array(s.length);
      for (let i = 0; i < s.length; i++) v[i] = s[i] * k;
      return { v, f: this.etat.f, lissage: 30 };
    },
    panneau(el, ui) {
      ui.note(el, 'Cette pièce vient d’un <b>fichier STL</b> : elle a été dessinée dans un autre logiciel. Un STL ne contient que des <b>triangles</b> : ni cotes, ni recette de construction.');
      ui.info(el, (this.etat.f.length / 3).toLocaleString('fr-FR') + ' triangles');
      ui.curseur(el, { nom: 'Échelle', obj: this.etat, cle: 'k', min: 5, max: 400, pas: 5, unite: '%' });
      ui.titre(el, 'Maillage');
      ui.boutons(el, [['Diagnostic', () => ME.app.reparer('diagnostic')], ['Réparer', () => ME.app.reparer('tout'), { fort: true }]]);
      ui.aide(el, 'Si le contrôle dit « maillage non étanche » : le diagnostic montre les défauts, la réparation les corrige (onglet Modifier, groupe Réparer le maillage).');
      ui.aide(el, 'Un STL n’indique pas son unité : l’application lit ses cotes en millimètres. Si la pièce arrive trop grande ou trop petite, règle son échelle. Tu peux la déplacer, la tourner, la percer et la fusionner comme les autres éléments.');
    },
    comprendre: atelier('polygone').comprendre
  };

  const prereglage = (id, regler) => { const a = atelier(id), p = Object.create(a); p.defaut = () => { const e = a.defaut(); regler(e); return e; }; return p; };

  /* groupe = le groupe du ruban ; methode = le nom de la méthode de modélisation, affiché dans les propriétés */
  const TYPES = ME.TYPES = {};
  const ajouter = (cle, nom, groupe, methode, proto, pos) => { TYPES[cle] = { cle, nom, groupe, methode, proto, pos }; };
  for (const k in SOLIDES) ajouter(k, SOLIDES[k].nom, 'Solides', 'Solides et opérations booléennes', solide(k));
  ajouter('revolution', 'Révolution', 'Courbes', 'Courbes NURBS', atelier('nurbs'));
  ajouter('tournage', 'Profil tourné', 'Tournage', 'Révolution d’un profil coté (tournage)', atelier('tournage'));
  /* Polygones et Subdivision : la forme se modifie en mode Édition (Tab), comme dans Blender.
     Hors du mode Édition, l'élément se déplace comme les autres ; la subdivision montre sa cage en bleu. */
  const editable = (id, sub) => {
    const a = atelier(id), p = Object.create(a);
    p.editable = true;
    p.decor = sub ? function () { return { fantomes: [{ seg: ME.Cage.aretes(this.etat.cage), c: [0.04, 0.42, 0.49, 0.55] }] }; } : undefined;
    p.clic = undefined; p.poigneeDebut = undefined; p.poigneeGlisse = undefined; p.poigneeFin = undefined;
    p.panneau = function (el, ui) {
      const g = this.etat.cage;
      ui.note(el, 'Une pièce faite de <b>sommets</b>, d’<b>arêtes</b> et de <b>faces</b>. Pour la modifier, passe en <b>mode Édition</b> : touche <b>Tab</b>, ou le bouton ci-dessous.' + (sub ? ' Le fil bleu est la <b>cage</b> ; la forme lisse la suit.' : ''));
      ui.info(el, g.v.length + ' sommets · ' + g.f.length + ' faces');
      ui.boutons(el, [['Éditer le maillage · Tab', () => ME.app.editer(), { fort: true }]]);
      if (sub) ui.curseur(el, { nom: 'Niveau de subdivision', obj: this.etat, cle: 'niveau', min: 0, max: 3, pas: 1, aide: 'À chaque niveau, chaque face est recoupée en 4 et les angles sont adoucis.' });
    };
    return p;
  };
  ajouter('polygone', 'Polygones', 'Maillage', 'Maillage polygonal', editable('polygone', false));
  ajouter('subdivision', 'Subdivision', 'Maillage', 'Subdivision de surface', editable('subdivision', true));
  ajouter('boules', 'Boules', 'Implicite', 'Surfaces implicites', prereglage('implicite', e => { e.mode = 'boules'; }));
  ajouter('gyroide', 'Gyroïde', 'Implicite', 'Surfaces implicites', prereglage('implicite', e => { e.mode = 'gyroide'; e.res = 28; }));
  ajouter('voxels', 'Voxels', 'Volumique', 'Modélisation volumique (voxels)', atelier('voxels'));
  ajouter('equerre', 'Équerre', 'Paramétrique', 'Modélisation paramétrique', prereglage('parametrique', e => { e.modele = 'equerre'; }));
  ajouter('boite', 'Boîte', 'Paramétrique', 'Modélisation paramétrique', prereglage('parametrique', e => { e.modele = 'boite'; }));
  ajouter('engrenage', 'Roue dentée', 'Paramétrique', 'Modélisation paramétrique', prereglage('parametrique', e => { e.modele = 'engrenage'; }));
  ajouter('vis', 'Vis', 'Visserie', 'Modélisation paramétrique (normes ISO)', ME.visserie.vis);
  ajouter('ecrou', 'Écrou', 'Visserie', 'Modélisation paramétrique (normes ISO)', ME.visserie.ecrou);
  ajouter('sculpture', 'Sculpture', 'Sculpture', 'Sculpture numérique (maillage dense)', sculpture);
  ajouter('importe', 'Pièce importée', null, 'Maillage importé (fichier STL)', importe);
  ajouter('fige', 'Forme fusionnée', null, 'Maillage figé (résultat d’une fusion)', fige);
})(globalThis.ME = globalThis.ME || {});
