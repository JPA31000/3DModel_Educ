/* Model Educ Studio — la sculpture numérique.
   On déforme un maillage dense au pinceau, comme une boule de terre : glisser SUR la pièce sculpte,
   glisser à côté tourne la vue. Chaque brosse déplace les sommets qui se trouvent sous le pinceau,
   d'autant plus fort qu'ils sont près du centre (courbe d'atténuation). Les habitudes des logiciels
   de sculpture sont reprises : Maj lisse, Alt creuse, les crochets changent la taille du pinceau. */
(function (ME) {
  'use strict';
  ME.creerSculpture = function (api) {
    const M = ME.M, V = ME.V;
    const S = { actif: false, id: null, brosse: 'tirer', rayon: 10, force: 40, sym: { x: true, y: false, z: false }, survol: null, trace: 0, dyn: true, detail: 2, plein: false };
    const MAX_TRI = 100000;                                   // au-delà, on arrête d'ajouter de la matière
    const BROSSES = [
      ['tirer', 'Tirer', 'Sort la matière vers l’extérieur. Alt : creuse.'],
      ['gonfler', 'Gonfler', 'Pousse chaque sommet selon sa propre normale : la forme enfle.'],
      ['lisser', 'Lisser', 'Ramène chaque sommet vers la moyenne de ses voisins : les bosses s’effacent.'],
      ['aplatir', 'Aplatir', 'Ramène la matière vers un plan : une facette, un méplat.'],
      ['pincer', 'Pincer', 'Resserre la matière vers le centre du pinceau : une arête, un pli.'],
      ['deplacer', 'Déplacer', 'Tire toute la zone dans le sens du geste, comme avec le pouce.']
    ];
    S.BROSSES = BROSSES;
    const elem = () => api.obj(S.id);
    const etat = () => { const o = elem(); return o && o.etat; };

    /* ---------- le voisinage de chaque sommet, calculé une fois par maillage ---------- */
    const voisins = new WeakMap();
    function voisinsDe(e) {
      let a = voisins.get(e.f); if (a) return a;
      const n = e.v.length / 3, deb = new Int32Array(n + 1), f = e.f;
      for (let i = 0; i < f.length; i++) deb[f[i] + 1] += 2;
      for (let i = 0; i < n; i++) deb[i + 1] += deb[i];
      const pos = deb.slice(0, n), adj = new Int32Array(f.length * 2);
      for (let t = 0; t < f.length; t += 3) for (let k = 0; k < 3; k++) {
        const s = f[t + k], a1 = f[t + (k + 1) % 3], a2 = f[t + (k + 2) % 3];
        adj[pos[s]++] = a1; adj[pos[s]++] = a2;
      }
      a = { deb, adj }; voisins.set(e.f, a); return a;
    }
    /* les normales par sommet (moyenne des normales des triangles qui le touchent) */
    function normales(e) {
      const v = e.v, f = e.f, n = new Float32Array(v.length);
      for (let t = 0; t < f.length; t += 3) {
        const a = f[t] * 3, b = f[t + 1] * 3, c = f[t + 2] * 3;
        const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
        const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        for (const i of [a, b, c]) { n[i] += nx; n[i + 1] += ny; n[i + 2] += nz; }
      }
      for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
      return n;
    }

    /* ---------- la subdivision locale : de la matière ajoutée là où elle manque ----------
       Sous le pinceau, toute arête plus longue que le « détail » est coupée en deux. Le point du milieu
       est PARTAGÉ par les deux triangles voisins : pas de fente, le maillage reste étanche. Un triangle
       dont 1, 2 ou 3 arêtes sont coupées devient 2, 3 ou 4 triangles. */
    function raffiner(e, p, R, detail) {
      const v = e.v, f = e.f, d2 = detail * detail, Rz = (R + detail) * (R + detail);
      if (f.length / 3 >= MAX_TRI) { if (!S.plein) { S.plein = true; api.dire('La sculpture a atteint ' + MAX_TRI.toLocaleString('fr-FR') + ' triangles : elle ne s’affine plus. Augmente la finesse du détail pour continuer.', true); } return false; }
      const cle = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a, marques = new Set();
      const loin = (i, q) => { const dx = v[i * 3] - q[0], dy = v[i * 3 + 1] - q[1], dz = v[i * 3 + 2] - q[2]; return dx * dx + dy * dy + dz * dz; };
      const long2 = (a, b) => { const dx = v[a * 3] - v[b * 3], dy = v[a * 3 + 1] - v[b * 3 + 1], dz = v[a * 3 + 2] - v[b * 3 + 2]; return dx * dx + dy * dy + dz * dz; };
      for (let t = 0; t < f.length; t += 3) {
        const a = f[t], b = f[t + 1], c = f[t + 2];
        if (loin(a, p) > Rz && loin(b, p) > Rz && loin(c, p) > Rz) continue;    // triangle hors du pinceau
        if (long2(a, b) > d2) marques.add(cle(a, b));
        if (long2(b, c) > d2) marques.add(cle(b, c));
        if (long2(c, a) > d2) marques.add(cle(c, a));
      }
      if (!marques.size) return false;
      /* les points du milieu, un par arête coupée */
      const mil = new Map();
      for (const k of marques) {
        const a = Math.floor(k / 1e7), b = k % 1e7, i = v.length / 3;
        v.push((v[a * 3] + v[b * 3]) / 2, (v[a * 3 + 1] + v[b * 3 + 1]) / 2, (v[a * 3 + 2] + v[b * 3 + 2]) / 2);
        mil.set(k, i);
      }
      const g = [];
      for (let t = 0; t < f.length; t += 3) {
        const a = f[t], b = f[t + 1], c = f[t + 2];
        const ab = mil.get(cle(a, b)), bc = mil.get(cle(b, c)), ca = mil.get(cle(c, a));
        const n = (ab !== undefined) + (bc !== undefined) + (ca !== undefined);
        if (n === 0) { g.push(a, b, c); continue; }
        if (n === 3) { g.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); continue; }
        if (n === 1) {
          if (ab !== undefined) g.push(a, ab, c, ab, b, c);
          else if (bc !== undefined) g.push(b, bc, a, bc, c, a);
          else g.push(c, ca, b, ca, a, b);
          continue;
        }
        if (ab !== undefined && bc !== undefined) g.push(b, bc, ab, a, ab, bc, a, bc, c);
        else if (bc !== undefined && ca !== undefined) g.push(c, ca, bc, b, bc, ca, b, ca, a);
        else g.push(a, ab, ca, c, ca, ab, c, ab, b);
      }
      e.f = g;
      return true;
    }

    /* ---------- un coup de pinceau ----------
       p : le centre, dans le repère de la pièce ; nrm : la normale de la surface touchée ;
       dir : le déplacement du geste (brosse Déplacer). */
    function toucher(e, p, nrm, R, k, brosse, dir) {
      const v = e.v, R2 = R * R;
      const nv = brosse === 'gonfler' || brosse === 'tirer' ? normales(e) : null;
      const vz = voisinsDe(e), deb = vz.deb, adj = vz.adj;
      let bouge = false;
      for (let i = 0; i < v.length; i += 3) {
        const dx = v[i] - p[0], dy = v[i + 1] - p[1], dz = v[i + 2] - p[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > R2) continue;
        const u = 1 - d2 / R2, w = u * u * k;                                  // atténuation douce : fort au centre, nul au bord
        if (!(Math.abs(w) > 1e-9)) continue;
        bouge = true;
        if (brosse === 'tirer') { v[i] += nrm[0] * w; v[i + 1] += nrm[1] * w; v[i + 2] += nrm[2] * w; }
        else if (brosse === 'gonfler') { v[i] += nv[i] * w; v[i + 1] += nv[i + 1] * w; v[i + 2] += nv[i + 2] * w; }
        else if (brosse === 'deplacer') { v[i] += dir[0] * u * u; v[i + 1] += dir[1] * u * u; v[i + 2] += dir[2] * u * u; }
        else if (brosse === 'lisser') {
          const s = i / 3; let sx = 0, sy = 0, sz = 0, n = 0;
          for (let j = deb[s]; j < deb[s + 1]; j++) { const q = adj[j] * 3; sx += v[q]; sy += v[q + 1]; sz += v[q + 2]; n++; }
          if (!n) continue;
          const t = Math.min(1, Math.abs(w) / R);
          v[i] += (sx / n - v[i]) * t; v[i + 1] += (sy / n - v[i + 1]) * t; v[i + 2] += (sz / n - v[i + 2]) * t;
        } else if (brosse === 'aplatir') {
          const e2 = (v[i] - p[0]) * nrm[0] + (v[i + 1] - p[1]) * nrm[1] + (v[i + 2] - p[2]) * nrm[2];
          const t = Math.min(1, Math.abs(w) / R) * (w < 0 ? -1 : 1);
          v[i] -= nrm[0] * e2 * t; v[i + 1] -= nrm[1] * e2 * t; v[i + 2] -= nrm[2] * e2 * t;
        } else if (brosse === 'pincer') {
          const t = Math.min(0.6, Math.abs(w) / R) * (w < 0 ? -1 : 1);
          v[i] -= dx * t; v[i + 1] -= dy * t; v[i + 2] -= dz * t;
        }
      }
      return bouge;
    }
    /* les points images d'un point, par les plans de symétrie demandés */
    function pointsSym(p) {
      const axes = [S.sym.x && 0, S.sym.y && 1, S.sym.z && 2].filter(x => x !== false), out = [];
      for (let m = 1; m < (1 << axes.length); m++) {
        const q = p.slice();
        axes.forEach((a, i) => { if (m & (1 << i)) q[a] = -q[a]; });
        out.push(q);
      }
      return out;
    }
    /* le même coup, répété de l'autre côté des plans de symétrie demandés */
    function coup(e, p, nrm, R, k, brosse, dir) {
      let bouge = toucher(e, p, nrm, R, k, brosse, dir);
      const axes = [S.sym.x && 0, S.sym.y && 1, S.sym.z && 2].filter(x => x !== false);
      for (let m = 1; m < (1 << axes.length); m++) {
        const q = p.slice(), nn = nrm.slice(), dd = dir ? dir.slice() : null;
        axes.forEach((a, i) => { if (m & (1 << i)) { q[a] = -q[a]; nn[a] = -nn[a]; if (dd) dd[a] = -dd[a]; } });
        bouge = toucher(e, q, nn, R, k, brosse, dd) || bouge;
      }
      return bouge;
    }

    /* ---------- entrer, sortir ---------- */
    S.entrer = function (o) {
      if (!o || !ME.TYPES[o.type].proto.sculptable) return api.dire('Choisis une sculpture, ou démarre-en une (onglet Sculpture).', true);
      S.actif = true; S.id = o.id; S.survol = null; S.plein = false;
      api.choisir(o.id); api.setOnglet('sculpture'); api.tout(); if (api.cadrer) api.cadrer();
      api.dire('Glisse SUR la pièce pour sculpter, à côté pour tourner la vue. Maj : lisser · Alt : creuser · [ et ] : taille.');
    };
    S.sortir = function (silence) {
      if (!S.actif) return;
      S.actif = false; S.id = null; S.survol = null;
      if (!silence) api.tout();
    };
    S.controle = function () { if (S.actif && !elem()) { S.actif = false; S.id = null; } };

    /* ---------- le pinceau ---------- */
    function viser(r) {
      const o = elem(); if (!o) return null;
      const m = api.cache(o).monde; if (!m || !m.f.length) return null;
      const h = M.rayon(m, r.o, r.d); if (!h) return null;
      return { h, o };
    }
    S.debut = function (r, ev) {
      if (!S.actif) return false;
      const t = viser(r); if (!t) return false;                                // à côté de la pièce : la vue tourne
      S.trace = 0; S.dernier = null; S.coup(r, ev); return true;
    };
    S.glisse = function (r, ev) { S.coup(r, ev); };
    S.fin = function () { if (S.trace) { api.valider(); api.panneau(); } S.trace = 0; S.dernier = null; };
    S.coup = function (r, ev) {
      const o = elem(); if (!o) return;
      const t = viser(r); if (!t) { S.dernier = null; return; }
      const e = o.etat, loc = api.rayonLocal(o, r), hl = M.rayon({ v: e.v, f: e.f }, loc.o, loc.d);
      if (!hl) return;
      const ech = api.echelle(o), R = Math.max(0.5, S.rayon / ech);
      let br = S.brosse, sens = ev && ev.altKey ? -1 : 1;
      if (ev && ev.shiftKey) { br = 'lisser'; sens = 1; }
      const k = sens * (S.force / 100) * R * 0.22;
      let dir = [0, 0, 0];
      if (br === 'deplacer') {
        if (!S.dernier) { S.dernier = hl.p.slice(); return; }
        dir = V.sub(hl.p, S.dernier); S.dernier = hl.p.slice();
        if (V.len(dir) < 1e-6) return;
      }
      let bouge = false;
      if (S.dyn && br !== 'lisser' && br !== 'aplatir') {
        const det = Math.max(0.3, Math.min(S.detail, R));
        bouge = raffiner(e, hl.p, R, det);
        for (const q of pointsSym(hl.p)) bouge = raffiner(e, q, R, det) || bouge;
      }
      if (coup(e, hl.p, hl.n, R, k, br, dir) || bouge) {
        e.rev = (e.rev || 0) + 1; S.trace++;
        api.app.maj(true);
      }
    };
    S.survolSouris = function (r) {
      if (!S.actif) return;
      const t = viser(r);
      const p = t ? { p: t.h.p, n: t.h.n } : null;
      const chg = (!p) !== (!S.survol) || (p && S.survol && (V.len(V.sub(p.p, S.survol.p)) > 0.2));
      S.survol = p; if (chg) api.redessiner();
    };
    S.touche = function (e) {
      if (!S.actif) return false;
      if (e.key === 'Escape') { S.sortir(); return true; }
      if (e.key === '[' || e.key === ']') { S.rayon = Math.min(80, Math.max(1, S.rayon * (e.key === '[' ? 1 / 1.25 : 1.25))); S.rayon = Math.round(S.rayon * 10) / 10; api.panneau(); api.redessiner(); return true; }
      const i = '123456'.indexOf(e.key);
      if (i >= 0 && BROSSES[i]) { S.brosse = BROSSES[i][0]; api.ruban(); api.panneau(); return true; }
      return false;
    };

    /* ---------- le curseur du pinceau, posé sur la surface ---------- */
    S.decor = function () {
      if (!S.actif || !S.survol) return { fant: [] };
      const p = S.survol.p, n = S.survol.n;
      const u = V.norm(Math.abs(n[2]) > 0.9 ? V.cross([0, 1, 0], n) : V.cross([0, 0, 1], n)), w = V.cross(n, u);
      const R = S.rayon, seg = [], N = 40, c = [0.85, 0.3, 0.05, 0.95];
      for (let i = 0; i < N; i++) {
        const a = 2 * Math.PI * i / N, b = 2 * Math.PI * (i + 1) / N;
        const A = V.add(p, V.add(V.mul(u, R * Math.cos(a)), V.mul(w, R * Math.sin(a))));
        const B = V.add(p, V.add(V.mul(u, R * Math.cos(b)), V.mul(w, R * Math.sin(b))));
        seg.push(...A, ...B);
      }
      seg.push(...p, ...V.add(p, V.mul(n, R * 0.5)));
      const fant = [{ seg, c }];
      /* les plans de symétrie en action */
      const o = elem();
      if (o && (S.sym.x || S.sym.y || S.sym.z)) {
        const q = [];
        for (const [a, on] of [[0, S.sym.x], [1, S.sym.y], [2, S.sym.z]]) {
          if (!on) continue;
          const m = p.slice(); m[a] = 2 * o.pos[a] - m[a];
          const nn = n.slice(); nn[a] = -nn[a];
          const uu = V.norm(Math.abs(nn[2]) > 0.9 ? V.cross([0, 1, 0], nn) : V.cross([0, 0, 1], nn)), ww = V.cross(nn, uu);
          for (let i = 0; i < N; i += 2) {
            const a1 = 2 * Math.PI * i / N, b1 = 2 * Math.PI * (i + 1) / N;
            q.push(...V.add(m, V.add(V.mul(uu, R * Math.cos(a1)), V.mul(ww, R * Math.sin(a1)))), ...V.add(m, V.add(V.mul(uu, R * Math.cos(b1)), V.mul(ww, R * Math.sin(b1)))));
          }
        }
        if (q.length) fant.push({ seg: q, c: [0.04, 0.42, 0.49, 0.75] });
      }
      return { fant };
    };

    /* ---------- le panneau ---------- */
    S.panneau = function (p, ui, bloc) {
      const o = elem(), b = bloc(p, 'sculpt', 'Sculpture', 'forme');
      const br = BROSSES.find(x => x[0] === S.brosse) || BROSSES[0];
      ui.note(b, 'Glisse <b>sur la pièce</b> pour la déformer, <b>à côté</b> pour tourner la vue. <kbd>Maj</kbd> lisse, <kbd>Alt</kbd> creuse, <kbd>[</kbd> et <kbd>]</kbd> changent la taille du pinceau.');
      ui.info(b, '<b>' + br[1] + '</b> — ' + br[2]);
      ui.curseur(b, { nom: 'Taille du pinceau', obj: S, cle: 'rayon', min: 1, max: 80, pas: 0.5, unite: 'mm', sansMaj: true, apres: () => api.redessiner() });
      ui.curseur(b, { nom: 'Force', obj: S, cle: 'force', min: 2, max: 100, pas: 2, unite: '%', sansMaj: true });
      ui.titre(b, 'Détail');
      const cd = document.createElement('label'); cd.className = 'case';
      const ic = document.createElement('input'); ic.type = 'checkbox'; ic.checked = S.dyn;
      ic.addEventListener('change', () => { S.dyn = ic.checked; api.panneau(); api.ruban(); });
      const sp = document.createElement('span'); sp.textContent = 'Ajouter de la matière en sculptant';
      cd.append(ic, sp); b.appendChild(cd);
      if (S.dyn) ui.curseur(b, { nom: 'Finesse du détail', obj: S, cle: 'detail', min: 0.4, max: 8, pas: 0.2, unite: 'mm', sansMaj: true, aide: 'La taille des plus petits triangles. Plus c’est fin, plus la sculpture tient le détail — et plus le fichier est lourd.' });
      else ui.aide(b, 'Sans cette option, le maillage garde ses triangles de départ : une zone très étirée finit par manquer de matière.');
      ui.titre(b, 'Symétrie');
      const r = ui.bloc(b, 'rangee');
      for (const [a, nom] of [['x', 'Gauche-droite (X)'], ['y', 'Avant-arrière (Y)'], ['z', 'Haut-bas (Z)']]) {
        const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = nom; bt.className = S.sym[a] ? 'actif' : '';
        bt.addEventListener('click', () => { S.sym[a] = !S.sym[a]; api.panneau(); api.redessiner(); });
        r.appendChild(bt);
      }
      ui.aide(b, 'Avec la symétrie, chaque coup de pinceau est refait de l’autre côté : indispensable pour un visage, un animal, une pièce symétrique.');
      if (o) { ui.titre(b, 'La pièce'); ui.info(b, (o.etat.f.length / 3).toLocaleString('fr-FR') + ' triangles · ' + (o.etat.v.length / 3).toLocaleString('fr-FR') + ' sommets'); }
      ui.boutons(b, [['Lisser toute la pièce', () => lisserTout(), { inactif: !o }], ['Quitter la sculpture · Échap', () => S.sortir()]]);
      ui.aide(b, 'Une sculpture n’a pas de cotes : c’est une pâte. Pour une pièce qui doit mesurer juste, utilise les autres méthodes.');
    };
    function lisserTout() {
      const o = elem(); if (!o) return;
      const e = o.etat, v = e.v, vz = voisinsDe(e), deb = vz.deb, adj = vz.adj, out = v.slice();
      for (let i = 0; i < v.length; i += 3) {
        const s = i / 3; let sx = 0, sy = 0, sz = 0, n = 0;
        for (let j = deb[s]; j < deb[s + 1]; j++) { const q = adj[j] * 3; sx += v[q]; sy += v[q + 1]; sz += v[q + 2]; n++; }
        if (!n) continue;
        out[i] = v[i] + (sx / n - v[i]) * 0.5; out[i + 1] = v[i + 1] + (sy / n - v[i + 1]) * 0.5; out[i + 2] = v[i + 2] + (sz / n - v[i + 2]) * 0.5;
      }
      e.v = out; e.rev = (e.rev || 0) + 1; api.valider(); api.panneau();
    }

    /* ---------- le ruban ---------- */
    S.ruban = function (G, B) {
      let z = G('Brosses');
      BROSSES.forEach(([k, nom, aide], i) => B(z, 'br' + k, nom, () => { S.brosse = k; api.ruban(); api.panneau(); }, { actif: S.brosse === k, touche: String(i + 1), titre: aide }));
      z = G('Pinceau');
      B(z, 'reduire', 'Plus petit', () => { S.rayon = Math.max(1, Math.round(S.rayon / 1.25 * 10) / 10); api.panneau(); api.redessiner(); api.ruban(); }, { touche: '[' });
      B(z, 'agrandir', 'Plus gros', () => { S.rayon = Math.min(80, Math.round(S.rayon * 1.25 * 10) / 10); api.panneau(); api.redessiner(); api.ruban(); }, { touche: ']' });
      B(z, 'brlisser', 'Lisser tout', () => lisserTout(), { titre: 'Adoucir toute la pièce d’un coup' });
      z = G('Détail');
      B(z, 'detail', 'Détail dynamique', () => { S.dyn = !S.dyn; api.ruban(); api.panneau(); }, { actif: S.dyn, titre: 'Recouper tout seul les triangles trop étirés sous le pinceau : la matière reste fine là où on sculpte' });
      B(z, 'reduire', 'Détail plus fin', () => { S.detail = Math.max(0.4, Math.round(S.detail / 1.4 * 10) / 10); api.panneau(); api.ruban(); }, { inactif: !S.dyn });
      B(z, 'agrandir', 'Détail plus gros', () => { S.detail = Math.min(8, Math.round(S.detail * 1.4 * 10) / 10); api.panneau(); api.ruban(); }, { inactif: !S.dyn });
      z = G('Symétrie');
      for (const [a, nom] of [['x', 'X'], ['y', 'Y'], ['z', 'Z']]) B(z, 'sym' + a, nom, () => { S.sym[a] = !S.sym[a]; api.ruban(); api.redessiner(); }, { actif: S.sym[a], titre: 'Refaire le même geste de l’autre côté du plan ' + a.toUpperCase() });
      z = G('Sculpture');
      B(z, 'terminer', 'Terminer', () => S.sortir(), { touche: 'Échap' });
    };
    S.message = () => {
      const br = BROSSES.find(x => x[0] === S.brosse) || BROSSES[0];
      return 'Sculpture — ' + br[1] + ' · pinceau ' + api.nb(S.rayon, 1) + ' mm, force ' + S.force + ' %' + (S.dyn ? ' · détail ' + api.nb(S.detail, 1) + ' mm' : '') + ' · glisse sur la pièce pour sculpter, à côté pour tourner · Maj : lisser · Alt : creuser';
    };
    return S;
  };
})(globalThis.ME = globalThis.ME || {});
