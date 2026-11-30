/* Model Educ Studio — outils d'édition de maillage, à la manière de Blender.
   Un maillage éditable est fait de sommets v = [[x, y, z], …] et de faces f = [[i, j, k, …], …] :
   des polygones dont les sommets tournent dans le sens inverse des aiguilles d'une montre vus de dehors.
   C'est le format de la « cage » (js/cage.js) des éléments Polygones et Subdivision.
   Chaque outil prend (g, sel, réglages) et rend { g, sel, msg } sans toucher au maillage reçu.
   sel = { mode : 'sommet' | 'arete' | 'face', V : Set de sommets, E : Set de clés 'a_b', F : Set de faces,
           ordre : les sommets dans l'ordre où on les a cliqués (pour Relier). }
   Ce fichier ne connaît ni la page ni la souris : il se teste seul (node _src/essai-edition.js). */
(function (ME) {
  'use strict';
  const Ed = ME.Ed = {};
  const V = ME.V;
  const cle = (a, b) => a < b ? a + '_' + b : b + '_' + a;
  const deCle = k => k.split('_').map(Number);
  const unit = a => V.norm(a);
  Ed.cle = cle; Ed.deCle = deCle;
  Ed.MAX_FACES = 8000;

  const copie = g => ({ v: g.v.map(p => p.slice()), f: g.f.map(f => f.slice()), vifs: (g.vifs || []).slice() });
  const selVide = mode => ({ mode: mode || 'face', V: new Set(), E: new Set(), F: new Set(), ordre: [] });
  const copieSel = s => ({ mode: s.mode, V: new Set(s.V), E: new Set(s.E), F: new Set(s.F), ordre: (s.ordre || []).slice() });
  Ed.copie = copie; Ed.selVide = selVide; Ed.copieSel = copieSel;
  const refus = (g, sel, msg) => ({ g, sel, msg, refus: true });

  /* normale d'un polygone (méthode de Newell, non normée : sa longueur vaut deux fois l'aire) et centre */
  function normale(g, f) {
    const n = [0, 0, 0];
    for (let i = 0; i < f.length; i++) {
      const a = g.v[f[i]], b = g.v[f[(i + 1) % f.length]];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return n;
  }
  const centre = (g, f) => { let c = [0, 0, 0]; for (const i of f) c = V.add(c, g.v[i]); return V.mul(c, 1 / f.length); };
  Ed.normale = (g, fi) => unit(normale(g, g.f[fi]));
  Ed.centre = (g, fi) => centre(g, g.f[fi]);

  /* demi-arêtes 'a>b' → face ; arêtes 'a_b' → { a, b, faces } */
  function demi(g) { const m = new Map(); g.f.forEach((f, fi) => f.forEach((a, k) => m.set(a + '>' + f[(k + 1) % f.length], fi))); return m; }
  function aretes(g) {
    const m = new Map();
    g.f.forEach((f, fi) => f.forEach((a, k) => {
      const b = f[(k + 1) % f.length], c = cle(a, b); let e = m.get(c);
      if (!e) { e = { a: Math.min(a, b), b: Math.max(a, b), faces: [] }; m.set(c, e); }
      e.faces.push(fi);
    }));
    return m;
  }
  Ed.aretes = aretes; Ed.demi = demi;

  /* La sélection complète : en mode Sommets, une arête est choisie si ses deux bouts le sont, une face si tous
     ses sommets le sont ; en mode Arêtes, une face si toutes ses arêtes le sont ; en mode Faces, tout ce qui la borde. */
  Ed.deriver = function (g, s) {
    const nv = g.v.length, Vs = new Set(), Es = new Set(), Fs = new Set(), A = aretes(g);
    if (s.mode === 'sommet') {
      for (const i of s.V) if (i < nv) Vs.add(i);
      for (const [k, e] of A) if (Vs.has(e.a) && Vs.has(e.b)) Es.add(k);
      g.f.forEach((f, fi) => { if (f.every(i => Vs.has(i))) Fs.add(fi); });
    } else if (s.mode === 'arete') {
      for (const k of s.E) { const e = A.get(k); if (e) { Es.add(k); Vs.add(e.a); Vs.add(e.b); } }
      g.f.forEach((f, fi) => { if (f.every((a, k) => Es.has(cle(a, f[(k + 1) % f.length])))) Fs.add(fi); });
    } else {
      for (const fi of s.F) if (fi < g.f.length) { Fs.add(fi); const f = g.f[fi]; f.forEach((a, k) => { Vs.add(a); Es.add(cle(a, f[(k + 1) % f.length])); }); }
    }
    return { V: Vs, E: Es, F: Fs, A };
  };
  Ed.changerMode = function (g, s, mode) {
    const d = Ed.deriver(g, s), n = selVide(mode);
    if (mode === 'sommet') d.V.forEach(i => n.V.add(i)); else if (mode === 'arete') d.E.forEach(k => n.E.add(k)); else d.F.forEach(f => n.F.add(f));
    n.ordre = (s.ordre || []).filter(i => d.V.has(i));
    return n;
  };
  Ed.tout = function (g, mode) {
    const s = selVide(mode);
    if (mode === 'sommet') g.v.forEach((_, i) => s.V.add(i)); else if (mode === 'arete') aretes(g).forEach((_, k) => s.E.add(k)); else g.f.forEach((_, i) => s.F.add(i));
    return s;
  };
  Ed.compte = s => s.mode === 'sommet' ? s.V.size : s.mode === 'arete' ? s.E.size : s.F.size;

  /* ---------- nettoyer et renuméroter ----------
     Après une opération : sommets répétés dans une face, allers-retours a → b → a, faces de moins de 3 sommets,
     faces en double ou collées dos à dos, sommets qui ne servent plus. La sélection suit la renumérotation. */
  function canon(f) { let m = 0; for (let i = 1; i < f.length; i++) if (f[i] < f[m]) m = i; const r = []; for (let i = 0; i < f.length; i++) r.push(f[(m + i) % f.length]); return r.join(','); }
  function compacter(g, sel) {
    const faces = [], origine = [];
    g.f.forEach((f0, fi) => {
      const f = [];
      for (const i of f0) if (f[f.length - 1] !== i) f.push(i);
      while (f.length > 1 && f[0] === f[f.length - 1]) f.pop();
      for (let tour = 0; tour < 50 && f.length >= 3; tour++) {
        const n = f.length; let k = -1;
        for (let i = 0; i < n; i++) if (f[(i + n - 1) % n] === f[(i + 1) % n]) { k = i; break; }
        if (k < 0) break;
        const j = (k + 1) % n; if (j > k) { f.splice(j, 1); f.splice(k, 1); } else { f.splice(k, 1); f.splice(j, 1); }
      }
      if (f.length >= 3) { faces.push(f); origine.push(fi); }
    });
    const cles = faces.map(canon), inv = faces.map(f => canon(f.slice().reverse())), presentes = new Set(cles);
    const vues = new Set(), f2 = [], o2 = [];
    faces.forEach((f, i) => {
      if (presentes.has(inv[i])) return;               // deux faces collées dos à dos : elles s'annulent
      if (vues.has(cles[i])) return; vues.add(cles[i]); f2.push(f); o2.push(origine[i]);
    });
    const map = new Int32Array(g.v.length).fill(-1), v = [];
    for (const f of f2) for (const i of f) if (map[i] < 0) { map[i] = v.length; v.push(g.v[i]); }
    const nf = f2.map(f => f.map(i => map[i])), existe = new Set();
    nf.forEach(f => f.forEach((a, k) => existe.add(cle(a, f[(k + 1) % f.length]))));
    const g2 = { v, f: nf, vifs: [] };
    for (const k of g.vifs || []) { const [a, b] = deCle(k); if (map[a] >= 0 && map[b] >= 0) { const c = cle(map[a], map[b]); if (existe.has(c)) g2.vifs.push(c); } }
    let s2 = null;
    if (sel) {
      s2 = selVide(sel.mode); const mapF = new Map(); o2.forEach((fi, i) => { if (!mapF.has(fi)) mapF.set(fi, i); });
      for (const i of sel.V) if (map[i] >= 0) s2.V.add(map[i]);
      for (const k of sel.E) { const [a, b] = deCle(k); if (map[a] >= 0 && map[b] >= 0) { const c = cle(map[a], map[b]); if (existe.has(c)) s2.E.add(c); } }
      for (const fi of sel.F) if (mapF.has(fi)) s2.F.add(mapF.get(fi));
      s2.ordre = (sel.ordre || []).filter(i => map[i] >= 0).map(i => map[i]);
    }
    return { g: g2, sel: s2 };
  }
  Ed.compacter = compacter;

  /* insère des sommets sur des arêtes : ins = 'a>b' → [sommets rangés de a vers b] */
  function insererSurAretes(g, ins) {
    g.f = g.f.map(f => {
      const r = [], n = f.length;
      for (let k = 0; k < n; k++) {
        const a = f[k], b = f[(k + 1) % n]; r.push(a);
        const l = ins.get(a + '>' + b);
        if (l) r.push(...l); else { const m = ins.get(b + '>' + a); if (m) for (let j = m.length - 1; j >= 0; j--) r.push(m[j]); }
      }
      return r;
    });
  }
  /* coupe en deux la face qui contient les sommets u et v : -1 aucune face, -2 déjà reliés par une arête */
  function couperFaceEntre(g, u, v) {
    let deja = false;
    for (let fi = g.f.length - 1; fi >= 0; fi--) {
      const f = g.f[fi], i = f.indexOf(u), j = f.indexOf(v), n = f.length;
      if (i < 0 || j < 0) continue;
      if ((i + 1) % n === j || (j + 1) % n === i) { deja = true; continue; }
      const f1 = [], f2 = [];
      for (let k = i; ; k = (k + 1) % n) { f1.push(f[k]); if (k === j) break; }
      for (let k = j; ; k = (k + 1) % n) { f2.push(f[k]); if (k === i) break; }
      g.f[fi] = f1; g.f.push(f2); return fi;
    }
    return deja ? -2 : -1;
  }
  /* fermer des boucles de bord : depart = sommet → [sommets suivants] ; rend des polygones */
  function boucles(depart, maxi) {
    const res = [];
    for (const s0 of [...depart.keys()]) while (depart.get(s0) && depart.get(s0).length) {
      const tour = [s0]; let x = depart.get(s0).pop(), ok = false;
      while (tour.length <= (maxi || 500)) { if (x === s0) { ok = true; break; } tour.push(x); const l = depart.get(x); if (!l || !l.length) break; x = l.pop(); }
      if (ok && tour.length >= 3) res.push(tour);
    }
    return res;
  }
  /* le bord d'un groupe de faces, s'il forme une seule boucle simple (sinon null) */
  function contourDe(g, ensemble) {
    const H = new Set(); for (const fi of ensemble) { const f = g.f[fi]; f.forEach((a, k) => H.add(a + '>' + f[(k + 1) % f.length])); }
    const suiv = new Map(); let n = 0;
    for (const key of H) { const [a, b] = key.split('>').map(Number); if (!H.has(b + '>' + a)) { if (suiv.has(a)) return null; suiv.set(a, b); n++; } }
    if (!n) return null;
    const a0 = suiv.keys().next().value, bcl = [a0]; let x = suiv.get(a0);
    while (x !== a0) { if (x === undefined || bcl.length > n) return null; bcl.push(x); x = suiv.get(x); }
    return bcl.length === n ? bcl : null;
  }

  /* ---------- Extruder (E) ----------
     Faces : la région choisie avance le long de sa normale moyenne ; des faces de côté la relient à son ancien bord.
     Arêtes : seulement sur un bord ouvert ; chaque arête tire une nouvelle face derrière elle. */
  Ed.extruderFaces = function (g0, s0, d, dir) {   // dir : une direction imposée (axe X, Y ou Z) au lieu de la normale
    const g = copie(g0), D = Ed.deriver(g, s0), F = D.F;
    if (!F.size) return refus(g0, s0, 'Choisis d’abord une ou plusieurs faces à extruder.');
    let N = [0, 0, 0]; for (const fi of F) N = V.add(N, normale(g, g.f[fi]));
    N = dir ? unit(dir) : V.len(N) > 1e-12 ? unit(N) : unit(normale(g, g.f[[...F][0]]));
    const H = demi(g), bord = [];
    for (const fi of F) { const f = g.f[fi]; f.forEach((a, k) => { const b = f[(k + 1) % f.length], t = H.get(b + '>' + a); if (t === undefined || !F.has(t)) bord.push([a, b]); }); }
    const copieDe = new Map();
    for (const fi of F) for (const i of g.f[fi]) if (!copieDe.has(i)) { copieDe.set(i, g.v.length); g.v.push(V.add(g.v[i], V.mul(N, d))); }
    for (const fi of F) g.f[fi] = g.f[fi].map(i => copieDe.get(i));
    for (const [a, b] of bord) g.f.push([a, b, copieDe.get(b), copieDe.get(a)]);
    const s = selVide('face'); F.forEach(fi => s.F.add(fi));
    const r = compacter(g, s); r.normale = N; return r;
  };
  Ed.normaleRegion = function (g, s0) {
    const D = Ed.deriver(g, s0); let N = [0, 0, 0];
    for (const fi of D.F) N = V.add(N, normale(g, g.f[fi]));
    return V.len(N) > 1e-12 ? unit(N) : null;
  };
  Ed.extruderAretes = function (g0, s0, vec) {
    const g = copie(g0), D = Ed.deriver(g, s0), bord = [];
    for (const k of D.E) {
      const e = D.A.get(k); if (!e || e.faces.length !== 1) continue;
      const f = g.f[e.faces[0]], i = f.indexOf(e.a);
      bord.push(f[(i + 1) % f.length] === e.b ? [e.a, e.b] : [e.b, e.a]);
    }
    if (!bord.length) return refus(g0, s0, 'On n’extrude une arête que sur un bord ouvert (le contour d’un plan, d’un trou). Sur un volume fermé, extrude des faces (mode Faces).');
    const copieDe = new Map(), nc = i => { if (!copieDe.has(i)) { copieDe.set(i, g.v.length); g.v.push(V.add(g.v[i], vec)); } return copieDe.get(i); };
    const s = selVide('arete');
    for (const [a, b] of bord) { const a2 = nc(a), b2 = nc(b); g.f.push([b, a, a2, b2]); s.E.add(cle(a2, b2)); }
    return compacter(g, s);
  };

  /* ---------- Insérer une face (I) ----------
     Le bord de la région se resserre vers l'intérieur à la distance « épaisseur » de l'ancien bord ; un anneau de
     faces relie l'ancien et le nouveau bord. « Profondeur » enfonce (ou sort) la région. */
  Ed.inserer = function (g0, s0, ep, prof, individuel) {
    const g = copie(g0), D = Ed.deriver(g, s0);
    if (!D.F.size) return refus(g0, s0, 'Choisis d’abord une ou plusieurs faces.');
    ep = Math.max(0, ep || 0); prof = prof || 0;
    const regions = individuel ? [...D.F].map(fi => new Set([fi])) : [D.F], H = demi(g);
    for (const R of regions) {
      let N = [0, 0, 0]; for (const fi of R) N = V.add(N, normale(g, g.f[fi])); N = V.len(N) > 1e-12 ? unit(N) : [0, 0, 1];
      const bord = [];
      for (const fi of R) { const f = g.f[fi]; f.forEach((a, k) => { const b = f[(k + 1) % f.length], t = H.get(b + '>' + a); if (individuel || t === undefined || !R.has(t)) bord.push([a, b, fi]); }); }
      const sortant = new Map(), entrant = new Map();
      for (const e of bord) { if (!sortant.has(e[0])) sortant.set(e[0], e); if (!entrant.has(e[1])) entrant.set(e[1], e); }
      const nouv = new Map();
      for (const [a, eo] of sortant) {
        const ei = entrant.get(a) || eo, pa = g.v[a];
        const po = unit(V.cross(unit(normale(g, g.f[eo[2]])), V.sub(g.v[eo[1]], pa)));
        const pi = unit(V.cross(unit(normale(g, g.f[ei[2]])), V.sub(pa, g.v[ei[0]])));
        const c = 1 + V.dot(po, pi), off = c > 0.05 ? V.mul(V.add(po, pi), ep / c) : V.mul(po, ep);
        nouv.set(a, g.v.length); g.v.push(V.add(V.add(pa, off), V.mul(N, prof)));
      }
      if (prof && !individuel) { const vus = new Set(); for (const fi of R) for (const i of g.f[fi]) if (!nouv.has(i) && !vus.has(i)) { vus.add(i); g.v[i] = V.add(g.v[i], V.mul(N, prof)); } }
      for (const fi of R) g.f[fi] = g.f[fi].map(i => nouv.has(i) ? nouv.get(i) : i);
      for (const [a, b] of bord) g.f.push([a, b, nouv.get(b), nouv.get(a)]);
    }
    const s = selVide('face'); D.F.forEach(fi => s.F.add(fi));
    return compacter(g, s);
  };

  /* ---------- Couper en boucle (Ctrl R) ----------
     Depuis une arête, on traverse les faces à 4 côtés par l'arête d'en face : c'est l'« anneau ». Chaque arête de
     l'anneau reçoit des sommets, reliés d'une face à l'autre : une nouvelle boucle d'arêtes fait le tour. */
  Ed.anneau = function (g, k0) {
    const A = aretes(g), e0 = A.get(k0); if (!e0) return null;
    const ars = [{ s: e0.a, e: e0.b }], quads = [], vus = new Set(); let ferme = false;
    const marcher = (fi, s, e) => {
      while (fi !== undefined && !vus.has(fi)) {
        vus.add(fi); const f = g.f[fi]; if (f.length !== 4) return;
        let k = -1; for (let i = 0; i < 4; i++) { const x = f[i], y = f[(i + 1) % 4]; if ((x === s && y === e) || (x === e && y === s)) { k = i; break; } }
        if (k < 0) return;
        const s2 = f[k] === s ? f[(k + 3) % 4] : f[(k + 2) % 4], e2 = f[k] === s ? f[(k + 2) % 4] : f[(k + 3) % 4];
        quads.push({ fi, s, e, s2, e2 });
        if (cle(s2, e2) === k0) { ferme = true; return; }
        ars.push({ s: s2, e: e2 });
        const ae = A.get(cle(s2, e2)); fi = ae.faces.find(x => x !== fi); s = s2; e = e2;
      }
    };
    marcher(e0.faces[0], e0.a, e0.b);
    if (!ferme && e0.faces.length > 1) marcher(e0.faces[1], e0.a, e0.b);
    return quads.length ? { aretes: ars, quads, ferme } : null;
  };
  const positionsCoupes = (coupes, frac) => coupes === 1 ? [Math.min(0.98, Math.max(0.02, frac))] : Array.from({ length: coupes }, (_, j) => (j + 1) / (coupes + 1));
  /* l'aperçu (des segments à dessiner) sans toucher au maillage */
  Ed.apercuBoucle = function (g, k0, coupes, frac) {
    const R = Ed.anneau(g, k0); if (!R) return null;
    const ts = positionsCoupes(coupes, frac), seg = [];
    for (const q of R.quads) for (const t of ts) seg.push(...V.lerp(g.v[q.s], g.v[q.e], t), ...V.lerp(g.v[q.s2], g.v[q.e2], t));
    return seg;
  };
  Ed.couperBoucle = function (g0, s0, k0, coupes, frac) {
    const g = copie(g0), R = Ed.anneau(g, k0);
    if (!R) return refus(g0, s0, 'Pas de boucle ici : la coupe traverse des faces à 4 côtés. Vise une arête d’une face à 4 côtés.');
    coupes = Math.max(1, Math.min(20, coupes | 0));
    const ts = positionsCoupes(coupes, frac), nouveaux = new Map();
    for (const a of R.aretes) nouveaux.set(a.s + '>' + a.e, ts.map(t => { g.v.push(V.lerp(g.v[a.s], g.v[a.e], t)); return g.v.length - 1; }));
    insererSurAretes(g, nouveaux);
    const s = selVide('arete');
    for (const q of R.quads) {
      const l1 = nouveaux.get(q.s + '>' + q.e), l2 = nouveaux.get(q.s2 + '>' + q.e2) || nouveaux.get(q.s + '>' + q.e);
      for (let j = 0; j < coupes; j++) { couperFaceEntre(g, l1[j], l2[j]); s.E.add(cle(l1[j], l2[j])); }
    }
    return compacter(g, s);
  };

  /* ---------- Biseauter (Ctrl B) ----------
     Chaque arête choisie est remplacée par une bande de faces de largeur « largeur » (mesurée le long des arêtes
     voisines). Avec plusieurs segments, la bande s'arrondit en quart de cercle. Aux coins, un petit polygone bouche. */
  Ed.biseauter = function (g0, s0, largeur, segments) {
    const g = copie(g0), D = Ed.deriver(g, s0), A = D.A, H = demi(g), Eb = new Set(); let ignores = 0;
    for (const k of D.E) { const e = A.get(k); if (e && e.faces.length === 2 && H.has(e.a + '>' + e.b) && H.has(e.b + '>' + e.a)) Eb.add(k); else ignores++; }
    if (!Eb.size) return refus(g0, s0, 'Choisis les arêtes à biseauter (ou des faces : leurs arêtes le seront). Chaque arête doit séparer deux faces.');
    const bv = new Set(); for (const k of Eb) { const [a, b] = deCle(k); bv.add(a); bv.add(b); }
    let mini = Infinity; for (const e of A.values()) if (bv.has(e.a) || bv.has(e.b)) mini = Math.min(mini, V.len(V.sub(g.v[e.a], g.v[e.b])));
    let w = Math.max(0, largeur || 0), limite = false; if (w > 0.49 * mini) { w = 0.49 * mini; limite = true; }
    segments = Math.max(1, Math.min(8, segments | 0));
    const n0 = g.v.length, memo = new Map();
    const nouveau = (k, p) => { let i = memo.get(k); if (i === undefined) { i = g.v.length; g.v.push(p); memo.set(k, i); } return i; };
    const u = (a, x) => unit(V.sub(g.v[x], g.v[a]));
    const glisse = (a, x) => nouveau('s' + a + '>' + x, V.add(g.v[a], V.mul(u(a, x), w)));
    const coins = new Map();
    const nf = g.f.map((f, fi) => {
      const r = [], n = f.length;
      f.forEach((a, k) => {
        if (!bv.has(a)) { r.push(a); return; }
        const prev = f[(k + n - 1) % n], next = f[(k + 1) % n], ein = Eb.has(cle(prev, a)), eout = Eb.has(cle(a, next));
        const L = ein && eout ? [nouveau('c' + fi + ':' + a, V.add(g.v[a], V.add(V.mul(u(a, prev), w), V.mul(u(a, next), w))))]
          : ein ? [glisse(a, next)] : eout ? [glisse(a, prev)] : [glisse(a, prev), glisse(a, next)];
        coins.set(fi + ':' + a, L); r.push(...L);
      });
      return r;
    });
    const arc = (p0, p1, c, t) => { const C = V.sub(V.add(p0, p1), c), th = t * Math.PI / 2; return V.add(C, V.add(V.mul(V.sub(p0, C), Math.cos(th)), V.mul(V.sub(p1, C), Math.sin(th)))); };
    const bout = (k, a, q0, q1) => { const l = [q0]; for (let j = 1; j < segments; j++) l.push(nouveau('a' + k + ':' + a + ':' + j, arc(g.v[q0], g.v[q1], g.v[a], j / segments))); l.push(q1); return l; };
    const sel = selVide('face');
    for (const k of Eb) {
      const e = A.get(k), a = e.a, b = e.b, F = H.get(a + '>' + b), G = H.get(b + '>' + a);
      const Pa = bout(k, a, coins.get(F + ':' + a)[0], coins.get(G + ':' + a)[0]), Pb = bout(k, b, coins.get(F + ':' + b)[0], coins.get(G + ':' + b)[0]);
      for (let j = 0; j < segments; j++) { sel.F.add(nf.length); nf.push([Pb[j], Pa[j], Pa[j + 1], Pb[j + 1]]); }
    }
    /* les coins : les bords restés ouverts entre sommets neufs forment de petits trous, qu'on bouche */
    const H2 = new Set(); nf.forEach(f => f.forEach((a, k) => H2.add(a + '>' + f[(k + 1) % f.length])));
    const depart = new Map();
    for (const key of H2) { const [a, b] = key.split('>').map(Number); if (a >= n0 && b >= n0 && !H2.has(b + '>' + a)) { if (!depart.has(b)) depart.set(b, []); depart.get(b).push(a); } }
    for (const t of boucles(depart, 200)) {
      if (t.length <= 4) { nf.push(t); continue; }
      let c = [0, 0, 0]; for (const i of t) c = V.add(c, g.v[i]); const ci = g.v.length; g.v.push(V.mul(c, 1 / t.length));
      for (let i = 0; i < t.length; i++) nf.push([t[i], t[(i + 1) % t.length], ci]);
    }
    g.f = nf;
    const r = compacter(g, sel);
    if (limite) r.msg = 'Largeur ramenée à ' + (Math.round(w * 100) / 100).toString().replace('.', ',') + ' mm : au-delà, les faces se chevaucheraient.';
    if (ignores) r.msg = (r.msg ? r.msg + ' ' : '') + ignores + ' arête(s) au bord d’un trou ignorée(s).';
    r.largeur = w; return r;
  };

  /* ---------- Remplir (F) ----------
     Les sommets choisis bordent un trou : on le bouche. Sinon, avec 3 sommets ou plus, on crée une face qui les relie. */
  Ed.remplir = function (g0, s0) {
    const g = copie(g0), D = Ed.deriver(g, s0), H = demi(g);
    if (D.V.size < 3) return refus(g0, s0, 'Choisis au moins 3 sommets, ou les arêtes du bord d’un trou.');
    const depart = new Map();
    for (const key of H.keys()) { const [a, b] = key.split('>').map(Number); if (!H.has(b + '>' + a) && D.V.has(a) && D.V.has(b)) { if (!depart.has(b)) depart.set(b, []); depart.get(b).push(a); } }
    const ajout = boucles(depart, 1000), s = selVide('face');
    if (!ajout.length) {
      const pts = [...D.V];
      if (g.f.some(f => f.length === pts.length && f.every(i => D.V.has(i)))) return refus(g0, s0, 'Ces sommets bordent déjà une face : il n’y a pas de trou à boucher ici.');
      let c = [0, 0, 0]; for (const i of pts) c = V.add(c, g.v[i]); c = V.mul(c, 1 / pts.length);
      let loin = pts[0]; for (const i of pts) if (V.len(V.sub(g.v[i], c)) > V.len(V.sub(g.v[loin], c))) loin = i;
      const d1 = V.sub(g.v[loin], c); let n = [0, 0, 0];
      for (const i of pts) { const x = V.cross(d1, V.sub(g.v[i], c)); if (V.len(x) > V.len(n)) n = x; }
      if (V.len(n) < 1e-12) return refus(g0, s0, 'Ces sommets sont alignés : ils ne bordent aucune surface.');
      n = unit(n); const e1 = unit(d1), e2 = V.cross(n, e1), ang = i => Math.atan2(V.dot(V.sub(g.v[i], c), e2), V.dot(V.sub(g.v[i], c), e1));
      pts.sort((i, j) => ang(i) - ang(j));
      /* le sens : celui qui fait jumeler les arêtes déjà présentes ; sinon, normale tournée vers l'extérieur */
      let pour = 0, contre = 0;
      pts.forEach((a, k) => { const b = pts[(k + 1) % pts.length]; if (H.has(a + '>' + b)) contre++; if (H.has(b + '>' + a)) pour++; });
      let retourner = contre > pour;
      if (contre === pour) { let m = [0, 0, 0]; for (const p of g.v) m = V.add(m, p); m = V.mul(m, 1 / g.v.length); retourner = V.dot(normale(g, pts), V.sub(c, m)) < 0; }
      ajout.push(retourner ? pts.reverse() : pts);
    }
    for (const f of ajout) { s.F.add(g.f.length); g.f.push(f); }
    const r = compacter(g, s); if (ajout.length > 1) r.msg = ajout.length + ' trous bouchés.'; return r;
  };

  /* ---------- Relier (J) : une arête entre deux sommets d'une même face, dans l'ordre des clics ---------- */
  Ed.relier = function (g0, s0) {
    const g = copie(g0), d = Ed.deriver(g, s0), ordre = (s0.ordre || []).filter(i => d.V.has(i));
    const liste = ordre.length >= 2 ? ordre : [...d.V];
    if (liste.length < 2) return refus(g0, s0, 'Choisis deux sommets d’une même face : clique le premier, puis Maj + clic sur le second.');
    let n = 0, deja = 0;
    const s = selVide('arete');
    for (let i = 0; i + 1 < liste.length; i++) { const r = couperFaceEntre(g, liste[i], liste[i + 1]); if (r >= 0) { n++; s.E.add(cle(liste[i], liste[i + 1])); } else if (r === -2) deja++; }
    if (!n) return refus(g0, s0, deja ? 'Ces sommets sont déjà reliés par une arête.' : 'Ces sommets ne sont pas sur une même face : Relier coupe une face en deux.');
    return compacter(g, s);
  };

  /* ---------- Couteau (K) ----------
     points : [{ type: 'v', v } | { type: 'e', a, b, t }, …] posés sur des sommets ou des arêtes, dans l'ordre.
     Entre deux points, on suit la surface face après face, dans le plan qui contient la ligne tracée et la
     direction du regard dv : on coupe ce qu'on voit, comme avec un vrai couteau. */
  Ed.posPoint = (g, p) => p.type === 'v' ? g.v[p.v].slice() : V.lerp(g.v[p.a], g.v[p.b], p.t);
  function surFace(f, p) {
    if (p.type === 'v') return f.includes(p.v);
    const n = f.length; for (let k = 0; k < n; k++) { const x = f[k], y = f[(k + 1) % n]; if ((x === p.a && y === p.b) || (x === p.b && y === p.a)) return true; } return false;
  }
  function memePoint(p, q) {
    if (p.type === 'v' && q.type === 'v') return p.v === q.v;
    if (p.type === 'e' && q.type === 'e') return (p.a === q.a && p.b === q.b && Math.abs(p.t - q.t) < 1e-6) || (p.a === q.b && p.b === q.a && Math.abs(p.t - (1 - q.t)) < 1e-6);
    return false;
  }
  function chemin(g, A, p0, p1, dv) {
    const P0 = Ed.posPoint(g, p0), P1 = Ed.posPoint(g, p1), dir = V.sub(P1, P0), nn = V.cross(dir, dv);
    if (V.len(nn) < 1e-9) return null;
    const n = unit(nn), dperp = V.sub(dir, V.mul(dv, V.dot(dir, dv))), L2 = V.dot(dperp, dperp), eps = 1e-7 * (1 + V.len(dir));
    const facesDe = p => p.type === 'v' ? g.f.map((f, i) => f.includes(p.v) ? i : -1).filter(i => i >= 0) : ((A.get(cle(p.a, p.b)) || { faces: [] }).faces);
    for (const fi of facesDe(p0)) if (surFace(g.f[fi], p1)) return [{ fi, de: p0, vers: p1 }];
    for (const fi0 of facesDe(p0)) {
      const etapes = [], vus = new Set(); let fi = fi0, cur = p0, curP = P0;
      for (let pas = 0; pas < 600; pas++) {
        if (vus.has(fi)) break; vus.add(fi);
        const f = g.f[fi];
        if (pas > 0 && surFace(f, p1)) { etapes.push({ fi, de: cur, vers: p1 }); return etapes; }
        let suiv = null, best = Infinity;
        const N = f.length, dist = i => V.dot(V.sub(g.v[i], P0), n);
        for (let k = 0; k < N; k++) {
          const x = f[k], y = f[(k + 1) % N], dx = dist(x), dy = dist(y); let c = null;
          if (Math.abs(dx) < eps) c = { type: 'v', v: x }; else if (Math.abs(dy) >= eps && dx * dy < 0) c = { type: 'e', a: x, b: y, t: dx / (dx - dy) };
          if (!c || memePoint(c, cur)) continue;
          const cp = Ed.posPoint(g, c), sv = V.dot(V.sub(cp, curP), dperp);
          if (sv > 1e-9 && sv < best && V.dot(V.sub(cp, P0), dperp) <= L2 * (1 + 1e-6)) { best = sv; suiv = c; }
        }
        if (!suiv) break;
        etapes.push({ fi, de: cur, vers: suiv });
        if (suiv.type === 'v') { const l = facesDe(suiv).filter(x => !vus.has(x)); if (!l.length) break; fi = l[0]; }
        else { const ae = A.get(cle(suiv.a, suiv.b)); fi = ae.faces.find(x => x !== fi); if (fi === undefined) break; }
        cur = suiv; curP = Ed.posPoint(g, suiv);
      }
    }
    return null;
  }
  Ed.couteau = function (g0, s0, pts, dv) {
    const g = copie(g0), A = aretes(g), etapes = [];
    if (pts.length < 2) return refus(g0, s0, 'Le couteau a besoin d’au moins deux points.');
    for (let i = 0; i + 1 < pts.length; i++) {
      if (memePoint(pts[i], pts[i + 1])) continue;
      const c = chemin(g, A, pts[i], pts[i + 1], unit(dv));
      if (!c) return refus(g0, s0, 'Le couteau n’a pas trouvé de chemin sur la surface entre les points ' + (i + 1) + ' et ' + (i + 2) + '. Pose les points sur des arêtes visibles.');
      etapes.push(...c);
    }
    const surArete = new Map();
    const idDe = p => {
      if (p.type === 'v') return p.v;
      let a = p.a, b = p.b, t = p.t; if (a > b) { [a, b] = [b, a]; t = 1 - t; }
      if (t < 1e-6) return a; if (t > 1 - 1e-6) return b;
      const k = a + '>' + b; let l = surArete.get(k); if (!l) { l = []; surArete.set(k, l); }
      let x = l.find(o => Math.abs(o.t - t) < 1e-6); if (!x) { x = { t, id: g.v.length }; g.v.push(V.lerp(g.v[a], g.v[b], t)); l.push(x); }
      return x.id;
    };
    const paires = etapes.map(e => [idDe(e.de), idDe(e.vers)]), ins = new Map();
    for (const [k, l] of surArete) { l.sort((x, y) => x.t - y.t); ins.set(k, l.map(o => o.id)); }
    insererSurAretes(g, ins);
    const s = selVide('arete'); let n = 0;
    for (const [u, v] of paires) { if (u === v) continue; const r = couperFaceEntre(g, u, v); if (r >= 0 || r === -2) { s.E.add(cle(u, v)); if (r >= 0) n++; } }
    if (!n && !ins.size) return refus(g0, s0, 'Le couteau n’a rien coupé.');
    return compacter(g, s);
  };

  /* ---------- Dissoudre (Ctrl X) ----------
     Faces : les faces voisines choisies n'en font plus qu'une. Arêtes : l'arête disparaît, ses deux faces se
     réunissent. Sommets : le sommet disparaît, les faces qui l'entouraient se réunissent. */
  function oterSommetDeuxAretes(g, v) {
    const voisins = new Set(), faces = [];
    g.f.forEach((f, fi) => { const k = f.indexOf(v); if (k >= 0) { faces.push(fi); voisins.add(f[(k + 1) % f.length]); voisins.add(f[(k + f.length - 1) % f.length]); } });
    if (voisins.size !== 2 || faces.some(fi => g.f[fi].length <= 3)) return false;
    for (const fi of faces) g.f[fi] = g.f[fi].filter(i => i !== v);
    return true;
  }
  function reunir(g, groupe) { // remplace un groupe de faces voisines par une seule ; rend son numéro ou -1
    if (groupe.length < 2) return -1;
    const b = contourDe(g, groupe); if (!b || b.length < 3) return -1;
    const garde = Math.min(...groupe); for (const fi of groupe) if (fi !== garde) g.f[fi] = [];
    g.f[garde] = b; return garde;
  }
  Ed.dissoudre = function (g0, s0) {
    const g = copie(g0), D = Ed.deriver(g, s0), s = selVide(s0.mode); let n = 0;
    if (s0.mode === 'face') {
      const reste = new Set(D.F), H = demi(g);
      while (reste.size) {
        const f0 = reste.values().next().value, grp = [f0], pile = [f0]; reste.delete(f0);
        while (pile.length) { const fi = pile.pop(), f = g.f[fi]; f.forEach((a, k) => { const t = H.get(f[(k + 1) % f.length] + '>' + a); if (t !== undefined && reste.has(t)) { reste.delete(t); grp.push(t); pile.push(t); } }); }
        const r = reunir(g, grp); if (r >= 0) { n++; s.F.add(r); }
      }
    } else if (s0.mode === 'arete') {
      const par = g.f.map((_, i) => i), rac = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, bouts = new Set();
      for (const k of D.E) { const e = D.A.get(k); if (e && e.faces.length === 2 && e.faces[0] !== e.faces[1]) { par[rac(e.faces[0])] = rac(e.faces[1]); bouts.add(e.a); bouts.add(e.b); } }
      const grp = new Map(); g.f.forEach((_, i) => { const r = rac(i); if (!grp.has(r)) grp.set(r, []); grp.get(r).push(i); });
      for (const l of grp.values()) if (l.length > 1 && reunir(g, l) >= 0) n++;
      for (const v of bouts) oterSommetDeuxAretes(g, v);
    } else {
      for (const v of D.V) {
        if (oterSommetDeuxAretes(g, v)) { n++; continue; }
        const grp = []; g.f.forEach((f, fi) => { if (f.includes(v)) grp.push(fi); });
        const b = contourDe(g, grp); if (!b || b.includes(v)) continue;
        if (reunir(g, grp) >= 0) n++;
      }
    }
    if (!n) return refus(g0, s0, s0.mode === 'face' ? 'Choisis au moins deux faces voisines à réunir.' : s0.mode === 'arete' ? 'Choisis des arêtes qui séparent deux faces.' : 'Ces sommets ne peuvent pas disparaître sans ouvrir la surface.');
    g.f = g.f.filter(f => f.length);
    return compacter(g, s0.mode === 'face' ? s : selVide(s0.mode));
  };

  /* ---------- Fusionner (M) ----------
     comment : 'centre' (au milieu), 'premier', 'dernier' (sur le premier ou le dernier sommet cliqué),
     'distance' (réunir les sommets plus proches que seuil). */
  Ed.fusionner = function (g0, s0, comment, seuil) {
    const g = copie(g0), D = Ed.deriver(g, s0), liste = [...D.V], map = g.v.map((_, i) => i); let n = 0;
    if (comment === 'distance') {
      const cand = liste.length >= 2 ? liste : g.v.map((_, i) => i), h = Math.max(1e-6, seuil || 0.01), grille = new Map();
      for (const i of cand) {
        const p = g.v[i], c = [Math.floor(p[0] / h), Math.floor(p[1] / h), Math.floor(p[2] / h)]; let cible = -1;
        for (let dx = -1; dx <= 1 && cible < 0; dx++) for (let dy = -1; dy <= 1 && cible < 0; dy++) for (let dz = -1; dz <= 1 && cible < 0; dz++)
          for (const j of grille.get((c[0] + dx) + ',' + (c[1] + dy) + ',' + (c[2] + dz)) || []) if (V.len(V.sub(g.v[j], p)) <= h) { cible = j; break; }
        if (cible >= 0) { map[i] = cible; n++; } else { const k = c.join(','); if (!grille.has(k)) grille.set(k, []); grille.get(k).push(i); }
      }
    } else {
      if (liste.length < 2) return refus(g0, s0, 'Choisis au moins deux sommets à fusionner.');
      const ordre = (s0.ordre || []).filter(i => D.V.has(i));
      const cible = comment === 'premier' && ordre.length ? ordre[0] : comment === 'dernier' && ordre.length ? ordre[ordre.length - 1] : liste[0];
      if (comment === 'centre' || !ordre.length) { let c = [0, 0, 0]; for (const i of liste) c = V.add(c, g.v[i]); g.v[cible] = V.mul(c, 1 / liste.length); }
      for (const i of liste) if (i !== cible) { map[i] = cible; n++; }
    }
    if (!n) return refus(g0, s0, comment === 'distance' ? 'Aucun sommet assez proche d’un autre.' : 'Rien à fusionner.');
    g.f = g.f.map(f => f.map(i => map[i]));
    const s = selVide('sommet'); for (const i of liste) s.V.add(map[i]);
    const r = compacter(g, s); r.msg = n + ' sommet' + (n > 1 ? 's' : '') + ' fusionné' + (n > 1 ? 's' : '') + '.'; r.fusionnes = n; return r;
  };
  /* Fusion automatique : après un déplacement, un sommet bougé posé sur un autre se soude à lui. */
  Ed.fusionAuto = function (g0, s0, bouges, seuil) {
    const map = g0.v.map((_, i) => i), B = new Set(bouges); let n = 0;
    for (const i of B) for (let j = 0; j < g0.v.length; j++) if (j !== i && !B.has(j) && V.len(V.sub(g0.v[i], g0.v[j])) <= seuil) { map[i] = j; n++; break; }
    if (!n) return null;
    const g = copie(g0); g.f = g.f.map(f => f.map(i => map[i]));
    const s = copieSel(s0); s.V = new Set([...s0.V].map(i => map[i])); s.ordre = s.ordre.map(i => map[i]);
    const r = compacter(g, s); r.fusionnes = n; return r;
  };

  /* ---------- Supprimer (X) ---------- */
  Ed.supprimer = function (g0, s0, quoi) {
    const g = copie(g0), D = Ed.deriver(g, s0), oter = new Set();
    g.f.forEach((f, fi) => { if (quoi === 'faces' ? D.F.has(fi) : quoi === 'aretes' ? f.some((a, k) => D.E.has(cle(a, f[(k + 1) % f.length]))) : f.some(i => D.V.has(i))) oter.add(fi); });
    if (!oter.size) return refus(g0, s0, 'Rien à supprimer : choisis d’abord des éléments.');
    g.f = g.f.filter((_, fi) => !oter.has(fi));
    if (!g.f.length) return refus(g0, s0, 'Le maillage serait vide : suppression annulée.');
    const r = compacter(g, selVide(s0.mode)), n = oter.size;
    r.msg = n + ' face' + (n > 1 ? 's' : '') + ' supprimée' + (n > 1 ? 's' : '') + ' : la surface est ouverte là (Remplir, touche F, la referme).'; return r;
  };

  /* ---------- Recalculer les normales : faces voisines dans le même sens, tournées vers l'extérieur ---------- */
  Ed.orienter = function (g0, s0) {
    const g = copie(g0), A = aretes(g), nt = g.f.length, vu = new Uint8Array(nt), inv = new Uint8Array(nt); let retournees = 0;
    const sens = (fi, a, b) => { const f = g.f[fi], k = f.indexOf(a); return f[(k + 1) % f.length] === b; };
    for (let t0 = 0; t0 < nt; t0++) {
      if (vu[t0]) continue;
      const comp = [t0]; vu[t0] = 1;
      for (let q = 0; q < comp.length; q++) {
        const fi = comp[q], f = g.f[fi];
        f.forEach((a, k) => {
          const b = f[(k + 1) % f.length], e = A.get(cle(a, b)); if (!e || e.faces.length !== 2) return;
          const o = e.faces[0] === fi ? e.faces[1] : e.faces[0]; if (vu[o]) return;
          const memeSens = sens(fi, a, b) === sens(o, a, b);   // deux faces voisines bien orientées parcourent l'arête en sens contraires
          inv[o] = memeSens ? 1 - inv[fi] : inv[fi]; vu[o] = 1; comp.push(o);
        });
      }
      let vol = 0;
      for (const fi of comp) {
        if (inv[fi]) g.f[fi] = g.f[fi].slice().reverse();
        const f = g.f[fi], p0 = g.v[f[0]];
        for (let i = 1; i < f.length - 1; i++) vol += V.dot(p0, V.cross(g.v[f[i]], g.v[f[i + 1]])) / 6;
      }
      let nInv = comp.filter(fi => inv[fi]).length;
      if (vol < -1e-9) { for (const fi of comp) g.f[fi] = g.f[fi].slice().reverse(); nInv = comp.length - nInv; }
      retournees += nInv;
    }
    const r = compacter(g, s0 ? copieSel(s0) : null); r.retournees = retournees;
    r.msg = retournees ? retournees + ' face' + (retournees > 1 ? 's' : '') + ' remise' + (retournees > 1 ? 's' : '') + ' à l’endroit.' : 'Toutes les faces étaient déjà tournées vers l’extérieur.';
    return r;
  };

  /* ---------- Glisser (G G) : les rails ----------
     Pour chaque sommet des arêtes choisies, le voisin vers lequel il peut glisser d'un côté (A) et de l'autre (B). */
  Ed.rails = function (g, E) {
    const H = demi(g), adj = new Map(), r = new Map(), dans = new Set();
    for (const k of E) { const [a, b] = deCle(k); dans.add(a); dans.add(b); if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); }
    const vus = new Set(), orient = [];
    for (const s of [...adj.keys()].sort((x, y) => adj.get(x).length - adj.get(y).length)) {
      let x = s;
      for (;;) { const y = adj.get(x).find(w => !vus.has(cle(x, w))); if (y === undefined) break; vus.add(cle(x, y)); orient.push([x, y]); x = y; }
    }
    const pose = (v, cote, w) => { if (w === undefined || dans.has(w)) return; let o = r.get(v); if (!o) { o = {}; r.set(v, o); } if (o[cote] === undefined) o[cote] = w; };
    for (const [x, y] of orient) {
      const F = H.get(x + '>' + y), G = H.get(y + '>' + x);
      if (F !== undefined) { const f = g.f[F], n = f.length, i = f.indexOf(x), j = f.indexOf(y); pose(x, 'A', f[(i + n - 1) % n]); pose(y, 'A', f[(j + 1) % n]); }
      if (G !== undefined) { const f = g.f[G], n = f.length, i = f.indexOf(y), j = f.indexOf(x); pose(y, 'B', f[(i + n - 1) % n]); pose(x, 'B', f[(j + 1) % n]); }
    }
    return r;
  };
  Ed.voisins = function (g, v) { const s = new Set(); for (const f of g.f) { const k = f.indexOf(v); if (k >= 0) { s.add(f[(k + 1) % f.length]); s.add(f[(k + f.length - 1) % f.length]); } } return [...s]; };

  /* ---------- formes de départ ---------- */
  Ed.plan = c => ({ v: [[-c / 2, -c / 2, 0], [c / 2, -c / 2, 0], [c / 2, c / 2, 0], [-c / 2, c / 2, 0]], f: [[0, 1, 2, 3]], vifs: [] });
  Ed.cylindre = function (d, h, n) {
    const v = [], f = [], r = d / 2;
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; v.push([Math.round(r * Math.cos(a) * 1e4) / 1e4, Math.round(r * Math.sin(a) * 1e4) / 1e4, k * h]); }
    const bas = [], haut = []; for (let i = 0; i < n; i++) { bas.push(n - 1 - i); haut.push(n + i); f.push([i, (i + 1) % n, n + (i + 1) % n, n + i]); }
    f.push(bas, haut); return { v, f, vifs: [] };
  };

  /* ---------- d'un volume (triangles) à un maillage éditable (polygones) ----------
     Les triangles voisins posés dans le même plan sont réunis : les deux triangles d'une face de pavé
     redeviennent un carré, l'éventail d'un couvercle de cylindre redevient un disque. */
  Ed.depuisTriangles = function (m) {
    const vf = m.v, nt = m.f.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < vf.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], vf[i]); hi[k] = Math.max(hi[k], vf[i]); }
    const pas = Math.max(1e-9, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1e-6), carte = new Map(), v = [], idx = [];
    for (let i = 0; i < vf.length; i += 3) {
      const k = Math.round(vf[i] / pas) + ',' + Math.round(vf[i + 1] / pas) + ',' + Math.round(vf[i + 2] / pas);
      let id = carte.get(k); if (id === undefined) { id = v.length; carte.set(k, id); v.push([vf[i], vf[i + 1], vf[i + 2]]); }
      idx.push(id);
    }
    const tris = [], nrm = [], dst = [];
    for (let t = 0; t < nt; t++) {
      const a = idx[m.f[t * 3]], b = idx[m.f[t * 3 + 1]], c = idx[m.f[t * 3 + 2]]; if (a === b || b === c || a === c) continue;
      const n = V.cross(V.sub(v[b], v[a]), V.sub(v[c], v[a])); if (V.len(n) < 1e-14) continue;
      const u = unit(n); tris.push([a, b, c]); nrm.push(u); dst.push(V.dot(u, v[a]));
    }
    const H = new Map(); tris.forEach((t, i) => t.forEach((a, k) => H.set(a + '>' + t[(k + 1) % 3], i)));
    const par = tris.map((_, i) => i), rac = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, tol = pas * 50;
    tris.forEach((t, i) => t.forEach((a, k) => { const j = H.get(t[(k + 1) % 3] + '>' + a); if (j !== undefined && j !== i && V.dot(nrm[i], nrm[j]) > 0.99999 && Math.abs(dst[i] - dst[j]) < tol) par[rac(i)] = rac(j); }));
    const grp = new Map(); tris.forEach((_, i) => { const r = rac(i); if (!grp.has(r)) grp.set(r, []); grp.get(r).push(i); });
    const g = { v, f: [], vifs: [] }, tmp = { v, f: tris };
    for (const l of grp.values()) {
      if (l.length === 1) { g.f.push(tris[l[0]].slice()); continue; }
      const b = contourDe(tmp, l);
      if (b && b.length >= 3) g.f.push(b); else for (const i of l) g.f.push(tris[i].slice());
    }
    return compacter(g, null).g;
  };

  /* volume d'un maillage (pour les essais et les messages) */
  Ed.volume = function (g) { let vol = 0; for (const f of g.f) { const p0 = g.v[f[0]]; for (let i = 1; i < f.length - 1; i++) vol += V.dot(p0, V.cross(g.v[f[i]], g.v[f[i + 1]])) / 6; } return vol; };
})(globalThis.ME = globalThis.ME || {});
