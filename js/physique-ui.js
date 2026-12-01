/* Model Educ Studio — le laboratoire de physique (onglet Physique).
   Huit expériences sur les pièces du projet : gravité et équilibre, chocs, soufflerie, poulies, engrenages,
   vissage et serrage, flexion jusqu'à la rupture, inertie. Le projet n'est jamais modifié pendant une expérience :
   on anime des copies ; seuls les boutons « Garder… » ou « Placer… » changent le projet (et s'annulent avec Ctrl Z).
   Les calculs sont dans js/physique.js. */
(function (ME) {
  'use strict';
  ME.creerLabo = function (api) {
    const app = api.app, V = ME.V, M = ME.M, P = ME.Phys, T = ME.TYPES, nb = api.nb, X = ME.visserie;
    const L = { actif: false, cle: null, marche: false, t: 0, mat: 'pla', ralenti: 1, s: null, cible: null };
    const mat = () => P.MATERIAUX[L.mat], GMM = P.g * 1000;   // g en mm/s²
    let raf = 0, avant = 0, dernierRes = 0;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const f = (x, n) => nb(x, n === undefined ? 2 : n);
    const fN = x => Math.abs(x) >= 100 ? f(x, 0) + ' N' : Math.abs(x) >= 1 ? f(x, 2) + ' N' : f(x * 1000, 1) + ' mN';
    const fNm = x => Math.abs(x) >= 1 ? f(x, 2) + ' N·m' : f(x * 1000, Math.abs(x) >= 0.01 ? 1 : 2) + ' mN·m';
    const fM = kg => kg >= 1 ? f(kg, 2) + ' kg' : f(kg * 1000, 1) + ' g';
    const JAUNE = [1, 0.8, 0.1, 1], ROUGE = [0.9, 0.15, 0.1, 1], VERT = [0.15, 0.6, 0.25, 1], BLEU = [0.15, 0.35, 0.85, 1], GRIS = [0.25, 0.3, 0.35, 0.9];

    /* ---------- les pièces : maillage local (perçages appliqués), tampons d'affichage, masse ---------- */
    const pleins = () => api.objets().filter(o => o.vis !== false && o.role !== 'creux');
    const estRoue = o => o.type === 'engrenage' && o.etat && o.etat.modele === 'engrenage' && o.role !== 'creux';
    function piece(o) {
      const m = api.maillageLocal(o), loc = [];
      for (let i = 0; i < m.v.length; i += 3) loc.push([m.v[i], m.v[i + 1], m.v[i + 2]]);
      const col = api.couleur(o);
      return { o, m, loc, col, tp: M.tampons(m, m.lissage || 0, () => col), R0: api.mat(o.rot), t0: o.pos.slice() };
    }
    const masseDe = pc => P.masse(pc.m, mat().rho);
    const monde = (pc, R, t) => { const v = new Array(pc.m.v.length); for (let i = 0; i < v.length; i += 3) { const p = P.app(R, [pc.m.v[i], pc.m.v[i + 1], pc.m.v[i + 2]]); v[i] = p[0] + t[0]; v[i + 1] = p[1] + t[1]; v[i + 2] = p[2] + t[2]; } return { v, f: pc.m.f }; };
    const item = (pc, R, t) => ({ P: pc.tp.P, N: pc.tp.N, C: pc.tp.C, R, t });
    const boite = m => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < m.v.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], m.v[i]); hi[k] = Math.max(hi[k], m.v[i]); } return { lo, hi }; };
    function cible() {
      const l = pleins(), o = api.selO();
      if (o && o.vis !== false && o.role !== 'creux') return o;
      return l[0] || null;
    }
    /* ---------- petits dessins (repère du plateau, mm) ---------- */
    const fleche = (a, b, c, l) => { const d = V.sub(b, a), L2 = V.len(d); if (L2 < 1e-6) return; const u = V.mul(d, 1 / L2); let w = V.cross(u, [0, 0, 1]); if (V.len(w) < 1e-3) w = V.cross(u, [1, 0, 0]); w = V.norm(w); const t = Math.min(L2 * 0.3, 4 + L2 * 0.08), p = V.sub(b, V.mul(u, t)); l.push({ seg: [...a, ...b, ...b, ...V.add(p, V.mul(w, t * 0.45)), ...b, ...V.sub(p, V.mul(w, t * 0.45))], c }); };
    const cercle = (c0, r, axe, n) => { const s = [], u = Math.abs(axe[2]) > 0.9 ? [1, 0, 0] : V.norm(V.cross(axe, [0, 0, 1])), w = V.cross(axe, u); n = n || 24; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n; s.push(...V.add(c0, V.add(V.mul(u, r * Math.cos(a)), V.mul(w, r * Math.sin(a)))), ...V.add(c0, V.add(V.mul(u, r * Math.cos(b)), V.mul(w, r * Math.sin(b))))); } return s; };
    /* une caisse pleine (charge des poulies) */
    const caisse = (lo, hi, col) => {
      const v = [], f = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
      for (const z of [lo[2], hi[2]]) v.push(lo[0], lo[1], z, hi[0], lo[1], z, hi[0], hi[1], z, lo[0], hi[1], z);
      const tp = M.tampons({ v, f }, 0, () => col); return { P: tp.P, N: tp.N, C: tp.C };
    };
    const polygone = (h, z) => { const s = []; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; s.push(a[0], a[1], z, b[0], b[1], z); } return s; };

    /* =====================================================================================================
       LES EXPÉRIENCES
       ===================================================================================================== */
    const EXP = {};

    /* ---------- 1. Gravité et équilibre ---------- */
    EXP.gravite = {
      titre: 'Gravité et équilibre', groupe: 'Pesanteur', icone: 'phGravite',
      intro: 'On lâche toutes les pièces : elles tombent (<b>g = 9,81 m/s²</b>), rebondissent un peu, puis restent debout… ou basculent. Une pièce tient debout si la <b>verticale de son centre de gravité</b> (point jaune) tombe <b>dans son polygone d’appui</b> (contour vert). Sinon elle bascule autour d’une arête (contour rouge).',
      besoin: () => pleins().length ? null : 'Pose au moins une pièce sur le plateau (onglet Créer).',
      init() {
        const corps = [];
        for (const o of pleins()) {
          const pc = piece(o), mp = masseDe(pc); if (!(mp.V > 0)) continue;
          const c = P.Corps(pc.loc, mp, pc.R0, pc.t0), b = boite(monde(pc, pc.R0, pc.t0));
          corps.push({ pc, c, mp, b, phase: 'attente', vz: 0, zs: 0, sur: null, bascules: 0, w: 0, ax: null, temps: 0 });
        }
        corps.sort((a, b) => a.b.lo[2] - b.b.lo[2]);
        corps.forEach((k, i) => {
          for (let j = 0; j < i; j++) {
            const q = corps[j], recouvre = k.b.lo[0] < q.b.hi[0] && q.b.lo[0] < k.b.hi[0] && k.b.lo[1] < q.b.hi[1] && q.b.lo[1] < k.b.hi[1];
            const haut = q.b.hi[2] - (q.b.lo[2] - q.zs);
            if (recouvre && haut <= k.b.lo[2] + 1 && haut > k.zs) { k.zs = haut; k.sur = q; }
          }
        });
        L.s = { corps };
      },
      lancer() { for (const k of L.s.corps) if (k.phase === 'attente') k.phase = 'chute'; },
      pas(dt) {
        let actif = false;
        for (const k of L.s.corps) {
          const c = k.c;
          if (k.phase === 'chute') {
            actif = true; k.vz -= GMM * dt; c.t[2] += k.vz * dt; k.temps += dt;
            if (c.zmin() <= k.zs) { c.poser(k.zs); if (Math.abs(k.vz) > 90) k.vz = -k.vz * mat().e; else { k.vz = 0; k.phase = 'equilibre'; } }
          } else if (k.phase === 'equilibre') {
            actif = true;
            const ax = k.zs === 0 ? c.axe() : null;
            if (ax && k.bascules < 30) { k.ax = ax; k.w = 0.02; k.phase = 'bascule'; } else k.phase = 'repos';
          } else if (k.phase === 'bascule') {
            actif = true; const d = c.dynamique(k.ax); k.w += Math.max(d.couple, 0) / d.J * dt; const reste = c.angleContact(k.ax), da = k.w * dt;
            if (da >= reste) { c.tourner(k.ax, reste); c.poser(0); k.bascules++; k.phase = 'equilibre'; } else { c.tourner(k.ax, da); c.poser(0); }
          }
        }
        if (!actif && L.s.corps.every(k => k.phase === 'repos')) { L.marche = false; L.s.fini = true; }
      },
      dessin() {
        const items = [], fant = [], poig = [];
        for (const k of L.s.corps) {
          const c = k.c, G = c.G(); items.push(item(k.pc, c.R, c.t));
          poig.push({ id: '__g', fixe: true, p: G, c: JAUNE, t: 10 });
          fant.push({ seg: [...G, G[0], G[1], k.zs + 0.05], c: [0.85, 0.65, 0, 0.9] });
          if (k.phase !== 'chute' && k.zs === 0) { const h = c.appui(); if (h.length >= 2) fant.push({ seg: polygone(h, 0.08), c: k.phase === 'bascule' ? ROUGE : VERT }); }
          if (k.phase === 'bascule' && k.ax) fant.push({ seg: [...V.sub(k.ax.a, V.mul(k.ax.u, 30)), ...V.add(k.ax.a, V.mul(k.ax.u, 30))], c: [1, 0.45, 0, 1] });
        }
        return { items, deco: { fant, poig } };
      },
      resultats() {
        return L.s.corps.map(k => {
          const etat = k.phase === 'attente' ? 'prête à tomber' : k.phase === 'chute' ? 'tombe…' : k.phase === 'bascule' ? 'bascule…' : k.sur ? 'posée sur « ' + k.sur.pc.o.nom + ' »' : k.bascules ? 'a basculé (' + k.bascules + ' fois), elle est maintenant stable' : 'stable : elle tient debout';
          return '<b>' + k.pc.o.nom + '</b> — ' + fM(k.mp.m) + ' · centre de gravité à ' + f(k.c.G()[2], 1) + ' mm du plateau · <i>' + etat + '</i>';
        }).join('<br>') + (L.s.fini ? '<br><br>Chute de ' + f(Math.max(...L.s.corps.map(k => k.temps)), 2) + ' s au plus.' : '');
      },
      boutons: () => L.s.fini ? [['Garder les positions finales', () => {
        for (const k of L.s.corps) { k.pc.o.rot = P.versEuler(k.c.R); k.pc.o.pos = k.c.t.map(x => Math.round(x * 100) / 100); }
        api.valider(); api.dire('Positions gardées dans le projet (Ctrl + Z pour revenir).'); recommencer();
      }]] : [],
      physique: '<p>Le <b>poids</b> P = m·g s’applique au <b>centre de gravité</b>. Tant que sa verticale tombe dans le polygone d’appui, le plateau le soutient : la pièce est en équilibre. Sinon, le poids fait tourner la pièce autour de l’arête la plus proche : le <b>couple</b> vaut P × d (d : distance horizontale entre l’arête et le centre de gravité).</p><p>La vitesse de basculement dépend du <b>moment d’inertie</b> autour de l’arête (J, en kg·m²) : α = couple / J. Une pièce haute et étroite bascule plus facilement qu’une pièce basse et large.</p>'
    };

    /* ---------- 2. Chocs ---------- */
    EXP.chocs = {
      titre: 'Chute et choc', groupe: 'Pesanteur', icone: 'phChoc',
      intro: 'La pièce choisie tombe d’une hauteur réglable sur un sol dur. On calcule sa <b>vitesse à l’impact</b>, l’<b>énergie</b> du choc, la <b>force</b> pendant le choc et la hauteur des <b>rebonds</b>. Selon son matériau, elle rebondit, garde une marque… ou casse.',
      besoin: () => cible() ? null : 'Pose une pièce sur le plateau, puis clique-la.',
      reglages(el) { curseur(el, 'Hauteur de chute', L.s, 'h', 20, 3000, 10, 'mm', () => this.init(true)); },
      init(garder) {
        const o = cible(), pc = piece(o), mp = masseDe(pc), h = garder && L.s ? L.s.h : (L.s && L.s.h) || 1000;
        const c = P.Corps(pc.loc, mp, pc.R0, pc.t0); c.poser(0);
        const hv = Math.min(h, 3 * c.taille + 30);
        L.s = { pc, mp, c, h, hv, z: h, vz: 0, phase: 'attente', res: P.choc({ masse: mp.m, h, mat: mat(), V: mp.V }), frag: null, rebonds: 0, temps: 0 };
      },
      lancer() { if (L.s.phase === 'attente') L.s.phase = 'chute'; },
      pas(dt) {
        const s = L.s, e = mat().e;
        if (s.phase === 'chute') {
          s.vz -= P.g * dt; s.z += s.vz * 1000 * dt; s.temps += dt;
          if (s.z <= 0) {
            s.z = 0;
            if (!s.impact) { s.impact = true; if (s.res.issue === 'cassee') { casser(s); s.phase = 'eclats'; return; } }
            if (Math.abs(s.vz) > 0.12) { s.vz = -s.vz * e; s.rebonds++; } else { s.vz = 0; s.phase = 'repos'; L.marche = false; }
          }
        } else if (s.phase === 'eclats') {
          s.temps += dt; let bouge = false;
          for (const fr of s.frag) {
            fr.vz -= GMM * dt; fr.dep = V.add(fr.dep, V.mul(fr.v, dt)); fr.dep[2] += fr.vz * dt; fr.a += fr.w * dt;
            if (fr.dep[2] <= 0) { fr.dep[2] = 0; fr.vz = 0; fr.v = V.mul(fr.v, Math.pow(0.02, dt)); fr.w *= Math.pow(0.02, dt); } else bouge = true;
            if (Math.hypot(fr.v[0], fr.v[1]) > 2 || Math.abs(fr.w) > 0.05) bouge = true;
          }
          if (!bouge || s.temps > 6) { s.phase = 'repos'; L.marche = false; }
        }
      },
      dessin() {
        const s = L.s, fant = [], poig = [];
        if (s.frag) return { items: s.frag.map(fr => { const Rz = P.rot([0, 0, 1], fr.a); return { P: fr.tp.P, N: fr.tp.N, C: fr.tp.C, R: P.mul(Rz, s.c.R), t: V.sub(V.add(fr.cw, fr.dep), P.app(Rz, P.app(s.c.R, fr.cl))) }; }), deco: { fant } };
        const t = s.c.t.slice(); t[2] += s.z * s.hv / s.h;
        if (s.phase === 'attente') fant.push({ seg: [t[0] + s.c.taille, t[1], 0, t[0] + s.c.taille, t[1], s.hv], c: GRIS });
        return { items: [item(s.pc, s.c.R, t)], deco: { fant, poig } };
      },
      resultats() {
        const s = L.s, r = s.res, m = mat();
        const issue = r.issue === 'cassee' ? '<b style="color:var(--erreur)">Elle casse</b> : le choc apporte plus d’énergie que la matière ne peut en encaisser.' : r.issue === 'deformee' ? '<b style="color:var(--alerte)">Elle garde une marque</b> : le matériau est ductile, il se déforme sans casser.' : '<b style="color:var(--ok)">Elle résiste</b> et rebondit.';
        return 'Hauteur : <b>' + f(s.h / 1000, 2) + ' m</b>' + (s.hv < s.h ? ' (réduite à l’écran)' : '') + ' · masse ' + fM(s.mp.m) +
          '<br>Vitesse à l’impact v = √(2 g h) = <b>' + f(r.v, 2) + ' m/s</b> (' + f(r.v * 3.6, 1) + ' km/h)' +
          '<br>Énergie du choc E = m g h = <b>' + f(r.E, 3) + ' J</b>' +
          '<br>Durée du choc ≈ ' + f(m.dt, 1) + ' ms → force moyenne F = m·Δv/Δt ≈ <b>' + fN(r.F) + '</b> (le poids d’environ ' + fM(r.F / P.g) + ')' +
          (r.issue === 'cassee' ? '<br>Pas de rebond : l’énergie part dans la rupture' : '<br>Premier rebond : e² × h = ' + f(r.rebond, 0) + ' mm (e = ' + f(m.e, 2) + ') · ' + r.rebonds + ' rebonds avant l’arrêt') +
          '<br>Énergie encaissée sans dommage ≈ ' + f(r.Eel, 4) + ' J · avant rupture ≈ ' + f(r.Erup, 4) + ' J<br>' + (s.impact || s.phase === 'repos' ? issue : '<i>Lance la chute…</i>');
      },
      physique: '<p>En tombant, l’énergie de position (m g h) devient énergie de mouvement : v = √(2 g h). Au contact, la vitesse s’annule en un temps très court Δt : la force vaut F = m × Δv / Δt. <b>Plus le choc dure, plus la force est faible</b> : c’est le rôle d’un casque, d’un airbag, d’un matériau souple.</p><p>Le <b>coefficient de restitution</b> e dit quelle part de la vitesse repart : le rebond monte à e² × h.</p><p>La matière stocke de l’énergie en se déformant (σ² / 2E par m³). Un matériau <b>fragile</b> (verre, béton) casse dès qu’il a atteint sa limite ; un matériau <b>ductile</b> (acier, aluminium) se déforme d’abord. Les valeurs sont des ordres de grandeur : seule une petite partie de la pièce (5 %) travaille vraiment dans un choc.</p>'
    };
    function casser(s) {
      /* la pièce se fend en deux, dans un plan vertical passant par son centre de gravité ; les deux éclats s'écartent en tournant */
      const pc = s.pc, Gl = s.mp.G, bl = boite(pc.m), dims = [0, 1, 2].map(k => bl.hi[k] - bl.lo[k]), ax = dims.indexOf(Math.max(...dims));   // elle casse en travers de sa plus grande longueur
      const fin = affiner(pc.m, ax, [Gl[ax]], Gl[ax]), Rm = s.c.R, e = [0, 0, 0]; e[ax] = 1; const d0 = P.app(Rm, e), d = V.len([d0[0], d0[1], 0]) > 0.2 ? V.norm([d0[0], d0[1], 0]) : [1, 0, 0], cotes = [[], []];
      for (let t = 0; t < fin.f.length; t += 3) { const u = (fin.v[fin.f[t] * 3 + ax] + fin.v[fin.f[t + 1] * 3 + ax] + fin.v[fin.f[t + 2] * 3 + ax]) / 3; cotes[u < Gl[ax] ? 0 : 1].push(fin.f[t], fin.f[t + 1], fin.f[t + 2]); }
      s.frag = [0, 1].filter(k => cotes[k].length).map(k => {
        const f = cotes[k], tp = M.tampons({ v: fin.v, f }, pc.m.lissage || 0, () => pc.col); let c = [0, 0, 0];
        for (const i of f) c = V.add(c, [fin.v[i * 3], fin.v[i * 3 + 1], fin.v[i * 3 + 2]]);
        const cl = V.mul(c, 1 / f.length), sg = k ? 1 : -1, vit = 40 + 0.3 * Math.min(400, s.res.v * 60);
        return { tp, cl, cw: V.add(P.app(Rm, cl), s.c.t), dep: [0, 0, 0], v: V.mul(d, sg * vit), vz: 60 + 20 * s.res.v, a: 0, w: sg * (1 + 0.4 * s.res.v) };
      });
    }

    /* ---------- 3. Soufflerie ---------- */
    EXP.soufflerie = {
      titre: 'Soufflerie : l’effet du vent', groupe: 'Air', icone: 'phVent',
      intro: 'Le vent pousse sur la <b>surface que la pièce lui présente</b>. Si la poussée dépasse le frottement, la pièce <b>glisse</b> ; si son moment dépasse celui du poids, elle <b>bascule</b>. Règle la vitesse du vent, sa direction, et l’<b>échelle</b> : une maquette au 1/100 représente un vrai bâtiment.',
      besoin: () => cible() ? null : 'Pose une pièce sur le plateau, puis clique-la.',
      reglages(el) {
        curseur(el, 'Vitesse du vent', L.s, 'kmh', 0, 250, 5, 'km/h', () => this.calculer());
        curseur(el, 'Direction (d’où il vient)', L.s, 'dir', 0, 345, 15, '°', () => this.init(true));
        liste(el, 'Forme (coefficient Cx)', L.s.Cx, [[1.05, 'Bloc, mur, pavé (Cx ≈ 1,05)'], [1.2, 'Plaque face au vent (≈ 1,2)'], [0.8, 'Cylindre debout (≈ 0,8)'], [0.47, 'Sphère (≈ 0,47)'], [0.3, 'Forme profilée (≈ 0,3)']], v => { L.s.Cx = +v; this.calculer(); });
        liste(el, 'Échelle de la pièce', L.s.k, [[1, '1/1 : la pièce imprimée'], [10, '1/10'], [50, '1/50'], [100, '1/100 : maquette de bâtiment'], [200, '1/200']], v => { L.s.k = +v; this.calculer(); });
      },
      init(garder) {
        const o = cible(), pc = piece(o), mp = masseDe(pc), anc = L.s && garder ? L.s : {};
        const s = { pc, mp, kmh: anc.kmh !== undefined ? anc.kmh : 60, dir: anc.dir || 0, Cx: anc.Cx || 1.05, k: anc.k || 1, phase: 'attente', w: 0, glisse: 0, parts: [] };
        s.c = P.Corps(pc.loc, mp, pc.R0, pc.t0); s.c.poser(pc.t0[2] > 0.01 ? s.c.zmin() : 0);
        const a = s.dir * Math.PI / 180; s.d = [-Math.sin(a), Math.cos(a), 0].map(x => Math.abs(x) < 1e-12 ? 0 : x);   // 0° : vent venant du devant (−Y), il souffle vers +Y ; 90° : il vient de la droite (+X)
        s.wm = monde(pc, s.c.R, s.c.t); s.proj = P.aireProjetee(s.wm, s.d, 200); s.b = boite(s.wm);
        const h = s.c.appui(), G = s.c.G(); s.bras = h.length ? Math.max(...h.map(p => (p[0] - G[0]) * s.d[0] + (p[1] - G[1]) * s.d[1])) : 0;
        s.centre = [(s.b.lo[0] + s.b.hi[0]) / 2, (s.b.lo[1] + s.b.hi[1]) / 2]; s.R = 0.5 * Math.max(8, s.proj.largeur); s.H = s.b.hi[2];
        for (let i = 0; i < 160; i++) s.parts.push(this.graine(s, true));
        L.s = s; this.calculer();
      },
      graine(s, partout) {
        const etendue = 3 * s.R + 40;
        return { a: partout ? -etendue + Math.random() * 2 * etendue : -etendue, u: (Math.random() * 2 - 1) * (s.R * 2 + 20), z: 0.5 + Math.random() * Math.max(20, s.H * 1.6) };
      },
      calculer() {
        const s = L.s, k = s.k; s.r = P.vent({ S: s.proj.S * k * k, zc: s.proj.zc * k, masse: s.mp.m * k ** 3, bras: s.bras * k, Cx: s.Cx, v: s.kmh / 3.6, mu: mat().mu });
        if (s.phase !== 'attente' && s.phase !== 'souffle') return;
        s.phase = L.marche ? 'souffle' : s.phase;
      },
      lancer() { if (L.s.phase === 'attente') L.s.phase = 'souffle'; },
      pas(dt) {
        const s = L.s, r = s.r, U = 40 + s.kmh * 0.8, etendue = 3 * s.R + 40;
        for (const p of s.parts) {
          let va = U, vu = 0; const x = p.a, y = p.u, r2 = x * x + y * y, R2 = s.R * s.R;
          if (p.z < s.H * 1.05 && r2 > 1e-6) { const k = Math.min(1, R2 / r2); va = U * (1 - k * (x * x - y * y) / Math.max(r2, 1e-6)); vu = -U * 2 * k * x * y / Math.max(r2, 1e-6); if (r2 < R2) { const l = Math.sqrt(r2); p.u += (y >= 0 ? 1 : -1) * (s.R - l) * 0.5; } }
          p.a += va * dt; p.u += vu * dt; p.vit = Math.hypot(va, vu) / U;
          if (p.a > etendue || Math.abs(p.u) > s.R * 4 + 40) Object.assign(p, this.graine(s, false));
        }
        if (s.phase === 'souffle' && s.kmh > 0) {
          s.duree = (s.duree || 0) + dt;
          if (r.bascule && s.duree > 0.8) {
            const h = s.c.appui(); let best = null;
            for (let i = 0; i < h.length; i++) { const A = h[i], B = h[(i + 1) % h.length], e = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(e[0], e[1]); if (l < 1e-9) continue; const n = [e[1] / l, -e[0] / l], sc = n[0] * s.d[0] + n[1] * s.d[1]; if (!best || sc > best.sc) best = { sc, ax: { a: [A[0], A[1], 0], u: [-n[1], n[0], 0], h: [n[0], n[1], 0] } }; }
            if (best) { s.ax = best.ax; s.phase = 'bascule'; s.w = 0; }
          } else if (r.glisse && !r.bascule && s.duree > 0.8) s.phase = 'glisse';
        } else if (s.phase === 'bascule') {
          const k = s.k, d = s.c.dynamique(s.ax), J = d.J * k ** 5, Mg = d.couple * k ** 4, Mv = r.F * s.proj.zc * k / 1000;
          s.w += Math.max(0.05, (Mv + Mg) / J) * dt; const reste = s.c.angleContact(s.ax), da = s.w * dt / Math.sqrt(k);
          if (da >= reste) { s.c.tourner(s.ax, reste); s.c.poser(0); s.phase = 'renverse'; } else { s.c.tourner(s.ax, da); s.c.poser(0); }
        } else if (s.phase === 'glisse') {
          const a = (r.F - mat().mu * r.W) / (s.mp.m * s.k ** 3); s.vg = (s.vg || 0) + a * dt; const dx = s.vg * 1000 * dt / s.k; s.glisse += dx; s.c.t = V.add(s.c.t, V.mul(s.d, dx));
          if (s.glisse > 2 * s.c.taille + 30) s.phase = 'parti';
        }
      },
      dessin() {
        const s = L.s, r = s.r, fant = [], d = s.d, e1 = V.norm(V.cross([0, 0, 1], d)), U = s.kmh > 0;
        if (U) for (const p of s.parts) {
          const w = [s.centre[0] + d[0] * p.a + e1[0] * p.u, s.centre[1] + d[1] * p.a + e1[1] * p.u, p.z], l = 3 + 5 * (p.vit || 1), q = V.sub(w, V.mul(d, l));
          const c = Math.min(1, Math.max(0, ((p.vit || 1) - 0.6) / 1.2)); fant.push({ seg: [...q, ...w], c: [0.2 + 0.75 * c, 0.5 - 0.3 * c, 1 - 0.85 * c, 0.75] });
        }
        const G = s.c.G(), zc = s.proj.zc, pa = [G[0], G[1], Math.max(0.5, zc * (s.phase === 'attente' || s.phase === 'souffle' ? 1 : 0.5))];
        if (U && (s.phase === 'souffle' || s.phase === 'attente')) { const lf = clamp(10 + 25 * r.F / Math.max(r.W, 1e-9) / 2, 6, 60); fleche(V.sub(pa, V.mul(d, lf + s.c.taille / 2)), V.sub(pa, V.mul(d, s.c.taille / 2)), ROUGE, fant); }
        fleche(G, V.sub(G, [0, 0, clamp(10 + s.c.taille * 0.3, 8, 40)]), BLEU, fant);
        if (s.phase !== 'glisse' && s.phase !== 'parti') { const h = s.c.appui(); if (h.length >= 2) fant.push({ seg: polygone(h, 0.08), c: s.phase === 'bascule' || s.phase === 'renverse' ? ROUGE : VERT }); }
        return { items: [item(s.pc, s.c.R, s.c.t)], deco: { fant, poig: [{ id: '__g', fixe: true, p: G, c: JAUNE, t: 10 }] } };
      },
      resultats() {
        const s = L.s, r = s.r, k = s.k, ech = k > 1 ? ' (réel, échelle 1/' + k + ')' : '';
        const verdict = s.kmh === 0 ? 'Pas de vent.' : r.bascule ? '<b style="color:var(--erreur)">Elle bascule</b> : le moment du vent dépasse celui du poids.' : r.glisse ? '<b style="color:var(--alerte)">Elle glisse</b> : la poussée dépasse le frottement.' : '<b style="color:var(--ok)">Elle tient</b>.';
        return 'Vent ' + s.kmh + ' km/h = ' + f(s.kmh / 3.6, 1) + ' m/s · pression dynamique q = ½ ρ v² = <b>' + f(r.q, 1) + ' Pa</b>' +
          '<br>Surface au vent S = <b>' + (k > 1 ? f(s.proj.S * k * k / 1e6, 2) + ' m²' : f(s.proj.S / 100, 2) + ' cm²') + '</b>' + ech + ' · Cx = ' + f(s.Cx, 2) +
          '<br>Poussée F = q · Cx · S = <b>' + fN(r.F) + '</b> · poids P = m g = <b>' + fN(r.W) + '</b> (' + fM(s.mp.m * k ** 3) + ')' +
          '<br>Moment du vent F × ' + f(s.proj.zc * k / 1000, 3) + ' m = ' + fNm(r.Mv) + ' · moment du poids P × ' + f(s.bras * k / 1000, 3) + ' m = ' + fNm(r.Mr) +
          '<br>Elle glisserait à partir de <b>' + f(r.vGlisse * 3.6, 0) + ' km/h</b> (frottement μ = ' + f(mat().mu, 2) + ') et basculerait à partir de <b>' + (isFinite(r.vBascule) ? f(r.vBascule * 3.6, 0) + ' km/h' : '—') + '</b><br>' + verdict;
      },
      physique: '<p>Le vent exerce une <b>pression dynamique</b> q = ½ ρ v² (ρ = 1,225 kg/m³ pour l’air). La poussée vaut F = q × Cx × S : S est la surface vue par le vent, Cx dépend de la forme (un bloc freine l’air bien plus qu’une forme profilée).</p><p>La pièce <b>glisse</b> si F dépasse le frottement μ × P ; elle <b>bascule</b> si le moment du vent (F × hauteur du centre de poussée) dépasse le moment du poids (P × distance au bord). La vitesse double → la poussée est multipliée par 4.</p><p>À l’échelle : un bâtiment 100 fois plus grand reçoit 10 000 fois plus de vent, mais pèse 1 000 000 de fois plus : les grands ouvrages sont plus stables que leurs maquettes. Les règles de calcul réelles du vent sur les bâtiments sont celles de l’Eurocode 1.</p>'
    };

    /* ---------- 4. Poulies et palans ---------- */
    const SYSTEMES = { fixe: { nom: 'Poulie fixe (1 brin)', brins: 1, haut: 1, bas: 0 }, mobile: { nom: 'Poulie mobile (2 brins)', brins: 2, haut: 1, bas: 1 }, palan4: { nom: 'Palan à 4 brins (moufle)', brins: 4, haut: 2, bas: 2 }, palan6: { nom: 'Palan à 6 brins', brins: 6, haut: 3, bas: 3 } };
    EXP.poulies = {
      titre: 'Poulies et palans', groupe: 'Mécanismes', icone: 'phPoulie',
      intro: 'On soulève une charge avec une corde. Avec plusieurs <b>brins</b> qui portent la charge, l’effort à fournir est divisé… mais il faut tirer plus de corde. Le travail (force × distance) reste le même, aux frottements près.',
      besoin: () => null,
      reglages(el) {
        liste(el, 'Système', L.s.sys, Object.entries(SYSTEMES).map(([k, s]) => [k, s.nom]), v => { L.s.sys = v; this.calculer(); });
        liste(el, 'Charge', L.s.src, [['kg', 'Une masse au choix'], ['piece', 'La pièce choisie (' + (L.s.pc ? fM(L.s.mp.m) : 'aucune') + ')']], v => { L.s.src = v; this.calculer(); api.panneau(); });
        if (L.s.src === 'kg') curseur(el, 'Masse soulevée', L.s, 'kg', 1, 500, 1, 'kg', () => this.calculer());
        curseur(el, 'Rendement de chaque poulie', L.s, 'eta', 0.8, 1, 0.01, '', () => this.calculer());
      },
      init() {
        const o = cible(), pc = o ? piece(o) : null, mp = pc ? masseDe(pc) : null, anc = L.s || {};
        L.s = { pc, mp, sys: anc.sys || 'palan4', src: pc ? anc.src || 'kg' : 'kg', kg: anc.kg || 25, eta: anc.eta || 0.95, lev: 0, levMax: 40, phase: 'attente' };
        this.calculer();
      },
      calculer() {
        const s = L.s, sy = SYSTEMES[s.sys], m = s.src === 'piece' && s.mp ? s.mp.m : s.kg;
        s.r = P.palan({ masse: m, brins: sy.brins, poulies: sy.haut + sy.bas, eta: s.eta, h: s.levMax }); s.masse = m;
        if (s.src === 'piece' && s.pc) s.b = boite(monde(s.pc, s.pc.R0, s.pc.t0));
        else { const a = 14 + 12 * Math.cbrt(s.kg / 25), c = s.pc ? s.pc.t0 : [0, 0, 0]; s.b = { lo: [c[0] - a / 2, c[1] - a / 2, 0], hi: [c[0] + a / 2, c[1] + a / 2, a] }; }
      },
      lancer() { if (L.s.phase === 'attente') L.s.phase = 'monte'; },
      pas(dt) { const s = L.s; if (s.phase !== 'monte') return; s.lev = Math.min(s.levMax, s.lev + 15 * dt); if (s.lev >= s.levMax) { s.phase = 'haut'; L.marche = false; } },
      dessin() {
        const s = L.s, sy = SYSTEMES[s.sys], fant = [], poig = [], b = s.b, cx = (b.lo[0] + b.hi[0]) / 2, cy = (b.lo[1] + b.hi[1]) / 2, CORDE = [0.6, 0.38, 0.1, 1];
        const r = 5, ecart = 2 * r + 3, top = b.hi[2] + s.lev, zb = b.hi[2] + s.levMax + 70, zh = zb - 12, zbas = top + 16;
        /* la poutre et les poulies du haut (fixes, en bleu) ; celles du bas (mobiles, en vert) montent avec la charge */
        fant.push({ seg: [cx - 50, cy, zb, cx + 60, cy, zb, cx - 50, cy, zb + 4, cx + 60, cy, zb + 4, cx - 50, cy, zb, cx - 50, cy, zb + 4, cx + 60, cy, zb, cx + 60, cy, zb + 4], c: GRIS });
        const xh = i => cx + (i - (sy.haut - 1) / 2) * ecart, xb = i => cx + (i - (sy.bas - 1) / 2) * ecart;
        for (let i = 0; i < sy.haut; i++) fant.push({ seg: cercle([xh(i), cy, zh], r, [0, 1, 0]), c: BLEU }, { seg: [xh(i), cy, zh, xh(i), cy, zb], c: GRIS });
        for (let i = 0; i < sy.bas; i++) fant.push({ seg: cercle([xb(i), cy, zbas], r, [0, 1, 0]), c: VERT });
        if (sy.bas) fant.push({ seg: [cx - (sy.bas - 1) / 2 * ecart, cy, zbas, cx + (sy.bas - 1) / 2 * ecart, cy, zbas, cx, cy, zbas, cx, cy, top], c: GRIS });
        /* les brins porteurs : chacun porte P / n */
        const n = sy.brins, W = Math.max(sy.haut, sy.bas, 1) * ecart - 4;
        for (let k = 0; k < n; k++) { const x = n === 1 ? cx - r : cx - W / 2 + W * k / (n - 1) - r / 2; fant.push({ seg: [x, cy, sy.bas ? zbas : top, x, cy, zh], c: CORDE }); }
        /* le brin libre : du dernier réa du haut, il passe sur un renvoi au bout de la poutre, descend, puis on le tire le long du sol */
        const xr = xh(sy.haut - 1) + r, xg = Math.max(xr + 8, b.hi[0] + 15), xm = xg + 12 + n * s.lev;
        fant.push({ seg: [xr, cy, zh, xr, cy, zh + r, xr, cy, zh + r, xg, cy, zh + r, xg, cy, zh + r, xg + r, cy, zh, xg + r, cy, zh, xg + r, cy, 1.5, xg + r, cy, 1.5, xm, cy, 1.5], c: CORDE }, { seg: cercle([xg, cy, zh], r, [0, 1, 0]), c: GRIS });
        fleche([xm, cy, 1.5], [xm + 16, cy, 1.5], ROUGE, fant); poig.push({ id: '__m', fixe: true, p: [xm, cy, 1.5], c: ROUGE, t: 12 });
        const items = [];
        if (s.src === 'piece' && s.pc) items.push(item(s.pc, s.pc.R0, V.add(s.pc.t0, [0, 0, s.lev])));
        else { items.push(Object.assign(caisse(b.lo, b.hi, [0.62, 0.45, 0.25]), { t: [0, 0, s.lev] })); const q = [[b.lo[0], b.lo[1]], [b.hi[0], b.lo[1]], [b.hi[0], b.hi[1]], [b.lo[0], b.hi[1]]]; fant.push({ seg: [...polygone(q, s.lev), ...polygone(q, b.hi[2] + s.lev), ...q.flatMap(p => [p[0], p[1], s.lev, p[0], p[1], b.hi[2] + s.lev])], c: [0.3, 0.2, 0.1, 1] }); }
        return { items, deco: { fant, poig } };
      },
      resultats() {
        const s = L.s, r = s.r, sy = SYSTEMES[s.sys];
        return 'Charge : <b>' + fM(s.masse) + '</b> → poids P = m g = <b>' + fN(r.W) + '</b>' +
          '<br>' + sy.brins + ' brin' + (sy.brins > 1 ? 's portent' : ' porte') + ' la charge : effort idéal P / ' + sy.brins + ' = ' + fN(r.Fideal) +
          '<br>Rendement : ' + f(s.eta, 2) + ' par poulie, ' + (sy.haut + sy.bas) + ' poulie' + (sy.haut + sy.bas > 1 ? 's' : '') + ' → ' + f(r.rendement * 100, 0) + ' %' +
          '<br>Effort réel à la main : <b>' + fN(r.F) + '</b> (comme soulever ' + fM(r.F / P.g) + ')' +
          '<br>Pour monter la charge de ' + s.levMax + ' mm, il faut tirer <b>' + r.corde + ' mm</b> de corde' +
          '<br>Travail fourni ' + f(r.travail, 2) + ' J pour un travail utile de ' + f(r.utile, 2) + ' J' + (s.phase === 'haut' ? '<br><b style="color:var(--ok)">Charge levée.</b>' : '');
      },
      physique: '<p>Une <b>poulie fixe</b> change seulement la direction de l’effort. Une <b>poulie mobile</b> partage la charge entre deux brins : chacun ne porte que la moitié du poids. Un <b>palan</b> à n brins divise l’effort par n.</p><p>Rien n’est gratuit : pour monter la charge de h, il faut tirer n × h de corde. Le <b>travail</b> W = F × d est le même (aux frottements près) : on échange de la force contre de la distance. Chaque poulie perd un peu d’énergie (rendement η) : l’effort réel vaut P / (n × η<sup>k</sup>).</p><p>Sur un chantier : une chèvre, un palan, une grue utilisent ce principe.</p>'
    };

    /* ---------- 5. Engrenages ---------- */
    EXP.engrenages = {
      titre: 'Engrenages qui tournent', groupe: 'Mécanismes', icone: 'phEngrenage',
      intro: 'Les roues dentées qui ont le <b>même module</b> et le bon <b>entraxe</b> (a = m × (Z₁ + Z₂) / 2) engrènent : la roue menante (celle que tu as cliquée) entraîne les autres. Deux roues qui engrènent tournent en <b>sens contraires</b> ; la plus grande tourne moins vite mais avec plus de couple.',
      besoin: () => api.objets().filter(o => estRoue(o) && o.vis !== false).length >= 2 ? null : 'Il faut au moins deux roues dentées (Créer › Paramétrique › Roue dentée).',
      exemple: () => { const a = api.creer('engrenage', [-24, 0, 0]), b = api.creer('engrenage', [24, 0, 0]); a.etat.engrenage.Z = 16; b.etat.engrenage.Z = 32; a.etat.engrenage.m = 2; b.etat.engrenage.m = 2; b.pos = [24, 0, 0]; api.choisir(a.id); api.valider(); },
      reglages(el) {
        curseur(el, 'Vitesse de la roue menante', L.s, 'N', 5, 600, 5, 'tr/min', () => this.calculer());
        curseur(el, 'Couple d’entrée', L.s, 'C', 0.1, 20, 0.1, 'N·m', () => this.calculer());
      },
      init() {
        const gs = api.objets().filter(o => estRoue(o) && o.vis !== false), anc = L.s || {};
        const roues = gs.map(o => { const p = o.etat.engrenage || {}, pc = piece(o), b = boite(monde(pc, pc.R0, pc.t0)); return { o, pc, Z: p.Z, m: p.m, x: o.pos[0], y: o.pos[1], z0: b.lo[2], z1: b.hi[2], axeOK: Math.abs(((o.rot[0] % 360) + 360) % 360) < 0.5 && Math.abs(((o.rot[1] % 360) + 360) % 360) < 0.5, rz: o.rot[2] * Math.PI / 180 }; });
        const sel = api.selO(), i0 = Math.max(0, roues.findIndex(r => sel && r.o.id === sel.id));
        L.s = { roues, menante: i0, N: anc.N || 60, C: anc.C || 1, angle: 0, phase: 'attente' };
        this.calculer();
      },
      calculer() {
        const s = L.s, r = P.engrenages(s.roues); s.liens = r.liens; s.ecarts = r.ecarts;
        s.w = P.vitesses(s.roues, s.liens, s.menante, s.N);
        /* calage : chaque roue menée part avec ses dents dans les creux de la roue qui l'entraîne */
        s.rot0 = s.roues.map(x => x.rz); const vu = s.roues.map(() => false), file = [s.menante]; vu[s.menante] = true;
        while (file.length) { const i = file.shift(); for (const l of s.liens) { const j = l.i === i ? l.j : l.j === i ? l.i : -1; if (j < 0 || vu[j]) continue; const a = s.roues[i], b = s.roues[j], ang = Math.atan2(b.y - a.y, b.x - a.x); s.rot0[j] = P.calage(a, b, ang, s.rot0[i]); vu[j] = true; file.push(j); } }
        const vmax = Math.max(...s.w.filter(x => x !== null).map(Math.abs), 1); s.visu = Math.min(1, 50 / vmax);    // à l'écran : 50 tr/min au plus
      },
      lancer() { L.s.phase = 'tourne'; },
      pas(dt) { L.s.angle += 2 * Math.PI / 60 * L.s.visu * dt; },
      dessin() {
        const s = L.s, items = [], fant = [];
        s.roues.forEach((r, i) => {
          const w = s.w[i], a = w === null ? r.rz : s.rot0[i] + (w * s.angle), R = r.axeOK ? P.rot([0, 0, 1], a) : r.pc.R0;
          items.push(item(r.pc, R, r.pc.t0));
          if (w !== null) { const c = [r.x, r.y, r.z1 + 2], rr = r.m * r.Z / 2; fant.push({ seg: cercle(c, rr, [0, 0, 1], 48), c: i === s.menante ? ROUGE : [0.2, 0.45, 0.8, 0.8] }); }
        });
        for (const l of s.liens) { const a = s.roues[l.i], b = s.roues[l.j]; fant.push({ seg: [a.x, a.y, a.z1 + 2, b.x, b.y, b.z1 + 2], c: GRIS }); }
        return { items, deco: { fant } };
      },
      resultats() {
        const s = L.s, m0 = s.roues[s.menante]; let h = '';
        s.roues.forEach((r, i) => {
          const w = s.w[i];
          h += '<b>' + r.o.nom + '</b>' + (i === s.menante ? ' (menante)' : '') + ' — Z = ' + r.Z + ', m = ' + f(r.m, 1) + ' : ' + (w === null ? '<i>n’engrène avec aucune roue qui tourne</i>' : f(Math.abs(w), 1) + ' tr/min, sens ' + (w > 0 ? 'inverse des aiguilles d’une montre' : 'des aiguilles d’une montre') + ', couple ' + f(s.C * r.Z / m0.Z, 2) + ' N·m') + '<br>';
        });
        for (const e of s.ecarts) {
          const a = s.roues[e.i], b = s.roues[e.j];
          h += '<span style="color:var(--alerte)">« ' + a.o.nom + ' » et « ' + b.o.nom + ' » : ' + (e.memeModule ? 'entraxe ' + f(e.d, 2) + ' mm, il faut ' + f(e.attendu, 2) + ' mm (m × (Z₁ + Z₂) / 2).' : 'modules différents (' + f(a.m, 1) + ' et ' + f(b.m, 1) + ') : elles ne peuvent pas engrener.') + '</span><br>';
        }
        if (s.visu < 1) h += '<i>À l’écran, la rotation est ralentie (× ' + f(s.visu, 2) + ').</i>';
        return h;
      },
      boutons() {
        const s = L.s, l = [];
        for (const e of s.ecarts) if (e.memeModule) {
          const a = s.roues[e.i], b = s.roues[e.j];
          l.push(['Placer « ' + b.o.nom + ' » à ' + f(e.attendu, 2) + ' mm', () => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d; b.o.pos[0] = Math.round((a.x + ux * e.attendu) * 100) / 100; b.o.pos[1] = Math.round((a.y + uy * e.attendu) * 100) / 100; api.valider(); api.dire('Roue déplacée : elles engrènent (Ctrl + Z pour revenir).'); recommencer(); }]);
        }
        return l;
      },
      physique: '<p>Le <b>module</b> m fixe la taille des dents : deux roues n’engrènent que si elles ont le même. Le diamètre primitif vaut d = m × Z, donc l’<b>entraxe</b> de deux roues est a = m × (Z₁ + Z₂) / 2.</p><p>Les dents passent une à une : N₁ × Z₁ = N₂ × Z₂. Le <b>rapport de réduction</b> r = Z₁ / Z₂ = N₂ / N₁. La puissance se conserve (aux pertes près) : ce qu’on perd en vitesse, on le gagne en <b>couple</b> (C₂ = C₁ × Z₂ / Z₁).</p>'
    };

    /* ---------- 6. Vissage et serrage ---------- */
    EXP.vissage = {
      titre: 'Vissage et serrage', groupe: 'Mécanismes', icone: 'phVis',
      intro: 'L’écrou se visse sur la vis <b>seulement si le filetage est le même</b> (diamètre, pas, sens). À chaque tour, il avance d’<b>un pas</b>. Une fois en appui, on le serre : l’effort tire sur la vis… jusqu’à la casser si elle n’est pas assez résistante.',
      besoin: () => api.objets().some(o => o.type === 'vis') && api.objets().some(o => o.type === 'ecrou') ? null : 'Il faut une vis et un écrou (Créer › Visserie).',
      exemple: () => { const v = api.creer('vis', [0, 0, 0]); v.etat.l = 30; const e = api.creer('ecrou', [0, 0, 0]); e.pos = [0, 0, X.N[8].k + 30 + 2]; api.choisir(v.id); api.valider(); },
      reglages(el) { curseur(el, 'Couple de serrage', L.s, 'C', 0, 60, 0.5, 'N·m', () => this.calculer()); },
      init() {
        const vis = api.objets().filter(o => o.type === 'vis'), ecr = api.objets().filter(o => o.type === 'ecrou'), anc = L.s || {};
        let paire = null;
        for (const e of ecr) for (const v of vis) { const d = Math.hypot(e.pos[0] - v.pos[0], e.pos[1] - v.pos[1]); if (!paire || d < paire.d) paire = { v, e, d }; }
        const s = { C: anc.C || 5, phase: 'attente', paire };
        if (paire) {
          const v = paire.v, e = paire.e, ev = X.propre(v.etat, false), ee = X.propre(e.etat, true), T0 = X.N[ev.d];
          const k = ev.tete === 'hex' ? T0.k : ev.tete === 'chc' ? ev.d : 0;
          Object.assign(s, { ev, ee, pv: piece(v), pe: piece(e), zTete: v.pos[2] + k, zBout: v.pos[2] + k + ev.l, z: e.pos[2], ok: P.compatibles(ev, ee), axe: paire.d < 0.3 * ev.d && [v, e].every(o => Math.abs(o.rot[0] % 360) < 0.5 && Math.abs(o.rot[1] % 360) < 0.5), tours: 0 });
          s.z = Math.min(s.z, s.zBout); s.z0 = s.z;
        }
        L.s = s; if (paire) this.calculer();
      },
      calculer() { const s = L.s; if (!s.paire) return; s.r = P.vissage({ d: s.ev.d, pas: s.ev.pas, C: s.C, mat: mat() }); },
      lancer() { const s = L.s; if (!s.paire || !s.axe) return; if (s.phase === 'attente') s.phase = s.ok ? 'visse' : 'bloque'; else if (s.phase === 'appui') s.phase = 'serre'; },
      pas(dt) {
        const s = L.s; if (!s.paire) return;
        const P0 = s.ev.pas, vit = Math.max(1.5, (s.z0 - s.zTete) / P0 / 5) * 2 * Math.PI;   // au moins 1,5 tour par seconde, et pas plus de 5 s pour descendre
        if (s.phase === 'visse') { const da = vit * dt; s.z -= P0 * da / (2 * Math.PI); s.tours += da / (2 * Math.PI); if (s.z <= s.zTete) { s.z = s.zTete; s.phase = 'appui'; L.marche = false; } }
        else if (s.phase === 'bloque') { s.choc = (s.choc || 0) + dt; if (s.choc > 1.2) { s.phase = 'refus'; L.marche = false; } }
        else if (s.phase === 'serre') { s.serre = Math.min(1, (s.serre || 0) + dt / 1.5); if (s.serre >= 1) { s.phase = s.r.casse ? 'casse' : 'serre-ok'; L.marche = false; } }
      },
      dessin() {
        const s = L.s; if (!s.paire) return { items: [], deco: {} };
        const sens = s.ev.gauche ? -1 : 1, ang = sens * 2 * Math.PI * (s.z - s.paire.v.pos[2]) / s.ev.pas + (s.phase === 'bloque' ? Math.sin((s.choc || 0) * 40) * 0.15 : 0);
        const items = [item(s.pv, s.pv.R0, s.pv.t0)];
        const t = s.phase === 'casse' ? [s.pe.t0[0] + 3, s.pe.t0[1], s.z + 4] : [s.pe.t0[0], s.pe.t0[1], s.z];
        items.push(item(s.pe, s.axe ? P.rot([0, 0, 1], ang) : s.pe.R0, s.axe ? [s.paire.v.pos[0], s.paire.v.pos[1], t[2]] : s.pe.t0));
        const fant = []; if (s.phase === 'serre' || s.phase === 'serre-ok' || s.phase === 'casse') { const x = s.paire.v.pos; fleche([x[0], x[1], s.zTete + 2], [x[0], x[1], s.zBout + 12], s.phase === 'casse' ? ROUGE : [0.9, 0.5, 0.05, 1], fant); }
        return { items, deco: { fant } };
      },
      resultats() {
        const s = L.s; if (!s.paire) return 'Aucune paire vis / écrou.';
        const dv = X.designation(s.ev, false), de = X.designation(s.ee, true);
        let h = 'Vis : ' + dv + '<br>Écrou : ' + de + '<br>';
        if (!s.axe) return h + '<span style="color:var(--alerte)">L’écrou n’est pas dans l’axe de la vis.</span>';
        if (!s.ok) {
          const p = []; if (+s.ev.d !== +s.ee.d) p.push('diamètres différents (M' + f(s.ev.d, 1) + ' et M' + f(s.ee.d, 1) + ')'); if (+s.ev.pas !== +s.ee.pas) p.push('pas différents (' + f(s.ev.pas, 2) + ' et ' + f(s.ee.pas, 2) + ' mm)'); if (!!s.ev.gauche !== !!s.ee.gauche) p.push('sens de filet différents');
          return h + '<b style="color:var(--erreur)">L’écrou ne prend pas</b> : ' + p.join(', ') + '. Les filets ne s’emboîtent pas.';
        }
        h += 'Même filetage : <b>l’écrou se visse</b>. Un tour = un pas = ' + f(s.ev.pas, 2) + ' mm.<br>Tours faits : <b>' + f(s.tours, 1) + '</b> pour descendre de ' + f(s.z0 - s.z, 1) + ' mm';
        if (s.phase === 'appui' || s.phase === 'serre' || s.phase === 'serre-ok' || s.phase === 'casse') {
          const r = s.r;
          h += '<br><br>Serrage à ' + f(s.C, 1) + ' N·m → effort dans la vis F ≈ C / (0,2 d) = <b>' + fN(r.F) + '</b>' +
            '<br>Section résistante As = ' + f(r.As, 1) + ' mm² → contrainte σ = F / As = <b>' + f(r.sigma, 0) + ' MPa</b> (' + mat().nom + ' : rupture vers ' + mat().sr + ' MPa)' +
            '<br>Couple qui casse la vis : environ <b>' + f(r.Crup, 1) + ' N·m</b>';
          if (s.phase === 'serre-ok') h += '<br><b style="color:var(--ok)">Serré sans casser.</b>';
          if (s.phase === 'casse') h += '<br><b style="color:var(--erreur)">La vis casse</b> au fond du filet, juste sous l’écrou.';
          if (s.phase === 'appui') h += '<br><i>Règle le couple, puis « Lancer » pour serrer.</i>';
        }
        return h;
      },
      boutons() {
        const s = L.s; if (!s.paire || s.axe) return [];
        return [['Mettre l’écrou dans l’axe de la vis', () => { const v = s.paire.v, e = s.paire.e; e.rot = [0, 0, 0]; v.rot[0] = v.rot[1] = 0; e.pos = [v.pos[0], v.pos[1], s.zBout + 2]; api.valider(); recommencer(); }]];
      },
      physique: '<p>Une vis est un <b>plan incliné enroulé</b> : en tournant d’un tour, l’écrou avance d’un <b>pas</b>. Il faut le même diamètre, le même pas et le même sens de filet pour que les filets s’emboîtent.</p><p>En serrant avec un couple C, on tire sur la vis avec une force F ≈ C / (0,2 × d) (0,2 tient compte des frottements). Cette force se répartit sur la <b>section résistante</b> As du noyau de la vis : σ = F / As. Si σ dépasse la résistance du matériau, la vis casse. C’est pour cela qu’on serre « au couple », avec une clé dynamométrique.</p>'
    };

    /* ---------- 7. Flexion : déformation et rupture ---------- */
    EXP.flexion = {
      titre: 'Flexion : déformation et rupture', groupe: 'Résistance', icone: 'phFlexion',
      intro: 'La pièce choisie est posée sur <b>deux appuis</b> et chargée en son milieu, comme une poutre. Elle <b>fléchit</b> (couleurs : rouge = étirée, bleu = comprimée) ; si la contrainte atteint la résistance du matériau, elle <b>casse</b>.',
      besoin: () => cible() ? null : 'Pose une pièce longue (une poutre) sur le plateau, puis clique-la.',
      reglages(el) {
        curseur(el, 'Charge au milieu', L.s, 'kg', 0, Math.max(1, Math.ceil(L.s.r0 ? L.s.r0.Frupture / P.g * 1.3 : 10)), Math.max(0.01, Math.ceil(L.s.r0 ? L.s.r0.Frupture / P.g * 1.3 : 10) / 200), 'kg', () => { L.s.phase = L.s.phase === 'casse' ? 'attente' : L.s.phase; this.calculer(); });
      },
      init() {
        const o = cible(), pc = piece(o), anc = L.s || {}, wm = monde(pc, pc.R0, pc.t0), b = boite(wm), dx = b.hi[0] - b.lo[0], dy = b.hi[1] - b.lo[1], axe = dx >= dy ? 0 : 1;
        const lo = b.lo[axe], hi = b.hi[axe], long = hi - lo, marge = long * 0.05, s1 = lo + marge, s2 = hi - marge, mil = (lo + hi) / 2;
        const sec = P.section(wm, axe, mil + 1e-4 * long);
        /* une pièce simple (un pavé : 8 sommets) ne peut pas se courber : on la recoupe en tranches fines le long de la portée */
        const fin = affiner(wm, axe, Array.from({ length: 47 }, (_, k) => lo + (k + 1) * long / 48), mil); fin.lissage = pc.m.lissage || 0;
        L.s = { pc, wm: fin, b, axe, s1, s2, L: s2 - s1, mil, sec, kg: anc.kg || 0, phase: 'attente', hauteur: b.hi[2] - b.lo[2], zh: Math.max(25, 0.3 * (s2 - s1)) };   // zh : la poutre est montée sur deux tréteaux
        if (!sec || !(sec.I > 0)) { L.s.erreur = 'Pas de section mesurable au milieu de la pièce (elle doit être fermée et traverser son milieu).'; return; }
        this.calculer();
        L.s.r0 = P.flexion({ F: 1, L: L.s.L, sec, mat: mat() });
      },
      calculer() {
        const s = L.s; if (s.erreur) return;
        s.r = P.flexion({ F: s.kg * P.g, L: s.L, sec: s.sec, mat: mat() }); s.r0 = P.flexion({ F: 1, L: s.L, sec: s.sec, mat: mat() });
        if (s.r.casse && s.phase !== 'casse') { s.phase = 'casse'; s.tc = 0; if (!L.marche) animer(); }   // cassée au curseur : on montre la rupture
        s.cache = null;
      },
      lancer() { const s = L.s; if (s.erreur) return; s.phase = 'charge'; s.kg = 0; },
      pas(dt) {
        const s = L.s; if (s.erreur) return;
        if (s.phase === 'charge') { const kgR = s.r0.Frupture / P.g; s.kg = Math.min(kgR * 1.0001, s.kg + kgR * dt / 5); this.calculer(); if (s.phase !== 'casse' && s.kg >= kgR) { s.phase = 'casse'; s.tc = 0; } }
        else if (s.phase === 'casse') { s.tc = Math.min(1, (s.tc || 0) + dt * 1.5); if (s.tc >= 1) L.marche = false; }
        else L.marche = false;
        s.cache = null;
      },
      dessin() {
        const s = L.s; if (s.erreur) return { items: [item(s.pc, s.pc.R0, s.pc.t0)], deco: {} };
        if (!s.cache) s.cache = this.deforme();
        const fant = [], ax = s.axe, b = s.b, pt = (u, z) => { const p = [0, 0, z]; p[ax] = u; p[1 - ax] = (b.lo[1 - ax] + b.hi[1 - ax]) / 2; return p; }, zb = b.lo[2] + s.zh, w = 0.3 * zb;
        for (const u of [s.s1, s.s2]) { const a = pt(u, zb), l = pt(u - w, 0), r = pt(u + w, 0), g = pt(u - 4, zb - 6), d = pt(u + 4, zb - 6); fant.push({ seg: [...a, ...l, ...a, ...r, ...g, ...d, ...a, ...g, ...a, ...d], c: [0.3, 0.33, 0.38, 1] }); }
        const F = s.kg * P.g, top = pt(s.mil, b.hi[2] + s.zh - s.cache.fmil); if (F > 0) fleche(V.add(top, [0, 0, 10 + Math.min(30, 4 * Math.log10(1 + F * 10) * 3)]), V.add(top, [0, 0, 1]), ROUGE, fant);
        return { items: s.cache.items, deco: { fant } };
      },
      deforme() {
        const s = L.s, m = mat(), ax = s.axe, F = s.kg * P.g, EI = m.E * 1e3 * s.sec.I, r = s.r, wm = s.wm;
        let amp = 1; if (r.fleche > 1e-9) amp = Math.max(1, Math.min(2000, 0.06 * s.L / r.fleche));
        if (r.plastique || (r.casse && P.ductile(m))) amp *= 1 + 6 * Math.min(1, (r.sigma - m.se) / Math.max(1e-9, m.sr - m.se));
        const casse = s.phase === 'casse', tc = s.tc || 0, v = wm.v.slice();
        for (let i = 0; i < v.length; i += 3) {
          const x = v[i + ax] - s.s1; let dz = -P.deformee(x, F, s.L, EI) * amp;
          if (casse) {   /* chaque moitié pivote sur son appui et tombe : le bout cassé descend */
            const a = tc * 0.5, u = v[i + ax], g = wm.cote[i / 3] === 'g', bras = g ? u - s.s1 : s.s2 - u;
            dz -= Math.max(0, bras) * Math.sin(a); v[i + ax] += (g ? -1 : 1) * tc * 1.5;
          }
          v[i + 2] += dz + s.zh;
        }
        /* couleurs : contrainte normale de flexion σ = −M (z − zc) / I, rapportée à la résistance */
        const M_ = x => (x <= 0 || x >= s.L) ? 0 : F / 2 * Math.min(x, s.L - x), sr = m.sr, f_ = wm.f, base = s.pc.col;
        const col = t => {
          const i = f_[t * 3] * 3, j = f_[t * 3 + 1] * 3, k = f_[t * 3 + 2] * 3, x = (wm.v[i + ax] + wm.v[j + ax] + wm.v[k + ax]) / 3 - s.s1, z = (wm.v[i + 2] + wm.v[j + 2] + wm.v[k + 2]) / 3;
          const sg = -M_(x) * (z - s.sec.wc) / s.sec.I / sr, a = Math.min(1, Math.abs(sg));
          if (F <= 0) return base;
          return sg > 0 ? [base[0] + (0.95 - base[0]) * a, base[1] * (1 - a) + 0.12 * a, base[2] * (1 - a) + 0.1 * a] : [base[0] * (1 - a) + 0.12 * a, base[1] * (1 - a) + 0.3 * a, base[2] + (0.95 - base[2]) * a];
        };
        const tp = M.tampons({ v, f: wm.f, lissage: s.pc.m.lissage || 0 }, s.pc.m.lissage || 0, col);
        return { items: [{ P: tp.P, N: tp.N, C: tp.C }], fmil: P.deformee(s.L / 2, F, s.L, EI) * amp, amp };
      },
      resultats() {
        const s = L.s; if (s.erreur) return '<span style="color:var(--erreur)">' + s.erreur + '</span>';
        const r = s.r, m = mat(), F = s.kg * P.g, elance = s.L / Math.max(1e-9, s.hauteur);
        let h = 'Portée L = ' + f(s.L, 1) + ' mm entre appuis · section au milieu : A = ' + f(s.sec.A, 1) + ' mm², I = ' + f(s.sec.I, 1) + ' mm⁴' +
          '<br>Charge : <b>' + f(s.kg, 3) + ' kg</b> → F = ' + fN(F) + ' · moment maxi M = F L / 4 = ' + f(r.Mmax / 1000, 3) + ' N·m' +
          '<br>Flèche f = F L³ / (48 E I) = <b>' + f(r.fleche, 3) + ' mm</b>' + (s.cache && s.cache.amp > 1.01 ? ' (exagérée × ' + f(s.cache.amp, 0) + ' à l’écran)' : '') +
          '<br>Contrainte maxi σ = M c / I = <b>' + f(r.sigma, 1) + ' MPa</b> · ' + m.nom + ' : limite élastique ' + m.se + ' MPa, rupture ' + m.sr + ' MPa' +
          '<br>Charge de rupture : environ <b>' + f(r.Frupture / P.g, 3) + ' kg</b> (' + fN(r.Frupture) + ')';
        if (s.phase === 'casse') h += '<br><b style="color:var(--erreur)">Rupture</b>' + (P.ductile(m) ? ' après une grande déformation : le matériau est ductile.' : ' nette et sans prévenir : le matériau est fragile.');
        else if (r.plastique) h += '<br><b style="color:var(--alerte)">Déformation permanente</b> : au-delà de la limite élastique, la pièce ne reviendra pas droite.';
        if (elance < 5) h += '<br><i>Pièce trapue (portée moins de 5 fois la hauteur) : le calcul de poutre ne donne qu’un ordre de grandeur.</i>';
        return h;
      },
      physique: '<p>Une poutre chargée <b>fléchit</b> : le dessous est <b>étiré</b> (traction, en rouge), le dessus est <b>comprimé</b> (en bleu). Au milieu, à mi-hauteur, la fibre neutre ne s’allonge pas.</p><p>La <b>flèche</b> f = F L³ / (48 E I) dépend du matériau (E, module d’Young) et surtout de la forme de la section (I, moment quadratique) : une planche posée <b>sur chant</b> est bien plus raide qu’à plat, car I = b h³ / 12 (la hauteur compte au cube).</p><p>La <b>contrainte</b> σ = M c / I est maximale au milieu, en haut et en bas. Au-delà de la <b>limite élastique</b>, la déformation devient permanente ; à la <b>résistance à la rupture</b>, la pièce casse. Un béton non armé casse très tôt en traction : c’est pour cela qu’on y met des <b>armatures</b> en acier, en bas des poutres.</p>'
    };

    /* recoupe chaque triangle par des plans perpendiculaires à l'axe (tranches de même épaisseur) ; les sommets communs sont
       recollés, sauf dans le plan de rupture (coupe) où chaque moitié garde les siens : la pièce peut s'y ouvrir. */
    function affiner(m, ax, plans, coupe) {
      const v = m.v, f = m.f, out = [], F = [], cotes = [], idx = new Map(), nb = plans.length, ech = 1e-6 * (Math.abs(plans[0] || 0) + Math.abs(plans[nb - 1] || 0) + 1);
      const tranche = u => { let a = 0, b = nb; while (a < b) { const c = (a + b) >> 1; if (plans[c] <= u) a = c + 1; else b = c; } return a; };   // nombre de plans sous u
      const sommet = (p, cote) => {
        let k = Math.round(p[0] * 1e4) + ',' + Math.round(p[1] * 1e4) + ',' + Math.round(p[2] * 1e4);
        if (coupe !== undefined && Math.abs(p[ax] - coupe) < ech) k += cote;
        let i = idx.get(k); if (i === undefined) { i = out.length / 3; out.push(p[0], p[1], p[2]); cotes.push(cote); idx.set(k, i); } return i;
      };
      const inter = (a, b, s) => { if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])))) [a, b] = [b, a]; const t = (s - a[ax]) / (b[ax] - a[ax]), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; p[ax] = s; return p; };
      const garder = (poly, s, dessous) => {
        const r = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length], da = a[ax] - s, db = b[ax] - s, ia = dessous ? da <= 0 : da >= 0, ib = dessous ? db <= 0 : db >= 0;
          if (ia) r.push(a); if (ia !== ib && da !== 0 && db !== 0) r.push(inter(a, b, s));
        }
        return r;
      };
      for (let t = 0; t < f.length; t += 3) {
        const tri = [f[t], f[t + 1], f[t + 2]].map(i => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]), us = tri.map(p => p[ax]), u0 = Math.min(...us), u1 = Math.max(...us);
        const plat = u1 - u0 < ech, k0 = plat ? tranche(u0) : tranche(u0 - ech), k1 = plat ? k0 : tranche(u1 + ech);   // un triangle plat dans un plan de coupe : une seule tranche
        for (let k = k0; k <= k1; k++) {
          let poly = tri;
          if (k > 0) poly = garder(poly, plans[k - 1], false); if (poly.length >= 3 && k < nb) poly = garder(poly, plans[k], true); if (poly.length < 3) continue;
          const um = poly.reduce((x, p) => x + p[ax], 0) / poly.length, cote = coupe !== undefined && um < coupe ? 'g' : 'd', ids = poly.map(p => sommet(p, cote));
          for (let j = 1; j + 1 < ids.length; j++) if (ids[0] !== ids[j] && ids[j] !== ids[j + 1] && ids[0] !== ids[j + 1]) F.push(ids[0], ids[j], ids[j + 1]);
        }
      }
      return { v: out, f: F, cote: cotes };
    }

    /* ---------- 8. Inertie ---------- */
    EXP.inertie = {
      titre: 'Inertie en rotation', groupe: 'Dynamique', icone: 'phInertie',
      intro: 'Toutes les pièces reçoivent le <b>même couple moteur</b> pour tourner autour de leur axe vertical. Celles dont la matière est loin de l’axe (grand <b>moment d’inertie</b> J) démarrent lentement ; les compactes démarrent vite. L’exemple pose un disque et un anneau de <b>même masse</b>.',
      besoin: () => pleins().length ? null : 'Pose au moins une pièce (deux, pour comparer : par exemple un disque et un anneau de même masse).',
      exemple: () => {
        const d = api.creer('cylindre', [-35, 0, 0]); Object.assign(d.etat, { d: 30, h: 6 }); d.nom = 'Disque';
        const r = api.creer('cylindre', [30, 0, 0]); Object.assign(r.etat, { d: 50, h: 6 }); r.nom = 'Anneau';
        const t = api.creer('cylindre', [30, 0, -1]); Object.assign(t.etat, { d: 40, h: 8 }); t.role = 'creux'; t.nom = 'Évidement de l’anneau';
        api.choisir(d.id); api.valider();
      },
      reglages(el) {
        curseur(el, 'Couple moteur', L.s, 'C', L.s.Cmax / 200, L.s.Cmax, L.s.Cmax / 200, 'µN·m', () => {});
        curseur(el, 'Durée de l’accélération', L.s, 'T', 0.5, 10, 0.5, 's', () => {});
      },
      init() {
        const anc = L.s && L.s.corps ? L.s : {}, corps = [];
        for (const o of pleins()) { const pc = piece(o), mp = masseDe(pc); if (!(mp.V > 0)) continue; const Gw = V.add(P.app(pc.R0, mp.G), pc.t0), Jw = P.mul(P.mul(pc.R0, mp.J), P.tr(pc.R0)); const b = boite(monde(pc, pc.R0, pc.t0)); corps.push({ pc, mp, Gw, Jz: Jw[8], w: 0, av: 0, haut: b.hi[2], ray: Math.max(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1]) / 2 }); }
        /* un couple qui amène la pièce la plus « lourde à lancer » à 60 tr/min en 3 s : arrondi à 1, 2 ou 5 */
        const T = anc.T || 3, c = Math.max(...corps.map(k => k.Jz), 1e-12) * 2 * Math.PI / T * 1e6, e = Math.pow(10, Math.floor(Math.log10(c))), Cn = (c / e >= 5 ? 5 : c / e >= 2 ? 2 : 1) * e;
        L.s = { corps, C: anc.Cn === Cn ? anc.C : Cn, Cn, Cmax: Cn * 10, T, temps: 0, phase: 'attente', visu: 1 };
      },
      lancer() { const s = L.s; s.phase = 'accelere'; s.temps = 0; for (const k of s.corps) { k.w = 0; k.av = 0; } },
      pas(dt) {
        const s = L.s; s.temps += dt; const C = s.C * 1e-6;
        for (const k of s.corps) if (s.phase === 'accelere') k.w += C / k.Jz * dt;
        const wmax = Math.max(...s.corps.map(k => k.w), 1e-9); s.visu = Math.min(1, 2 * Math.PI * 1.5 / wmax);   // à l'écran : 1,5 tour par seconde au plus, mêmes proportions
        for (const k of s.corps) k.av += k.w * s.visu * dt;
        if (s.phase === 'accelere' && s.temps >= s.T) s.phase = 'lancee';
        if (s.phase === 'lancee' && s.temps >= s.T + 3) { s.phase = 'fini'; L.marche = false; }
      },
      dessin() {
        const s = L.s, items = [], fant = [];
        for (const k of s.corps) {
          const Rz = P.rot([0, 0, 1], k.av), R = P.mul(Rz, k.pc.R0), t = V.add(k.Gw, P.app(Rz, V.sub(k.pc.t0, k.Gw)));
          items.push(item(k.pc, R, t)); fant.push({ seg: [k.Gw[0], k.Gw[1], 0, k.Gw[0], k.Gw[1], k.haut + 12], c: GRIS });
          /* un repère qui tourne avec la pièce : sans lui, un disque lisse aurait l'air immobile */
          const z = k.haut + 0.3, rr = k.ray * 1.05, c = Math.cos(k.av), si = Math.sin(k.av);
          fant.push({ seg: [k.Gw[0] - rr * c, k.Gw[1] - rr * si, z, k.Gw[0] + rr * c, k.Gw[1] + rr * si, z], c: [0.75, 0.2, 0.05, 1] }, { seg: [k.Gw[0] + rr * si * 0.5, k.Gw[1] - rr * c * 0.5, z, k.Gw[0] - rr * si * 0.5, k.Gw[1] + rr * c * 0.5, z], c: [0.15, 0.25, 0.45, 1] });
        }
        return { items, deco: { fant } };
      },
      resultats() {
        const s = L.s; let h = 'Couple moteur ' + f(s.C, s.C < 10 ? 2 : 0) + ' µN·m (' + f(s.C / 1000, 4) + ' mN·m) pendant ' + f(s.T, 1) + ' s · temps ' + f(s.temps, 1) + ' s<br>';
        for (const k of s.corps) h += '<b>' + k.pc.o.nom + '</b> — ' + fM(k.mp.m) + ' · J = ' + f(k.Jz * 1e7, 2) + ' g·cm² · α = C / J = ' + f(s.C * 1e-6 / k.Jz, 1) + ' rad/s² · vitesse <b>' + f(k.w * 60 / (2 * Math.PI), 0) + ' tr/min</b> · énergie ½ J ω² = ' + f(0.5 * k.Jz * k.w * k.w * 1000, 2) + ' mJ<br>';
        if (s.visu < 1) h += '<i>À l’écran, la rotation est ralentie (× ' + f(s.visu, 3) + ').</i>';
        return h;
      },
      physique: '<p>Pour faire tourner un objet, il faut un <b>couple</b> C. L’accélération angulaire vaut α = C / J : J, le <b>moment d’inertie</b>, mesure la résistance à la mise en rotation. Il dépend de la masse <b>et de sa distance à l’axe</b> : J = Σ m r². Un anneau est bien plus difficile à lancer qu’un disque de même masse.</p><p>Une fois lancée, la pièce garde son énergie de rotation ½ J ω² : c’est le principe du <b>volant d’inertie</b> (moteurs, toupies, stockage d’énergie).</p>'
    };

    /* =====================================================================================================
       le moteur du laboratoire : ouverture, boucle d'animation, dessin, panneau, ruban
       ===================================================================================================== */
    function boucle(t) {
      if (!L.actif || !L.marche) { raf = 0; return; }
      let dt = Math.min(0.05, (t - avant) / 1000) * L.ralenti; avant = t;
      const n = Math.max(1, Math.ceil(dt / 0.002)); for (let i = 0; i < n && L.marche; i++) EXP[L.cle].pas(dt / n);
      L.t += dt; dessiner();
      if (!L.marche) { raf = 0; api.panneau(); api.majEtat(); return; }   // l'expérience est finie : boutons et résultats à jour
      if (t - dernierRes > 120) { dernierRes = t; majResultats(); }
      raf = requestAnimationFrame(boucle);
    }
    function demarrer() {
      const e = EXP[L.cle]; if (!e || L.erreur) return;
      if (L.s && (L.s.fini || L.s.phase === 'repos' || L.s.phase === 'casse' || L.s.phase === 'renverse' || L.s.phase === 'parti' || L.s.phase === 'refus' || L.s.phase === 'serre-ok' || L.s.phase === 'haut' || L.s.phase === 'fini')) recommencer();
      e.lancer(); L.marche = true; avant = performance.now(); if (!raf) raf = requestAnimationFrame(boucle); api.panneau(); api.majEtat();
    }
    function animer() { L.marche = true; avant = performance.now(); if (!raf) raf = requestAnimationFrame(boucle); }
    function pause() { L.marche = false; api.panneau(); api.majEtat(); }
    function recommencer() { L.marche = false; const e = EXP[L.cle]; L.t = 0; L.erreur = e.besoin(); if (!L.erreur) e.init(true); dessiner(); api.panneau(); api.majEtat(); }
    L.recommencer = recommencer;
    function dessiner() {
      if (!L.actif) return;
      if (L.erreur) { api.peindre(pleins().map(o => { const pc = piece(o); return item(pc, pc.R0, pc.t0); }), {}); return; }
      const d = EXP[L.cle].dessin(); api.peindre(d.items, d.deco || {});
    }
    L.redessiner = dessiner;
    function majResultats() { const z = document.getElementById('laboRes'); if (z && !L.erreur) z.innerHTML = EXP[L.cle].resultats(); }

    L.ouvrir = function (cle) {
      if (api.edition && api.edition.actif) api.edition.sortir(true);
      L.actif = true; L.cle = cle; L.s = null; L.t = 0;
      api.setOnglet('physique'); recommencer(); api.ruban(); api.majEtat(); api.cadrer();
    };
    L.fermer = function (silence) {
      if (!L.actif) return; L.marche = false; L.actif = false; L.cle = null; L.s = null; L.erreur = null; if (raf) cancelAnimationFrame(raf); raf = 0;
      if (!silence) api.tout();
    };
    L.clic = function (r) {
      const h = api.viser(r); if (!h || !h.o) return;
      api.choisir(h.o.id); if (!L.marche) { recommencer(); api.dire('Pièce choisie pour l’expérience : « ' + h.o.nom + ' ».'); }
    };
    L.touche = function (e) {
      if (!L.actif) return false;
      if (e.key === 'Escape') { L.fermer(); return true; }
      if (e.key === ' ') { L.marche ? pause() : demarrer(); return true; }
      return false;
    };
    L.message = () => 'Laboratoire — ' + EXP[L.cle].titre + ' · Espace : lancer / pause · clic sur une pièce : la choisir · Échap : quitter';

    /* ---------- réglages : petites briques ---------- */
    function curseur(el, nom, obj, cle, min, max, pas, unite, apres) {
      const d = document.createElement('div'); d.className = 'curseur';
      const tete = document.createElement('div'); tete.className = 'tete'; const lab = document.createElement('label'); lab.textContent = nom; const out = document.createElement('output'); tete.append(lab, out);
      const inp = document.createElement('input'); inp.type = 'range'; inp.min = min; inp.max = max; inp.step = pas; inp.value = obj[cle]; inp.setAttribute('aria-label', nom);
      const montrer = () => { out.textContent = nb(obj[cle], pas < 0.01 ? 3 : pas < 1 ? 2 : 0) + (unite ? ' ' + unite : ''); }; montrer();
      inp.addEventListener('input', () => { obj[cle] = +inp.value; montrer(); apres(); dessiner(); majResultats(); });
      d.append(tete, inp); el.appendChild(d);
    }
    function liste(el, nom, valeur, options, apres) {
      const g = document.createElement('div'); g.className = 'grille'; g.style.marginBottom = '6px';
      const l = document.createElement('label'), s = document.createElement('select'), id = 'lab' + Math.random().toString(36).slice(2, 8); l.textContent = nom; l.htmlFor = id; s.id = id;
      for (const [v, lib] of options) { const o = document.createElement('option'); o.value = String(v); o.textContent = lib; if (String(v) === String(valeur)) o.selected = true; s.appendChild(o); }
      s.addEventListener('change', () => { apres(s.value); dessiner(); majResultats(); });
      g.append(l, s); el.appendChild(g);
    }

    /* ---------- fenêtre Propriétés ---------- */
    L.panneau = function (p, ui, bloc) {
      const e = EXP[L.cle], b = bloc(p, 'labo', 'Laboratoire — ' + e.titre, 'forme');
      ui.note(b, e.intro);
      if (L.erreur) {
        b.appendChild(Object.assign(document.createElement('p'), { className: 'aide', innerHTML: '<b>' + L.erreur + '</b>' }));
        const l = [['Réessayer', recommencer]]; if (e.exemple) l.unshift(['Poser un exemple', () => { e.exemple(); recommencer(); api.cadrer(); }, { fort: true }]);
        ui.boutons(b, l); ui.boutons(b, [['Quitter le laboratoire · Échap', L.fermer]]); return;
      }
      liste(b, 'Matériau', L.mat, Object.entries(P.MATERIAUX).map(([k, m]) => [k, m.nom]), v => { L.mat = v; recommencer(); });
      if (e.reglages) e.reglages(b);
      liste(b, 'Vitesse de l’animation', L.ralenti, [[1, 'Temps réel'], [0.5, 'Ralenti × 2'], [0.25, 'Ralenti × 4'], [0.1, 'Ralenti × 10']], v => { L.ralenti = +v; });
      ui.boutons(b, [[L.marche ? '⏸ Pause · Espace' : '▶ Lancer · Espace', () => (L.marche ? pause() : demarrer()), { fort: true }], ['↺ Recommencer', recommencer]]);
      const extra = e.boutons ? e.boutons() : []; if (extra.length) ui.boutons(b, extra);
      if (e.exemple) ui.boutons(b, [['Poser un exemple', () => { e.exemple(); recommencer(); api.cadrer(); }]]);
      const r = bloc(p, 'laboRes', 'Résultats'), z = document.createElement('div'); z.id = 'laboRes'; z.className = 'info'; z.style.lineHeight = '1.55'; z.innerHTML = e.resultats(); r.appendChild(z);
      const ph = bloc(p, 'laboPhys', 'La physique'); ph.insertAdjacentHTML('beforeend', '<div class="note" style="background:none;padding:0">' + e.physique + '</div>');
      ui.boutons(ph, [['Quitter le laboratoire · Échap', L.fermer]]);
      ui.aide(ph, 'Les valeurs des matériaux sont des ordres de grandeur ; une pièce imprimée est supposée pleine. Le projet n’est pas modifié par l’expérience.');
    };

    /* ---------- ruban (onglet Physique) ---------- */
    L.ruban = function (G, B) {
      let groupe = null, z = null;
      for (const [cle, e] of Object.entries(EXP)) {
        if (e.groupe !== groupe) { groupe = e.groupe; z = G(groupe); }
        B(z, e.icone, e.titre.split(' :')[0].replace('Flexion', 'Flexion').replace('Engrenages qui tournent', 'Engrenages').replace('Inertie en rotation', 'Inertie').replace('Gravité et équilibre', 'Gravité').replace('Chute et choc', 'Chocs').replace('Poulies et palans', 'Poulies').replace('Vissage et serrage', 'Vissage'), () => L.ouvrir(cle), { actif: L.actif && L.cle === cle, titre: e.titre });
      }
      if (L.actif) { z = G('Laboratoire'); B(z, 'terminer', 'Quitter', L.fermer, { touche: 'Échap', titre: 'Revenir au projet' }); }
    };
    return L;
  };
})(globalThis.ME = globalThis.ME || {});
