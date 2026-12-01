/* Model Educ Studio — visserie normalisée : vis, tiges filetées et écrous à filetage métrique ISO.
   Les cotes viennent des normes :
   - ISO 68-1 : profil de base du filetage métrique (angle de 60°, H = 0,866 P) ;
   - ISO 261 / ISO 262 : diamètres et pas (pas gros, pas fins) ;
   - ISO 4017 (pas gros) / ISO 8676 (pas fin) : vis à tête hexagonale entièrement filetée ;
   - ISO 4762 : vis à tête cylindrique à six pans creux (CHC) ;
   - DIN 976-1 : tige filetée ;
   - ISO 4032 / ISO 8673 : écrou hexagonal ; ISO 4035 / ISO 8675 : écrou hexagonal bas.
   La forme est un « tour » : des rangées de points à hauteur fixe, dont le rayon dépend de l'angle (six pans) et,
   pour le filet, de la hauteur et de l'angle à la fois (l'hélice). Le maillage est fermé (étanche) par construction. */
(function (ME) {
  'use strict';
  /* d : pas gros, pas fins (ISO 261), s cote sur plats (ISO 4017 / 4032), k hauteur de tête H (ISO 4017),
     m écrou (ISO 4032, maxi), mb écrou bas (ISO 4035, maxi), dk tête CHC, sc six pans creux, tc profondeur mini (ISO 4762) */
  const N = {
    2: { gros: 0.4, fins: [0.25], s: 4, k: 1.4, m: 1.6, mb: 1.2, dk: 3.8, sc: 1.5, tc: 1 },
    2.5: { gros: 0.45, fins: [0.35], s: 5, k: 1.7, m: 2, mb: 1.6, dk: 4.5, sc: 2, tc: 1.1 },
    3: { gros: 0.5, fins: [0.35], s: 5.5, k: 2, m: 2.4, mb: 1.8, dk: 5.5, sc: 2.5, tc: 1.3 },
    4: { gros: 0.7, fins: [0.5], s: 7, k: 2.8, m: 3.2, mb: 2.2, dk: 7, sc: 3, tc: 2 },
    5: { gros: 0.8, fins: [0.5], s: 8, k: 3.5, m: 4.7, mb: 2.7, dk: 8.5, sc: 4, tc: 2.5 },
    6: { gros: 1, fins: [0.75], s: 10, k: 4, m: 5.2, mb: 3.2, dk: 10, sc: 5, tc: 3 },
    8: { gros: 1.25, fins: [1, 0.75], s: 13, k: 5.3, m: 6.8, mb: 4, dk: 13, sc: 6, tc: 4 },
    10: { gros: 1.5, fins: [1.25, 1, 0.75], s: 16, k: 6.4, m: 8.4, mb: 5, dk: 16, sc: 8, tc: 5 },
    12: { gros: 1.75, fins: [1.5, 1.25, 1], s: 18, k: 7.5, m: 10.8, mb: 6, dk: 18, sc: 10, tc: 6 },
    14: { gros: 2, fins: [1.5, 1.25, 1], s: 21, k: 8.8, m: 12.8, mb: 7, dk: 21, sc: 12, tc: 7 },
    16: { gros: 2, fins: [1.5, 1], s: 24, k: 10, m: 14.8, mb: 8, dk: 24, sc: 14, tc: 8 },
    18: { gros: 2.5, fins: [2, 1.5, 1], s: 27, k: 11.5, m: 15.8, mb: 9, dk: 27, sc: 14, tc: 9 },
    20: { gros: 2.5, fins: [2, 1.5, 1], s: 30, k: 12.5, m: 18, mb: 10, dk: 30, sc: 17, tc: 10 },
    22: { gros: 2.5, fins: [2, 1.5, 1], s: 34, k: 14, m: 19.4, mb: 11, dk: 33, sc: 17, tc: 11 },
    24: { gros: 3, fins: [2, 1.5, 1], s: 36, k: 15, m: 21.5, mb: 12, dk: 36, sc: 19, tc: 12 }
  };
  const DIAMETRES = Object.keys(N).map(Number).sort((a, b) => a - b);
  const LONGUEURS = [4, 5, 6, 8, 10, 12, 14, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120];
  const pasDe = d => [N[d].gros].concat(N[d].fins);
  const longueursDe = d => LONGUEURS.filter(l => l >= Math.max(4, 1.5 * d) - 1e-9 && l <= Math.min(120, 12 * d) + 1e-9);
  const TAN60 = Math.sqrt(3);
  const nb = (x, n) => { const s = (+x).toFixed(n === undefined ? 2 : n).replace(/\.?0+$/, ''); return s.replace('.', ','); };

  /* Profil de base ISO 68-1. phase : position dans le pas (0 à 1) ; le sommet du filet (plat de P/8) est sur le
     grand diamètre d, le fond (plat de P/4) sur le petit diamètre de base d1 = d − 1,0825 P ; les flancs font 60°. */
  function profil(phase, d, d1) {
    const u = Math.abs(((phase % 1) + 1.5) % 1 - 0.5);          // distance au milieu du sommet, de 0 à 0,5 pas
    if (u <= 1 / 16) return d / 2;
    if (u >= 3 / 8) return d1 / 2;
    return d / 2 - (u - 1 / 16) / (5 / 16) * (d / 2 - d1 / 2);
  }
  /* rayon d'un six pans de cote sur plats s, sommets aux angles multiples de 60° */
  const hex = (s, t) => { const a = ((t % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6; return s / 2 / Math.cos(a); };

  /* Le « tour » : rangees = [{ z, r: angle → rayon }], n colonnes (multiple de 6 pour tomber sur les angles des six pans).
     ferme = true : la dernière rangée rejoint la première (un anneau, comme l'écrou) ; sinon on bouche les deux bouts. */
  function tour(rangees, n, ferme) {
    const v = [], f = [], K = rangees.length, th = [];
    for (let i = 0; i < n; i++) th.push(2 * Math.PI * i / n);
    for (const R of rangees) for (let i = 0; i < n; i++) { const r = Math.max(0, R.r(th[i])); v.push(r * Math.cos(th[i]), r * Math.sin(th[i]), R.z); }
    const id = (k, i) => k * n + (i % n);
    for (let k = 0; k < (ferme ? K : K - 1); k++) {
      const k2 = (k + 1) % K;
      for (let i = 0; i < n; i++) { const a = id(k, i), b = id(k, i + 1), c = id(k2, i + 1), d = id(k2, i); f.push(a, b, c, a, c, d); }
    }
    if (!ferme) {
      const c0 = v.length / 3; v.push(0, 0, rangees[0].z); for (let i = 0; i < n; i++) f.push(c0, id(0, i + 1), id(0, i));
      const c1 = v.length / 3; v.push(0, 0, rangees[K - 1].z); for (let i = 0; i < n; i++) f.push(c1, id(K - 1, i), id(K - 1, i + 1));
    }
    let vol = 0;
    for (let t = 0; t < f.length; t += 3) {
      const a = f[t] * 3, b = f[t + 1] * 3, c = f[t + 2] * 3;
      vol += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) + v[a + 1] * (v[b + 2] * v[c] - v[b] * v[c + 2]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
    }
    if (vol < 0) for (let t = 0; t < f.length; t += 3) { const x = f[t + 1]; f[t + 1] = f[t + 2]; f[t + 2] = x; }
    return { v, f };
  }

  /* réglages relus et corrigés (fichier abîmé, ancien projet…) */
  function propre(e, ecrou) {
    const d = N[e.d] ? +e.d : 8, P = pasDe(d).includes(+e.pas) ? +e.pas : N[d].gros;
    const r = { d, pas: P, gauche: !!e.gauche, jeu: Math.max(0, Math.min(0.8, +e.jeu || 0)) };
    if (ecrou) r.type = e.type === 'bas' ? 'bas' : 'normal';
    else { r.tete = ['hex', 'chc', 'aucune'].includes(e.tete) ? e.tete : 'hex'; const l = longueursDe(d); r.l = l.includes(+e.l) ? +e.l : l.reduce((a, b) => Math.abs(b - (+e.l || 20)) < Math.abs(a - (+e.l || 20)) ? b : a); }
    return r;
  }
  const finesse = (P, rapide) => Math.max(P / (rapide ? 8 : 12), rapide ? 0.1 : 0.05);

  /* La vis, tête posée sur le plateau (c'est ainsi qu'on l'imprime : sans support sous la tête), le filet vers le haut. */
  function mailleVis(e0, rapide) {
    const e = propre(e0, false), d = e.d, T = N[d], P = e.pas, L = e.l, j = e.jeu, sens = e.gauche ? -1 : 1, n = rapide ? 36 : 48;
    const d1 = d - 1.082532 * P, rangees = [];
    let z0 = 0;
    if (e.tete === 'hex') {
      const s = T.s, k = T.k, zc = 0.0447 * s;                 // chanfrein à 30° des angles, sur la face d'appui du plateau
      const tete = z => t => Math.min(hex(s, t), s / 2 + z * TAN60);
      rangees.push({ z: 0, r: tete(0) }, { z: zc / 2, r: tete(zc / 2) }, { z: zc, r: t => hex(s, t) }, { z: k, r: t => hex(s, t) });
      z0 = k;
    } else if (e.tete === 'chc') {
      const k = d, c = Math.min(0.6, T.dk * 0.04), tc = Math.min(T.tc, k * 0.75);
      rangees.push({ z: tc, r: t => hex(T.sc, t) }, { z: 0, r: t => hex(T.sc, t) }, { z: 0, r: () => T.dk / 2 - c }, { z: c, r: () => T.dk / 2 }, { z: k, r: () => T.dk / 2 });
      z0 = k;
    }
    const z1 = z0 + L, bout = d1 / 2 * 0.9 - j / 2;            // chanfrein à 45° au bout de la tige (ISO 4753), jusque sous le fond du filet
    const rFil = (z, t) => {
      let r = profil(z / P - sens * t / (2 * Math.PI), d, d1) - j / 2;
      r = Math.min(r, bout + (z1 - z));
      if (e.tete === 'aucune') r = Math.min(r, bout + (z - z0));
      return r;
    };
    const nz = Math.max(4, Math.ceil(L / finesse(P, rapide)));
    for (let i = 0; i <= nz; i++) { const z = z0 + L * i / nz; rangees.push({ z, r: t => rFil(z, t) }); }
    return tour(rangees, n, false);
  }

  /* L'écrou : un anneau à six pans, chanfreiné sur ses deux faces, percé d'un trou taraudé (même profil ISO, vu de l'autre côté). */
  function mailleEcrou(e0, rapide) {
    const e = propre(e0, true), d = e.d, T = N[d], P = e.pas, j = e.jeu, sens = e.gauche ? -1 : 1, n = rapide ? 36 : 48;
    const d1 = d - 1.082532 * P, m = e.type === 'bas' ? T.mb : T.m, s = T.s, zc = Math.min(0.0447 * s, m / 4);
    const ext = z => t => Math.min(hex(s, t), s / 2 + Math.min(z, m - z) * TAN60);
    const rangees = [{ z: 0, r: ext(0) }, { z: zc, r: ext(zc) }, { z: m - zc, r: ext(m - zc) }, { z: m, r: ext(m) }];
    const fraisure = 1.04 * d / 2 + j / 2;                      // entrée chanfreinée du trou (ISO : de d à 1,08 d), à 45°
    const rTrou = (z, t) => Math.max(profil(z / P - sens * t / (2 * Math.PI), d, d1) + j / 2, fraisure - Math.min(z, m - z));
    const nz = Math.max(4, Math.ceil(m / finesse(P, rapide)));
    for (let i = 0; i <= nz; i++) { const z = m - m * i / nz; rangees.push({ z, r: t => rTrou(z, t) }); }
    return tour(rangees, n, true);
  }

  /* ---------- désignation normalisée et cotes à afficher ---------- */
  function designation(e, ecrou) {
    const fin = e.pas !== N[e.d].gros, m = 'M' + nb(e.d) + (fin ? ' × ' + nb(e.pas) : ''), lh = e.gauche ? ' – LH (pas à gauche)' : '';
    if (ecrou) return (e.type === 'bas' ? 'Écrou hexagonal bas ' + (fin ? 'ISO 8675' : 'ISO 4035') : 'Écrou hexagonal ' + (fin ? 'ISO 8673' : 'ISO 4032')) + ' – ' + m + lh;
    if (e.tete === 'aucune') return 'Tige filetée DIN 976-1 – ' + m + ' × ' + e.l + lh;
    if (e.tete === 'chc') return 'Vis à tête cylindrique à six pans creux ISO 4762 – ' + m + ' × ' + e.l + lh + (fin ? ' (pas fin : choisi dans ISO 261)' : '');
    return 'Vis à tête hexagonale ' + (fin ? 'ISO 8676' : 'ISO 4017') + ' – ' + m + ' × ' + e.l + lh;
  }
  const H = P => 0.866025 * P;

  /* ---------- fenêtre Propriétés ---------- */
  function liste(el, nom, valeur, options, apres) {
    const g = document.createElement('div'); g.className = 'grille'; g.style.marginBottom = '6px';
    const l = document.createElement('label'), s = document.createElement('select'), id = 'vis' + Math.random().toString(36).slice(2, 8);
    l.textContent = nom; l.htmlFor = id; s.id = id;
    for (const [v, lib] of options) { const o = document.createElement('option'); o.value = String(v); o.textContent = lib; if (String(v) === String(valeur)) o.selected = true; s.appendChild(o); }
    s.addEventListener('change', () => apres(s.value));
    g.append(l, s); el.appendChild(g);
  }
  const changer = (e, fn) => v => { fn(v); Object.assign(e, propre(e, !('tete' in e))); ME.app.valider(); ME.app.panneau(); };
  function reglagesCommuns(el, e, ecrou) {
    liste(el, 'Diamètre', e.d, DIAMETRES.map(d => [d, 'M' + nb(d)]), changer(e, v => { e.d = +v; e.pas = N[+v].gros; }));
    liste(el, 'Pas (ISO 261)', e.pas, pasDe(e.d).map((p, i) => [p, nb(p) + ' mm — ' + (i ? 'pas fin' : 'pas gros (usuel)')]), changer(e, v => { e.pas = +v; }));
    if (!ecrou) liste(el, 'Longueur sous tête', e.l, longueursDe(e.d).map(l => [l, l + ' mm']), changer(e, v => { e.l = +v; }));
  }
  function cotes(ui, el, e) {
    const P = e.pas, d1 = e.d - 1.082532 * P, d2 = e.d - 0.649519 * P;
    ui.info(el, 'Grand diamètre d = ' + nb(e.d) + ' mm · pas P = ' + nb(P) + ' mm<br>Diamètre sur flancs d₂ = ' + nb(d2) + ' mm · petit diamètre d₁ = ' + nb(d1) + ' mm<br>Triangle générateur H = ' + nb(H(P), 3) + ' mm · hauteur du filet ' + nb(0.541266 * P, 3) + ' mm');
  }
  function conseils(ui, el, e) {
    if (e.d < 6 || e.pas < 0.8) ui.aide(el, '<b>Attention à l’impression :</b> sous M6 (ou avec un pas de moins de 0,8 mm), le filet est à peine plus gros que le trait de la buse (0,4 mm) : il sortira mal. Pour une pièce imprimée, préfère M8 et plus, ou un insert métallique.');
    ui.aide(el, 'Les flancs du filet sont inclinés à 30° sur l’horizontale : le contrôle les colore en rouge (plus de 45°). Ils sont si courts qu’ils s’impriment en général sans support à partir de M8.');
  }

  const vis = {
    id: 'vis',
    defaut: () => ({ d: 8, pas: 1.25, l: 20, tete: 'hex', gauche: false, jeu: 0.2 }),
    construire(rapide) { const m = mailleVis(this.etat, rapide); m.lissage = 40; return m; },
    panneau(el, ui) {
      const e = this.etat; Object.assign(e, propre(e, false));
      ui.note(el, '<b>' + designation(e, false) + '</b>');
      liste(el, 'Tête', e.tete, [['hex', 'Hexagonale (ISO 4017)'], ['chc', 'Cylindrique six pans creux — CHC (ISO 4762)'], ['aucune', 'Sans tête : tige filetée (DIN 976-1)']], changer(e, v => { e.tete = v; }));
      reglagesCommuns(el, e, false);
      liste(el, 'Sens du filet', e.gauche ? 'g' : 'd', [['d', 'À droite (usuel)'], ['g', 'À gauche (LH)']], changer(e, v => { e.gauche = v === 'g'; }));
      ui.curseur(el, { nom: 'Jeu pour l’impression (au diamètre)', obj: e, cle: 'jeu', min: 0, max: 0.6, pas: 0.05, unite: 'mm', aide: 'La vis est amincie de cette valeur pour entrer dans un écrou imprimé. 0 = cotes ISO exactes. Avec 0,2 mm sur la vis et 0,2 mm sur l’écrou, le jeu total est de 0,4 mm.' });
      cotes(ui, el, e);
      const T = N[e.d];
      if (e.tete === 'hex') ui.info(el, 'Tête : six pans de ' + nb(T.s) + ' mm sur plats (clé de ' + nb(T.s) + '), hauteur k = ' + nb(T.k) + ' mm');
      if (e.tete === 'chc') ui.info(el, 'Tête : Ø ' + nb(T.dk) + ' mm, hauteur ' + nb(e.d) + ' mm · six pans creux de ' + nb(T.sc) + ' mm (clé mâle de ' + nb(T.sc) + ')');
      ui.aide(el, 'La vis est posée tête en bas : c’est le bon sens pour l’imprimer, sans support sous la tête.');
      conseils(ui, el, e);
    },
    comprendre: null
  };
  const ecrou = {
    id: 'ecrou',
    defaut: () => ({ d: 8, pas: 1.25, type: 'normal', gauche: false, jeu: 0.2 }),
    construire(rapide) { const m = mailleEcrou(this.etat, rapide); m.lissage = 40; return m; },
    panneau(el, ui) {
      const e = this.etat; Object.assign(e, propre(e, true));
      ui.note(el, '<b>' + designation(e, true) + '</b>');
      liste(el, 'Modèle', e.type, [['normal', 'Écrou hexagonal (ISO 4032)'], ['bas', 'Écrou bas (ISO 4035)']], changer(e, v => { e.type = v; }));
      reglagesCommuns(el, e, true);
      liste(el, 'Sens du filet', e.gauche ? 'g' : 'd', [['d', 'À droite (usuel)'], ['g', 'À gauche (LH)']], changer(e, v => { e.gauche = v === 'g'; }));
      ui.curseur(el, { nom: 'Jeu pour l’impression (au diamètre)', obj: e, cle: 'jeu', min: 0, max: 0.6, pas: 0.05, unite: 'mm', aide: 'Le trou taraudé est élargi de cette valeur. 0 = cotes ISO exactes.' });
      cotes(ui, el, e);
      const T = N[e.d];
      ui.info(el, 'Six pans de ' + nb(T.s) + ' mm sur plats (clé de ' + nb(T.s) + '), hauteur m = ' + nb(e.type === 'bas' ? T.mb : T.m) + ' mm');
      ui.aide(el, 'Pour le visser sur une vis du projet : même diamètre, même pas, même sens. Place-le au-dessus de la tête (position Z).');
      conseils(ui, el, e);
    },
    comprendre: null
  };
  const COMPRENDRE = `
<p><b>Le filetage.</b> Un filet est un profil en triangle enroulé en hélice autour d’un cylindre. Quand la vis fait un tour, elle avance d’un <b>pas</b>. En France, comme presque partout, on utilise le <b>filetage métrique ISO</b> : profil à <b>60°</b>, sommet plat, fond plat (norme ISO 68-1).</p>
<p><b>Les diamètres.</b> Le <b>grand diamètre</b> d donne le nom de la vis (M8 : d = 8 mm). Le <b>petit diamètre</b> d₁ = d − 1,0825 P est au fond du filet ; le <b>diamètre sur flancs</b> d₂ = d − 0,6495 P est celui où le plein et le vide ont la même largeur.</p>
<p><b>Le pas.</b> Chaque diamètre a un <b>pas gros</b> (le plus courant : M8 × 1,25) et des <b>pas fins</b> (M8 × 1). Ils sont fixés par la norme <b>ISO 261</b> : on ne choisit pas un pas au hasard, sinon la vis ne rentre dans aucun écrou du commerce. Un pas fin serre plus finement et se desserre moins aux vibrations ; un pas gros se visse plus vite et abîme moins le filet.</p>
<p><b>La désignation.</b> « Vis à tête hexagonale ISO 4017 – M8 × 30 » : le pas gros ne s’écrit pas. Un pas fin s’écrit : « M8 × 1 × 30 ». Un filet à gauche se note LH (left hand).</p>
<p><b>La tête et l’écrou.</b> La cote <b>sur plats</b> s donne la taille de clé : 13 pour du M8. L’écrou ISO 4032 a la même clé que la vis ISO 4017 de même diamètre.</p>
<p><b>Pour l’impression 3D.</b> Une imprimante n’est pas une machine-outil : on ajoute un petit <b>jeu</b> (0,2 à 0,4 mm au diamètre) pour que la vis entre dans l’écrou. Sous M6, le filet est trop fin pour une buse de 0,4 mm. On imprime la vis <b>debout, tête en bas</b>, et l’écrou à plat.</p>
<p class="logiciels"><b>Dans les vrais logiciels :</b> bibliothèques de composants normalisés (SolidWorks Toolbox, Fusion 360 « Insérer McMaster-Carr », FreeCAD Fasteners, TraceParts).</p>`;
  vis.comprendre = COMPRENDRE; ecrou.comprendre = COMPRENDRE;

  ME.visserie = { vis, ecrou, N, profil, mailleVis, mailleEcrou, designation, pasDe, longueursDe, propre };
})(globalThis.ME = globalThis.ME || {});
