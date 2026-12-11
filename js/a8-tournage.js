/* Atelier 8 — Tournage : un profil fait de segments droits et d'arrondis, tourné autour de l'axe Z.
   C'est la méthode du tourneur (sur bois, sur métal) et celle des pièces de jeu : pion, tour, fou,
   dame, roi. À la différence de la courbe NURBS, le profil PASSE EXACTEMENT par les points donnés :
   on lit directement les cotes de la pièce, et chaque sommet peut recevoir un congé (un arrondi).
   Le contour est fermé automatiquement sur l'axe, en bas et en haut : la pièce est toujours pleine. */
(function (ME) {
  'use strict';
  const M = ME.M;
  const A = { id: 'tournage', nom: 'Tournage', court: 'Tournage', accroche: 'Un profil coté, tourné autour d’un axe, comme au tour à bois.' };

  A.defaut = () => ({
    pts: [{ r: 15, z: 0, c: 1 }, { r: 15, z: 5, c: 4 }, { r: 7, z: 17, c: 0 }, { r: 7, z: 34, c: 0 }, { r: 10, z: 38, c: 5 }, { r: 8, z: 46, c: 4 }],
    n: 48, creux: 0, prof: 3, sel: 0
  });

  /* ---------- le profil : les points, les congés, la fermeture sur l'axe ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const lg = a => Math.hypot(a[0], a[1]);

  /* Congé à un sommet : l'arc tangent aux deux segments voisins. Son rayon est réduit si les
     segments sont trop courts (on ne mange jamais plus de la moitié d'un segment). */
  function conge(a, p, b, c, fin) {
    const u1 = sub(a, p), u2 = sub(b, p), l1 = lg(u1), l2 = lg(u2);
    if (!(c > 0) || l1 < 1e-6 || l2 < 1e-6) return null;
    const n1 = [u1[0] / l1, u1[1] / l1], n2 = [u2[0] / l2, u2[1] / l2];
    const ang = Math.acos(Math.max(-1, Math.min(1, n1[0] * n2[0] + n1[1] * n2[1])));
    if (ang < 0.02 || Math.PI - ang < 0.02) return null;                       // sommet plat ou rebroussement : pas d'arrondi
    const tg = Math.tan(ang / 2);
    const t = Math.min(c / tg, l1 / 2, l2 / 2), r = t * tg;
    const T1 = [p[0] + n1[0] * t, p[1] + n1[1] * t], T2 = [p[0] + n2[0] * t, p[1] + n2[1] * t];
    const bx = n1[0] + n2[0], by = n1[1] + n2[1], bl = Math.hypot(bx, by) || 1, d = r / Math.sin(ang / 2);
    const O = [p[0] + bx / bl * d, p[1] + by / bl * d];
    let a1 = Math.atan2(T1[1] - O[1], T1[0] - O[0]);
    const a2 = Math.atan2(T2[1] - O[1], T2[0] - O[0]);
    let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const ns = Math.max(2, Math.round(Math.abs(da) / (Math.PI / (fin ? 12 : 6)))), l = [];
    for (let k = 0; k <= ns; k++) { const aa = a1 + da * k / ns; l.push([Math.max(0, O[0] + r * Math.cos(aa)), O[1] + r * Math.sin(aa)]); }
    return l;
  }

  /* Le contour complet, dans le plan (rayon, hauteur) : fermeture basse (avec l'évidement
     éventuel), les points de l'utilisateur, fermeture haute sur l'axe. */
  A.contour = function (e, fin) {
    const pts = e.pts, z0 = pts[0].z, z1 = pts[pts.length - 1].z, brut = [];
    const rc = Math.min((e.creux || 0) / 2, Math.max(0, pts[0].r - 1.2));
    if (rc > 0.5 && e.prof > 0) brut.push({ p: [0, z0 + e.prof], c: 0 }, { p: [rc, z0 + e.prof], c: Math.min(1, rc / 3) }, { p: [rc, z0], c: 0 });
    else brut.push({ p: [0, z0], c: 0 });
    for (const q of pts) brut.push({ p: [q.r, q.z], c: q.c || 0 });
    brut.push({ p: [0, z1], c: 0 });
    /* deux points confondus (le profil part déjà de l'axe) : on n'en garde qu'un */
    const l = brut.filter((q, i) => i === 0 || Math.hypot(q.p[0] - brut[i - 1].p[0], q.p[1] - brut[i - 1].p[1]) > 1e-4);
    const out = [];
    for (let i = 0; i < l.length; i++) {
      if (i === 0 || i === l.length - 1 || !(l[i].c > 0)) { out.push(l[i].p); continue; }
      const arc = conge(l[i - 1].p, l[i].p, l[i + 1].p, l[i].c, fin);
      if (arc) out.push(...arc); else out.push(l[i].p);
    }
    return out.filter((q, i) => i === 0 || Math.hypot(q[0] - out[i - 1][0], q[1] - out[i - 1][1]) > 1e-4);
  };

  A.construire = function (rapide) {
    const e = this.etat, prof = A.contour(e, !rapide);
    const T = Math.max(6, rapide ? Math.min(e.n, 24) : e.n), v = [], f = [], P = prof.length;
    if (P < 3) return { v: [], f: [] };
    for (let i = 0; i < P; i++) for (let j = 0; j < T; j++) { const a = 2 * Math.PI * j / T; v.push(prof[i][0] * Math.cos(a), prof[i][0] * Math.sin(a), prof[i][1]); }
    for (let i = 0; i < P; i++) {
      const i2 = (i + 1) % P;
      for (let j = 0; j < T; j++) { const j2 = (j + 1) % T; f.push(i * T + j, i * T + j2, i2 * T + j2, i * T + j, i2 * T + j2, i2 * T + j); }
    }
    const m = M.souder(v, f);
    if (M.analyser(m, { rapide: true }).volume < 0) for (let t = 0; t < m.f.length; t += 3) { const x = m.f[t + 1]; m.f[t + 1] = m.f[t + 2]; m.f[t + 2] = x; }
    m.lissage = 35;                                   // les facettes du tour s'effacent, les arêtes du profil restent nettes
    return m;
  };

  /* ---------- ce qu'on voit dans la vue : le profil, l'axe, les points ---------- */
  A.decor = function () {
    const e = this.etat, poly = [], crb = [], c = A.contour(e, true);
    for (let i = 0; i < e.pts.length - 1; i++) poly.push(e.pts[i].r, 0, e.pts[i].z, e.pts[i + 1].r, 0, e.pts[i + 1].z);
    for (let i = 0; i < c.length - 1; i++) crb.push(c[i][0], 0, c[i][1], c[i + 1][0], 0, c[i + 1][1]);
    const haut = Math.max(...e.pts.map(p => p.z)) + 12;
    return {
      fantomes: [{ seg: poly, c: [0.2, 0.25, 0.3, 0.5] }, { seg: crb, c: [0.85, 0.3, 0.05, 1] }, { seg: [0, 0, 0, 0, 0, haut], c: [0.04, 0.42, 0.49, 0.8] }],
      poignees: e.pts.map((p, i) => ({ id: i, p: [p.r, 0, p.z], c: i === e.sel ? [0.85, 0.3, 0.05, 1] : [0.04, 0.42, 0.49, 1], t: i === e.sel ? 16 : 13 }))
    };
  };
  A.poigneeDebut = function (id) { this.etat.sel = id; };
  A.poigneeGlisse = function (id, rayon) {
    const p = M.rayonPlan(rayon, [0, 0, 0], [0, 1, 0]); if (!p) return;
    const pt = this.etat.pts[id];
    pt.r = Math.min(120, Math.max(0, Math.round(p[0] * 2) / 2));
    pt.z = Math.min(260, Math.max(0, Math.round(p[2] * 2) / 2));
    ME.app.maj(true);
  };
  A.poigneeFin = function () { const e = this.etat; e.pts.sort((a, b) => a.z - b.z); ME.app.valider(); ME.app.panneau(); };

  /* ---------- les réglages ---------- */
  A.panneau = function (el, ui) {
    const e = this.etat, i = Math.min(e.sel, e.pts.length - 1), pt = e.pts[i];
    const haut = e.pts[e.pts.length - 1].z - e.pts[0].z, dia = 2 * Math.max(...e.pts.map(p => p.r));
    ui.note(el, 'Le profil <b>passe par les points</b> : tu lis les cotes directement. Tire les points dans la vue, ou tape-les ici. Chaque sommet peut recevoir un <b>congé</b> (un arrondi), comme la gouge du tourneur.');
    ui.info(el, 'Hauteur ' + ui.nb(haut, 1) + ' mm · diamètre maxi ' + ui.nb(dia, 1) + ' mm · ' + e.pts.length + ' points');
    ui.titre(el, 'Point n° ' + (i + 1) + ' sur ' + e.pts.length);
    ui.curseur(el, { nom: 'Rayon', obj: pt, cle: 'r', min: 0, max: 60, pas: 0.5, unite: 'mm', aide: 'Rayon 0 : le profil touche l’axe (une pointe).' });
    ui.curseur(el, { nom: 'Hauteur', obj: pt, cle: 'z', min: 0, max: 160, pas: 0.5, unite: 'mm' });
    ui.curseur(el, { nom: 'Congé (arrondi du sommet)', obj: pt, cle: 'c', min: 0, max: 20, pas: 0.5, unite: 'mm', aide: '0 : arête vive. L’arrondi est réduit tout seul si les segments voisins sont trop courts.' });
    ui.boutons(el, [
      ['Ajouter un point au-dessus', () => {
        const a = e.pts[i], b = e.pts[i + 1] || { r: a.r, z: a.z + 10, c: 0 };
        e.pts.splice(i + 1, 0, { r: Math.round((a.r + b.r) / 2 * 2) / 2, z: Math.round((a.z + b.z) / 2 * 2) / 2, c: 0 }); e.sel = i + 1;
        ME.app.valider(); ME.app.panneau();
      }, { inactif: e.pts.length >= 24 }],
      ['Supprimer ce point', () => { e.pts.splice(i, 1); e.sel = Math.min(i, e.pts.length - 1); ME.app.valider(); ME.app.panneau(); }, { inactif: e.pts.length <= 2 }]
    ]);
    ui.titre(el, 'Choisir un point');
    const r = ui.bloc(el, 'rangee');
    e.pts.forEach((p, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = k + 1; b.className = k === i ? 'actif' : '';
      b.title = 'Rayon ' + ui.nb(p.r, 1) + ' mm, hauteur ' + ui.nb(p.z, 1) + ' mm';
      b.addEventListener('click', () => { e.sel = k; ME.app.valider(true); ME.app.panneau(); });
      r.appendChild(b);
    });
    ui.titre(el, 'Le solide');
    ui.choix(el, { nom: 'Facettes du tour', obj: e, cle: 'n', options: [[24, '24'], [48, '48'], [72, '72']], aide: 'Plus de facettes : la pièce imprimée est plus ronde, le fichier plus lourd.' });
    ui.curseur(el, { nom: 'Évidement sous la base', obj: e, cle: 'creux', min: 0, max: 60, pas: 2, unite: 'mm', aide: 'Un creux sous la pièce : moins de matière, et de la place pour coller un feutre. 0 = pièce pleine.' });
    if (e.creux > 0) ui.curseur(el, { nom: 'Profondeur de l’évidement', obj: e, cle: 'prof', min: 1, max: 20, pas: 0.5, unite: 'mm' });
  };

  A.comprendre = `
<p><b>Le principe.</b> On dessine le <b>profil</b> de la pièce — sa silhouette d’un seul côté de l’axe — avec des <b>segments droits</b> et des <b>congés</b> (arrondis), puis on le fait tourner d’un tour complet. C’est exactement le geste du <b>tour</b> : la pièce tourne, l’outil avance et creuse le profil.</p>
<p><b>La différence avec une courbe NURBS.</b> Ici le profil <b>passe par les points</b> : chaque point est une cote de la pièce, qu’on peut lire et noter sur un dessin. Une courbe NURBS, elle, est seulement <i>attirée</i> par ses points : plus douce, mais impossible à coter directement.</p>
<p><b>Ce que ça sait faire.</b> Tout ce qui est <b>de révolution</b> : pieds de table et de chaise, barreaux, boutons, bouchons, poulies, bagues, et les <b>pièces de jeu</b> — pion, tour, fou, dame, roi. Ce qui n’est pas de révolution (le cavalier, un manche) se fait autrement, puis s’ajoute à la pièce tournée.</p>
<p><b>Les congés ne sont pas que décoratifs.</b> Une arête vive concentre les efforts et casse ; un arrondi répartit. Sur une pièce imprimée, un congé en bas de pièce améliore aussi l’accroche au plateau.</p>
<p><b>Pour l’impression 3D.</b> Une pièce tournée s’imprime debout, sa base à plat sur le plateau : c’est la meilleure position (pas de support, et les couches tournent avec la pièce). Attention aux parties qui <b>s’élargissent vers le haut</b> de plus de 45° : elles deviennent des surplombs rouges. L’<b>évidement sous la base</b> fait gagner de la matière et du temps.</p>
<p class="logiciels"><b>Dans les vrais logiciels :</b> la fonction <i>Révolution</i> de SolidWorks, Fusion 360, FreeCAD ou Inventor, à partir d’une esquisse cotée.</p>`;

  A.defis = [
    { titre: 'Une pièce de 50 mm', texte: 'Règle le profil pour que la pièce mesure 50 mm de haut (à 1 mm près), avec une base d’au moins 24 mm de diamètre.', ok: (a, e) => a.etanche && Math.abs(a.dims[2] - 50) <= 1 && 2 * e.pts[0].r >= 24 },
    { titre: 'Zéro support', texte: 'Au moins 40 mm de haut et aucune zone rouge : aucun surplomb de plus de 45°.', ok: (a, e) => a.etanche && a.dims[2] >= 40 && a.surplombAire < 20 },
    { titre: 'Moins de matière', texte: 'Évide la base sur au moins 20 mm de diamètre et 3 mm de profondeur, sans descendre sous 8 cm³… puis compare le volume.', ok: (a, e) => a.etanche && e.creux >= 20 && e.prof >= 3 }
  ];

  (ME.ateliers = ME.ateliers || []).push(A);
})(globalThis.ME = globalThis.ME || {});
