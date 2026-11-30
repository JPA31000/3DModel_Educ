/* Model Educ Studio — le mode Édition d'un maillage, comme la touche Tab de Blender.
   On choisit des sommets (1), des arêtes (2) ou des faces (3), puis on applique un outil :
   Extruder E · Insérer I · Couper en boucle Ctrl R · Biseauter Ctrl B · Remplir F · Relier J · Couteau K ·
   Dissoudre Ctrl X · Fusionner M (et fusion automatique) · Glisser G G · Déplacer G · Échelle S · Tourner R · Supprimer X.
   Les outils « à la souris » suivent le pointeur ; un clic ou Entrée valide, Échap annule, on peut taper une valeur.
   Après coup, le panneau « Ajuster » permet de corriger les réglages de la dernière opération.
   Les calculs sont dans js/edition.js ; ici, seulement la souris, le clavier, l'affichage. */
(function (ME) {
  'use strict';
  ME.creerEdition = function (api) {
    const app = api.app, vue = api.vue, V = ME.V, M = ME.M, Ed = ME.Ed, T = ME.TYPES, reg = api.reglages, nb = api.nb;
    const ED = { actif: false, id: null, sel: Ed.selVide('face'), version: 0, op: null, derniere: null, souris: null, apercu: null, boucle: null, couteau: null, boite: null, menu: null };
    const JAUNE = [1, 0.82, 0.1, 1], ORANGE = [1, 0.5, 0.05, 1], NOIR = [0.07, 0.09, 0.12, 0.9];

    const elem = () => { const x = api.selO(); return ED.actif && x && x.id === ED.id ? x : null; };
    const cage = () => elem().etat.cage;
    ED.editable = x => !!x && !!T[x.type] && !!T[x.type].proto.editable;
    ED.elem = elem;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const arrondi = (x, pas) => Math.round(x / pas) * pas;
    const lire = op => { const v = parseFloat(String(op.saisie).replace(',', '.')); return isFinite(v) ? v : 0; };

    /* ---------- géométrie de l'écran ---------- */
    const px = ev => { const r = api.canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    const ecran = (p, f) => vue.projeter(api.versMonde(elem(), p), f);
    function rayonL(rw) { const r = api.rayonLocal(elem(), rw); r.ortho = rw.ortho; r.fenetre = rw.fenetre; return r; }
    const dirVue = (rl, p) => rl.ortho ? V.norm(rl.d) : V.norm(V.sub(p, rl.o));
    function taille(g) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const p of g.v) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
      return Math.max(1, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    }
    /* un point du maillage est-il vu, ou caché par la pièce elle-même ? (sans objet en mode Rayons X) */
    function visible(p, rl, tri, eps) {
      if (reg.xray) return true;
      let org, dir, L;
      if (rl.ortho) { dir = V.norm(rl.d); L = 1e4; org = V.sub(p, V.mul(dir, L)); }
      else { org = rl.o; const dd = V.sub(p, org); L = V.len(dd); if (L < 1e-9) return true; dir = V.mul(dd, 1 / L); }
      const h = M.rayon(tri, org, dir); return !h || h.t >= L - eps;
    }
    /* paramètre t de la droite c + t·A (A unitaire) la plus proche du rayon */
    function pointLigne(rl, c, A) {
      const D = V.norm(rl.d), w0 = V.sub(c, rl.o), b = V.dot(A, D), d = V.dot(A, w0), e = V.dot(D, w0), den = 1 - b * b;
      return Math.abs(den) < 1e-6 ? null : (b * e - d) / den;
    }
    const planTouche = (rl, c, n) => { const den = V.dot(rl.d, n); if (Math.abs(den) < 1e-9) return null; return V.add(rl.o, V.mul(rl.d, V.dot(V.sub(c, rl.o), n) / den)); };
    function param3D(rl, A, B) { const d = V.sub(B, A), L = V.len(d); if (L < 1e-9) return 0.5; const t = pointLigne(rl, A, V.mul(d, 1 / L)); return t === null ? 0.5 : clamp(t / L, 0, 1); }
    function mmParPx(c, rl, f) {
      const dv = dirVue(rl, c); let u = V.cross(dv, [0, 0, 1]); if (V.len(u) < 1e-6) u = V.cross(dv, [1, 0, 0]); u = V.norm(u);
      const a = ecran(c, f), b = ecran(V.add(c, V.mul(u, 10)), f); if (!a || !b) return 0.2;
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return d > 1e-6 ? 10 / d : 0.2;
    }
    const axeLocal = k => V.norm(api.dirLocale(elem(), [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0]));
    function centreSel(g, s) { const D = Ed.deriver(g, s); let c = [0, 0, 0], n = 0; for (const i of D.V) { c = V.add(c, g.v[i]); n++; } return n ? V.mul(c, 1 / n) : null; }

    /* la sélection complète, recalculée seulement quand quelque chose change */
    let memo = null;
    function derivee() { const g = cage(); if (!memo || memo.v !== ED.version || memo.g !== g) memo = { v: ED.version, g, D: Ed.deriver(g, ED.sel) }; return memo.D; }
    const changer = () => { ED.version++; };

    /* ---------- entrer, sortir, convertir ---------- */
    ED.entrer = function () {
      const x = api.selO();
      if (!x) return api.dire('Choisis d’abord un élément (clique-le dans la vue).', true);
      if (!ED.editable(x)) return ED.convertir(true);
      if (x.vis === false) { x.vis = true; }
      ED.actif = true; ED.id = x.id; ED.op = null; ED.derniere = null; ED.apercu = null; ED.boucle = null; ED.couteau = null; ED.boite = null;
      ED.sel = Ed.selVide(reg.modeSel || 'face'); changer();
      api.setOnglet('maillage'); api.tout();
      api.dire('Mode Édition : choisis des sommets, des arêtes ou des faces (touches 1, 2, 3), puis un outil. Tab pour terminer.');
    };
    ED.sortir = function (silence) {
      if (!ED.actif) return;
      if (ED.op) annuler();
      ED.actif = false; ED.id = null; ED.apercu = null; ED.boucle = null; ED.couteau = null; ED.boite = null; ED.derniere = null;
      fermerMenu(); cadreBoite(null); changer();
      if (!silence) { api.valider(); api.tout(); }
    };
    ED.basculer = () => (ED.actif ? ED.sortir() : ED.entrer());
    /* garde-fou : l'élément édité a disparu (supprimé, autre projet…) */
    ED.controle = function () { if (ED.actif && !elem()) { ED.actif = false; ED.id = null; ED.op = null; ED.boucle = null; ED.couteau = null; ED.boite = null; fermerMenu(); cadreBoite(null); } };
    /* après Annuler / Rétablir : la dernière opération n'est plus ajustable, la sélection doit rester valable */
    ED.apresAnnuler = function () {
      ED.op = null; ED.derniere = null; ED.boucle = null; ED.couteau = null; ED.apercu = null;
      ED.controle(); if (!ED.actif) return;
      const g = cage(), A = Ed.aretes(g), s = Ed.selVide(ED.sel.mode);
      for (const i of ED.sel.V) if (i < g.v.length) s.V.add(i);
      for (const k of ED.sel.E) if (A.has(k)) s.E.add(k);
      for (const fi of ED.sel.F) if (fi < g.f.length) s.F.add(fi);
      s.ordre = ED.sel.ordre.filter(i => i < g.v.length); ED.sel = s; changer();
    };

    ED.convertir = function (puisEntrer) {
      const x = api.selO();
      if (!x) return api.dire('Choisis d’abord l’élément à transformer en maillage.', true);
      if (ED.editable(x)) { if (puisEntrer && !ED.actif) ED.entrer(); return; }
      const m = api.local(x), nt = m.f.length / 3, avant = T[x.type].nom;
      if (!nt) return api.dire('Cet élément n’a pas de forme à transformer.', true);
      if (nt > 20000) return api.dire('Trop de triangles (' + nt.toLocaleString('fr-FR') + ') pour un maillage qu’on édite à la main : la limite est 20 000. Réduis les facettes ou la finesse avant.', true);
      const g = Ed.depuisTriangles(m);
      if (g.f.length > Ed.MAX_FACES) return api.dire('Ce maillage aurait ' + g.f.length + ' faces : c’est trop pour l’éditer (limite ' + Ed.MAX_FACES + ').', true);
      x.type = 'polygone'; x.etat = { cage: g, niveau: 2, mode: 'face', selF: 0, selV: 0, pas: 10 };
      api.valider();
      if (puisEntrer) ED.entrer(); else api.tout();
      api.dire('« ' + x.nom + ' » (' + avant + ') est devenu un maillage : ' + g.f.length + ' faces, ' + g.v.length + ' sommets. Ses anciens réglages (cotes, facettes…) ne se règlent plus : on travaille maintenant sur les sommets, les arêtes et les faces.' + (puisEntrer ? ' Tab pour terminer.' : ''));
    };
    ED.nouvelleForme = function (quoi) {
      if (ED.actif) ED.sortir(true);
      const o = api.creer('polygone', [0, 0, 0]);
      o.etat.cage = quoi === 'plan' ? Ed.plan(40) : quoi === 'cylindre' ? Ed.cylindre(30, 30, 16) : ME.Cage.cube(30);
      o.nom = (quoi === 'plan' ? 'Plan' : quoi === 'cylindre' ? 'Cylindre' : 'Cube') + ' éditable ' + api.compter(x => /éditable/.test(x.nom) && x.nom.startsWith(quoi === 'plan' ? 'Plan' : quoi === 'cylindre' ? 'Cylindre' : 'Cube'));
      api.choisir(o.id); api.valider(); ED.entrer();
      if (quoi === 'plan') api.dire('Un plan n’est qu’une face, pas encore un volume. Choisis-le (A) et extrude-le vers le haut (E) : il devient une boîte ouverte en bas. Pour la fermer : mode Sommets (1), tout (A), Remplir (F).');
    };

    /* ---------- choisir à la souris ---------- */
    function sous(rw, mx, mode, tol) {
      const x = elem(), g = cage(), tri = api.inst(x).tri, rl = rayonL(rw), f = rw.fenetre, eps = Math.max(0.05, taille(g) * 0.003);
      if (!tri) return null;
      if (mode === 'face') { const h = M.rayon(tri, rl.o, rl.d); return h ? { fi: tri.triFace[h.tri] } : null; }
      if (mode === 'sommet') {
        const c = [];
        g.v.forEach((p, i) => { const s = ecran(p, f); if (!s) return; const d = Math.hypot(s[0] - mx[0], s[1] - mx[1]); if (d <= (tol || 12)) c.push([d, i]); });
        c.sort((a, b) => a[0] - b[0]);
        for (const [, i] of c) if (visible(g.v[i], rl, tri, eps)) return { i };
        return null;
      }
      const c = [];
      for (const [k, e] of Ed.aretes(g)) {
        const a = ecran(g.v[e.a], f), b = ecran(g.v[e.b], f); if (!a || !b) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? clamp(((mx[0] - a[0]) * dx + (mx[1] - a[1]) * dy) / L2, 0, 1) : 0, d = Math.hypot(a[0] + t * dx - mx[0], a[1] + t * dy - mx[1]);
        if (d <= (tol || 9)) c.push([d, k, e]);
      }
      c.sort((a, b) => a[0] - b[0]);
      for (const [, k, e] of c) { const t = param3D(rl, g.v[e.a], g.v[e.b]); if (visible(V.lerp(g.v[e.a], g.v[e.b], t), rl, tri, eps)) return { k, e, t }; }
      return null;
    }
    function rafraichir() { changer(); app.maj(false); api.panneau(); api.majEtat(); }
    ED.clic = function (rw, ev) {
      if (!elem()) return;
      const mx = px(ev);
      if (ED.menu) { fermerMenu(); return; }
      if (ED.op) return valider();
      if (ED.boucle) return validerBoucle();
      if (ED.couteau) return poserCouteau(rw, mx);
      if (ED.boite) return clicBoite(rw, mx);
      const mode = ED.sel.mode, h = sous(rw, mx, mode), ajouter = ev.shiftKey || ev.ctrlKey || ev.metaKey;
      const s = ajouter ? Ed.copieSel(ED.sel) : Ed.selVide(mode);
      if (h) {
        if (mode === 'sommet') { if (ajouter && s.V.has(h.i)) { s.V.delete(h.i); s.ordre = s.ordre.filter(i => i !== h.i); } else { s.V.add(h.i); s.ordre = s.ordre.filter(i => i !== h.i).concat(h.i); } }
        else if (mode === 'arete') { if (ajouter && s.E.has(h.k)) s.E.delete(h.k); else s.E.add(h.k); }
        else { if (ajouter && s.F.has(h.fi)) s.F.delete(h.fi); else s.F.add(h.fi); }
      }
      ED.sel = s; rafraichir();
    };
    ED.survol = function (rw, ev) {
      if (!elem()) return;
      const mx = px(ev); ED.souris = { mx, rw };
      if (ED.op) return majOp();
      if (ED.boucle) return survolBoucle(rw, mx);
      if (ED.couteau) { ED.couteau.survol = pointCouteau(rw, mx); api.majDecor(); return; }
      if (ED.boite && ED.boite.a) cadreBoite(ED.boite.a, mx);
    };
    ED.mode = function (m) {
      if (!elem()) return;
      ED.sel = Ed.changerMode(cage(), ED.sel, m); reg.modeSel = m; api.sauverReglages(); rafraichir(); api.ruban();
    };
    ED.toutOuRien = function () {
      if (!elem()) return;
      const g = cage(), tout = Ed.tout(g, ED.sel.mode);
      ED.sel = Ed.compte(ED.sel) === Ed.compte(tout) ? Ed.selVide(ED.sel.mode) : tout; rafraichir();
    };

    /* ---------- la boîte de sélection (B) : deux clics, deux coins ---------- */
    let cadre = null;
    function cadreBoite(a, b) {
      if (!a) { if (cadre) cadre.style.display = 'none'; return; }
      if (!cadre) { cadre = document.createElement('div'); cadre.id = 'cadreSel'; api.scene.appendChild(cadre); }
      cadre.style.display = 'block'; cadre.style.left = Math.min(a[0], b[0]) + 'px'; cadre.style.top = Math.min(a[1], b[1]) + 'px';
      cadre.style.width = Math.abs(b[0] - a[0]) + 'px'; cadre.style.height = Math.abs(b[1] - a[1]) + 'px';
    }
    function demarrerBoite() { finOutils(); ED.boite = { a: null }; api.majEtat(); }
    function clicBoite(rw, mx) {
      if (!ED.boite.a) { ED.boite.a = mx; cadreBoite(mx, mx); api.majEtat(); return; }
      const a = ED.boite.a, x0 = Math.min(a[0], mx[0]), x1 = Math.max(a[0], mx[0]), y0 = Math.min(a[1], mx[1]), y1 = Math.max(a[1], mx[1]);
      ED.boite = null; cadreBoite(null);
      const x = elem(), g = cage(), tri = api.inst(x).tri, rl = rayonL(rw), f = rw.fenetre, eps = Math.max(0.05, taille(g) * 0.003), s = Ed.copieSel(ED.sel);
      const dedans = p => { const e = ecran(p, f); return e && e[0] >= x0 && e[0] <= x1 && e[1] >= y0 && e[1] <= y1; };
      let n = 0;
      if (s.mode === 'sommet') g.v.forEach((p, i) => { if (dedans(p) && visible(p, rl, tri, eps)) { if (!s.V.has(i)) { s.V.add(i); s.ordre.push(i); } n++; } });
      else if (s.mode === 'arete') for (const [k, e] of Ed.aretes(g)) { if (dedans(g.v[e.a]) && dedans(g.v[e.b]) && visible(V.lerp(g.v[e.a], g.v[e.b], 0.5), rl, tri, eps)) { s.E.add(k); n++; } }
      else g.f.forEach((_, fi) => { const c = Ed.centre(g, fi); if (dedans(c) && visible(c, rl, tri, eps)) { s.F.add(fi); n++; } });
      ED.sel = s; rafraichir(); api.dire(n ? n + ' élément(s) ajouté(s) à la sélection.' : 'Rien dans la boîte (ce qui est caché derrière la pièce n’est pas pris : active les Rayons X pour le prendre).', !n);
    }

    /* ---------- les opérations ----------
       Chaque opération : verifier (refus éventuel), defaut (réglages de départ), debut (repères au lancement),
       souris (réglages selon le pointeur), appliquer (le calcul, repris tel quel par « Ajuster »),
       valeur (ce qu'on affiche), champs (ce qu'on peut ajuster ensuite), nul (rien n'a changé). */
    const vecteur = (p, v) => { p.dx = arrondi(v[0], 0.5); p.dy = arrondi(v[1], 0.5); p.dz = arrondi(v[2], 0.5); };
    function deplacementSouris(op, rl) {
      if (op.axe !== null) {
        const A = axeLocal(op.axe), t = pointLigne(rl, op.c, A), t0 = pointLigne(op.rl0, op.c, A);
        const d = op.saisie ? lire(op) : (t !== null && t0 !== null ? arrondi(t - t0, 0.5) : 0);
        vecteur(op.params, V.mul(A, d)); if (op.saisie) { op.params.dx = A[0] * d; op.params.dy = A[1] * d; op.params.dz = A[2] * d; }
      } else {
        const n = dirVue(op.rl0, op.c), p = planTouche(rl, op.c, n), p0 = planTouche(op.rl0, op.c, n);
        if (p && p0) vecteur(op.params, V.sub(p, p0));
      }
    }
    const champsVec = [['dx', 'X', 'mm'], ['dy', 'Y', 'mm'], ['dz', 'Z', 'mm']];
    const versVec = p => nb(p.dx, 1) + ' · ' + nb(p.dy, 1) + ' · ' + nb(p.dz, 1) + ' mm';
    const OPS = {
      deplacer: {
        titre: 'Déplacer', touche: 'G', axes: true, bouge: true,
        verifier: (g, s) => Ed.deriver(g, s).V.size ? null : 'Choisis d’abord ce que tu veux déplacer.',
        defaut: () => ({ dx: 0, dy: 0, dz: 0 }), champs: () => champsVec, valeur: (op) => versVec(op.params),
        souris: (op, rl) => deplacementSouris(op, rl),
        appliquer(g, s, p) { const g2 = Ed.copie(g), D = Ed.deriver(g, s), d = [p.dx, p.dy, p.dz]; for (const i of D.V) g2.v[i] = V.add(g.v[i], d); return { g: g2, sel: Ed.copieSel(s) }; }
      },
      glisser: {
        titre: 'Glisser', touche: 'G G', bouge: true,
        verifier(g, s) {
          if (s.mode === 'face') return 'Glisser : passe en mode Sommets (1) ou Arêtes (2).';
          const D = Ed.deriver(g, s); if (!D.V.size) return 'Choisis d’abord les sommets ou les arêtes à faire glisser.';
          if (s.mode === 'arete' && !Ed.rails(g, D.E).size) return 'Ces arêtes n’ont pas de faces voisines où glisser.';
          return null;
        },
        defaut: (g, s) => ({ type: s.mode, t: 0, vers: {} }),
        champs: p => [['t', p.type === 'sommet' ? 'Position (0 à 1)' : 'Position (−1 à 1)', '']],
        valeur: op => nb(op.params.t, 2) + (op.params.type === 'sommet' ? ' de l’arête' : ''),
        souris(op, rl, mx) {
          const g = op.g0, dvx = mx[0] - op.mx0[0], dvy = mx[1] - op.mx0[1], D = Ed.deriver(g, op.s0);
          if (op.params.type === 'sommet') {
            const vers = {}; let tRef = null;
            for (const v of D.V) {
              const sv = ecran(g.v[v], op.f); if (!sv) continue; let best = null, bd = -Infinity, sb = null;
              for (const w of Ed.voisins(g, v)) { if (D.V.has(w)) continue; const sw = ecran(g.v[w], op.f); if (!sw) continue; const ex = sw[0] - sv[0], ey = sw[1] - sv[1], L = Math.hypot(ex, ey) || 1, dd = (ex * dvx + ey * dvy) / L; if (dd > bd) { bd = dd; best = w; sb = [ex, ey]; } }
              if (best === null) continue; vers[v] = best; if (tRef === null) tRef = (sb[0] * dvx + sb[1] * dvy) / ((sb[0] * sb[0] + sb[1] * sb[1]) || 1);
            }
            op.params.vers = vers; op.params.t = op.saisie ? clamp(lire(op), 0, 1) : arrondi(clamp(tRef || 0, 0, 1), 0.01);
          } else {
            const rails = Ed.rails(g, D.E); let t = 0;
            for (const [v, o] of rails) {
              if (o.A === undefined || o.B === undefined) continue;
              const sv = ecran(g.v[v], op.f), sa = ecran(g.v[o.A], op.f), sb = ecran(g.v[o.B], op.f); if (!sv || !sa || !sb) continue;
              const pa = ((sa[0] - sv[0]) * dvx + (sa[1] - sv[1]) * dvy) / (((sa[0] - sv[0]) ** 2 + (sa[1] - sv[1]) ** 2) || 1);
              const pb = ((sb[0] - sv[0]) * dvx + (sb[1] - sv[1]) * dvy) / (((sb[0] - sv[0]) ** 2 + (sb[1] - sv[1]) ** 2) || 1);
              t = pa >= pb ? clamp(pa, 0, 1) : -clamp(pb, 0, 1); break;
            }
            op.params.t = op.saisie ? clamp(lire(op), -1, 1) : arrondi(t, 0.01);
          }
        },
        appliquer(g, s, p) {
          const g2 = Ed.copie(g), D = Ed.deriver(g, s);
          if (p.type === 'sommet') { const t = clamp(p.t, 0, 1); for (const v of D.V) { const w = p.vers[v]; if (w !== undefined && w < g.v.length) g2.v[v] = V.lerp(g.v[v], g.v[w], t); } }
          else { const rails = Ed.rails(g, D.E), t = clamp(p.t, -1, 1); for (const [v, o] of rails) { const w = t >= 0 ? o.A : o.B; if (w !== undefined) g2.v[v] = V.lerp(g.v[v], g.v[w], Math.abs(t)); } }
          return { g: g2, sel: Ed.copieSel(s) };
        }
      },
      echelle: {
        titre: 'Mettre à l’échelle', touche: 'S', axes: true, bouge: true,
        verifier: (g, s) => Ed.deriver(g, s).V.size >= 2 ? null : 'Choisis au moins deux sommets (ou une arête, une face) à agrandir ou rétrécir.',
        defaut: () => ({ k: 1, axe: -1 }), champs: () => [['k', 'Facteur', '×']],
        valeur: op => '× ' + nb(op.params.k, 2),
        souris(op, rl, mx) {
          const cs = op.cs, d0 = Math.max(30, Math.hypot(op.mx0[0] - cs[0], op.mx0[1] - cs[1])), d = Math.hypot(mx[0] - cs[0], mx[1] - cs[1]);
          op.params.k = op.saisie ? lire(op) : arrondi(d / d0, 0.05); op.params.axe = op.axe === null ? -1 : op.axe;
        },
        appliquer(g, s, p) {
          const g2 = Ed.copie(g), D = Ed.deriver(g, s), c = centreSel(g, s), A = p.axe >= 0 ? axeLocal(p.axe) : null;
          for (const i of D.V) { const d = V.sub(g.v[i], c); g2.v[i] = A ? V.add(g.v[i], V.mul(A, V.dot(d, A) * (p.k - 1))) : V.add(c, V.mul(d, p.k)); }
          return { g: g2, sel: Ed.copieSel(s) };
        }
      },
      rotation: {
        titre: 'Tourner', touche: 'R', axes: true, bouge: true,
        verifier: (g, s) => Ed.deriver(g, s).V.size >= 2 ? null : 'Choisis au moins deux sommets (ou une arête, une face) à faire tourner.',
        defaut: () => ({ angle: 0, axe: -1, vue: [0, 0, 1] }), champs: () => [['angle', 'Angle', '°']],
        valeur: op => nb(op.params.angle, 0) + '°',
        debut(op) { op.params.vue = op.rl0 ? dirVue(op.rl0, op.c) : [0, 0, 1]; },
        souris(op, rl, mx) {
          const cs = op.cs, a0 = Math.atan2(op.mx0[1] - cs[1], op.mx0[0] - cs[0]), a = Math.atan2(mx[1] - cs[1], mx[0] - cs[0]);
          let ang = (a - a0) * 180 / Math.PI; ang = ((ang + 540) % 360) - 180;
          op.params.angle = op.saisie ? lire(op) : arrondi(ang, 5); op.params.axe = op.axe === null ? -1 : op.axe;
          if (op.axe === null && op.rl0) op.params.vue = dirVue(op.rl0, op.c);
        },
        appliquer(g, s, p) {
          const g2 = Ed.copie(g), D = Ed.deriver(g, s), c = centreSel(g, s), k = V.norm(p.axe >= 0 ? axeLocal(p.axe) : p.vue), th = p.angle * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
          for (const i of D.V) { const d = V.sub(g.v[i], c); g2.v[i] = V.add(c, V.add(V.add(V.mul(d, co), V.mul(V.cross(k, d), si)), V.mul(k, V.dot(k, d) * (1 - co)))); }
          return { g: g2, sel: Ed.copieSel(s) };
        }
      },
      extruder: {
        titre: 'Extruder', touche: 'E', axes: true, bouge: true,
        verifier(g, s) {
          const D = Ed.deriver(g, s); if (D.F.size) return null;
          for (const k of D.E) if (D.A.get(k).faces.length === 1) return null;
          return D.E.size ? 'Sur un volume fermé, on extrude des faces : passe en mode Faces (3). Une arête ne s’extrude que sur un bord ouvert.' : 'Choisis d’abord des faces à extruder (mode Faces, touche 3).';
        },
        defaut: (g, s) => ({ type: Ed.deriver(g, s).F.size ? 'faces' : 'aretes', distance: 0, axe: -1, dx: 0, dy: 0, dz: 0 }),
        debut(op) { op.N = Ed.normaleRegion(op.g0, op.s0) || [0, 0, 1]; },
        champs: p => p.type === 'faces' ? [['distance', 'Distance', 'mm']] : champsVec,
        valeur: op => op.params.type === 'faces' ? nb(op.params.distance, 1) + ' mm' : versVec(op.params),
        nul: p => p.type === 'faces' ? (Math.abs(p.distance) < 1e-9 ? 'Extrusion nulle : rien n’a été ajouté. Bouge la souris ou tape une distance avant de valider.' : null) : (Math.hypot(p.dx, p.dy, p.dz) < 1e-9 ? 'Extrusion nulle : rien n’a été ajouté.' : null),
        souris(op, rl, mx) {
          const p = op.params; p.axe = op.axe === null ? -1 : op.axe;
          if (p.type === 'aretes') return deplacementSouris(op, rl);
          if (op.saisie) { p.distance = lire(op); return; }
          const A = op.axe !== null ? axeLocal(op.axe) : op.N, t = pointLigne(rl, op.c, A), t0 = pointLigne(op.rl0, op.c, A);
          p.distance = t !== null && t0 !== null && Math.abs(t - t0) < 1e4 ? arrondi(t - t0, 0.5) : arrondi(-(mx[1] - op.mx0[1]) * op.mmpx, 0.5);
        },
        appliquer: (g, s, p) => p.type === 'aretes' ? Ed.extruderAretes(g, s, [p.dx, p.dy, p.dz]) : Ed.extruderFaces(g, s, p.distance, p.axe >= 0 ? axeLocal(p.axe) : null)
      },
      inserer: {
        titre: 'Insérer une face', touche: 'I',
        verifier: (g, s) => Ed.deriver(g, s).F.size ? null : 'Choisis d’abord une ou plusieurs faces (mode Faces, touche 3).',
        defaut: () => ({ epaisseur: 0, profondeur: 0, individuel: false }),
        champs: () => [['epaisseur', 'Épaisseur', 'mm', 0], ['profondeur', 'Profondeur', 'mm'], ['individuel', 'Chaque face à part', 'case']],
        valeur: op => nb(op.params.epaisseur, 1) + ' mm',
        nul: p => p.epaisseur < 1e-9 && Math.abs(p.profondeur) < 1e-9 ? 'Épaisseur nulle : rien n’a été inséré. Rapproche la souris du centre de la face, ou tape une valeur.' : null,
        souris(op, rl, mx) {
          const cs = op.cs, d0 = Math.max(60, Math.hypot(op.mx0[0] - cs[0], op.mx0[1] - cs[1])), d = Math.hypot(mx[0] - cs[0], mx[1] - cs[1]);
          op.params.epaisseur = op.saisie ? Math.max(0, lire(op)) : arrondi(Math.max(0, (d0 - d) * op.mmpx), 0.5);
        },
        appliquer: (g, s, p) => Ed.inserer(g, s, p.epaisseur, p.profondeur, p.individuel)
      },
      biseauter: {
        titre: 'Biseauter', touche: 'Ctrl B', plusMoins: true,
        verifier: (g, s) => Ed.deriver(g, s).E.size ? null : 'Choisis d’abord les arêtes à biseauter (mode Arêtes, touche 2).',
        defaut: () => ({ largeur: 0, segments: reg.segments || 1 }),
        champs: () => [['largeur', 'Largeur', 'mm', 0], ['segments', 'Segments', '', 1, 8]],
        valeur: op => nb(op.params.largeur, 1) + ' mm · ' + op.params.segments + ' segment' + (op.params.segments > 1 ? 's' : ''),
        nul: p => p.largeur < 1e-9 ? 'Largeur nulle : rien n’a été biseauté. Éloigne la souris du centre, ou tape une largeur.' : null,
        souris(op, rl, mx) {
          const cs = op.cs, d0 = Math.hypot(op.mx0[0] - cs[0], op.mx0[1] - cs[1]), d = Math.hypot(mx[0] - cs[0], mx[1] - cs[1]);
          op.params.largeur = op.saisie ? Math.max(0, lire(op)) : arrondi(Math.max(0, (d - d0) * op.mmpx), 0.5);
        },
        plus(op, k) { op.params.segments = clamp(op.params.segments + k, 1, 8); reg.segments = op.params.segments; api.sauverReglages(); },
        appliquer: (g, s, p) => Ed.biseauter(g, s, p.largeur, p.segments)
      },
      couperBoucle: {
        titre: 'Couper en boucle', touche: 'Ctrl R',
        champs: p => p.coupes > 1 ? [['coupes', 'Nombre de coupes', '', 1, 20]] : [['coupes', 'Nombre de coupes', '', 1, 20], ['position', 'Position (0 à 1)', '']],
        appliquer: (g, s, p) => Ed.couperBoucle(g, s, p.arete, p.coupes, p.position)
      },
      couteau: { titre: 'Couteau', touche: 'K', appliquer: (g, s, p) => Ed.couteau(g, s, p.points, p.dv) },
      remplir: { titre: 'Remplir', touche: 'F', appliquer: (g, s) => Ed.remplir(g, s) },
      relier: { titre: 'Relier', touche: 'J', appliquer: (g, s) => Ed.relier(g, s) },
      dissoudre: { titre: 'Dissoudre', touche: 'Ctrl X', appliquer: (g, s) => Ed.dissoudre(g, s) },
      fusionner: {
        titre: 'Fusionner', touche: 'M',
        champs: p => p.comment === 'distance' ? [['seuil', 'Distance', 'mm', 0]] : [],
        appliquer: (g, s, p) => Ed.fusionner(g, s, p.comment, p.seuil)
      },
      supprimer: { titre: 'Supprimer', touche: 'X', appliquer: (g, s, p) => Ed.supprimer(g, s, p.quoi) },
      orienter: { titre: 'Recalculer les normales', touche: 'Maj N', appliquer: (g, s) => Ed.orienter(g, s) }
    };
    ED.OPS = OPS;

    /* le résultat d'une opération devient le maillage de l'élément ; la sélection suit, dans le mode en cours */
    function poser(r) {
      elem().etat.cage = r.g;
      ED.sel = !r.sel ? Ed.selVide(ED.sel.mode) : r.sel.mode === ED.sel.mode ? r.sel : Ed.changerMode(r.g, r.sel, ED.sel.mode);
      changer();
    }
    function executer(nom, params) {
      if (!elem()) return;
      finOutils();
      const def = OPS[nom], g0 = Ed.copie(cage()), s0 = Ed.copieSel(ED.sel);
      const m = def.verifier && def.verifier(g0, s0); if (m) return api.dire(m, true);
      const p = Object.assign(def.defaut ? def.defaut(g0, s0) : {}, params || {});
      let r; try { r = def.appliquer(g0, s0, p); } catch (e) { r = { refus: true, msg: 'L’opération n’a pas abouti sur ce maillage.' }; }
      if (r.refus) return api.dire(r.msg, true);
      if (r.g.f.length > Ed.MAX_FACES) return api.dire('Le maillage dépasserait ' + Ed.MAX_FACES + ' faces : opération annulée.', true);
      poser(r); ED.derniere = { nom, g0, s0, params: p };
      api.valider(); api.panneau();
      api.dire(r.msg || def.titre + ' : fait. Ctrl + Z pour revenir en arrière.');
    }
    ED.executer = executer;
    /* « Ajuster » : la dernière opération est refaite depuis l'état d'avant, avec le nouveau réglage, sans ajouter d'étape d'annulation */
    ED.refaire = function (cle, val) {
      const d = ED.derniere; if (!d || !elem()) return;
      const p = Object.assign({}, d.params, { [cle]: val });
      let r; try { r = OPS[d.nom].appliquer(d.g0, d.s0, p); } catch (e) { r = { refus: true, msg: 'Ce réglage ne donne pas de résultat.' }; }
      if (r.refus) { api.dire(r.msg, true); api.panneau(); return; }
      d.params = p; poser(r); api.valider(true); api.panneau(); if (r.msg) api.dire(r.msg);
    };

    /* ---------- opérations à la souris ---------- */
    function lancer(nom) {
      if (!elem()) return;
      finOutils();
      const def = OPS[nom], g0 = Ed.copie(cage()), s0 = Ed.copieSel(ED.sel);
      const m = def.verifier && def.verifier(g0, s0); if (m) return api.dire(m, true);
      const op = { nom, def, g0, s0, params: def.defaut ? def.defaut(g0, s0) : {}, saisie: '', axe: null };
      op.c = centreSel(g0, s0) || [0, 0, 0];
      op.f = ED.souris ? ED.souris.rw.fenetre : null;
      op.cs = ecran(op.c, op.f) || [0, 0];
      op.mx0 = ED.souris ? ED.souris.mx.slice() : [op.cs[0] + 80, op.cs[1]];
      op.rl0 = ED.souris ? rayonL(ED.souris.rw) : null;
      op.mmpx = op.rl0 ? mmParPx(op.c, op.rl0, op.f) : 0.2;
      if (def.debut) def.debut(op);
      ED.op = op; majOp();
    }
    function majOp() {
      const op = ED.op; if (!op || !elem()) return;
      if (ED.souris && op.def.souris) {
        const rl = rayonL(ED.souris.rw);
        if (!op.rl0) { op.rl0 = rl; op.mx0 = ED.souris.mx.slice(); op.f = ED.souris.rw.fenetre; op.cs = ecran(op.c, op.f) || op.cs; op.mmpx = mmParPx(op.c, rl, op.f); if (op.def.debut) op.def.debut(op); }
        op.def.souris(op, rl, ED.souris.mx);
      } else if (op.saisie && op.def.souris && op.rl0) op.def.souris(op, op.rl0, op.mx0);
      let r; try { r = op.def.appliquer(op.g0, op.s0, op.params); } catch (e) { r = { refus: true, msg: 'Calcul impossible ici.' }; }
      op.r = r;
      if (!r.refus) poser(r); else { elem().etat.cage = op.g0; changer(); }
      app.maj(true); api.majEtat();
    }
    function valider() {
      const op = ED.op; if (!op) return; ED.op = null;
      const r = op.r, nul = op.def.nul && op.def.nul(op.params);
      if (!r || r.refus || nul) { remettre(op); api.dire((r && r.refus && r.msg) || nul || 'Opération annulée.', true); return; }
      if (r.g.f.length > Ed.MAX_FACES) { remettre(op); api.dire('Le maillage dépasserait ' + Ed.MAX_FACES + ' faces : opération annulée.', true); return; }
      let res = r, msg = r.msg || null;
      if (op.def.bouge && reg.fusionAuto) {
        const D = Ed.deriver(res.g, res.sel || Ed.selVide()), fa = Ed.fusionAuto(res.g, res.sel || Ed.selVide('sommet'), [...D.V], 0.5);
        if (fa) { res = fa; msg = 'Fusion automatique : ' + fa.fusionnes + ' sommet' + (fa.fusionnes > 1 ? 's soudés' : ' soudé') + ' à son voisin.'; }
      }
      poser(res); ED.derniere = res === r ? { nom: op.nom, g0: op.g0, s0: op.s0, params: op.params } : null;
      api.valider(); api.panneau(); api.majEtat();
      if (msg) api.dire(msg);
    }
    function annuler() { const op = ED.op; if (!op) return; ED.op = null; remettre(op); }
    function remettre(op) { if (elem()) elem().etat.cage = op.g0; ED.sel = op.s0; changer(); app.maj(false); api.panneau(); api.majEtat(); }

    /* ---------- Couper en boucle : on vise une arête, la boucle s'affiche en jaune, un clic coupe ---------- */
    function demarrerBoucle() { if (!elem()) return; finOutils(); ED.boucle = { cle: null, t: 0.5, coupes: reg.coupes || 1 }; api.majEtat(); if (ED.souris) survolBoucle(ED.souris.rw, ED.souris.mx); }
    function survolBoucle(rw, mx) {
      const h = sous(rw, mx, 'arete', 16), g = cage(), b = ED.boucle;
      if (!h) { b.cle = null; ED.apercu = null; }
      else { b.cle = h.k; b.t = clamp(h.t, 0.02, 0.98); ED.apercu = Ed.apercuBoucle(g, h.k, b.coupes, b.t); }
      api.majDecor(); api.majEtat();
    }
    function validerBoucle() {
      const b = ED.boucle; if (!b) return;
      if (!b.cle) return api.dire('Vise une arête : la boucle à couper s’affiche en jaune.', true);
      if (!ED.apercu) return api.dire('Pas de boucle sur cette arête : elle doit border des faces à 4 côtés.', true);
      ED.boucle = null; ED.apercu = null;
      executer('couperBoucle', { arete: b.cle, coupes: b.coupes, position: arrondi(b.t, 0.01) });
    }

    /* ---------- Couteau : des clics sur des arêtes ou des sommets, puis Entrée ---------- */
    function demarrerCouteau() { if (!elem()) return; finOutils(); ED.couteau = { pts: [], survol: null }; api.majEtat(); api.majDecor(); }
    function pointCouteau(rw, mx) {
      const g = cage(), x = elem(), tri = api.inst(x).tri, rl = rayonL(rw), f = rw.fenetre, eps = Math.max(0.05, taille(g) * 0.003);
      const v = sous(rw, mx, 'sommet', 11); if (v) return { type: 'v', v: v.i };
      const e = sous(rw, mx, 'arete', 9); if (e) return { type: 'e', a: e.e.a, b: e.e.b, t: clamp(e.t, 0.01, 0.99) };
      const h = M.rayon(tri, rl.o, rl.d); if (!h) return null;
      const fc = g.f[tri.triFace[h.tri]]; let best = null, bd = Infinity;
      fc.forEach((a, k) => {
        const b = fc[(k + 1) % fc.length], A = g.v[a], d = V.sub(g.v[b], A), L2 = V.dot(d, d), t = L2 ? clamp(V.dot(V.sub(h.p, A), d) / L2, 0.02, 0.98) : 0.5, q = V.add(A, V.mul(d, t)), dist = V.len(V.sub(h.p, q));
        if (dist < bd) { bd = dist; best = { type: 'e', a: Math.min(a, b), b: Math.max(a, b), t: a < b ? t : 1 - t }; }
      });
      void eps; return best;
    }
    function poserCouteau(rw, mx) { const p = pointCouteau(rw, mx); if (!p) return api.dire('Clique sur la pièce : le point se pose sur l’arête la plus proche.', true); ED.couteau.pts.push(p); api.majDecor(); api.majEtat(); }
    function validerCouteau() {
      const c = ED.couteau; if (!c) return;
      if (c.pts.length < 2) return api.dire('Pose au moins deux points avant de couper (Entrée).', true);
      const g = cage(); let m = [0, 0, 0]; for (const q of c.pts) m = V.add(m, Ed.posPoint(g, q)); m = V.mul(m, 1 / c.pts.length);
      const rl = ED.souris ? rayonL(ED.souris.rw) : null, dv = rl ? dirVue(rl, m) : [0, 0, -1];
      ED.couteau = null; executer('couteau', { points: c.pts, dv });
    }

    /* ---------- petits menus (M, X) ---------- */
    function ouvrirMenu(titre, items) {
      fermerMenu();
      const d = document.createElement('div'); d.id = 'menuEd'; d.setAttribute('role', 'menu');
      const h = document.createElement('div'); h.className = 'titre'; h.textContent = titre; d.appendChild(h);
      for (const [lib, fn] of items) { const b = document.createElement('button'); b.type = 'button'; b.textContent = lib; b.addEventListener('click', ev => { ev.stopPropagation(); fermerMenu(); fn(); }); d.appendChild(b); }
      api.scene.appendChild(d);
      const m = ED.souris ? ED.souris.mx : [api.scene.clientWidth / 2, api.scene.clientHeight / 3];
      d.style.left = Math.min(m[0], api.scene.clientWidth - d.offsetWidth - 8) + 'px'; d.style.top = Math.min(m[1], api.scene.clientHeight - d.offsetHeight - 8) + 'px';
      ED.menu = d; const b0 = d.querySelector('button'); if (b0) b0.focus();
    }
    function fermerMenu() { if (ED.menu) { ED.menu.remove(); ED.menu = null; } }
    function menuFusion() {
      if (!elem()) return;
      ouvrirMenu('Fusionner (M)', [['Au centre', () => executer('fusionner', { comment: 'centre' })], ['Sur le premier sommet cliqué', () => executer('fusionner', { comment: 'premier' })],
        ['Sur le dernier sommet cliqué', () => executer('fusionner', { comment: 'dernier' })], ['Les sommets proches (par distance)', () => executer('fusionner', { comment: 'distance', seuil: 0.1 })]]);
    }
    function menuSupprimer() {
      if (!elem()) return;
      ouvrirMenu('Supprimer (X)', [['Les faces choisies', () => executer('supprimer', { quoi: 'faces' })], ['Les faces qui touchent les arêtes choisies', () => executer('supprimer', { quoi: 'aretes' })], ['Les faces qui touchent les sommets choisis', () => executer('supprimer', { quoi: 'sommets' })]]);
    }
    function finOutils() { fermerMenu(); if (ED.op) annuler(); ED.boucle = null; ED.couteau = null; ED.boite = null; ED.apercu = null; cadreBoite(null); }
    ED.vifs = function () {
      if (!elem()) return;
      const g = Ed.copie(cage()), D = Ed.deriver(g, ED.sel); if (!D.E.size) return api.dire('Choisis d’abord les arêtes à garder vives (mode Arêtes).', true);
      const s = new Set(g.vifs), tous = [...D.E].every(k => s.has(k)); for (const k of D.E) { if (tous) s.delete(k); else s.add(k); }
      g.vifs = [...s]; elem().etat.cage = g; changer(); api.valider(); api.panneau();
      api.dire(tous ? 'Ces arêtes sont de nouveau adoucies par la subdivision.' : 'Ces arêtes restent vives : la subdivision ne les arrondit pas.');
    };

    /* ---------- lancer un outil (ruban, aide-mémoire, clavier) ---------- */
    const OUTILS = {
      extruder: () => lancer('extruder'), inserer: () => lancer('inserer'), boucle: demarrerBoucle, biseauter: () => lancer('biseauter'),
      remplir: () => executer('remplir'), relier: () => executer('relier'), couteau: demarrerCouteau, dissoudre: () => executer('dissoudre'),
      fusionner: menuFusion, glisser: () => lancer('glisser'), deplacer: () => lancer('deplacer'), echelle: () => lancer('echelle'),
      rotation: () => lancer('rotation'), supprimer: menuSupprimer, orienter: () => executer('orienter'), boite: demarrerBoite, tout: () => ED.toutOuRien()
    };
    ED.outil = nom => { if (!elem()) return api.dire('Passe d’abord en mode Édition (Tab) sur un maillage.', true); OUTILS[nom](); };

    /* ---------- clavier ---------- */
    ED.touche = function (e) {
      if (!ED.actif) return false;
      ED.controle(); if (!ED.actif) return false;
      const k = e.key, kl = k.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      if (k === 'Tab') { ED.sortir(); return true; }
      if (ED.menu) { if (k === 'Escape') { fermerMenu(); return true; } return false; }
      if (ED.op) {
        const op = ED.op;
        if (k === 'Escape') { annuler(); api.dire('Opération annulée.'); return true; }
        if (k === 'Enter' || k === ' ') { valider(); return true; }
        if (!ctrl && op.def.axes && 'xyz'.includes(kl) && kl) { const a = 'xyz'.indexOf(kl); op.axe = op.axe === a ? null : a; majOp(); return true; }
        if (!ctrl && kl === 'g' && op.nom === 'deplacer') { annuler(); lancer('glisser'); return true; }
        if (op.def.plus && (k === '+' || k === '-' || k === 'PageUp' || k === 'PageDown')) { op.def.plus(op, k === '+' || k === 'PageUp' ? 1 : -1); majOp(); return true; }
        if (/^[0-9]$/.test(k) || k === '.' || k === ',' || (k === '-' && !op.def.plus)) { op.saisie += k; majOp(); return true; }
        if (k === 'Backspace') { op.saisie = op.saisie.slice(0, -1); majOp(); return true; }
        return !ctrl;
      }
      if (ED.boucle) {
        if (k === 'Escape') { ED.boucle = null; ED.apercu = null; api.majDecor(); api.majEtat(); return true; }
        if (k === '+' || k === '-' || k === 'PageUp' || k === 'PageDown') { const b = ED.boucle; b.coupes = clamp(b.coupes + (k === '+' || k === 'PageUp' ? 1 : -1), 1, 20); reg.coupes = b.coupes; api.sauverReglages(); if (ED.souris) survolBoucle(ED.souris.rw, ED.souris.mx); else api.majEtat(); return true; }
        if (k === 'Enter') { validerBoucle(); return true; }
        return !ctrl;
      }
      if (ED.couteau) {
        if (k === 'Escape') { ED.couteau = null; api.majDecor(); api.majEtat(); api.dire('Couteau rangé : rien n’a été coupé.'); return true; }
        if (k === 'Enter' || k === ' ') { validerCouteau(); return true; }
        if (k === 'Backspace') { ED.couteau.pts.pop(); api.majDecor(); api.majEtat(); return true; }
        return !ctrl;
      }
      if (ED.boite && k === 'Escape') { ED.boite = null; cadreBoite(null); api.majEtat(); return true; }
      if (k === 'Escape') { ED.sortir(); return true; }
      if (ctrl && kl === 'r') { demarrerBoucle(); return true; }
      if (ctrl && kl === 'b') { lancer('biseauter'); return true; }
      if (ctrl && kl === 'x') { executer('dissoudre'); return true; }
      if (ctrl) return false;
      if (e.shiftKey && kl === 'n') { executer('orienter'); return true; }
      const t = { 1: () => ED.mode('sommet'), 2: () => ED.mode('arete'), 3: () => ED.mode('face'), a: ED.toutOuRien, e: () => lancer('extruder'), i: () => lancer('inserer'),
        f: () => executer('remplir'), j: () => executer('relier'), k: demarrerCouteau, m: menuFusion, g: () => lancer('deplacer'), s: () => lancer('echelle'),
        r: () => lancer('rotation'), x: menuSupprimer, delete: menuSupprimer, b: demarrerBoite }[kl];
      if (t) { t(); return true; }
      return false;
    };

    /* ---------- ce qu'on dessine ---------- */
    ED.teinte = function (x) {
      if (!ED.actif || x.id !== ED.id || x.type !== 'polygone') return null;
      const tri = api.inst(x).tri, D = derivee(); if (!tri || !D.F.size) return null;
      return t => D.F.has(tri.triFace[t]) ? [1, 0.68, 0.4] : null;
    };
    ED.decor = function () {
      const x = elem(); if (!x) return null;
      const g = cage(), D = derivee(), libres = [], choisies = [], sub = x.type === 'subdivision';
      for (const [k, e] of D.A) (D.E.has(k) ? choisies : libres).push(...g.v[e.a], ...g.v[e.b]);
      const d = { fins: [], fantomes: [], points: [], poignees: [] }, traits = reg.xray ? d.fantomes : d.fins, pts = reg.xray ? d.poignees : d.points;
      traits.push({ seg: libres, c: sub ? [0.04, 0.42, 0.49, 0.95] : NOIR }, { seg: choisies, c: ORANGE });
      if (ED.sel.mode === 'sommet') g.v.forEach((p, i) => pts.push({ p, c: D.V.has(i) ? ORANGE : NOIR, t: D.V.has(i) ? 9 : 6, fixe: true, id: '__v' }));
      if (ED.sel.mode === 'face') for (const fi of D.F) pts.push({ p: Ed.centre(g, fi), c: ORANGE, t: 7, fixe: true, id: '__f' });
      if (ED.apercu) d.fantomes.push({ seg: ED.apercu, c: JAUNE });
      if (ED.couteau) {
        const l = ED.couteau.pts.map(q => Ed.posPoint(g, q)); if (ED.couteau.survol) l.push(Ed.posPoint(g, ED.couteau.survol));
        const seg = []; for (let i = 0; i + 1 < l.length; i++) seg.push(...l[i], ...l[i + 1]);
        d.fantomes.push({ seg, c: JAUNE });
        l.forEach((p, i) => d.poignees.push({ p, c: i < ED.couteau.pts.length ? JAUNE : [1, 1, 1, 1], t: 10, fixe: true, id: '__k' }));
      }
      return d;
    };
    /* le texte de la consigne (en bas à gauche de la vue) et de la barre d'état */
    ED.consigne = function () {
      if (!ED.actif) return '';
      if (ED.op) {
        const op = ED.op, d = op.def;
        return d.titre + ' : ' + d.valeur(op) + (op.axe !== null ? ' — axe ' + 'XYZ'[op.axe] : '') + (op.saisie ? ' — tapé : ' + op.saisie : '') +
          ' · bouge la souris · clic ou Entrée : valider · Échap : annuler' + (d.axes ? ' · X Y Z : axe' : '') + (d.plus ? ' · + − : segments' : '') + ' · tape une valeur';
      }
      if (ED.boucle) return 'Couper en boucle : vise une arête, la boucle s’affiche en jaune — ' + ED.boucle.coupes + ' coupe' + (ED.boucle.coupes > 1 ? 's' : '') + ' (+ −) · clic : couper · Échap : annuler';
      if (ED.couteau) return 'Couteau : clique sur des arêtes ou des sommets (' + ED.couteau.pts.length + ' point' + (ED.couteau.pts.length > 1 ? 's' : '') + ') · Entrée : couper · Retour arrière : ôter le dernier · Échap : annuler';
      if (ED.boite) return ED.boite.a ? 'Boîte : clique le coin opposé' : 'Boîte : clique un premier coin';
      return '';
    };
    ED.message = function () {
      const s = ED.sel, n = Ed.compte(s), lib = { sommet: 'sommet', arete: 'arête', face: 'face' }[s.mode];
      return 'Mode Édition — ' + n + ' ' + lib + (n > 1 ? 's' : '') + ' choisi' + (s.mode === 'face' || s.mode === 'arete' ? (n > 1 ? 'es' : 'e') : (n > 1 ? 's' : '')) +
        ' · clic : choisir · Maj + clic : ajouter · 1 2 3 : sommets, arêtes, faces · A : tout · Tab : terminer';
    };

    /* ---------- ruban (onglet Maillage) ---------- */
    ED.ruban = function (G, B) {
      const x = api.selO(), dedans = !!elem(), off = !dedans, t = 'Passe d’abord en mode Édition (Tab). ';
      let z = G('Mode Édition');
      if (dedans) B(z, 'terminer', 'Terminer', () => ED.sortir(), { actif: true, touche: 'Tab', titre: 'Quitter le mode Édition et revenir aux éléments' });
      else B(z, 'editer', ED.editable(x) || !x ? 'Éditer' : 'Convertir et éditer', () => ED.entrer(), { inactif: !x, touche: 'Tab', titre: 'Modifier les sommets, les arêtes et les faces de l’élément choisi' });
      B(z, 'convertir', 'Volume → maillage', () => ED.convertir(false), { inactif: !x || ED.editable(x) || dedans, titre: 'Transformer l’élément choisi (pavé, cylindre, pièce importée…) en maillage éditable : ses triangles deviennent des faces qu’on peut extruder, couper, biseauter' });
      z = G('Départ');
      B(z, 'cubeEd', 'Cube', () => ED.nouvelleForme('cube'), { titre: 'Poser un cube éditable et passer en mode Édition' });
      B(z, 'planEd', 'Plan', () => ED.nouvelleForme('plan'), { titre: 'Poser une seule face (un plan) et passer en mode Édition' });
      B(z, 'cylEd', 'Cylindre', () => ED.nouvelleForme('cylindre'), { titre: 'Poser un cylindre éditable à 16 côtés et passer en mode Édition' });
      const m = ED.sel.mode;
      z = G('Sélection');
      B(z, 'selSommet', 'Sommets', () => ED.mode('sommet'), { inactif: off, actif: dedans && m === 'sommet', touche: '1', titre: t + 'Choisir des points' });
      B(z, 'selArete', 'Arêtes', () => ED.mode('arete'), { inactif: off, actif: dedans && m === 'arete', touche: '2', titre: t + 'Choisir des arêtes' });
      B(z, 'selFace', 'Faces', () => ED.mode('face'), { inactif: off, actif: dedans && m === 'face', touche: '3', titre: t + 'Choisir des faces' });
      B(z, 'selTout', 'Tout', () => ED.outil('tout'), { inactif: off, touche: 'A', titre: 'Tout choisir, ou ne plus rien choisir' });
      B(z, 'selBoite', 'Boîte', () => ED.outil('boite'), { inactif: off, touche: 'B', titre: 'Choisir ce qui est dans un rectangle : clique deux coins' });
      B(z, 'xray', 'Rayons X', () => { reg.xray = !reg.xray; api.sauverReglages(); changer(); api.majDecor(); api.ruban(); }, { inactif: off, actif: !!reg.xray, titre: 'Voir et choisir aussi ce qui est caché derrière la pièce' });
      z = G('Ajouter de la matière');
      B(z, 'extruder', 'Extruder', () => ED.outil('extruder'), { inactif: off, touche: 'E', titre: 'Tirer les faces choisies : de nouvelles faces de côté les relient à la pièce' });
      B(z, 'inserer', 'Insérer', () => ED.outil('inserer'), { inactif: off, touche: 'I', titre: 'Créer une face plus petite à l’intérieur des faces choisies' });
      B(z, 'boucle', 'Couper en boucle', () => ED.outil('boucle'), { inactif: off, touche: 'Ctrl R', titre: 'Ajouter une boucle d’arêtes tout autour de la pièce' });
      B(z, 'biseauter', 'Biseauter', () => ED.outil('biseauter'), { inactif: off, touche: 'Ctrl B', titre: 'Chanfreiner ou arrondir les arêtes choisies' });
      B(z, 'couteau', 'Couteau', () => ED.outil('couteau'), { inactif: off, touche: 'K', titre: 'Découper les faces le long d’un trait' });
      z = G('Relier et boucher');
      B(z, 'remplir', 'Remplir', () => ED.outil('remplir'), { inactif: off, touche: 'F', titre: 'Boucher un trou, ou créer une face entre les sommets choisis' });
      B(z, 'relier', 'Relier', () => ED.outil('relier'), { inactif: off, touche: 'J', titre: 'Tracer une arête entre deux sommets d’une même face' });
      z = G('Simplifier');
      B(z, 'dissoudre', 'Dissoudre', () => ED.outil('dissoudre'), { inactif: off, touche: 'Ctrl X', titre: 'Faire disparaître les éléments choisis sans faire de trou' });
      B(z, 'fusionnerEd', 'Fusionner', () => ED.outil('fusionner'), { inactif: off, touche: 'M', titre: 'Réunir plusieurs sommets en un seul' });
      B(z, 'fusionAuto', 'Fusion auto', () => { reg.fusionAuto = !reg.fusionAuto; api.sauverReglages(); api.ruban(); api.dire(reg.fusionAuto ? 'Fusion automatique : un sommet déplacé sur un autre (à moins de 0,5 mm) se soude à lui.' : 'Fusion automatique arrêtée.'); }, { inactif: off, actif: !!reg.fusionAuto, titre: 'Souder automatiquement un sommet posé sur un autre après un déplacement' });
      B(z, 'supprimerEd', 'Supprimer', () => ED.outil('supprimer'), { inactif: off, touche: 'X', titre: 'Enlever des faces (la surface s’ouvre)' });
      z = G('Déplacer');
      B(z, 'deplacerEd', 'Déplacer', () => ED.outil('deplacer'), { inactif: off, touche: 'G', titre: 'Déplacer ce qui est choisi (X, Y, Z pour rester sur un axe)' });
      B(z, 'glisser', 'Glisser', () => ED.outil('glisser'), { inactif: off, touche: 'G G', titre: 'Faire glisser des sommets ou une boucle le long des arêtes voisines' });
      B(z, 'echelleEd', 'Échelle', () => ED.outil('echelle'), { inactif: off, touche: 'S', titre: 'Agrandir ou rétrécir ce qui est choisi' });
      B(z, 'tournerEd', 'Tourner', () => ED.outil('rotation'), { inactif: off, touche: 'R', titre: 'Faire tourner ce qui est choisi' });
      B(z, 'normales', 'Normales', () => ED.outil('orienter'), { inactif: off, touche: 'Maj N', titre: 'Recalculer les normales : toutes les faces tournées vers l’extérieur' });
    };

    /* ---------- fenêtre Propriétés en mode Édition ---------- */
    const AIDE = [['Extruder', 'E', 'extruder'], ['Insérer une face', 'I', 'inserer'], ['Couper en boucle', 'Ctrl R', 'boucle'], ['Biseauter', 'Ctrl B', 'biseauter'],
      ['Remplir', 'F', 'remplir'], ['Relier', 'J', 'relier'], ['Couteau', 'K', 'couteau'], ['Dissoudre', 'Ctrl X', 'dissoudre'], ['Fusionner', 'M', 'fusionner'],
      ['Glisser', 'G G', 'glisser'], ['Déplacer', 'G', 'deplacer'], ['Échelle', 'S', 'echelle'], ['Tourner', 'R', 'rotation'], ['Supprimer', 'X', 'supprimer'],
      ['Recalculer les normales', 'Maj N', 'orienter'], ['Boîte de sélection', 'B', 'boite'], ['Tout / rien', 'A', 'tout']];
    ED.panneau = function (p, ui, bloc) {
      const x = elem(); if (!x) return;
      const g = cage(), D = derivee(), b = bloc(p, 'edition', 'Mode Édition — ' + T[x.type].nom, 'forme');
      ui.note(b, 'Tu modifies la <b>peau</b> de la pièce : ses <b>sommets</b>, ses <b>arêtes</b>, ses <b>faces</b>. Choisis-les dans la vue (Maj + clic pour en ajouter), puis un outil du ruban <b>Maillage</b> ou sa touche.');
      ui.boutons(b, [['Sommets · 1', () => ED.mode('sommet'), { actif: ED.sel.mode === 'sommet' }], ['Arêtes · 2', () => ED.mode('arete'), { actif: ED.sel.mode === 'arete' }], ['Faces · 3', () => ED.mode('face'), { actif: ED.sel.mode === 'face' }]]);
      ui.info(b, g.v.length + ' sommets · ' + D.A.size + ' arêtes · ' + g.f.length + ' faces');
      ui.info(b, 'Choisis : <b>' + D.V.size + '</b> sommet' + (D.V.size > 1 ? 's' : '') + ', <b>' + D.E.size + '</b> arête' + (D.E.size > 1 ? 's' : '') + ', <b>' + D.F.size + '</b> face' + (D.F.size > 1 ? 's' : ''));
      ui.boutons(b, [['Tout · A', () => ED.toutOuRien()], ['Rayons X', () => { reg.xray = !reg.xray; api.sauverReglages(); changer(); api.majDecor(); api.panneau(); api.ruban(); }, { actif: !!reg.xray }], ['Fusion auto', () => { reg.fusionAuto = !reg.fusionAuto; api.sauverReglages(); api.panneau(); api.ruban(); }, { actif: !!reg.fusionAuto }]]);
      if (x.type === 'subdivision') {
        ui.curseur(b, { nom: 'Niveau de subdivision', obj: x.etat, cle: 'niveau', min: 0, max: 3, pas: 1, aide: 'Le fil bleu est la cage que tu modifies ; la forme lisse la suit.' });
        ui.boutons(b, [['Arêtes vives : marquer / effacer', () => ED.vifs()]]);
      }
      ui.boutons(b, [['Terminer l’édition · Tab', () => ED.sortir(), { fort: true }]]);
      const d = ED.derniere;
      if (d && OPS[d.nom].champs) {
        const l = OPS[d.nom].champs(d.params);
        if (l.length) {
          const b2 = bloc(p, 'ajuster', 'Ajuster : ' + OPS[d.nom].titre), gr = document.createElement('div'); gr.className = 'grille'; b2.appendChild(gr);
          for (const [cle, nom, unite, min, max] of l) {
            const lab = document.createElement('label'); lab.textContent = nom + (unite && unite !== 'case' ? ' (' + unite + ')' : '');
            const inp = document.createElement('input');
            if (unite === 'case') { inp.type = 'checkbox'; inp.checked = !!d.params[cle]; inp.addEventListener('change', () => ED.refaire(cle, inp.checked)); }
            else {
              inp.type = 'number'; inp.step = cle === 'segments' || cle === 'coupes' ? 1 : cle === 't' || cle === 'position' || cle === 'k' ? 0.05 : 0.5; inp.value = Math.round(d.params[cle] * 1000) / 1000;
              if (min !== undefined) inp.min = min; if (max !== undefined) inp.max = max;
              inp.addEventListener('change', () => { let v = parseFloat(inp.value); if (!isFinite(v)) { inp.value = d.params[cle]; return; } if (min !== undefined) v = Math.max(min, v); if (max !== undefined) v = Math.min(max, v); if (cle === 'segments' || cle === 'coupes') v = Math.round(v); ED.refaire(cle, v); });
            }
            inp.setAttribute('aria-label', nom); gr.append(lab, inp);
          }
          ui.aide(b2, 'Change une valeur : la dernière opération est refaite avec ce réglage.');
        }
      }
      const b3 = bloc(p, 'aideMaillage', 'Aide-mémoire des outils'), liste = document.createElement('div'); liste.className = 'memo';
      for (const [nom, touche, cle] of AIDE) { const l = document.createElement('button'); l.type = 'button'; l.innerHTML = '<span>' + nom + '</span><kbd>' + touche + '</kbd>'; l.addEventListener('click', () => ED.outil(cle)); liste.appendChild(l); }
      b3.appendChild(liste);
      ui.aide(b3, 'Pendant un outil : bouge la souris, clique (ou Entrée) pour valider, Échap pour annuler. On peut taper une valeur, et X, Y ou Z pour rester sur un axe.');
    };
    return ED;
  };
})(globalThis.ME = globalThis.ME || {});
