/* Model Educ Studio — l'esquisse d'une pièce tournée.
   On travaille sur un PLAN VERTICAL, comme sur une feuille : on y trace d'abord l'AXE DE ROTATION
   (deux points), puis le PROFIL de la pièce, segment par segment — droite, arc, demi-cercle, arc par
   trois points, spline. Chaque clic s'accroche : au sommet d'une pièce déjà posée, à l'axe, ou à la
   grille ; sinon le point se pose librement. En sortant, l'élément « Profil tourné » est placé dans
   l'espace pour que son axe de révolution tombe exactement sur l'axe dessiné. */
(function (ME) {
  'use strict';
  ME.creerEsquisse = function (api) {
    const M = ME.M, V = ME.V, Q = ME.Phys;
    const E = { actif: false, o: null, phase: 'axe', plan: 'face', angle: 0, type: 'droite', pas: 1, pts: [], axe: null, survol: null, acc: false };
    const TEAL = [0.04, 0.42, 0.49, 1], ORANGE = [0.85, 0.3, 0.05, 1], GRIS = [0.55, 0.6, 0.66, 0.5], VIOLET = [0.55, 0.15, 0.75, 1], VERT = [0.15, 0.6, 0.25, 1];

    /* ---------- le plan de travail : un plan vertical, repéré par (h, z) ---------- */
    const angle = () => (E.plan === 'face' ? 0 : E.plan === 'cote' ? 90 : E.angle) * Math.PI / 180;
    const dirH = () => { const a = angle(); return [Math.cos(a), Math.sin(a), 0]; };
    const dirN = () => { const a = angle(); return [-Math.sin(a), Math.cos(a), 0]; };
    const en3D = p => { const h = dirH(); return [h[0] * p[0], h[1] * p[0], p[1]]; };          // (x du plan, z) → monde
    const en2D = p => { const h = dirH(); return [p[0] * h[0] + p[1] * h[1], p[2]]; };
    const PLANS = [['face', 'De face (plan X-Z)'], ['cote', 'De côté (plan Y-Z)'], ['perso', 'Tourné d’un angle…']];

    /* ---------- l'axe dessiné ---------- */
    const axeDefaut = () => ({ a: [0, 0], b: [0, 70] });
    const uAxe = () => { const a = E.axe, d = [a.b[0] - a.a[0], a.b[1] - a.a[1]], L = Math.hypot(d[0], d[1]) || 1; return [d[0] / L, d[1] / L]; };
    /* rayon (distance à l'axe, signée) et cote (le long de l'axe) d'un point du plan */
    function versProfil(p) {
      const u = uAxe(), a = E.axe.a, d = [p[0] - a[0], p[1] - a[1]];
      return { z: d[0] * u[0] + d[1] * u[1], r: d[0] * -u[1] + d[1] * u[0] };
    }
    const depuisProfil = (r, z) => { const u = uAxe(), a = E.axe.a; return [a[0] + u[0] * z - u[1] * r, a[1] + u[1] * z + u[0] * r]; };
    /* le côté du profil : celui du premier point posé (on garde tout du même côté) */
    const cote = () => { for (const p of E.pts) { const q = versProfil(p.p); if (Math.abs(q.r) > 0.05) return q.r > 0 ? 1 : -1; } return 1; };

    /* ---------- accrocher un clic ---------- */
    function viserPlan(r) {
      const n = dirN(), p = M.rayonPlan(r, [0, 0, 0], n);
      return p ? en2D(p) : null;
    }
    function accrocher(r) {
      /* 1. un sommet d'une pièce déjà posée (le plus proche de la facette visée), projeté sur le plan */
      const h = api.viser(r);
      if (h) {
        const m = api.cache(h.o).monde, f = m.f, v = m.v, i = h.tri * 3;
        let best = null;
        for (let k = 0; k < 3; k++) { const j = f[i + k] * 3, q = [v[j], v[j + 1], v[j + 2]], d = V.len(V.sub(q, h.p)); if (!best || d < best.d) best = { q, d }; }
        return { p: en2D(best.q), acc: 'sommet' };
      }
      const p = viserPlan(r); if (!p) return null;
      /* 2. l'axe : à moins de 2 mm, le point s'y colle exactement */
      if (E.axe && E.phase === 'profil') {
        const q = versProfil(p);
        if (Math.abs(q.r) < 2) { const w = depuisProfil(0, Math.round(q.z * 2) / 2); return { p: w, acc: 'axe' }; }
      }
      /* 3. sinon la grille */
      const k = E.pas;
      return { p: [Math.round(p[0] / k) * k, Math.round(p[1] / k) * k], acc: 'grille' };
    }

    /* ---------- écrire l'esquisse dans l'élément ---------- */
    function appliquer(valider) {
      const o = E.o; if (!o || E.pts.length < 2) { if (valider) api.valider(true); return; }
      const s = cote(), u = uAxe(), A3 = en3D(E.axe.a);
      /* l'axe dans l'espace, et la direction radiale (du côté du profil) */
      const h = dirH(), n = dirN();
      const U3 = [h[0] * u[0], h[1] * u[0], u[1]];                                   // la direction de l'axe, en 3D
      const W3 = V.mul([h[0] * -u[1], h[1] * -u[1], u[0]], s);                       // la direction où l'on mesure le rayon
      const Y3 = V.cross(U3, W3);                                                    // la troisième, pour un repère direct
      const R = [W3[0], Y3[0], U3[0], W3[1], Y3[1], U3[1], W3[2], Y3[2], U3[2]];
      o.rot = Q.versEuler(R);
      o.pos = A3.map(x => Math.round(x * 100) / 100);
      o.etat.axe = 'z';
      o.etat.pts = E.pts.map((q, i) => {
        const w = versProfil(q.p), p = { r: Math.round(Math.max(0, w.r * s) * 100) / 100, z: Math.round(w.z * 100) / 100, c: q.c || 0 };
        if (i > 0 && q.t && q.t !== 'droite') { p.t = q.t; if (q.t === 'arc') p.b = q.b || 0; if (q.t === 'arc3' && q.m) { const mm = versProfil(q.m); p.mr = Math.round(Math.max(0, mm.r * s) * 100) / 100; p.mz = Math.round(mm.z * 100) / 100; } }
        return p;
      });
      o.etat.sel = Math.max(0, E.pts.length - 1);
      api.valider(!valider);
      void n;
    }

    /* ---------- entrer, sortir ---------- */
    E.entrer = function (o) {
      E.o = o || null;
      E.actif = true; E.phase = 'axe'; E.pts = []; E.survol = null;
      E.axe = axeDefaut(); E.type = 'droite';
      if (E.o && E.o.etat && E.o.etat.pts && E.o.etat.pts.length >= 2) relire();
      api.setOnglet('jeu'); api.vueDePlan(E.plan); api.tout();
    };
    /* reprendre une pièce déjà faite : son axe et ses points reviennent dans le plan */
    function relire() {
      const o = E.o, R = api.mat(o.rot), U3 = [R[2], R[5], R[8]], W3 = [R[0], R[3], R[6]];
      /* on ne relit que si l'axe tient dans un plan vertical (c'est le cas de tout ce que l'esquisse produit) */
      const a2 = en2D(o.pos), b2 = en2D(V.add(o.pos, V.mul(U3, 50)));
      if (Math.hypot(b2[0] - a2[0], b2[1] - a2[1]) < 1) return;
      E.axe = { a: a2, b: b2 };
      const sens = en2D(V.add(o.pos, W3));
      const s = versProfil(sens).r >= 0 ? 1 : -1;
      E.pts = o.etat.pts.map((p, i) => {
        const q = { p: depuisProfil(p.r * s, p.z), c: p.c || 0, t: i ? (p.t || 'droite') : 'droite', b: p.b || 0 };
        if (q.t === 'arc3') q.m = depuisProfil((p.mr || 0) * s, p.mz || 0);
        return q;
      });
      E.phase = 'profil';
    }
    E.sortir = function (silence) {
      if (!E.actif) return;
      if (E.pts.length >= 2) appliquer(true);
      else if (E.o && !E.o.etat.pts.length) api.supprimer(E.o);
      E.actif = false; E.o = null; E.pts = [];
      if (!silence) api.tout();
    };

    /* ---------- les clics ---------- */
    E.clic = function (r) {
      const a = accrocher(r); if (!a) return;
      if (E.phase === 'axe') {
        if (!E.axePose) { E.axe = { a: a.p, b: [a.p[0], a.p[1] + 40] }; E.axePose = 1; }
        else {
          if (Math.hypot(a.p[0] - E.axe.a[0], a.p[1] - E.axe.a[1]) < 1) return api.dire('Le second point de l’axe doit être ailleurs que le premier.', true);
          E.axe.b = a.p; E.axePose = 0; E.phase = 'profil';
          api.dire('Axe posé. Clique maintenant les points du profil, d’un seul côté de l’axe.');
        }
      } else {
        if (E.type === 'arc3' && E.pts.length && !E.milieu) { E.milieu = a.p; api.dire('Point du milieu posé : clique maintenant l’arrivée de l’arc.'); E.survol = null; api.redessiner(); return; }
        const p = { p: a.p, c: 0, t: E.pts.length ? E.type : 'droite' };
        if (p.t === 'arc3') { p.m = E.milieu; E.milieu = null; }
        if (p.t === 'arc') p.b = 0;
        E.pts.push(p);
        appliquer(false);
      }
      E.survol = null; api.panneau(); api.majEtat(); api.redessiner();
    };
    E.survolSouris = function (r) {
      const a = accrocher(r); if (!a) return;
      const p = a.p;
      if (!E.survol || Math.hypot(p[0] - E.survol[0], p[1] - E.survol[1]) > 1e-6) { E.survol = p; E.acc = a.acc; api.redessiner(); api.majEtat(); }
    };
    E.touche = function (e) {
      if (!E.actif) return false;
      if (e.key === 'Escape') { if (E.milieu) { E.milieu = null; api.redessiner(); return true; } E.sortir(); return true; }
      if (e.key === 'Delete' || e.key === 'Backspace') { if (E.milieu) E.milieu = null; else if (E.pts.length) E.pts.pop(); appliquer(false); api.panneau(); api.redessiner(); return true; }
      if (e.key === 'Enter') { E.sortir(); return true; }
      return false;
    };

    /* ---------- ce qu'on voit ---------- */
    E.decor = function () {
      const fant = [], fins = [], poig = [], h = dirH();
      /* la grille du plan de travail */
      const R = 120, pasG = 10, g = [];
      for (let i = -R; i <= R; i += pasG) { const a = en3D([i, 0]), b = en3D([i, 2 * R]); g.push(...a, ...b); const c = en3D([-R, i + R]), d = en3D([R, i + R]); g.push(...c, ...d); }
      fins.push({ seg: g, c: [0.55, 0.6, 0.66, 0.22] });
      /* l'axe de rotation */
      if (E.axe) {
        const u = uAxe(), L = 200;
        const a = en3D([E.axe.a[0] - u[0] * 20, E.axe.a[1] - u[1] * 20]), b = en3D([E.axe.a[0] + u[0] * L, E.axe.a[1] + u[1] * L]);
        fant.push({ seg: [...a, ...b], c: TEAL });
        poig.push({ id: '__a', fixe: true, p: en3D(E.axe.a), c: TEAL, t: 13 }, { id: '__b', fixe: true, p: en3D(E.axe.b), c: TEAL, t: 11 });
      }
      /* le profil : la ligne brisée des points, et la courbe réelle */
      const l = [];
      for (let i = 0; i < E.pts.length - 1; i++) { const a = en3D(E.pts[i].p), b = en3D(E.pts[i + 1].p); l.push(...a, ...b); }
      if (l.length) fant.push({ seg: l, c: [0.2, 0.25, 0.3, 0.6] });
      for (const p of E.pts) poig.push({ id: '__p', fixe: true, p: en3D(p.p), c: ORANGE, t: 12 });
      for (const p of E.pts) if (p.t === 'arc3' && p.m) poig.push({ id: '__m', fixe: true, p: en3D(p.m), c: VIOLET, t: 11 });
      if (E.milieu) poig.push({ id: '__m', fixe: true, p: en3D(E.milieu), c: VIOLET, t: 12 });
      /* le point sous la souris, et le segment qu'il ajouterait */
      if (E.survol) {
        poig.push({ id: '__s', fixe: true, p: en3D(E.survol), c: E.acc === 'sommet' ? VERT : E.acc === 'axe' ? TEAL : GRIS, t: 11 });
        if (E.phase === 'profil' && E.pts.length) fins.push({ seg: [...en3D(E.pts[E.pts.length - 1].p), ...en3D(E.survol)], c: [0.85, 0.3, 0.05, 0.5] });
        if (E.phase === 'axe' && E.axePose) fins.push({ seg: [...en3D(E.axe.a), ...en3D(E.survol)], c: [0.04, 0.42, 0.49, 0.6] });
      }
      void h;
      return { fant, fins, poig };
    };

    /* ---------- le panneau ---------- */
    E.panneau = function (p, ui, bloc) {
      const b = bloc(p, 'esq', 'Esquisse du profil', 'forme');
      ui.note(b, E.phase === 'axe'
        ? 'Trace d’abord l’<b>axe de rotation</b> : clique son <b>départ</b> puis son <b>arrivée</b>. Il peut être vertical, penché, où tu veux.'
        : 'Clique les points du <b>profil</b>, tous <b>du même côté de l’axe</b>. Choisis avant chaque point le <b>type de segment</b> dans le ruban. <kbd>Suppr</kbd> efface le dernier point, <kbd>Entrée</kbd> ou <kbd>Échap</kbd> termine.');
      ui.info(b, 'Plan ' + (PLANS.find(x => x[0] === E.plan) || PLANS[0])[1].toLowerCase() + ' · ' + E.pts.length + ' point' + (E.pts.length > 1 ? 's' : '') + (E.phase === 'axe' ? ' · axe à poser' : ''));
      ui.choix(b, { nom: 'Plan de travail', obj: E, cle: 'plan', options: PLANS.map(x => [x[0], x[1]]), apres: () => { api.vueDePlan(E.plan); api.redessiner(); }, sansMaj: true });
      if (E.plan === 'perso') ui.curseur(b, { nom: 'Angle du plan', obj: E, cle: 'angle', min: 0, max: 170, pas: 5, unite: '°', sansMaj: true, apres: () => api.redessiner() });
      ui.choix(b, { nom: 'Accrochage à la grille', obj: E, cle: 'pas', options: [[0.5, '0,5 mm'], [1, '1 mm'], [5, '5 mm']], sansMaj: true });
      ui.titre(b, 'L’axe de rotation');
      const liste = api.objets().filter(x => x !== E.o && x.vis !== false);
      ui.boutons(b, [
        ['Le poser au clic', () => { E.phase = 'axe'; E.axePose = 0; api.dire('Clique le départ de l’axe, puis son arrivée.'); api.panneau(); api.majEtat(); }],
        ['Vertical au centre', () => { E.axe = axeDefaut(); E.phase = 'profil'; appliquer(false); api.panneau(); api.redessiner(); }]
      ]);
      if (liste.length) {
        const g = document.createElement('div'); g.className = 'grille';
        const lab = document.createElement('label'); lab.textContent = 'Reprendre l’axe de'; const s = document.createElement('select');
        const vide = document.createElement('option'); vide.value = ''; vide.textContent = 'une pièce…'; s.appendChild(vide);
        for (const x of liste) { const op = document.createElement('option'); op.value = x.id; op.textContent = x.nom; s.appendChild(op); }
        s.addEventListener('change', () => { if (s.value) reprendreAxe(+s.value); });
        g.append(lab, s); b.appendChild(g);
        ui.aide(b, 'L’axe propre de la pièce choisie (son axe de révolution, vertical, couché ou penché) devient celui de l’esquisse, s’il tient dans le plan de travail.');
      }
      if (E.pts.length) {
        ui.titre(b, 'Dernier point');
        const d = E.pts[E.pts.length - 1], q = versProfil(d.p), s = cote();
        ui.info(b, 'Rayon ' + ui.nb(Math.abs(q.r), 1) + ' mm · cote ' + ui.nb(q.z, 1) + ' mm' + (q.r * s < -0.05 ? ' — <b style="color:var(--erreur)">de l’autre côté de l’axe</b>' : ''));
        if (E.pts.length > 1 && d.t === 'arc') ui.curseur(b, { nom: 'Bombé du dernier arc', obj: d, cle: 'b', min: -40, max: 40, pas: 0.5, unite: 'mm', sansMaj: true, apres: () => { appliquer(false); api.redessiner(); } });
        ui.boutons(b, [['Effacer le dernier point · Suppr', () => { E.pts.pop(); appliquer(false); api.panneau(); api.redessiner(); }, { inactif: !E.pts.length }]]);
      }
      ui.boutons(b, [['Terminer l’esquisse · Entrée', () => E.sortir(), { fort: true }]]);
      ui.aide(b, 'Les clics s’accrochent : <b>vert</b> sur le sommet d’une pièce déjà posée, <b>bleu</b> sur l’axe, <b>gris</b> sur la grille.');
    };
    function reprendreAxe(id) {
      const o = api.obj(id); if (!o) return;
      const R = api.mat(o.rot), U3 = [R[2], R[5], R[8]], n = dirN();
      if (Math.abs(V.dot(U3, n)) > 0.08) return api.dire('L’axe de « ' + o.nom +' » sort du plan de travail : change de plan, ou tourne la pièce.', true);
      const a2 = en2D(o.pos), b2 = en2D(V.add(o.pos, V.mul(U3, 60)));
      E.axe = { a: a2, b: b2 }; E.phase = 'profil'; E.axePose = 0;
      appliquer(false); api.dire('Axe repris de « ' + o.nom + ' ».'); api.panneau(); api.redessiner();
    }

    /* ---------- le ruban ---------- */
    E.ruban = function (G, B) {
      let z = G('Tracer');
      const T = [['droite', 'segment', 'Droite'], ['arc', 'arcbombe', 'Arc'], ['demi', 'demicercle', 'Demi-cercle'], ['arc3', 'arc3pts', 'Arc 3 points'], ['spline', 'spline', 'Spline']];
      for (const [k, ic, nom] of T) B(z, ic, nom, () => { E.type = k; E.milieu = null; api.ruban(); api.majEtat(); }, { actif: E.type === k, inactif: E.phase === 'axe', titre: 'Le prochain point sera relié par : ' + nom.toLowerCase() });
      z = G('Esquisse');
      B(z, 'cible', 'Poser l’axe', () => { E.phase = 'axe'; E.axePose = 0; api.panneau(); api.majEtat(); api.redessiner(); }, { actif: E.phase === 'axe', titre: 'Clique le départ puis l’arrivée de l’axe de rotation' });
      B(z, 'supprimer', 'Effacer un point', () => { if (E.pts.length) { E.pts.pop(); appliquer(false); api.panneau(); api.redessiner(); } }, { inactif: !E.pts.length, touche: 'Suppr' });
      B(z, 'terminer', 'Terminer', () => E.sortir(), { touche: 'Entrée', titre: 'Garder la pièce et quitter l’esquisse' });
    };
    E.message = () => E.phase === 'axe'
      ? 'Esquisse — clique le ' + (E.axePose ? 'second' : 'premier') + ' point de l’axe de rotation · Échap : quitter'
      : 'Esquisse — clique les points du profil (' + (E.type === 'arc3' && !E.milieu ? 'd’abord le point du milieu de l’arc' : 'segment : ' + E.type) + ') · Suppr : effacer · Entrée : terminer';
    E.consigne = () => E.phase === 'axe' ? 'Axe de rotation : clique le ' + (E.axePose ? 'second' : 'premier') + ' point'
      : E.type === 'arc3' && !E.milieu ? 'Arc par 3 points : clique le point du milieu' : 'Profil : clique le point suivant';
    return E;
  };
})(globalThis.ME = globalThis.ME || {});
