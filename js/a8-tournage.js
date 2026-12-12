/* Atelier 8 — Tournage : un profil dessiné segment par segment, tourné autour d'un axe.
   C'est la méthode du tourneur (sur bois, sur métal) et celle des pièces de jeu : pion, tour, fou,
   dame, roi. À la différence de la courbe NURBS, le profil PASSE EXACTEMENT par les points donnés :
   on lit directement les cotes de la pièce. Chaque segment se trace comme dans une esquisse de CAO —
   droite, arc de cercle, demi-cercle, arc par trois points, spline — et chaque sommet entre deux
   droites peut recevoir un congé. Le contour est fermé automatiquement sur l'axe ; la pièce peut être
   pleine, évidée sous la base, ou creusée en coque d'épaisseur donnée (la « peau »). */
(function (ME) {
  'use strict';
  const M = ME.M;
  const A = { id: 'tournage', nom: 'Tournage', court: 'Tournage', accroche: 'Un profil coté, tourné autour d’un axe, comme au tour à bois.' };

  /* les cinq façons de tracer le segment qui ARRIVE sur un point */
  A.SEGMENTS = [['droite', 'Droite'], ['arc', 'Arc de cercle (bombé)'], ['demi', 'Demi-cercle'], ['arc3', 'Arc par 3 points'], ['spline', 'Spline (courbe douce)']];
  /* le repère de révolution : A l'axe, U la direction où l'on dessine le rayon, W la troisième */
  const REPERES = {
    z: { A: [0, 0, 1], U: [1, 0, 0], W: [0, 1, 0], nom: 'Vertical (Z)' },
    x: { A: [1, 0, 0], U: [0, 0, 1], W: [0, 1, 0], nom: 'Horizontal (X)' },
    y: { A: [0, 1, 0], U: [0, 0, 1], W: [1, 0, 0], nom: 'Horizontal (Y)' }
  };
  const rep = e => REPERES[e.axe] || REPERES.z;
  /* un point du profil (rayon r, cote z le long de l'axe), tourné de l'angle th, dans le repère de l'élément */
  function place(e, r, z, th) {
    const k = rep(e), c = Math.cos(th || 0), s = Math.sin(th || 0);
    return [z * k.A[0] + r * (c * k.U[0] + s * k.W[0]), z * k.A[1] + r * (c * k.U[1] + s * k.W[1]), z * k.A[2] + r * (c * k.U[2] + s * k.W[2])];
  }

  A.defaut = () => ({
    pts: [{ r: 15, z: 0, c: 1 }, { r: 15, z: 5, c: 4 }, { r: 7, z: 17, c: 0 }, { r: 7, z: 34, c: 0 }, { r: 10, z: 38, c: 5 }, { r: 8, z: 46, c: 4 }],
    axe: 'z', n: 48, peau: 0, creux: 0, prof: 3, sel: 0
  });

  /* ---------- tracer un segment ---------- */
  const lg = a => Math.hypot(a[0], a[1]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

  /* l'arc de cercle qui passe par A, M puis B (trois points). Alignés : une droite. */
  function arc3(a, m, b, fin) {
    const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
    const ech = Math.max(lg(sub(b, a)), 1e-9);
    if (Math.abs(d) < 1e-9 * ech) return [b];
    const qa = a[0] * a[0] + a[1] * a[1], qm = m[0] * m[0] + m[1] * m[1], qb = b[0] * b[0] + b[1] * b[1];
    const O = [(qa * (m[1] - b[1]) + qm * (b[1] - a[1]) + qb * (a[1] - m[1])) / d, (qa * (b[0] - m[0]) + qm * (a[0] - b[0]) + qb * (m[0] - a[0])) / d];
    const R = lg(sub(a, O)); if (!(R > 1e-9) || R > 1e6) return [b];
    const norme = x => { while (x > Math.PI) x -= 2 * Math.PI; while (x <= -Math.PI) x += 2 * Math.PI; return x; };
    const a0 = Math.atan2(a[1] - O[1], a[0] - O[0]);
    let da = norme(Math.atan2(b[1] - O[1], b[0] - O[0]) - a0), dm = norme(Math.atan2(m[1] - O[1], m[0] - O[0]) - a0);
    if (da === 0) da = 2 * Math.PI;
    /* le point du milieu doit être SUR l'arc parcouru : sinon on prend l'arc complémentaire */
    const dedans = da > 0 ? (dm > 0 && dm < da) : (dm < 0 && dm > da);
    if (!dedans) da += da > 0 ? -2 * Math.PI : 2 * Math.PI;
    const ns = Math.max(2, Math.round(Math.abs(da) / (Math.PI / (fin ? 28 : 12)))), l = [];
    for (let k = 1; k <= ns; k++) { const t = a0 + da * k / ns; l.push([O[0] + R * Math.cos(t), O[1] + R * Math.sin(t)]); }
    return l;
  }
  /* le point du milieu d'un arc « bombé » : à la flèche b du milieu de la corde, du côté extérieur */
  function milieuBombe(a, b, fleche) {
    const d = sub(b, a), L = lg(d); if (L < 1e-9) return null;
    const n = [d[1] / L, -d[0] / L];                       // normale à droite du sens A → B : vers l'extérieur quand on monte
    return [(a[0] + b[0]) / 2 + n[0] * fleche, (a[1] + b[1]) / 2 + n[1] * fleche];
  }
  /* un morceau de spline de Catmull-Rom entre p1 et p2 (p0 et p3 donnent la pente) */
  function spline(p0, p1, p2, p3, fin) {
    const ns = Math.max(4, Math.round(lg(sub(p2, p1)) / (fin ? 1.5 : 4)) + 2), l = [];
    for (let k = 1; k <= ns; k++) {
      const t = k / ns, t2 = t * t, t3 = t2 * t, q = [0, 0];
      for (let j = 0; j < 2; j++) q[j] = 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      l.push(q);
    }
    return l;
  }
  const typeDe = p => p && p.t ? p.t : 'droite';
  /* le milieu par défaut d'un arc par 3 points, quand l'élève vient de choisir ce type */
  A.milieuDefaut = (a, b) => { const m = milieuBombe([a.r, a.z], [b.r, b.z], 0.25 * lg(sub([b.r, b.z], [a.r, a.z]))); return m ? { mr: Math.round(Math.max(0, m[0]) * 10) / 10, mz: Math.round(m[1] * 10) / 10 } : { mr: a.r, mz: a.z }; };

  /* ---------- congé à un sommet : l'arc tangent aux deux segments voisins ---------- */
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
    const a1 = Math.atan2(T1[1] - O[1], T1[0] - O[0]), a2 = Math.atan2(T2[1] - O[1], T2[0] - O[0]);
    let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const ns = Math.max(2, Math.round(Math.abs(da) / (Math.PI / (fin ? 12 : 6)))), l = [];
    for (let k = 0; k <= ns; k++) { const aa = a1 + da * k / ns; l.push([Math.max(0, O[0] + r * Math.cos(aa)), O[1] + r * Math.sin(aa)]); }
    return l;
  }

  /* ---------- le contour fermé, dans le plan (rayon, cote) ---------- */
  A.contour = function (e, fin) {
    if (!e.pts || e.pts.length < 2) return [];
    const pts = e.pts, z0 = pts[0].z, z1 = pts[pts.length - 1].z, peau = Math.max(0, e.peau || 0);
    const brut = A.profil(e, fin);
    if (peau > 0) {
      /* coque : la peau suit le profil à distance constante, et la pièce s'ouvre par le dessous */
      const ext = arrondir(brut, fin), fin0 = Math.abs(ext[ext.length - 1][0]) < 1e-6;
      const avec = fin0 ? ext : ext.concat([[0, z1]]);
      const int = A.decale(avec, -peau, z0).reverse();
      return nettoyer([[avec[0][0], z0]].concat(avec, int, [[Math.max(0, avec[0][0] - peau), z0]]));
    }
    const rc = Math.min((e.creux || 0) / 2, Math.max(0, pts[0].r - 1.2));
    const tete = rc > 0.5 && e.prof > 0 ? [{ p: [0, z0 + e.prof], c: 0 }, { p: [rc, z0 + e.prof], c: Math.min(1, rc / 3) }, { p: [rc, z0], c: 0 }] : [{ p: [0, z0], c: 0 }];
    return nettoyer(arrondir(tete.concat(brut, [{ p: [0, z1], c: 0 }]), fin));
  };
  /* le profil de l'élève, avec ses congés appliqués */
  A.profil = function (e, fin) {
    const pts = e.pts, l = [];
    if (!pts || !pts.length) return l;
    /* on retient, pour chaque point de l'élève, s'il a droit à un congé (deux droites de part et d'autre) */
    const droit = i => typeDe(pts[i]) === 'droite' && (i + 1 >= pts.length || typeDe(pts[i + 1]) === 'droite');
    l.push({ p: [pts[0].r, pts[0].z], c: droit(0) ? (pts[0].c || 0) : 0 });
    for (let i = 1; i < pts.length; i++) {
      const a = [pts[i - 1].r, pts[i - 1].z], b = [pts[i].r, pts[i].z], t = typeDe(pts[i]);
      if (t === 'droite') { l.push({ p: b, c: droit(i) ? (pts[i].c || 0) : 0 }); continue; }
      let m;
      if (t === 'spline') m = spline([pts[Math.max(0, i - 2)].r, pts[Math.max(0, i - 2)].z], a, b, [pts[Math.min(pts.length - 1, i + 1)].r, pts[Math.min(pts.length - 1, i + 1)].z], fin);
      else if (t === 'arc3') m = arc3(a, [pts[i].mr !== undefined ? pts[i].mr : (a[0] + b[0]) / 2, pts[i].mz !== undefined ? pts[i].mz : (a[1] + b[1]) / 2], b, fin);
      else {
        const f = t === 'demi' ? lg(sub(b, a)) / 2 * (pts[i].sens === -1 ? -1 : 1) : (pts[i].b || 0), mm = Math.abs(f) < 1e-9 ? null : milieuBombe(a, b, f);
        m = mm ? arc3(a, mm, b, fin) : [b];
      }
      for (let k = 0; k < m.length; k++) l.push({ p: [Math.max(0, m[k][0]), m[k][1]], c: k === m.length - 1 && droit(i) ? (pts[i].c || 0) : 0 });
    }
    return l;
  };
  /* Décaler une ligne de d (négatif = vers l'intérieur) : c'est la peau de la coque.
     À chaque sommet on utilise la bissectrice des deux normales, allongée de 1/cos(demi-angle)
     (la « coupe d'onglet ») : un angle droit garde ainsi son épaisseur exacte. */
  A.decale = function (ligne, d, zMin) {
    const n = ligne.length, out = [], nor = [];
    for (let i = 0; i < n - 1; i++) { const t = sub(ligne[i + 1], ligne[i]), L = lg(t) || 1; nor.push([t[1] / L, -t[0] / L]); }
    if (!nor.length) return ligne.map(p => p.slice());
    for (let i = 0; i < n; i++) {
      const a = nor[Math.max(0, i - 1)], b = nor[Math.min(nor.length - 1, i)];
      let u = [a[0] + b[0], a[1] + b[1]]; const L = lg(u);
      u = L < 1e-9 ? b : [u[0] / L, u[1] / L];
      const k = Math.min(3, 1 / Math.max(0.33, u[0] * b[0] + u[1] * b[1]));
      out.push([Math.max(0, ligne[i][0] + u[0] * d * k), Math.max(zMin, ligne[i][1] + u[1] * d * k)]);
    }
    return out;
  };
  const nettoyer = l => {
    const out = [];
    for (const q of l) { const p = q.p || q; if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 1e-4) out.push([p[0], p[1]]); }
    return out;
  };
  /* on applique les congés sur le contour fermé (les points d'axe n'en ont pas) */
  function arrondir(liste, fin) {
    const out = [];
    for (let i = 0; i < liste.length; i++) {
      const q = liste[i];
      if (i === 0 || i === liste.length - 1 || !(q.c > 0)) { out.push(q.p); continue; }
      const arc = conge(liste[i - 1].p, q.p, liste[i + 1].p, q.c, fin);
      if (arc) out.push(...arc); else out.push(q.p);
    }
    return out;
  }

  A.construire = function (rapide) {
    const e = this.etat, prof = A.contour(e, !rapide);
    const T = Math.max(6, rapide ? Math.min(e.n, 24) : e.n), v = [], f = [], P = prof.length;
    if (P < 3) return { v: [], f: [] };
    for (let i = 0; i < P; i++) for (let j = 0; j < T; j++) { const q = place(e, prof[i][0], prof[i][1], 2 * Math.PI * j / T); v.push(q[0], q[1], q[2]); }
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
    const e = this.etat, poly = [], crb = [], poig = [];
    if (!e.pts || !e.pts.length) return { fantomes: [], poignees: [] };
    const seg = (a, b, l) => { const p = place(e, a[0], a[1]), q = place(e, b[0], b[1]); l.push(p[0], p[1], p[2], q[0], q[1], q[2]); };
    for (let i = 0; i < e.pts.length - 1; i++) seg([e.pts[i].r, e.pts[i].z], [e.pts[i + 1].r, e.pts[i + 1].z], poly);
    const c = A.contour(e, true);
    for (let i = 0; i < c.length - 1; i++) seg(c[i], c[i + 1], crb);
    const haut = Math.max(...e.pts.map(p => p.z)) + 12, bas = Math.min(0, ...e.pts.map(p => p.z)) - 6;
    const axe = []; seg([0, bas], [0, haut], axe);
    e.pts.forEach((p, i) => poig.push({ id: i, p: place(e, p.r, p.z), c: i === e.sel ? [0.85, 0.3, 0.05, 1] : [0.04, 0.42, 0.49, 1], t: i === e.sel ? 16 : 13 }));
    e.pts.forEach((p, i) => { if (typeDe(p) === 'arc3') poig.push({ id: 'm' + i, p: place(e, p.mr || 0, p.mz || 0), c: [0.55, 0.15, 0.75, 1], t: 12 }); });
    return {
      fantomes: [{ seg: poly, c: [0.2, 0.25, 0.3, 0.5] }, { seg: crb, c: [0.85, 0.3, 0.05, 1] }, { seg: axe, c: [0.04, 0.42, 0.49, 0.8] }],
      poignees: poig
    };
  };
  A.poigneeDebut = function (id) { if (typeof id === 'number') this.etat.sel = id; };
  A.poigneeGlisse = function (id, rayon) {
    const e = this.etat, k = rep(e), p = M.rayonPlan(rayon, [0, 0, 0], k.W); if (!p) return;
    const r = Math.min(120, Math.max(0, Math.round((p[0] * k.U[0] + p[1] * k.U[1] + p[2] * k.U[2]) * 2) / 2));
    const z = Math.min(260, Math.max(0, Math.round((p[0] * k.A[0] + p[1] * k.A[1] + p[2] * k.A[2]) * 2) / 2));
    if (typeof id === 'number') { e.pts[id].r = r; e.pts[id].z = z; }
    else { const i = +String(id).slice(1); if (e.pts[i]) { e.pts[i].mr = r; e.pts[i].mz = z; } }
    ME.app.maj(true);
  };
  A.poigneeFin = function () { ME.app.valider(); ME.app.panneau(); };

  /* ---------- les réglages ---------- */
  A.panneau = function (el, ui) {
    const e = this.etat;
    if (!e.pts || e.pts.length < 2) { ui.note(el, 'Ce profil est <b>vide</b>. Ouvre l’<b>esquisse</b> pour le dessiner : onglet <b>Jeu</b>, bouton <b>Dessiner un profil</b>.'); ui.boutons(el, [['Dessiner le profil…', () => ME.app.esquisser(false), { fort: true }]]); return; }
    const e2 = e, i = Math.min(e.sel, e.pts.length - 1), pt = e.pts[i], t = typeDe(pt);
    const haut = Math.max(...e.pts.map(p => p.z)) - Math.min(...e.pts.map(p => p.z)), dia = 2 * Math.max(...e.pts.map(p => p.r));
    void e2;
    ui.boutons(el, [['Dessiner ce profil à l’esquisse…', () => ME.app.esquisser(false)]]);
    ui.note(el, 'Le profil <b>passe par les points</b> : tu lis les cotes directement. Tire les points dans la vue, ou tape-les ici. Chaque segment se trace comme dans une esquisse : <b>droite</b>, <b>arc</b>, <b>demi-cercle</b>, <b>arc par 3 points</b> ou <b>spline</b>.');
    ui.info(el, 'Hauteur ' + ui.nb(haut, 1) + ' mm · diamètre maxi ' + ui.nb(dia, 1) + ' mm · ' + e.pts.length + ' points');
    ui.titre(el, 'Point n° ' + (i + 1) + ' sur ' + e.pts.length);
    ui.curseur(el, { nom: 'Rayon', obj: pt, cle: 'r', min: 0, max: 60, pas: 0.5, unite: 'mm', aide: 'Rayon 0 : le profil touche l’axe (une pointe).' });
    ui.curseur(el, { nom: 'Position sur l’axe', obj: pt, cle: 'z', min: 0, max: 160, pas: 0.5, unite: 'mm' });
    if (i > 0) {
      const sel = document.createElement('select');
      for (const [v, nom] of A.SEGMENTS) { const o = document.createElement('option'); o.value = v; o.textContent = nom; if (v === t) o.selected = true; sel.appendChild(o); }
      sel.addEventListener('change', () => {
        pt.t = sel.value;
        if (pt.t === 'arc' && !pt.b) pt.b = Math.round(0.25 * Math.hypot(pt.r - e.pts[i - 1].r, pt.z - e.pts[i - 1].z) * 10) / 10;
        if (pt.t === 'arc3' && pt.mr === undefined) Object.assign(pt, A.milieuDefaut(e.pts[i - 1], pt));
        ME.app.valider(); ME.app.panneau();
      });
      const g = document.createElement('div'); g.className = 'grille';
      const lab = document.createElement('label'); lab.textContent = 'Segment qui arrive ici'; lab.htmlFor = sel.id = 'segT' + i;
      g.append(lab, sel); el.appendChild(g);
      if (t === 'arc') {
        ui.curseur(el, { nom: 'Bombé de l’arc', obj: pt, cle: 'b', min: -40, max: 40, pas: 0.5, unite: 'mm', aide: 'La flèche de l’arc : la distance entre le milieu de la corde et le milieu de l’arc. Négatif : l’arc rentre vers l’axe.' });
        ui.boutons(el, [['En faire un demi-cercle', () => { pt.t = 'demi'; ME.app.valider(); ME.app.panneau(); }]]);
      }
      if (t === 'demi') {
        ui.aide(el, 'Un demi-cercle exact sur la corde : son diamètre est la distance entre les deux points. Il se refait tout seul quand tu déplaces un point.');
        ui.choix(el, { nom: 'De quel côté', obj: pt, cle: 'sens', options: [[1, 'Vers l’extérieur'], [-1, 'Vers l’axe']] });
      }
      if (t === 'arc3') ui.aide(el, 'L’arc passe par le <b>point violet</b> : tire-le dans la vue pour régler la courbure. Trois points alignés redonnent une droite.');
      if (t === 'spline') ui.aide(el, 'La courbe passe par les points et se raccorde en douceur avec les segments voisins (spline de Catmull-Rom).');
      if (t === 'droite') ui.curseur(el, { nom: 'Congé (arrondi du sommet)', obj: pt, cle: 'c', min: 0, max: 20, pas: 0.5, unite: 'mm', aide: '0 : arête vive. Il n’y a de congé qu’entre deux droites ; une courbe commande déjà la forme du raccord.' });
    } else ui.curseur(el, { nom: 'Congé (arrondi du sommet)', obj: pt, cle: 'c', min: 0, max: 20, pas: 0.5, unite: 'mm', aide: '0 : arête vive.' });
    ui.boutons(el, [
      ['Ajouter un point après', () => {
        const a = e.pts[i], b = e.pts[i + 1] || { r: a.r, z: a.z + 10 };
        e.pts.splice(i + 1, 0, { r: Math.round((a.r + b.r) / 2 * 2) / 2, z: Math.round((a.z + b.z) / 2 * 2) / 2, c: 0, t: 'droite' }); e.sel = i + 1;
        ME.app.valider(); ME.app.panneau();
      }, { inactif: e.pts.length >= 24 }],
      ['Supprimer ce point', () => { e.pts.splice(i, 1); e.sel = Math.min(i, e.pts.length - 1); ME.app.valider(); ME.app.panneau(); }, { inactif: e.pts.length <= 2 }]
    ]);
    ui.titre(el, 'Choisir un point');
    const r = ui.bloc(el, 'rangee');
    e.pts.forEach((p, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = k + 1; b.className = k === i ? 'actif' : '';
      b.title = 'Rayon ' + ui.nb(p.r, 1) + ' mm, cote ' + ui.nb(p.z, 1) + ' mm' + (k ? ' · ' + (A.SEGMENTS.find(s => s[0] === typeDe(p)) || A.SEGMENTS[0])[1].toLowerCase() : '');
      b.addEventListener('click', () => { e.sel = k; ME.app.valider(true); ME.app.panneau(); });
      r.appendChild(b);
    });
    ui.titre(el, 'Le solide');
    ui.choix(el, { nom: 'Axe de révolution', obj: e, cle: 'axe', options: [['z', 'Vertical (Z)'], ['x', 'Couché (X)'], ['y', 'Couché (Y)']], aide: 'Autour de quel axe le profil tourne. Couché : la pièce est allongée sur le plateau (un barreau, un axe). Debout : la position d’impression habituelle.' });
    ui.choix(el, { nom: 'Facettes du tour', obj: e, cle: 'n', options: [[24, '24'], [48, '48'], [72, '72']], aide: 'Plus de facettes : la pièce imprimée est plus ronde, le fichier plus lourd.' });
    ui.curseur(el, { nom: 'Épaisseur de la peau', obj: e, cle: 'peau', min: 0, max: 12, pas: 0.2, unite: 'mm', aide: '0 : pièce pleine. Au-delà, la pièce devient une coque de cette épaisseur, ouverte par le dessous : beaucoup moins de matière et d’heures d’impression. Avec une buse de 0,4 mm, une paroi tient à partir de 0,8 mm (2 passes).' });
    if (!(e.peau > 0)) {
      ui.curseur(el, { nom: 'Évidement sous la base', obj: e, cle: 'creux', min: 0, max: 60, pas: 2, unite: 'mm', aide: 'Un simple creux cylindrique sous la pièce : moins de matière, et de la place pour coller un feutre.' });
      if (e.creux > 0) ui.curseur(el, { nom: 'Profondeur de l’évidement', obj: e, cle: 'prof', min: 1, max: 20, pas: 0.5, unite: 'mm' });
    } else ui.aide(el, 'La peau remplace l’évidement sous la base : la pièce est déjà creuse.');
  };

  A.comprendre = `
<p><b>Le principe.</b> On dessine le <b>profil</b> de la pièce — sa silhouette d’un seul côté de l’axe — puis on le fait tourner d’un tour complet. C’est exactement le geste du <b>tour</b> : la pièce tourne, l’outil avance et creuse le profil.</p>
<p><b>Cinq façons de tracer un segment</b>, comme dans l’esquisse d’un logiciel de CAO : la <b>droite</b> (le plus simple, et la seule qui accepte un congé à ses sommets) ; l’<b>arc de cercle</b>, réglé par son <b>bombé</b> — la flèche entre la corde et l’arc ; le <b>demi-cercle</b>, qui reste exactement un demi-cercle même quand on bouge les points (une bille, un tore, un bec de gouge) ; l’<b>arc par 3 points</b>, qui passe par un point qu’on attrape à la souris — c’est la façon la plus naturelle de relever un arc sur un dessin ; la <b>spline</b>, une courbe douce qui passe par les points et se raccorde sans cassure.</p>
<p><b>La différence avec une courbe NURBS.</b> Ici le profil <b>passe par les points</b> : chaque point est une cote de la pièce, qu’on peut lire et noter sur un dessin. Une courbe NURBS, elle, est seulement <i>attirée</i> par ses points : plus douce, mais impossible à coter directement.</p>
<p><b>L’axe.</b> On choisit autour de quel axe le profil tourne : <b>vertical</b> (la pièce est debout, position d’impression habituelle) ou <b>couché</b> en X ou en Y (un barreau, un arbre, un rouleau, qu’on posera ensuite comme on veut).</p>
<p><b>La peau.</b> Donner une épaisseur de peau transforme la pièce pleine en <b>coque</b> : la matière ne reste que sur une épaisseur constante, et la pièce s’ouvre par le dessous. Une pièce de jeu creuse pèse trois à cinq fois moins et s’imprime bien plus vite ; une paroi de 1,2 à 2 mm suffit. La pièce reste assez lourde pour tenir sur l’échiquier si la base est épaisse.</p>
<p><b>Ce que ça sait faire.</b> Tout ce qui est <b>de révolution</b> : pieds de table et de chaise, barreaux, boutons, bouchons, poulies, bagues, et les <b>pièces de jeu</b> — pion, tour, fou, dame, roi. Ce qui n’est pas de révolution (le cavalier, un manche) se fait autrement, puis s’ajoute à la pièce tournée.</p>
<p><b>Pour l’impression 3D.</b> Une pièce tournée s’imprime debout, sa base à plat sur le plateau. Attention aux parties qui <b>s’élargissent vers le haut</b> de plus de 45° : elles deviennent des surplombs rouges. Les <b>congés</b> ne sont pas que décoratifs : une arête vive concentre les efforts et casse, un arrondi répartit, et un congé en bas de pièce améliore l’accroche au plateau.</p>
<p class="logiciels"><b>Dans les vrais logiciels :</b> la fonction <i>Révolution</i> de SolidWorks, Fusion 360, FreeCAD ou Inventor, à partir d’une esquisse cotée ; la <i>coque</i> pour la peau.</p>`;

  A.defis = [
    { titre: 'Une pièce de 50 mm', texte: 'Règle le profil pour que la pièce mesure 50 mm de haut (à 1 mm près), avec une base d’au moins 24 mm de diamètre.', ok: (a, e) => a.etanche && Math.abs(a.dims[2] - 50) <= 1 && 2 * e.pts[0].r >= 24 },
    { titre: 'Zéro support', texte: 'Au moins 40 mm de haut et aucune zone rouge : aucun surplomb de plus de 45°.', ok: (a, e) => a.etanche && a.dims[2] >= 40 && a.surplombAire < 20 },
    { titre: 'Une bille parfaite', texte: 'Fais une sphère avec un seul demi-cercle : deux points sur l’axe (rayon 0) et un segment « demi-cercle » entre les deux.', ok: (a, e) => a.etanche && e.pts.length === 2 && e.pts[0].r < 0.01 && e.pts[1].r < 0.01 && (e.pts[1].t === 'demi' || e.pts[1].t === 'arc') },
    { titre: 'Trois fois plus légère', texte: 'Donne une peau de 1,5 mm ou moins à une pièce d’au moins 40 mm, et descends sous le tiers de la matière de la pièce pleine.', ok: (a, e) => a.etanche && e.peau > 0 && e.peau <= 1.5 && a.dims[2] >= 40 }
  ];

  (ME.ateliers = ME.ateliers || []).push(A);
})(globalThis.ME = globalThis.ME || {});
