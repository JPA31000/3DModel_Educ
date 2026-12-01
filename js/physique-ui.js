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

    /* =====================================================================================================
       LE MOTEUR PARTAGÉ (js/physique.js) : toutes les pièces du projet deviennent de vrais corps rigides.
       Les quatre premières expériences s'en servent, ce qui fait agir tous les principes EN MÊME TEMPS :
       poids, contacts entre pièces, frottement, rebond, inertie de rotation, vent, rupture au choc.
       ===================================================================================================== */
    function monterScene(o) {
      o = o || {};
      const l = [];
      for (const x of pleins()) {
        const pc = piece(x), mp = masseDe(pc); if (!(mp.V > 0)) continue;
        const b = P.CorpsRigide({ pts: pc.loc, mp, R: pc.R0, t: pc.t0, mat: mat(), nom: x.nom, obj: x, fixe: o.fixe === x.id });
        b.pc = pc; b.mp = mp; b.cap = P.capacite(mat(), mp.V); b.casse = false;
        l.push(b);
      }
      if (o.hauteur) for (const b of l) if (!b.fixe) b.c[2] += o.hauteur;
      return P.Scene(l, { vent: o.vent || null });
    }
    /* le polygone sur lequel une pièce s'appuie */
    function appuiDe(b) {
      let z0 = Infinity; const pts = [];
      for (const q of b.som) { const z = b.pt(q)[2]; if (z < z0) z0 = z; }
      for (const q of b.som) { const p = b.pt(q); if (p[2] < z0 + 0.6) pts.push([p[0], p[1]]); }
      return { z0, h: P.enveloppe(pts) };
    }
    const dedansAppui = (h, g) => {
      if (h.length < 3) return false;
      for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; if ((b[0] - a[0]) * (g[1] - a[1]) - (b[1] - a[1]) * (g[0] - a[0]) < -1e-9) return false; }
      return true;
    };
    /* une pièce emportée loin du plateau : on la laisse sortir du décor puis on l'arrête */
    function limiter(S) {
      for (const b of S.corps) { if (b.fixe || b.parti) continue; if (Math.hypot(b.c[0], b.c[1]) > 900 || b.c[2] < -400) { b.parti = true; b.fixe = true; b.v = [0, 0, 0]; b.w = [0, 0, 0]; } }
    }
    const casseEnCours = S => { const l = []; for (const b of S.corps) if (!b.casse && b.Emax > b.cap.Erup) { b.casse = true; l.push(b); } return l; };
    function dessinScene(S, reperes) {
      const items = [], fant = [], poig = [];
      for (const b of S.corps) {
        if (b.cache) continue;
        const pl = b.placement(); items.push(item(b.pc, pl.R, pl.t));
        if (b.casse) for (const f of b.faces) { const p = f.i.map(i => b.pt(b.som[i])); fant.push({ seg: [...p[0], ...p[1], ...p[1], ...p[2], ...p[2], ...p[0]], c: ROUGE }); }
        if (b.fixe && !b.parti) { const a = appuiDe(b); if (a.h.length >= 2) fant.push({ seg: polygone(a.h, a.z0 + 0.08), c: [0.3, 0.33, 0.38, 1] }); }
        if (!reperes || b.fixe) continue;
        const g = b.pt([0, 0, 0]), a = appuiDe(b);                 // le repère d'un corps a son origine au centre de gravité
        poig.push({ id: '__g', fixe: true, p: g, c: JAUNE, t: 10 });
        fant.push({ seg: [...g, g[0], g[1], Math.max(0, a.z0) + 0.05], c: [0.85, 0.65, 0, 0.9] });
        if (a.h.length >= 2) fant.push({ seg: polygone(a.h, a.z0 + 0.08), c: dedansAppui(a.h, g) ? VERT : ROUGE });
      }
      return { items, deco: { fant, poig } };
    }
    function etatDe(b) {
      if (b.parti) return '<b style="color:var(--alerte)">emportée hors du plateau</b>';
      if (b.casse) return '<b style="color:var(--erreur)">cassée au choc</b>';
      if (b.fixe) return 'fixée : elle sert de support';
      const v = V.len(b.v), a = appuiDe(b);
      if (b.dort > 0.5) return a.z0 < 1 ? (dedansAppui(a.h, b.pt([0, 0, 0])) ? '<b style="color:var(--ok)">posée, en équilibre</b>' : 'posée (calée par une voisine)') : 'posée sur une autre pièce, à ' + f(a.z0, 0) + ' mm';
      if (v > 0.05) return 'en mouvement, ' + f(v, 2) + ' m/s';
      return 'elle s’installe…';
    }
    const ligneCorps = b => '<b>' + b.nom + '</b> — ' + fM(b.m) + ' · ' + etatDe(b);

    /* ---------- le vent : des filets d'air qui contournent les pièces ---------- */
    const graineVent = (s, partout) => { const e = 3 * s.zone.R + 40; return { a: partout ? -e + Math.random() * 2 * e : -e, u: (Math.random() * 2 - 1) * (s.zone.R * 2 + 20), z: 0.5 + Math.random() * Math.max(20, s.zone.H * 1.6), vit: 1 }; };
    function grainesVent(s) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const b of s.S.corps) for (const q of b.som) { const p = b.pt(q); for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } }
      if (!isFinite(lo[0])) { lo[0] = lo[1] = -20; lo[2] = 0; hi[0] = hi[1] = 20; hi[2] = 40; }
      s.zone = { c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], R: Math.max(10, 0.5 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1])), H: Math.max(10, hi[2]) };
      s.parts = []; for (let i = 0; i < 150; i++) s.parts.push(graineVent(s, true));
    }
    function soufflerVent(s, dt) {
      if (!s.parts || !s.kmh) return;
      const U = 40 + s.kmh * 0.8, R = s.zone.R, etendue = 3 * R + 40;
      for (const p of s.parts) {
        let va = U, vu = 0; const x = p.a, y = p.u, r2 = x * x + y * y;
        if (p.z < s.zone.H * 1.05 && r2 > 1e-6) {
          const k = Math.min(1, R * R / r2); va = U * (1 - k * (x * x - y * y) / r2); vu = -U * 2 * k * x * y / r2;
          if (r2 < R * R) { const l = Math.sqrt(r2); p.u += (y >= 0 ? 1 : -1) * (R - l) * 0.5; }
        }
        p.a += va * dt; p.u += vu * dt; p.vit = Math.hypot(va, vu) / U;
        if (p.a > etendue || Math.abs(p.u) > R * 4 + 40) Object.assign(p, graineVent(s, false));
      }
    }
    function dessinVent(s, fant) {
      if (!s.parts || !s.kmh) return;
      const d = s.d, e1 = V.norm(V.cross([0, 0, 1], d));
      for (const p of s.parts) {
        const w = [s.zone.c[0] + d[0] * p.a + e1[0] * p.u, s.zone.c[1] + d[1] * p.a + e1[1] * p.u, p.z], l = 3 + 5 * p.vit, q = V.sub(w, V.mul(d, l));
        const c = Math.min(1, Math.max(0, (p.vit - 0.6) / 1.2));
        fant.push({ seg: [...q, ...w], c: [0.2 + 0.75 * c, 0.5 - 0.3 * c, 1 - 0.85 * c, 0.75] });
      }
    }
    const dirVent = deg => { const a = deg * Math.PI / 180; return [-Math.sin(a), Math.cos(a), 0].map(x => Math.abs(x) < 1e-12 ? 0 : x); };   // 0° : le vent vient du devant (−Y)
    function garderPositions(S) {
      for (const b of S.corps) { if (b.fixe || !b.obj) continue; const pl = b.placement(); b.obj.rot = P.versEuler(pl.R); b.obj.pos = pl.t.map(x => Math.round(x * 100) / 100); }
      api.valider(); api.dire('Positions gardées dans le projet (Ctrl + Z pour revenir).'); recommencer();
    }

    /* ---------- 1. Tout à la fois ---------- */
    EXP.tout = {
      titre: 'Tout à la fois', court: 'Tout', groupe: 'Scène', icone: 'phTout', entier: true,
      intro: 'Ici, <b>tous les principes agissent en même temps</b> et sur <b>toutes les pièces</b> : le poids les fait tomber, elles <b>se heurtent</b> et s’empilent, elles <b>glissent</b> ou <b>basculent</b>, elles <b>rebondissent</b>, elles <b>tournent</b> selon leur inertie, le <b>vent</b> les pousse, et un choc trop violent les <b>casse</b>.',
      besoin: () => pleins().length ? null : 'Pose au moins une pièce sur le plateau (onglet Créer).',
      reglages(el) {
        curseur(el, 'Hauteur de lâcher', L.s, 'hauteur', 0, 400, 5, 'mm', () => this.init(true));
        curseur(el, 'Vent', L.s, 'kmh', 0, 250, 5, 'km/h', () => this.souffle());
        if (L.s.kmh > 0) curseur(el, 'Direction du vent', L.s, 'dir', 0, 345, 15, '°', () => this.souffle());
        const o = api.selO();
        coche(el, o ? 'Fixer « ' + o.nom + ' » : elle sert de support' : 'Fixer la pièce choisie (clique d’abord une pièce)', L.s, 'fixer', () => this.init(true));
      },
      init(garder) {
        const a = garder && L.s ? L.s : (L.s || {}), sel = api.selO();
        const s = { hauteur: a.hauteur || 0, kmh: a.kmh || 0, dir: a.dir || 0, Cx: 1.05, fixer: !!a.fixer && !!sel, phase: 'attente', casses: [], t: 0 };
        s.S = monterScene({ hauteur: s.hauteur, fixe: s.fixer && sel ? sel.id : -1 });
        L.s = s; this.souffle();
      },
      souffle() {
        const s = L.s; s.d = dirVent(s.dir);
        s.S.vent = s.kmh > 0 ? { d: s.d, v: s.kmh / 3.6, Cx: s.Cx } : null;
        if (s.kmh > 0) for (const b of s.S.corps) b.reveiller();
        grainesVent(s);
      },
      lancer() { L.s.phase = 'marche'; for (const b of L.s.S.corps) b.reveiller(); },
      pas(dt) {
        const s = L.s; soufflerVent(s, dt);
        if (s.phase !== 'marche') return;
        s.t += dt; s.S.avancer(dt); limiter(s.S);
        for (const b of casseEnCours(s.S)) s.casses.push(b.nom);
        if (s.S.repos() && !s.kmh) { s.phase = 'repos'; L.marche = false; }
      },
      dessin() { const d = dessinScene(L.s.S, true); dessinVent(L.s, d.deco.fant); return d; },
      resultats() {
        const s = L.s, S = s.S;
        let h = S.corps.map(ligneCorps).join('<br>');
        const E = S.corps.reduce((x, b) => x + b.energie(), 0), nc = S.contacts.length;
        h += '<br><br>' + S.corps.length + ' pièce' + (S.corps.length > 1 ? 's' : '') + ' · ' + nc + ' point' + (nc > 1 ? 's' : '') + ' de contact · énergie de mouvement ' + f(E * 1000, 1) + ' mJ · temps ' + f(s.t, 1) + ' s';
        if (s.kmh) h += '<br>Vent ' + s.kmh + ' km/h = ' + f(s.kmh / 3.6, 1) + ' m/s → pression q = ½ ρ v² = ' + f(0.5 * P.rhoAir * (s.kmh / 3.6) ** 2, 1) + ' Pa';
        if (s.phase === 'repos') h += '<br><b style="color:var(--ok)">Tout est stabilisé.</b>';
        return h;
      },
      boutons: () => L.s.phase !== 'attente' ? [['Garder les positions', () => garderPositions(L.s.S)]] : [],
      physique: '<p>Un objet réel subit tout à la fois. Son <b>poids</b> l’attire vers le bas ; les pièces qu’il touche le <b>repoussent</b> (action et réaction) ; le <b>frottement</b> l’empêche de glisser tant que l’effort reste sous μ × N ; au choc, une partie de la vitesse repart (<b>rebond</b>) et le reste se perd en chaleur et en déformation ; sa <b>rotation</b> suit son moment d’inertie ; le <b>vent</b> le pousse.</p><p>Une pile de pièces tient si, pour chacune, la verticale de son centre de gravité tombe dans son polygone d’appui <b>et</b> si celles du dessous tiennent aussi. C’est tout le travail d’un constructeur : descendre les charges jusqu’au sol.</p>'
    };

    /* ---------- 2. Gravité et équilibre ---------- */
    EXP.gravite = {
      titre: 'Gravité et équilibre', court: 'Gravité', groupe: 'Pesanteur', icone: 'phGravite', entier: true,
      intro: 'On lâche toutes les pièces : elles tombent (<b>g = 9,81 m/s²</b>), se posent les unes sur les autres, et restent debout… ou basculent. Une pièce tient si la <b>verticale de son centre de gravité</b> (point jaune) tombe <b>dans son polygone d’appui</b> : contour vert, c’est bon ; contour rouge, elle va basculer.',
      besoin: () => pleins().length ? null : 'Pose au moins une pièce sur le plateau (onglet Créer).',
      reglages(el) { coche(el, 'Lâcher les pièces d’un peu plus haut', L.s, 'haut', () => this.init(true)); },
      init(garder) {
        const a = garder && L.s ? L.s : (L.s || {});
        const s = { haut: !!a.haut, phase: 'attente', t: 0, casses: [] };
        s.S = monterScene({ hauteur: s.haut ? 60 : 0 });
        s.depart = s.S.corps.map(b => ({ c: b.c.slice(), R: b.R.slice() }));
        L.s = s;
      },
      lancer() { L.s.phase = 'marche'; for (const b of L.s.S.corps) b.reveiller(); },
      pas(dt) {
        const s = L.s; if (s.phase !== 'marche') return;
        s.t += dt; s.S.avancer(dt);
        for (const b of casseEnCours(s.S)) s.casses.push(b.nom);
        if (s.S.repos()) { s.phase = 'repos'; L.marche = false; }
      },
      dessin() { return dessinScene(L.s.S, true); },
      resultats() {
        const s = L.s;
        let h = s.S.corps.map((b, i) => {
          const g = b.pt([0, 0, 0]), d = s.depart[i];
          const tourne = Math.acos(Math.max(-1, Math.min(1, (b.R[0] * d.R[0] + b.R[1] * d.R[1] + b.R[2] * d.R[2] + b.R[3] * d.R[3] + b.R[4] * d.R[4] + b.R[5] * d.R[5] + b.R[6] * d.R[6] + b.R[7] * d.R[7] + b.R[8] * d.R[8] - 1) / 2))) * 180 / Math.PI;
          return ligneCorps(b) + '<br><span style="opacity:.8">&nbsp;&nbsp;centre de gravité à ' + f(g[2], 1) + ' mm du plateau' + (s.phase !== 'attente' && tourne > 5 ? ' · elle a basculé de ' + f(tourne, 0) + '°' : '') + '</span>';
        }).join('<br>');
        if (s.phase === 'repos') h += '<br><br>Tout s’est posé en ' + f(s.t, 2) + ' s.';
        return h;
      },
      boutons: () => L.s.phase === 'repos' ? [['Garder les positions finales', () => garderPositions(L.s.S)]] : [],
      physique: '<p>Le <b>poids</b> P = m·g s’applique au <b>centre de gravité</b>. Tant que sa verticale tombe dans le polygone d’appui, le plateau (ou la pièce du dessous) le soutient : la pièce est en équilibre. Sinon, le poids la fait tourner autour de l’arête la plus proche : le <b>couple</b> vaut P × d, où d est la distance horizontale entre l’arête et le centre de gravité.</p><p>La vitesse de basculement dépend du <b>moment d’inertie</b> (J, en kg·m²) : α = couple / J. Une pièce haute et étroite bascule plus facilement qu’une pièce basse et large : c’est pourquoi on élargit le pied d’une grue ou d’un échafaudage.</p>'
    };

    /* ---------- 3. Chute et choc ---------- */
    EXP.chocs = {
      titre: 'Chute et choc', court: 'Chocs', groupe: 'Pesanteur', icone: 'phChoc', entier: true,
      intro: 'La pièce choisie tombe d’une hauteur réglable sur le plateau — ou sur les autres pièces. On calcule sa <b>vitesse à l’impact</b>, l’<b>énergie</b> du choc, la <b>force</b> pendant le choc et la hauteur des <b>rebonds</b>. Selon son matériau, elle rebondit, garde une marque… ou casse.',
      besoin: () => cible() ? null : 'Pose une pièce sur le plateau, puis clique-la.',
      reglages(el) { curseur(el, 'Hauteur de chute', L.s, 'h', 20, 3000, 10, 'mm', () => this.init(true)); },
      init(garder) {
        const a = garder && L.s ? L.s : (L.s || {}), o = cible(), h = a.h || 1000;
        const S = monterScene({}), b = S.corps.find(x => x.obj === o) || S.corps[0];
        if (!b) { L.s = { vide: true, h }; return; }
        const taille = 2 * b.rayon, hv = Math.min(h, 3 * taille + 30);               // à l'écran, une chute de 3 m ne tiendrait pas
        b.c[2] += hv;
        const s = { h, hv, S, b, mp: b.mp, phase: 'attente', t: 0, rebonds: 0, hautRebond: 0, frag: null, montant: false };
        s.res = P.choc({ masse: b.m, h, mat: mat(), V: b.mp.V });
        L.s = s;
      },
      lancer() { if (L.s.b) { L.s.phase = 'marche'; L.s.b.reveiller(); L.s.z0 = L.s.b.zmin(); } },
      pas(dt) {
        const s = L.s; if (s.phase === 'eclats') return this.eclats(dt);
        if (s.phase !== 'marche') return;
        const b = s.b, avant = b.v[2]; s.t += dt;
        /* la vraie chute est raccourcie à l'écran : on garde la bonne vitesse d'impact en accélérant d'autant */
        s.S.g = P.g * Math.max(1, s.h / s.hv); s.S.avancer(dt);
        if (avant < 0 && b.v[2] > 0.05) { s.rebonds++; s.montant = true; }
        if (s.montant) s.hautRebond = Math.max(s.hautRebond, b.zmin() * s.h / s.hv);
        if (b.v[2] < 0) s.montant = false;
        if (!s.frag && b.Emax > b.cap.Erup) { s.frag = casser(s, b); b.cache = true; b.fixe = true; s.phase = 'eclats'; s.te = 0; return; }
        if (s.S.repos()) { s.phase = 'repos'; L.marche = false; }
      },
      eclats(dt) {
        const s = L.s; s.te += dt; let bouge = false;
        for (const fr of s.frag) {
          fr.vz -= P.g * 1000 * dt; fr.dep = V.add(fr.dep, V.mul(fr.v, dt)); fr.dep[2] += fr.vz * dt; fr.a += fr.w * dt;
          if (fr.cw[2] + fr.dep[2] <= fr.bas) { fr.dep[2] = fr.bas - fr.cw[2]; fr.vz = 0; fr.v = V.mul(fr.v, Math.pow(0.02, dt)); fr.w *= Math.pow(0.02, dt); } else bouge = true;
          if (Math.hypot(fr.v[0], fr.v[1]) > 2 || Math.abs(fr.w) > 0.05) bouge = true;
        }
        if (!bouge || s.te > 6) { s.phase = 'repos'; L.marche = false; }
      },
      dessin() {
        const s = L.s; if (s.vide) return { items: [], deco: {} };
        const d = dessinScene(s.S, false);
        if (s.frag) for (const fr of s.frag) { const Rz = P.rot([0, 0, 1], fr.a); d.items.push({ P: fr.tp.P, N: fr.tp.N, C: fr.tp.C, R: P.mul(Rz, fr.R), t: V.sub(V.add(fr.cw, fr.dep), P.app(Rz, P.app(fr.R, fr.cl))) }); }
        else if (s.phase === 'attente') { const g = s.b.pt([0, 0, 0]); d.deco.fant.push({ seg: [g[0] + s.b.rayon, g[1], 0, g[0] + s.b.rayon, g[1], s.hv], c: GRIS }); }
        return d;
      },
      resultats() {
        const s = L.s; if (s.vide) return 'Aucune pièce.';
        const r = s.res, m = mat();
        const issue = r.issue === 'cassee' ? '<b style="color:var(--erreur)">Elle casse</b> : le choc apporte plus d’énergie que la matière ne peut en encaisser.' : r.issue === 'deformee' ? '<b style="color:var(--alerte)">Elle garde une marque</b> : le matériau est ductile, il se déforme sans casser.' : '<b style="color:var(--ok)">Elle résiste</b> et rebondit.';
        return '<b>' + s.b.nom + '</b> · hauteur <b>' + f(s.h / 1000, 2) + ' m</b>' + (s.hv < s.h ? ' (raccourcie à l’écran, vitesse d’impact gardée)' : '') + ' · masse ' + fM(s.b.m) +
          '<br>Vitesse à l’impact v = √(2 g h) = <b>' + f(r.v, 2) + ' m/s</b> (' + f(r.v * 3.6, 1) + ' km/h)' +
          '<br>Énergie du choc E = m g h = <b>' + f(r.E, 3) + ' J</b>' +
          '<br>Durée du choc ≈ ' + f(m.dt, 1) + ' ms → force moyenne F = m·Δv/Δt ≈ <b>' + fN(r.F) + '</b> (le poids d’environ ' + fM(r.F / P.g) + ')' +
          (r.issue === 'cassee' ? '<br>Pas de rebond : l’énergie part dans la rupture' : '<br>Premier rebond attendu : e² × h = ' + f(r.rebond, 0) + ' mm (e = ' + f(m.e, 2) + ')' + (s.rebonds ? ' · mesuré : ' + f(s.hautRebond, 0) + ' mm sur ' + s.rebonds + ' rebond' + (s.rebonds > 1 ? 's' : '') : '')) +
          '<br>Énergie encaissée sans dommage ≈ ' + f(r.Eel, 4) + ' J · avant rupture ≈ ' + f(r.Erup, 4) + ' J<br>' + (s.phase === 'attente' ? '<i>Lance la chute…</i>' : issue);
      },
      physique: '<p>En tombant, l’énergie de position (m g h) devient énergie de mouvement : v = √(2 g h). Au contact, la vitesse s’annule en un temps très court Δt : la force vaut F = m × Δv / Δt. <b>Plus le choc dure, plus la force est faible</b> : c’est le rôle d’un casque, d’un airbag, d’un matériau souple.</p><p>Le <b>coefficient de restitution</b> e dit quelle part de la vitesse repart : le rebond monte à e² × h.</p><p>La matière stocke de l’énergie en se déformant (σ² / 2E par m³). Un matériau <b>fragile</b> (verre, béton) casse dès qu’il a atteint sa limite ; un matériau <b>ductile</b> (acier, aluminium) se déforme d’abord. Les valeurs sont des ordres de grandeur : seule une petite partie de la pièce (5 %) travaille vraiment dans un choc.</p>'
    };
    function casser(s, b) {
      /* la pièce se fend en deux, en travers de sa plus grande longueur ; les éclats s'écartent en tournant */
      const pc = b.pc, Gl = b.mp.G, bl = boite(pc.m), dims = [0, 1, 2].map(k => bl.hi[k] - bl.lo[k]), ax = dims.indexOf(Math.max(...dims));
      const fin = affiner(pc.m, ax, [Gl[ax]], Gl[ax]), e = [0, 0, 0]; e[ax] = 1;
      const pl = b.placement(), d0 = P.app(pl.R, e), d = V.len([d0[0], d0[1], 0]) > 0.2 ? V.norm([d0[0], d0[1], 0]) : [1, 0, 0], cotes = [[], []];
      for (let t = 0; t < fin.f.length; t += 3) { const u = (fin.v[fin.f[t] * 3 + ax] + fin.v[fin.f[t + 1] * 3 + ax] + fin.v[fin.f[t + 2] * 3 + ax]) / 3; cotes[u < Gl[ax] ? 0 : 1].push(fin.f[t], fin.f[t + 1], fin.f[t + 2]); }
      const vit = Math.min(400, 40 + 30 * V.len(b.v));
      return [0, 1].filter(k => cotes[k].length).map(k => {
        const f2 = cotes[k], tp = M.tampons({ v: fin.v, f: f2 }, pc.m.lissage || 0, () => pc.col); let c = [0, 0, 0];
        for (const i of f2) c = V.add(c, [fin.v[i * 3], fin.v[i * 3 + 1], fin.v[i * 3 + 2]]);
        const cl = V.mul(c, 1 / f2.length), sg = k ? 1 : -1, cw = V.add(P.app(pl.R, cl), pl.t);
        return { tp, cl, R: pl.R, cw, bas: Math.max(0, cw[2] - b.rayon) + 0.5 * b.rayon, dep: [0, 0, 0], v: V.mul(d, sg * vit), vz: 60 + 20 * V.len(b.v), a: 0, w: sg * (1 + 0.4 * V.len(b.v)) };
      });
    }

    /* ---------- 4. Soufflerie ---------- */
    EXP.soufflerie = {
      titre: 'Soufflerie : l’effet du vent', court: 'Soufflerie', groupe: 'Air', icone: 'phVent', entier: true,
      intro: 'Le vent pousse sur la <b>surface que chaque pièce lui présente</b>. Si la poussée dépasse le frottement, la pièce <b>glisse</b> ; si son moment dépasse celui du poids, elle <b>bascule</b>. Règle la vitesse, la direction, et l’<b>échelle</b> : au 1/100, la pièce représente un vrai bâtiment.',
      besoin: () => pleins().length ? null : 'Pose au moins une pièce sur le plateau (onglet Créer).',
      reglages(el) {
        curseur(el, 'Vitesse du vent', L.s, 'kmh', 0, 250, 5, 'km/h', () => this.souffle());
        curseur(el, 'Direction (d’où il vient)', L.s, 'dir', 0, 345, 15, '°', () => this.souffle());
        liste(el, 'Forme (coefficient Cx)', L.s.Cx, [[1.05, 'Bloc, mur, pavé (Cx ≈ 1,05)'], [1.2, 'Plaque face au vent (≈ 1,2)'], [0.8, 'Cylindre debout (≈ 0,8)'], [0.47, 'Sphère (≈ 0,47)'], [0.3, 'Forme profilée (≈ 0,3)']], v => { L.s.Cx = +v; this.souffle(); });
        liste(el, 'Échelle des pièces', L.s.k, [[1, '1/1 : la pièce imprimée'], [10, '1/10'], [50, '1/50'], [100, '1/100 : maquette de bâtiment'], [200, '1/200']], v => { L.s.k = +v; this.souffle(); api.panneau(); });
      },
      init(garder) {
        const a = garder && L.s ? L.s : (L.s || {});
        const s = { kmh: a.kmh !== undefined ? a.kmh : 60, dir: a.dir || 0, Cx: a.Cx || 1.05, k: a.k || 1, phase: 'attente', t: 0, casses: [] };
        s.S = monterScene({}); L.s = s; this.souffle();
      },
      souffle() {
        const s = L.s; s.d = dirVent(s.dir);
        /* à l'échelle 1/k, la pièce représente un objet k fois plus grand : même vent, mais surface × k² et masse × k³ */
        s.S.vent = s.kmh > 0 ? { d: s.d, v: s.kmh / 3.6, Cx: s.Cx } : null;
        s.S.ventK = 1 / s.k;      // maquette au 1/k : divisée par k, la poussée fait réagir la maquette comme l'objet réel
        for (const b of s.S.corps) b.reveiller();
        grainesVent(s);
        const o = cible(), b = s.S.corps.find(x => x.obj === o) || s.S.corps[0];
        if (b) {
          const som = b.som.map(q => P.app(b.R, q)), a = P.aireVue(som, s.d), ap = appuiDe(b), g = b.pt([0, 0, 0]);
          const bras = ap.h.length ? Math.max(...ap.h.map(p => (p[0] - g[0]) * s.d[0] + (p[1] - g[1]) * s.d[1])) : 0;
          const zc = Math.max(1, g[2] + V.dot(a.centre, [0, 0, 1]) - ap.z0);
          s.vu = { b, S: a.S, zc, bras };
          s.r = P.vent({ S: a.S * s.k * s.k, zc: zc * s.k, masse: b.m * s.k ** 3, bras: bras * s.k, Cx: s.Cx, v: s.kmh / 3.6, mu: mat().mu });
        } else s.vu = null;
      },
      lancer() { L.s.phase = 'marche'; for (const b of L.s.S.corps) b.reveiller(); },
      pas(dt) {
        const s = L.s; soufflerVent(s, dt);
        if (s.phase !== 'marche') return;
        s.t += dt; s.S.avancer(dt); limiter(s.S);
        for (const b of casseEnCours(s.S)) s.casses.push(b.nom);
        if (s.S.corps.every(b => b.parti || b.fixe)) { s.phase = 'fini'; L.marche = false; }
      },
      dessin() {
        const s = L.s, d = dessinScene(s.S, true);
        dessinVent(s, d.deco.fant);
        if (s.vu && s.kmh > 0) {
          const b = s.vu.b, g = b.pt([0, 0, 0]), lf = Math.max(8, Math.min(60, 10 + 25 * s.r.F / Math.max(s.r.W, 1e-9)));
          fleche(V.sub(g, V.mul(s.d, lf + b.rayon)), V.sub(g, V.mul(s.d, b.rayon)), ROUGE, d.deco.fant);
        }
        return d;
      },
      resultats() {
        const s = L.s; if (!s.vu) return 'Aucune pièce.';
        const r = s.r, k = s.k, ech = k > 1 ? ' (grandeur réelle, échelle 1/' + k + ')' : '';
        const verdict = s.kmh === 0 ? 'Pas de vent.' : r.bascule ? '<b style="color:var(--erreur)">Elle doit basculer</b> : le moment du vent dépasse celui du poids.' : r.glisse ? '<b style="color:var(--alerte)">Elle doit glisser</b> : la poussée dépasse le frottement.' : '<b style="color:var(--ok)">Elle doit tenir.</b>';
        return 'Vent ' + s.kmh + ' km/h = ' + f(s.kmh / 3.6, 1) + ' m/s · pression dynamique q = ½ ρ v² = <b>' + f(r.q, 1) + ' Pa</b>' +
          '<br><b>' + s.vu.b.nom + '</b> : surface au vent S = <b>' + (k > 1 ? f(s.vu.S * k * k / 1e6, 2) + ' m²' : f(s.vu.S / 100, 2) + ' cm²') + '</b>' + ech + ' · Cx = ' + f(s.Cx, 2) +
          '<br>Poussée F = q · Cx · S = <b>' + fN(r.F) + '</b> · poids P = m g = <b>' + fN(r.W) + '</b> (' + fM(s.vu.b.m * k ** 3) + ')' +
          '<br>Moment du vent ' + fNm(r.Mv) + ' · moment du poids ' + fNm(r.Mr) +
          '<br>Elle glisserait à partir de <b>' + f(r.vGlisse * 3.6, 0) + ' km/h</b> (frottement μ = ' + f(mat().mu, 2) + ') et basculerait à partir de <b>' + (isFinite(r.vBascule) ? f(r.vBascule * 3.6, 0) + ' km/h' : '—') + '</b><br>' + verdict + (k > 1 ? '<br><i>L’animation montre le comportement de l’objet réel : comme dans une vraie soufflerie, la maquette reçoit une poussée divisée par l’échelle.</i>' : '') +
          '<br><br>' + s.S.corps.map(ligneCorps).join('<br>');
      },
      boutons: () => L.s.phase !== 'attente' ? [['Garder les positions', () => garderPositions(L.s.S)]] : [],
      physique: '<p>Le vent exerce une <b>pression dynamique</b> q = ½ ρ v² (ρ = 1,225 kg/m³ pour l’air). La poussée vaut F = q × Cx × S : S est la surface vue par le vent, Cx dépend de la forme (un bloc freine l’air bien plus qu’une forme profilée).</p><p>La pièce <b>glisse</b> si F dépasse le frottement μ × P ; elle <b>bascule</b> si le moment du vent dépasse celui du poids. La vitesse double → la poussée est multipliée par 4.</p><p>À l’échelle : un bâtiment 100 fois plus grand reçoit 10 000 fois plus de vent, mais pèse 1 000 000 de fois plus : les grands ouvrages sont plus stables que leurs maquettes. Les règles de calcul réelles du vent sur les bâtiments sont celles de l’Eurocode 1.</p>'
    };
    /* ---------- 5. Poulies et palans ---------- */
    const SYSTEMES = { fixe: { nom: 'Poulie fixe (1 brin)', brins: 1, haut: 1, bas: 0 }, mobile: { nom: 'Poulie mobile (2 brins)', brins: 2, haut: 1, bas: 1 }, palan4: { nom: 'Palan à 4 brins (moufle)', brins: 4, haut: 2, bas: 2 }, palan6: { nom: 'Palan à 6 brins', brins: 6, haut: 3, bas: 3 } };
    EXP.poulies = {
      titre: 'Poulies et palans', court: 'Poulies', groupe: 'Mécanismes', icone: 'phPoulie',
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

    /* ---------- 6. Engrenages ---------- */
    EXP.engrenages = {
      titre: 'Engrenages qui tournent', court: 'Engrenages', groupe: 'Mécanismes', icone: 'phEngrenage',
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

    /* ---------- 7. Vissage et serrage ---------- */
    EXP.vissage = {
      titre: 'Vissage et serrage', court: 'Vissage', groupe: 'Mécanismes', icone: 'phVis',
      intro: 'Chaque écrou se visse sur sa vis <b>seulement si le filetage est le même</b> (diamètre, pas, sens). À chaque tour, il avance d’<b>un pas</b>. Une fois en appui, on serre : l’effort tire sur la vis… jusqu’à la casser si elle n’est pas assez résistante. <b>Toutes les paires du projet</b> sont essayées à la fois.',
      besoin: () => api.objets().some(o => o.type === 'vis' && o.vis !== false) && api.objets().some(o => o.type === 'ecrou' && o.vis !== false) ? null : 'Il faut au moins une vis et un écrou (Créer › Visserie).',
      exemple: () => { const v = api.creer('vis', [0, 0, 0]); v.etat.l = 30; const e = api.creer('ecrou', [0, 0, 0]); e.pos = [0, 0, X.N[8].k + 30 + 2]; api.choisir(v.id); api.valider(); },
      reglages(el) { curseur(el, 'Couple de serrage', L.s, 'C', 0, 60, 0.5, 'N·m', () => this.calculer()); },
      init() {
        const anc = L.s || {}, vis = api.objets().filter(o => o.type === 'vis' && o.vis !== false), ecr = api.objets().filter(o => o.type === 'ecrou' && o.vis !== false);
        /* on marie chaque écrou à la vis la plus proche, la plus proche paire d'abord */
        const cand = [];
        for (const e of ecr) for (const v of vis) cand.push({ v, e, d: Math.hypot(e.pos[0] - v.pos[0], e.pos[1] - v.pos[1]) });
        cand.sort((a, b) => a.d - b.d);
        const prisV = new Set(), prisE = new Set(), paires = [];
        for (const c of cand) {
          if (prisV.has(c.v.id) || prisE.has(c.e.id)) continue;
          prisV.add(c.v.id); prisE.add(c.e.id);
          const ev = X.propre(c.v.etat, false), ee = X.propre(c.e.etat, true), k = ev.tete === 'hex' ? X.N[ev.d].k : ev.tete === 'chc' ? ev.d : 0;
          const p = { v: c.v, e: c.e, d: c.d, ev, ee, pv: piece(c.v), pe: piece(c.e), zTete: c.v.pos[2] + k, zBout: c.v.pos[2] + k + ev.l, ok: P.compatibles(ev, ee), tours: 0, phase: 'attente', choc: 0, serre: 0 };
          p.axe = c.d < 0.3 * ev.d && [c.v, c.e].every(o => Math.abs(o.rot[0] % 360) < 0.5 && Math.abs(o.rot[1] % 360) < 0.5);
          p.z = Math.min(c.e.pos[2], p.zBout); p.z0 = p.z;
          paires.push(p);
        }
        const seules = [...vis, ...ecr].filter(o => !prisV.has(o.id) && !prisE.has(o.id)).map(o => piece(o));
        L.s = { C: anc.C || 5, paires, seules, phase: 'attente' };
        this.calculer();
      },
      calculer() { const s = L.s; for (const p of s.paires) p.r = P.vissage({ d: p.ev.d, pas: p.ev.pas, C: s.C, mat: mat() }); },
      lancer() {
        const s = L.s; let bouge = false;
        for (const p of s.paires) {
          if (!p.axe) continue;
          if (p.phase === 'attente') { p.phase = p.ok ? 'visse' : 'bloque'; bouge = true; }
          else if (p.phase === 'appui') { p.phase = 'serre'; bouge = true; }
        }
        s.phase = bouge ? 'marche' : s.phase;
      },
      pas(dt) {
        const s = L.s; let bouge = false;
        for (const p of s.paires) {
          if (p.phase === 'visse') {
            bouge = true; const vit = Math.max(1.5, (p.z0 - p.zTete) / p.ev.pas / 5) * 2 * Math.PI, da = vit * dt;   // au moins 1,5 tour/s, et au plus 5 s pour descendre
            p.z -= p.ev.pas * da / (2 * Math.PI); p.tours += da / (2 * Math.PI);
            if (p.z <= p.zTete) { p.z = p.zTete; p.phase = 'appui'; }
          } else if (p.phase === 'bloque') { bouge = true; p.choc += dt; if (p.choc > 1.2) p.phase = 'refus'; }
          else if (p.phase === 'serre') { bouge = true; p.serre = Math.min(1, p.serre + dt / 1.5); if (p.serre >= 1) p.phase = p.r.casse ? 'casse' : 'serre-ok'; }
        }
        if (!bouge) { s.phase = 'arret'; L.marche = false; }
      },
      dessin() {
        const s = L.s, items = [], fant = [];
        for (const pc of s.seules) items.push(item(pc, pc.R0, pc.t0));
        for (const p of s.paires) {
          items.push(item(p.pv, p.pv.R0, p.pv.t0));
          const sens = p.ev.gauche ? -1 : 1, ang = sens * 2 * Math.PI * (p.z - p.v.pos[2]) / p.ev.pas + (p.phase === 'bloque' ? Math.sin(p.choc * 40) * 0.15 : 0);
          const dz = p.phase === 'casse' ? 4 : 0, dx = p.phase === 'casse' ? 3 : 0;
          items.push(p.axe ? item(p.pe, P.rot([0, 0, 1], ang), [p.v.pos[0] + dx, p.v.pos[1], p.z + dz]) : item(p.pe, p.pe.R0, p.pe.t0));
          if (p.phase === 'serre' || p.phase === 'serre-ok' || p.phase === 'casse') fleche([p.v.pos[0], p.v.pos[1], p.zTete + 2], [p.v.pos[0], p.v.pos[1], p.zBout + 12], p.phase === 'casse' ? ROUGE : [0.9, 0.5, 0.05, 1], fant);
        }
        return { items, deco: { fant } };
      },
      resultats() {
        const s = L.s; if (!s.paires.length) return 'Aucune paire vis / écrou : pose une vis et un écrou.';
        const blocs = s.paires.map((p, i) => {
          let h = '<b>' + p.v.nom + '</b> (' + X.designation(p.ev, false) + ')<br><b>' + p.e.nom + '</b> (' + X.designation(p.ee, true) + ')<br>';
          if (!p.axe) return h + '<span style="color:var(--alerte)">L’écrou n’est pas dans l’axe de la vis.</span>';
          if (!p.ok) {
            const q = []; if (+p.ev.d !== +p.ee.d) q.push('diamètres différents (M' + f(p.ev.d, 1) + ' et M' + f(p.ee.d, 1) + ')'); if (+p.ev.pas !== +p.ee.pas) q.push('pas différents (' + f(p.ev.pas, 2) + ' et ' + f(p.ee.pas, 2) + ' mm)'); if (!!p.ev.gauche !== !!p.ee.gauche) q.push('sens de filet différents');
            return h + '<b style="color:var(--erreur)">L’écrou ne prend pas</b> : ' + q.join(', ') + '. Les filets ne s’emboîtent pas.';
          }
          h += 'Même filetage : <b>il se visse</b>. Un tour = un pas = ' + f(p.ev.pas, 2) + ' mm · tours faits : <b>' + f(p.tours, 1) + '</b> pour descendre de ' + f(p.z0 - p.z, 1) + ' mm';
          if (['appui', 'serre', 'serre-ok', 'casse'].includes(p.phase)) {
            const r = p.r;
            h += '<br>Serrage à ' + f(s.C, 1) + ' N·m → F ≈ C / (0,2 d) = <b>' + fN(r.F) + '</b> · As = ' + f(r.As, 1) + ' mm² → σ = <b>' + f(r.sigma, 0) + ' MPa</b> · casse vers <b>' + f(r.Crup, 1) + ' N·m</b>';
            if (p.phase === 'serre-ok') h += '<br><b style="color:var(--ok)">Serré sans casser.</b>';
            if (p.phase === 'casse') h += '<br><b style="color:var(--erreur)">La vis casse</b> au fond du filet, juste sous l’écrou.';
            if (p.phase === 'appui') h += '<br><i>Règle le couple, puis « Lancer » pour serrer.</i>';
          }
          void i; return h;
        });
        return blocs.join('<hr style="border:0;border-top:1px solid var(--trait);margin:8px 0">') +
          (s.seules.length ? '<br><i>' + s.seules.length + ' pièce' + (s.seules.length > 1 ? 's de visserie sont seules' : ' de visserie est seule') + ' (pas de partenaire).</i>' : '');
      },
      boutons() {
        const s = L.s, mal = s.paires.filter(p => !p.axe);
        if (!mal.length) return [];
        return [[mal.length > 1 ? 'Mettre les écrous dans l’axe' : 'Mettre l’écrou dans l’axe de la vis', () => {
          for (const p of mal) { p.e.rot = [0, 0, 0]; p.v.rot[0] = p.v.rot[1] = 0; p.e.pos = [p.v.pos[0], p.v.pos[1], p.zBout + 2]; }
          api.valider(); recommencer();
        }]];
      },
      physique: '<p>Une vis est un <b>plan incliné enroulé</b> : en tournant d’un tour, l’écrou avance d’un <b>pas</b>. Il faut le même diamètre, le même pas et le même sens de filet pour que les filets s’emboîtent.</p><p>En serrant avec un couple C, on tire sur la vis avec une force F ≈ C / (0,2 × d) (0,2 tient compte des frottements). Cette force se répartit sur la <b>section résistante</b> As du noyau de la vis : σ = F / As. Si σ dépasse la résistance du matériau, la vis casse. C’est pour cela qu’on serre « au couple », avec une clé dynamométrique.</p>'
    };

    /* ---------- 8. Flexion : déformation et rupture ---------- */
    EXP.flexion = {
      titre: 'Flexion : déformation et rupture', court: 'Flexion', groupe: 'Résistance', icone: 'phFlexion',
      intro: 'La pièce choisie devient une <b>poutre</b>. Choisis comment elle est tenue — posée sur deux appuis, encastrée d’un seul côté (un balcon), ou encastrée aux deux bouts — puis charge-la. Elle <b>fléchit</b> (rouge = fibre étirée, bleu = fibre comprimée) et, si la contrainte atteint la résistance du matériau, elle <b>casse</b>. Son <b>poids propre</b> la fait déjà fléchir toute seule.',
      besoin: () => cible() ? null : 'Pose une pièce longue (une poutre) sur le plateau, puis clique-la.',
      reglages(el) {
        liste(el, 'Comment elle est tenue', L.s.appui, Object.entries(P.APPUIS).map(([k, a]) => [k, a.nom]), v => { L.s.appui = v; this.init(true); api.panneau(); });
        coche(el, 'Compter son poids propre', L.s, 'poids', () => { L.s.phase = 'attente'; this.calculer(); });
        const max = Math.max(1, Math.ceil((L.s.kgRup || 10) * 1.3));
        curseur(el, L.s.appui === 'console' ? 'Charge au bout' : 'Charge au milieu', L.s, 'kg', 0, max, Math.max(0.01, max / 200), 'kg', () => { if (L.s.phase === 'casse') L.s.phase = 'attente'; this.calculer(); });
      },
      init(garder) {
        const o = cible(), pc = piece(o), a = garder && L.s ? L.s : (L.s || {}), wm = monde(pc, pc.R0, pc.t0), b = boite(wm);
        const axe = (b.hi[0] - b.lo[0]) >= (b.hi[1] - b.lo[1]) ? 0 : 1, lo = b.lo[axe], hi = b.hi[axe], long = hi - lo;
        const appui = a.appui || 'simple', marge = appui === 'simple' ? long * 0.05 : 0, s1 = lo + marge, s2 = hi - marge;
        const xr = appui === 'console' ? s1 + 0.04 * long : (s1 + s2) / 2;        // là où elle cassera : au droit de l'encastrement, ou au milieu
        const sec = P.section(wm, axe, appui === 'console' ? s1 + 1e-3 * long : (lo + hi) / 2 + 1e-4 * long);
        /* une pièce simple (un pavé : 8 sommets) ne peut pas se courber : on la recoupe en tranches fines le long de la portée */
        const fin = affiner(wm, axe, Array.from({ length: 47 }, (_, k) => lo + (k + 1) * long / 48), xr); fin.lissage = pc.m.lissage || 0;
        const mp = masseDe(pc);
        L.s = { pc, wm: fin, b, axe, appui, s1, s2, L: s2 - s1, xr, sec, mp, kg: a.kg || 0, poids: a.poids !== false, phase: 'attente', hauteur: b.hi[2] - b.lo[2], zh: Math.max(25, 0.3 * long) };
        if (!sec || !(sec.I > 0)) { L.s.erreur = 'Pas de section mesurable à cet endroit de la pièce (elle doit être fermée et traverser le plan de coupe).'; return; }
        this.calculer();
      },
      /* le poids propre, réparti le long de la portée (N/mm) */
      q() { const s = L.s; return s.poids ? s.mp.m * P.g / Math.max(1e-6, s.L) : 0; },
      calculer() {
        const s = L.s; if (s.erreur) return;
        const o = { F: s.kg * P.g, q: this.q(), L: s.L, sec: s.sec, mat: mat(), appui: s.appui };
        s.r = P.poutre(o); s.kgRup = P.poutre(Object.assign({}, o, { F: 0 })).Frupture / P.g;
        if (s.r.casse && s.phase !== 'casse') { s.phase = 'casse'; s.tc = 0; if (!L.marche) animer(); }   // cassée au curseur : on montre la rupture
        s.cache = null;
      },
      lancer() { const s = L.s; if (s.erreur) return; s.phase = 'charge'; s.kg = 0; this.calculer(); },
      pas(dt) {
        const s = L.s; if (s.erreur) return;
        if (s.phase === 'charge') { const k = Math.max(0.001, s.kgRup); s.kg = Math.min(k * 1.0001, s.kg + k * dt / 5); this.calculer(); if (s.phase !== 'casse' && s.kg >= k) { s.phase = 'casse'; s.tc = 0; } }
        else if (s.phase === 'casse') { s.tc = Math.min(1, (s.tc || 0) + dt * 1.5); if (s.tc >= 1) L.marche = false; }
        else L.marche = false;
        s.cache = null;
      },
      dessin() {
        const s = L.s; if (s.erreur) return { items: [item(s.pc, s.pc.R0, s.pc.t0)], deco: {} };
        if (!s.cache) s.cache = this.deforme();
        const fant = [], ax = s.axe, b = s.b, pt = (u, z) => { const p = [0, 0, z]; p[ax] = u; p[1 - ax] = (b.lo[1 - ax] + b.hi[1 - ax]) / 2; return p; };
        const zb = b.lo[2] + s.zh, zt = b.hi[2] + s.zh, gris = [0.3, 0.33, 0.38, 1], ep = Math.max(6, 0.06 * s.L);
        const treteau = u => { const w = 0.3 * zb, a = pt(u, zb), g = pt(u - w, 0), d = pt(u + w, 0), g2 = pt(u - 4, zb - 6), d2 = pt(u + 4, zb - 6); fant.push({ seg: [...a, ...g, ...a, ...d, ...g2, ...d2, ...a, ...g2, ...a, ...d2], c: gris }); };
        const mur = (u, sens) => {      /* un encastrement : un bloc hachuré qui tient le bout de la poutre */
          const l = [], x0 = u, x1 = u + sens * ep;
          for (const z of [0, zb - 2, zt + 2]) l.push(...pt(x0, z), ...pt(x1, z));
          l.push(...pt(x0, 0), ...pt(x0, zt + 2), ...pt(x1, 0), ...pt(x1, zt + 2));
          for (let k = 0; k <= 6; k++) { const z = (zt + 2) * k / 6; l.push(...pt(x0, z), ...pt(x1, Math.min(zt + 2, z + (zt + 2) / 6))); }
          fant.push({ seg: l, c: gris });
        };
        if (s.appui === 'simple') { treteau(s.s1); treteau(s.s2); }
        else if (s.appui === 'console') mur(s.s1, -1);
        else { mur(s.s1, -1); mur(s.s2, 1); }
        const F = s.kg * P.g, xf = s.appui === 'console' ? s.s2 : (s.s1 + s.s2) / 2;
        const top = pt(xf, b.hi[2] + s.zh - s.cache.fcharge);
        if (F > 0) fleche(V.add(top, [0, 0, 10 + Math.min(30, 12 * Math.log10(1 + F * 10))]), V.add(top, [0, 0, 1]), ROUGE, fant);
        if (this.q() > 0) for (let k = 0; k <= 8; k++) { const u = s.s1 + (s.s2 - s.s1) * k / 8, z = b.hi[2] + s.zh - s.cache.forme(u - s.s1); fleche(pt(u, z + 13), pt(u, z + 2), [0.9, 0.6, 0.1, 0.9], fant); }
        return { items: s.cache.items, deco: { fant } };
      },
      deforme() {
        const s = L.s, m = mat(), ax = s.axe, F = s.kg * P.g, q = this.q(), r = s.r, wm = s.wm, L0 = s.L;
        let amp = 1; if (r.fleche > 1e-9) amp = Math.max(1, Math.min(2000, 0.06 * L0 / r.fleche));
        if (r.plastique || (r.casse && P.ductile(m))) amp *= 1 + 6 * Math.min(1, (r.sigma - m.se) / Math.max(1e-9, m.sr - m.se));
        const forme = x => r.forme(x) * amp;
        const casse = s.phase === 'casse', tc = s.tc || 0, v = wm.v.slice();
        for (let i = 0; i < v.length; i += 3) {
          const u = v[i + ax]; let dz = -forme(u - s.s1);
          if (casse) {   /* la poutre s'ouvre à l'endroit où elle a cédé : chaque morceau pivote sur ce qui le tient encore */
            const a = tc * 0.5, g = wm.cote[i / 3] === 'g';
            const bras = s.appui === 'console' ? Math.max(0, u - s.xr) : Math.max(0, g ? u - s.s1 : s.s2 - u);
            dz -= bras * Math.sin(a); if (s.appui !== 'console' || !g) v[i + ax] += (g ? -1 : 1) * tc * 1.5;
          }
          v[i + 2] += dz + s.zh;
        }
        /* couleurs : contrainte normale de flexion σ = −M (z − zc) / I, rapportée à la résistance (rouge : tendue, bleu : comprimée) */
        const moment = x => {
          const u = Math.max(0, Math.min(L0, x));
          if (s.appui === 'console') { const a = L0 - u; return -(F * a + q * a * a / 2); }
          if (s.appui === 'encastree') return (u <= L0 / 2 ? F * u / 2 : F * (L0 - u) / 2) - F * L0 / 8 + q * (L0 * u - u * u) / 2 - q * L0 * L0 / 12;
          return F / 2 * Math.min(u, L0 - u) + q * u * (L0 - u) / 2;
        };
        const sr = m.sr, f_ = wm.f, base = s.pc.col, plat = F <= 0 && q <= 0;
        const col = t => {
          if (plat) return base;
          const i = f_[t * 3] * 3, j = f_[t * 3 + 1] * 3, k = f_[t * 3 + 2] * 3;
          const x = (wm.v[i + ax] + wm.v[j + ax] + wm.v[k + ax]) / 3 - s.s1, z = (wm.v[i + 2] + wm.v[j + 2] + wm.v[k + 2]) / 3;
          const sg = -moment(x) * (z - s.sec.wc) / s.sec.I / sr, a = Math.min(1, Math.abs(sg));
          return sg > 0 ? [base[0] + (0.95 - base[0]) * a, base[1] * (1 - a) + 0.12 * a, base[2] * (1 - a) + 0.1 * a] : [base[0] * (1 - a) + 0.12 * a, base[1] * (1 - a) + 0.3 * a, base[2] + (0.95 - base[2]) * a];
        };
        const tp = M.tampons({ v, f: wm.f, lissage: s.pc.m.lissage || 0 }, s.pc.m.lissage || 0, col);
        return { items: [{ P: tp.P, N: tp.N, C: tp.C }], forme, fcharge: forme(s.appui === 'console' ? L0 : L0 / 2), amp };
      },
      resultats() {
        const s = L.s; if (s.erreur) return '<span style="color:var(--erreur)">' + s.erreur + '</span>';
        const r = s.r, m = mat(), F = s.kg * P.g, q = this.q(), elance = s.L / Math.max(1e-9, s.hauteur), A = P.APPUIS[s.appui];
        const formule = { simple: ['F L / 4', 'F L³ / (48 E I)'], console: ['F L', 'F L³ / (3 E I)'], encastree: ['F L / 8', 'F L³ / (192 E I)'] }[s.appui];
        let h = '<b>' + A.nom + '</b> · portée L = ' + f(s.L, 1) + ' mm · section : A = ' + f(s.sec.A, 1) + ' mm², I = ' + f(s.sec.I, 1) + ' mm⁴' +
          '<br>Charge ' + (s.appui === 'console' ? 'au bout' : 'au milieu') + ' : <b>' + f(s.kg, 3) + ' kg</b> → F = ' + fN(F) +
          (q > 0 ? '<br>Poids propre : ' + fM(s.mp.m) + ' réparti → q = ' + f(q, 4) + ' N/mm (moment ' + f(r.Mq / 1000, 3) + ' N·m à lui seul)' : '<br><i>Poids propre non compté.</i>') +
          '<br>Moment maxi M = ' + formule[0] + (q > 0 ? ' + moment du poids propre' : '') + ' = <b>' + f(r.Mmax / 1000, 3) + ' N·m</b>' +
          '<br>Flèche f = ' + formule[1] + (q > 0 ? ' + flèche du poids propre' : '') + ' = <b>' + f(r.fleche, 3) + ' mm</b>' + (s.cache && s.cache.amp > 1.01 ? ' (exagérée × ' + f(s.cache.amp, 0) + ' à l’écran)' : '') +
          (s.L > 0 ? ' · soit L/' + f(s.L / Math.max(1e-9, r.fleche), 0) + ' (on vise souvent mieux que L/300)' : '') +
          '<br>Contrainte maxi σ = M c / I = <b>' + f(r.sigma, 1) + ' MPa</b> · ' + m.nom + ' : limite élastique ' + m.se + ' MPa, rupture ' + m.sr + ' MPa' +
          '<br>Charge de rupture : environ <b>' + f(s.kgRup, 3) + ' kg</b> (' + fN(s.kgRup * P.g) + ')';
        if (s.kgRup <= 0) h += '<br><b style="color:var(--erreur)">Son seul poids la casse déjà.</b>';
        if (s.phase === 'casse') h += '<br><b style="color:var(--erreur)">Rupture</b> ' + (s.appui === 'console' ? 'au droit de l’encastrement' : s.appui === 'encastree' ? 'au milieu (et les encastrements travaillent autant)' : 'au milieu') + (P.ductile(m) ? ', après une grande déformation : le matériau est ductile.' : ', nette et sans prévenir : le matériau est fragile.');
        else if (r.plastique) h += '<br><b style="color:var(--alerte)">Déformation permanente</b> : au-delà de la limite élastique, la pièce ne reviendra pas droite.';
        if (elance < 5) h += '<br><i>Pièce trapue (portée moins de 5 fois la hauteur) : le calcul de poutre ne donne qu’un ordre de grandeur.</i>';
        return h;
      },
      physique: '<p>Une poutre chargée <b>fléchit</b> : d’un côté la matière est <b>étirée</b> (traction, en rouge), de l’autre <b>comprimée</b> (en bleu) ; entre les deux, la fibre neutre ne change pas de longueur. Sur deux appuis, c’est le dessous qui est tendu ; sur une <b>console</b> (un balcon), c’est le dessus — d’où les armatures en haut des porte-à-faux en béton armé.</p><p>La <b>flèche</b> dépend du matériau (E, module d’Young), de la forme de la section (I, moment quadratique) et <b>beaucoup de la façon dont la poutre est tenue</b> : encastrée aux deux bouts elle est 4 fois plus raide que sur deux appuis, et en console 16 fois plus souple. Une planche sur chant est bien plus raide qu’à plat : I = b h³ / 12, la hauteur compte au cube.</p><p>Le <b>poids propre</b> fait déjà fléchir la pièce avant toute charge : c’est la charge permanente. La <b>contrainte</b> σ = M c / I décide de la rupture : au-delà de la limite élastique la déformation reste, à la résistance à la rupture la pièce casse. Un béton non armé casse très tôt en traction : c’est pour cela qu’on y met des <b>armatures</b> en acier, du côté tendu.</p>'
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

    /* ---------- 9. Inertie ---------- */
    EXP.inertie = {
      titre: 'Inertie en rotation', court: 'Inertie', groupe: 'Dynamique', icone: 'phInertie',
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
      const e = EXP[L.cle];
      if (e.entier) e.pas(dt);                                                   // le moteur de corps rigides découpe lui-même le pas
      else { const n = Math.max(1, Math.ceil(dt / 0.002)); for (let i = 0; i < n && L.marche; i++) e.pas(dt / n); }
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
    L.EXP = EXP;                 // pour les essais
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
    function coche(el, nom, obj, cle, apres) {
      const l = document.createElement('label'); l.className = 'case';
      const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!obj[cle];
      c.addEventListener('change', () => { obj[cle] = c.checked; apres(); dessiner(); api.panneau(); });
      const s = document.createElement('span'); s.textContent = nom;
      l.append(c, s); el.appendChild(l);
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
        B(z, e.icone, e.court, () => L.ouvrir(cle), { actif: L.actif && L.cle === cle, titre: e.titre });
      }
      if (L.actif) { z = G('Laboratoire'); B(z, 'terminer', 'Quitter', L.fermer, { touche: 'Échap', titre: 'Revenir au projet' }); }
    };
    return L;
  };
})(globalThis.ME = globalThis.ME || {});
