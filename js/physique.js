/* Model Educ Studio — les calculs du laboratoire de physique (sans page ni dessin : node _src/essai-physique.js).
   Unités : les maillages sont en millimètres ; les résultats physiques sont en unités SI (kg, N, m, s, Pa),
   sauf mention contraire. Toutes les valeurs de matériaux sont des ordres de grandeur pour l'enseignement. */
(function (ME) {
  'use strict';
  const V = ME.V, P = ME.Phys = {};
  P.g = 9.81; P.rhoAir = 1.225;

  /* ρ masse volumique (kg/m³), E module d'Young (GPa), se limite élastique et sr résistance à la rupture (MPa, en flexion
     ou traction), A allongement à la rupture (%), e coefficient de restitution (rebond), mu frottement sur le plateau,
     dt durée d'un choc (ms). Pièces imprimées supposées pleines (remplissage 100 %). */
  P.MATERIAUX = {
    pla: { nom: 'PLA (imprimé)', rho: 1240, E: 3.5, se: 45, sr: 50, A: 6, e: 0.6, mu: 0.4, dt: 1 },
    petg: { nom: 'PETG (imprimé)', rho: 1270, E: 2.0, se: 45, sr: 50, A: 20, e: 0.5, mu: 0.45, dt: 1.5 },
    abs: { nom: 'ABS (imprimé)', rho: 1040, E: 2.2, se: 38, sr: 40, A: 15, e: 0.55, mu: 0.4, dt: 1.5 },
    tpu: { nom: 'TPU souple (imprimé)', rho: 1210, E: 0.03, se: 8, sr: 30, A: 500, e: 0.75, mu: 0.8, dt: 6 },
    bois: { nom: 'Bois de chêne (dans le fil)', rho: 700, E: 11, se: 60, sr: 80, A: 1.5, e: 0.5, mu: 0.5, dt: 2 },
    acier: { nom: 'Acier S235', rho: 7850, E: 210, se: 235, sr: 360, A: 25, e: 0.6, mu: 0.3, dt: 0.5 },
    alu: { nom: 'Aluminium 6061', rho: 2700, E: 69, se: 275, sr: 310, A: 12, e: 0.5, mu: 0.35, dt: 0.6 },
    beton: { nom: 'Béton C25/30 (non armé)', rho: 2400, E: 31, se: 2.6, sr: 2.6, A: 0.01, e: 0.3, mu: 0.6, dt: 0.5 },
    verre: { nom: 'Verre', rho: 2500, E: 70, se: 45, sr: 45, A: 0, e: 0.7, mu: 0.4, dt: 0.3 }
  };
  P.ductile = m => m.A >= 10;

  /* ---------- petites matrices 3 × 3 (rangées à plat, ligne par ligne) ---------- */
  const I3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const mul = (A, B) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return r; };
  const app = (A, p) => [A[0] * p[0] + A[1] * p[1] + A[2] * p[2], A[3] * p[0] + A[4] * p[1] + A[5] * p[2], A[6] * p[0] + A[7] * p[1] + A[8] * p[2]];
  const tr = A => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
  /* rotation d'angle a (radians) autour de l'axe unitaire u (formule de Rodrigues) */
  function rot(u, a) {
    const [x, y, z] = u, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
    return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  }
  /* la convention des éléments du studio : rotation X, puis Y, puis Z (en degrés) */
  function deEuler(r) {
    const [rx, ry, rz] = r.map(a => a * Math.PI / 180), cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
  }
  function versEuler(R) {
    const ry = Math.asin(Math.max(-1, Math.min(1, -R[6])));
    let rx, rz;
    if (Math.abs(Math.cos(ry)) > 1e-6) { rx = Math.atan2(R[7], R[8]); rz = Math.atan2(R[3], R[0]); }
    else { rx = Math.atan2(-R[5], R[4]); rz = 0; }
    return [rx, ry, rz].map(a => Math.round(a * 180 / Math.PI * 100) / 100);
  }
  Object.assign(P, { I3, mul, app, tr, rot, deEuler, versEuler });

  /* ---------- masse, centre de gravité, inertie ----------
     m = { v: [x, y, z, …], f: [i, j, k, …] } en mm, fermé. On découpe le volume en tétraèdres appuyés sur l'origine. */
  P.masse = function (m, rho) {
    const v = m.v, f = m.f; let vol = 0, gx = 0, gy = 0, gz = 0; const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let t = 0; t < f.length; t += 3) {
      const a = [v[f[t] * 3], v[f[t] * 3 + 1], v[f[t] * 3 + 2]], b = [v[f[t + 1] * 3], v[f[t + 1] * 3 + 1], v[f[t + 1] * 3 + 2]], c = [v[f[t + 2] * 3], v[f[t + 2] * 3 + 1], v[f[t + 2] * 3 + 2]];
      const dv = V.dot(a, V.cross(b, c)) / 6; vol += dv;
      gx += dv * (a[0] + b[0] + c[0]) / 4; gy += dv * (a[1] + b[1] + c[1]) / 4; gz += dv * (a[2] + b[2] + c[2]) / 4;
      const s = V.add(V.add(a, b), c);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += dv / 20 * (a[i] * a[j] + b[i] * b[j] + c[i] * c[j] + s[i] * s[j]);
    }
    if (Math.abs(vol) < 1e-12) return { V: 0, m: 0, G: [0, 0, 0], J: [0, 0, 0, 0, 0, 0, 0, 0, 0] };
    const G = [gx / vol, gy / vol, gz / vol];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] -= vol * G[i] * G[j];   // ramené au centre de gravité
    const trc = C[0] + C[4] + C[8], k = rho * 1e-15, J = new Array(9);                     // mm⁵ → m⁵
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) J[i * 3 + j] = k * ((i === j ? trc : 0) - C[i * 3 + j]);
    return { V: vol, m: rho * vol * 1e-9, G, J };
  };
  /* moment d'inertie autour d'un axe de direction u passant à la distance d (mm) du centre de gravité (Huygens) */
  P.inertieAxe = (mp, u, d) => { const Ju = app(mp.J, u); return V.dot(u, Ju) + mp.m * (d / 1000) ** 2; };

  /* ---------- enveloppe convexe d'un nuage de points du plan (chaîne monotone) ---------- */
  P.enveloppe = function (pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), bas = [], haut = [];
    for (const q of p) { while (bas.length >= 2 && cr(bas[bas.length - 2], bas[bas.length - 1], q) <= 1e-12) bas.pop(); bas.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (haut.length >= 2 && cr(haut[haut.length - 2], haut[haut.length - 1], q) <= 1e-12) haut.pop(); haut.push(q); }
    haut.pop(); bas.pop(); return bas.concat(haut);
  };

  /* ---------- un corps rigide posé sur le plateau : appui, équilibre, basculement ----------
     loc : sommets locaux [[x, y, z], …] (mm) ; mp : P.masse du maillage local ; R, t : position (p = R·loc + t). */
  P.Corps = function (loc, mp, R, t) {
    const c = { loc, mp, R: R.slice(), t: t.slice() };
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const q of loc) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
    c.taille = Math.max(1, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    c.monde = q => V.add(app(c.R, q), c.t);
    c.G = () => c.monde(mp.G);
    c.zmin = () => { let z = Infinity; for (const q of loc) z = Math.min(z, c.R[6] * q[0] + c.R[7] * q[1] + c.R[8] * q[2] + c.t[2]); return z; };
    c.poser = (z0) => { c.t[2] += (z0 || 0) - c.zmin(); };
    /* les points d'appui (à moins de eps du sol) et leur enveloppe */
    c.appui = () => {
      const z0 = c.zmin(), eps = 0.002 * c.taille + 1e-4, l = [];
      for (const q of loc) { const p = c.monde(q); if (p[2] < z0 + eps) l.push([p[0], p[1]]); }
      return P.enveloppe(l);
    };
    /* l'axe autour duquel le corps bascule, ou null s'il est en équilibre (centre de gravité au-dessus de l'appui) */
    c.axe = () => {
      const h = c.appui(), g = c.G(), m = 0.001 * c.taille;
      const axePoint = (p) => { const d = [g[0] - p[0], g[1] - p[1]], L = Math.hypot(d[0], d[1]); if (L < m) return null; const hh = [d[0] / L, d[1] / L, 0]; return { a: [p[0], p[1], 0], u: [-hh[1], hh[0], 0], h: hh, d: L }; };
      if (h.length === 1) return axePoint(h[0]);
      if (h.length === 2) {
        const [A, B] = h, AB = [B[0] - A[0], B[1] - A[1]], L = Math.hypot(AB[0], AB[1]), u = [AB[0] / L, AB[1] / L], AG = [g[0] - A[0], g[1] - A[1]], s = AG[0] * u[0] + AG[1] * u[1];
        if (s < 0) return axePoint(A); if (s > L) return axePoint(B);
        const dist = AG[0] * -u[1] + AG[1] * u[0]; if (Math.abs(dist) < m) return null;
        const hh = dist > 0 ? [-u[1], u[0], 0] : [u[1], -u[0], 0];
        return { a: [A[0], A[1], 0], u: [-hh[1], hh[0], 0], h: hh, d: Math.abs(dist) };
      }
      let best = null;
      for (let i = 0; i < h.length; i++) {
        const A = h[i], B = h[(i + 1) % h.length], e = [B[0] - A[0], B[1] - A[1]], L = Math.hypot(e[0], e[1]); if (L < 1e-9) continue;
        const n = [e[1] / L, -e[0] / L], d = (g[0] - A[0]) * n[0] + (g[1] - A[1]) * n[1];      // n : normale vers l'extérieur (enveloppe tournant à gauche)
        if (d > m && (!best || d > best.d)) best = { a: [A[0], A[1], 0], u: [-n[1], n[0], 0], h: [n[0], n[1], 0], d };   // u = z × h : le haut part vers h
      }
      return best;
    };
    /* tourner le corps d'un angle a autour de l'axe (positif : le centre de gravité part vers l'extérieur et descend) */
    c.tourner = (ax, a) => { const Rr = rot(ax.u, a); c.R = mul(Rr, c.R); c.t = V.add(ax.a, app(Rr, V.sub(c.t, ax.a))); };
    /* angle de basculement avant qu'un autre point ne touche le sol */
    c.angleContact = ax => {
      let best = Infinity; const eps = 1e-6 * c.taille;
      for (const q of loc) { const p = c.monde(q), r = V.sub(p, ax.a), ph = V.dot(r, ax.h), pz = p[2]; if (ph > eps && pz > eps) best = Math.min(best, Math.atan2(pz, ph)); }
      return best === Infinity ? Math.PI / 2 : best;
    };
    /* le moteur du basculement : couple du poids autour de l'axe et inertie autour de cet axe */
    c.dynamique = ax => {
      const g = c.G(), r = V.sub(g, ax.a), dh = V.dot(r, ax.h), dz = r[2], dist = Math.hypot(dh, dz) / 1000;
      const Jw = mul(mul(c.R, mp.J), tr(c.R)), Ja = V.dot(ax.u, app(Jw, ax.u)) + mp.m * dist * dist;
      return { couple: mp.m * P.g * dh / 1000, J: Ja, bras: dh };
    };
    return c;
  };

  /* ---------- surface vue par le vent : on dessine la pièce vue dans le sens du vent, sur une grille ---------- */
  P.aireProjetee = function (m, dir, nGrille) {
    const d = V.norm([dir[0], dir[1], 0]), e1 = V.norm(V.cross([0, 0, 1], d)), v = m.v, n = nGrille || 220;
    const pu = [], pw = []; let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (let i = 0; i < v.length; i += 3) { const u = v[i] * e1[0] + v[i + 1] * e1[1], w = v[i + 2]; pu.push(u); pw.push(w); u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); }
    const du = (u1 - u0) / n || 1, dw = (w1 - w0) / n || 1, plein = new Uint8Array(n * n), f = m.f;
    for (let t = 0; t < f.length; t += 3) {
      const a = f[t], b = f[t + 1], c = f[t + 2], A = [(pu[a] - u0) / du, (pw[a] - w0) / dw], B = [(pu[b] - u0) / du, (pw[b] - w0) / dw], C = [(pu[c] - u0) / du, (pw[c] - w0) / dw];
      const den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(den) < 1e-12) continue;
      const i0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), i1 = Math.min(n - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const j0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), j1 = Math.min(n - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i + 0.5, y = j + 0.5, l1 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / den, l2 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / den;
        if (l1 >= -1e-9 && l2 >= -1e-9 && 1 - l1 - l2 >= -1e-9) plein[j * n + i] = 1;
      }
    }
    let nb = 0, sw = 0, su = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (plein[j * n + i]) { nb++; sw += w0 + (j + 0.5) * dw; su += u0 + (i + 0.5) * du; }
    return { S: nb * du * dw, zc: nb ? sw / nb : 0, uc: nb ? su / nb : 0, e1, d, largeur: u1 - u0, hauteur: w1 - w0 };
  };
  /* le vent : force de traînée, et ce qu'il faut pour faire glisser ou basculer la pièce */
  P.vent = function ({ S, zc, masse, bras, Cx, v, mu }) {     // S en mm², zc et bras en mm, masse en kg, v en m/s
    const q = 0.5 * P.rhoAir * v * v, F = q * Cx * S * 1e-6, W = masse * P.g, Mv = F * zc / 1000, Mr = W * bras / 1000;
    const vGlisse = Math.sqrt(2 * mu * W / (P.rhoAir * Cx * S * 1e-6)), vBascule = bras > 0 && zc > 0 ? Math.sqrt(2 * W * bras / (P.rhoAir * Cx * S * 1e-6 * zc)) : Infinity;
    return { q, F, W, Mv, Mr, vGlisse, vBascule, glisse: F > mu * W, bascule: Mv > Mr };
  };

  /* ---------- section d'une pièce coupée par le plan x = s (axe 0) ou y = s (axe 1) : aire, inertie ----------
     Les segments de coupe sont orientés grâce aux normales des triangles : on applique les formules des polygones
     (Green) segment par segment, sans avoir à les mettre bout à bout. Coordonnées de la section : (u horizontal, w = z). */
  P.section = function (m, axe, s) {
    const v = m.v, f = m.f, k = axe, ku = axe === 0 ? 1 : 0, sg = axe === 0 ? 1 : -1; let A = 0, Su = 0, Sw = 0, Iww = 0, w0 = Infinity, w1 = -Infinity, n = 0;
    for (let t = 0; t < f.length; t += 3) {
      const id = [f[t], f[t + 1], f[t + 2]], p = id.map(i => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]), d = p.map(q => q[k] - s), pts = [];
      for (let j = 0; j < 3; j++) { const a = j, b = (j + 1) % 3; if ((d[a] < 0) !== (d[b] < 0)) { const r = d[a] / (d[a] - d[b]); pts.push(V.lerp(p[a], p[b], r)); } }
      if (pts.length !== 2) continue;
      const nt = V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])), nk = [0, 0, 0]; nk[k] = 1;
      const dir = V.cross(nk, nt); let [P0, P1] = pts; if (V.dot(V.sub(P1, P0), dir) < 0) [P0, P1] = [P1, P0];
      const x0 = sg * P0[ku], y0 = P0[2], x1 = sg * P1[ku], y1 = P1[2], cr = x0 * y1 - x1 * y0;
      A += cr / 2; Su += (x0 + x1) * cr / 6; Sw += (y0 + y1) * cr / 6; Iww += (y0 * y0 + y0 * y1 + y1 * y1) * cr / 12;
      w0 = Math.min(w0, y0, y1); w1 = Math.max(w1, y0, y1); n++;
    }
    if (n === 0 || Math.abs(A) < 1e-9) return null;
    const wc = Sw / A, I = Iww - A * wc * wc;
    return { A, uc: sg * Su / A, wc, I, wmin: w0, wmax: w1, c: Math.max(w1 - wc, wc - w0) };
  };
  /* poutre sur deux appuis, charge F (N) au milieu, portée L (mm), section (mm², mm⁴), matériau */
  P.flexion = function ({ F, L, sec, mat }) {
    const E = mat.E * 1e3, Mmax = F * L / 4, sigma = Mmax * sec.c / sec.I;         // N·mm et MPa (N/mm²)
    const fleche = F * L ** 3 / (48 * E * sec.I);                                  // mm
    const Frupture = 4 * mat.sr * sec.I / (L * sec.c), Felastique = 4 * mat.se * sec.I / (L * sec.c);
    return { Mmax, sigma, fleche, Frupture, Felastique, casse: sigma >= mat.sr, plastique: sigma >= mat.se && sigma < mat.sr };
  };
  /* flèche le long de la poutre (x mesuré depuis l'appui de gauche, en mm) */
  P.deformee = function (x, F, L, EI) {
    if (x < 0) return -F * L * L / (16 * EI) * (-x);        // en porte-à-faux : la pièce remonte (pente à l'appui)
    if (x > L) return -F * L * L / (16 * EI) * (x - L);
    const xx = x <= L / 2 ? x : L - x; return F * xx * (3 * L * L - 4 * xx * xx) / (48 * EI);
  };

  /* ---------- chute et choc ---------- */
  P.choc = function ({ masse, h, mat, V: vol }) {          // h en mm, vol en mm³
    const v = Math.sqrt(2 * P.g * h / 1000), E = masse * P.g * h / 1000, rebond = mat.e * mat.e * h, F = masse * v * (1 + mat.e) / (mat.dt / 1000);
    /* énergie que la pièce peut encaisser : la matière stocke σ²/(2E) par m³ avant de casser ; dans un choc réel, seule une
       petite partie du volume travaille vraiment (on compte 5 %). Un matériau ductile encaisse en plus en se déformant. */
    const Ev = 0.05 * vol * 1e-9, uEl = (mat.se * 1e6) ** 2 / (2 * mat.E * 1e9), uRup = P.ductile(mat) ? uEl + mat.sr * 1e6 * mat.A / 100 * 0.5 : (mat.sr * 1e6) ** 2 / (2 * mat.E * 1e9);
    const Eel = uEl * Ev, Erup = uRup * Ev;
    const issue = E <= Eel ? 'intacte' : E <= Erup ? (P.ductile(mat) ? 'deformee' : 'intacte') : 'cassee';
    let n = 0, hh = h, t = 0; while (hh > 0.2 && n < 30) { t += 2 * Math.sqrt(2 * hh / 1000 / P.g); hh *= mat.e * mat.e; n++; }
    return { v, E, rebond, F, Eel, Erup, issue, rebonds: n, duree: t };
  };

  /* ---------- poulies et palans (idéal, puis avec rendement) ---------- */
  P.palan = function ({ masse, brins, poulies, eta, h }) {
    const W = masse * P.g, etaT = Math.pow(eta, poulies), F = W / (brins * etaT);
    return { W, F, Fideal: W / brins, corde: brins * h, travail: F * brins * h / 1000, utile: W * h / 1000, rendement: etaT };
  };

  /* ---------- engrenages : quelles roues engrènent ? ----------
     roues : [{ id, Z, m, x, y, z0, z1, axeOK }] (mm). Deux roues engrènent si même module, axes verticaux, faces qui se
     recouvrent en hauteur et entraxe = m (Z1 + Z2) / 2 (à 3 % du module près). */
  P.engrenages = function (roues) {
    const liens = [], ecarts = [];
    for (let i = 0; i < roues.length; i++) for (let j = i + 1; j < roues.length; j++) {
      const a = roues[i], b = roues[j]; if (!a.axeOK || !b.axeOK) continue;
      const d = Math.hypot(b.x - a.x, b.y - a.y), att = (a.m * a.Z + b.m * b.Z) / 2, recouvre = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.1;
      if (!recouvre) continue;
      if (Math.abs(a.m - b.m) < 1e-9 && Math.abs(d - att) <= 0.03 * a.m + 0.05) liens.push({ i, j, d, angle: Math.atan2(b.y - a.y, b.x - a.x) });
      else if (d < (a.m * (a.Z + 2) + b.m * (b.Z + 2)) / 2 + 2 * Math.max(a.m, b.m)) ecarts.push({ i, j, d, attendu: att, memeModule: Math.abs(a.m - b.m) < 1e-9 });
    }
    return { liens, ecarts };
  };
  /* vitesses de toutes les roues à partir de la roue menante (tr/min) : deux roues qui engrènent tournent en sens contraires */
  P.vitesses = function (roues, liens, menante, N) {
    const w = roues.map(() => null); w[menante] = N; const file = [menante];
    while (file.length) { const i = file.shift(); for (const l of liens) { const j = l.i === i ? l.j : l.j === i ? l.i : -1; if (j >= 0 && w[j] === null) { w[j] = -w[i] * roues[i].Z / roues[j].Z; file.push(j); } } }
    return w;
  };
  /* angle de départ d'une roue menée pour que ses dents tombent dans les creux de la menante */
  P.calage = function (a, b, angle, rotA) {
    const pa = 2 * Math.PI / a.Z, pb = 2 * Math.PI / b.Z, fa = ((((angle - rotA) / pa) % 1) + 1) % 1;
    return angle + Math.PI - (0.5 - fa) * pb;
  };

  /* ---------- vissage et serrage ----------
     Section résistante du noyau (ISO 898-1) : As = π/4 · ((d2 + d3)/2)², avec d3 = d − 1,2269 P. Effort de serrage
     approché F = C / (0,2 d) (coefficient de frottement usuel). */
  P.vissage = function ({ d, pas, C, mat }) {
    const d2 = d - 0.649519 * pas, d3 = d - 1.226869 * pas, As = Math.PI / 4 * ((d2 + d3) / 2) ** 2;
    const F = C * 1000 / (0.2 * d), sigma = F / As, Crup = mat.sr * As * 0.2 * d / 1000;
    return { As, F, sigma, Crup, casse: sigma >= mat.sr };
  };
  P.compatibles = (v, e) => +v.d === +e.d && +v.pas === +e.pas && !!v.gauche === !!e.gauche;
})(globalThis.ME = globalThis.ME || {});
