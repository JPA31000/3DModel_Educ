/* Model Educ Studio — l'application.
   Un projet est une liste d'éléments posés sur le plateau. Chaque élément a un type (un outil
   du ruban), un état (ses réglages), une position, une rotation, un rôle (plein ou perçage).
   La pièce à imprimer = tous les éléments pleins visibles, auxquels on enlève les perçages. */
(function (ME) {
  'use strict';
  const M = ME.M, C = ME.CSG, V = ME.V, R = ME.R, T = ME.TYPES, $ = id => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const nb = (x, d) => { const s = (+x).toFixed(d === undefined ? 1 : d).replace('.', ','); return d === 0 ? s : s.replace(/,0+$/, ''); };
  const copie = x => JSON.parse(JSON.stringify(x));

  /* ---------- mémoire du navigateur (jamais indispensable) ---------- */
  const CLE = 'modeleducstudio.v1.';
  const lire = cle => { try { const t = localStorage.getItem(CLE + cle); return t ? JSON.parse(t) : null; } catch (e) { return null; } };
  const ecrire = (cle, val) => { try { localStorage.setItem(CLE + cle, typeof val === 'string' ? val : JSON.stringify(val)); } catch (e) { /* stockage refusé : on continue sans */ } };
  const reglages = Object.assign({ plateau: [220, 220, 250], couche: 0.2, surplombs: true, style: 'aretes', controle: true, defauts: false, boite: false }, lire('reglages') || {});
  const sauverReglages = () => ecrire('reglages', reglages);

  const COULEURS = [[0.60, 0.70, 0.79], [0.52, 0.76, 0.78], [0.58, 0.76, 0.60], [0.80, 0.63, 0.76], [0.86, 0.81, 0.55], [0.74, 0.74, 0.74]];
  const VERSION = '1.15';
  const ROUGE = [0.87, 0.22, 0.16], ORANGE = [0.85, 0.3, 0.05, 1], LIMITE = 4500;
  const teinte = c => [c[0] * 0.5 + 0.49, c[1] * 0.5 + 0.34, c[2] * 0.5 + 0.2];

  const I = { // icônes du ruban (traits, 32 × 32)
    fleche: '<path d="M9 5v20l5-5 4 8 3-1.5-4-8h7z"/>',
    pave: '<path d="M5 11l11-5 11 5v11l-11 5-11-5zM5 11l11 5 11-5M16 16v11"/>',
    cylindre: '<ellipse cx="16" cy="8" rx="9" ry="4"/><path d="M7 8v16c0 2.2 4 4 9 4s9-1.8 9-4V8"/>',
    cone: '<path d="M16 4L6 24c0 2.2 4.5 4 10 4s10-1.8 10-4z"/><path d="M6 24c0-2.2 4.5-4 10-4s10 1.8 10 4"/>',
    sphere: '<circle cx="16" cy="16" r="11"/><ellipse cx="16" cy="16" rx="11" ry="4"/>',
    tore: '<ellipse cx="16" cy="16" rx="12" ry="7.5"/><path d="M11 15c1 1.6 2.9 2.4 5 2.4s4-.8 5-2.4M12.2 16.3c.8-1.2 2.2-1.9 3.8-1.9s3 .7 3.8 1.9"/>',
    prisme: '<path d="M16 4l9 4.5v5L16 18l-9-4.5v-5zM7 13.5V23l9 5 9-5v-9.5M16 18v10"/>',
    revolution: '<path d="M5 26C5 10 27 22 27 6"/><circle cx="5" cy="26" r="2"/><circle cx="10" cy="9" r="2"/><circle cx="22" cy="23" r="2"/><circle cx="27" cy="6" r="2"/><path d="M5 26L10 9M22 23L27 6" stroke-dasharray="2 3"/>',
    polygone: '<path d="M4 24L12 6l14 4 2 14-13 4z"/><path d="M12 6l3 22M12 6l16 18M4 24l22-14"/>',
    subdivision: '<rect x="4" y="4" width="24" height="24" stroke-dasharray="2 3"/><rect x="8" y="8" width="16" height="16" rx="7"/>',
    boules: '<path d="M12 7a7 7 0 0 1 6.2 3.8 6.5 6.5 0 1 1-1.1 11.6A7 7 0 1 1 12 7z"/><circle cx="12" cy="14" r="1"/><circle cx="21" cy="17" r="1"/>',
    gyroide: '<path d="M4 10c4-6 8 6 12 0s8 6 12 0M4 17c4-6 8 6 12 0s8 6 12 0M4 24c4-6 8 6 12 0s8 6 12 0"/>',
    voxels: '<path d="M16 4l10 5v14l-10 5-10-5V9z"/><path d="M6 9l10 5 10-5M16 14v14M11 6.5l10 5v14M21 6.5l-10 5v14M6 16l10 5 10-5"/>',
    equerre: '<path d="M7 5v22h20v-6H13V5z"/><circle cx="10" cy="11" r="1.4"/><circle cx="21" cy="24" r="1.4"/>',
    boite: '<path d="M6 13h20v14H6zM4 8h24v5H4zM13 18h6"/>',
    vis: '<path d="M10 3h12l3 4.500-3 4.500H10l-3-4.500z"/><path d="M13 12v14l3 3.500 3-3.500V12"/><path d="M13 15l6 2.500M13 19.500l6 2.500M13 24l5 2"/>',
    ecrou: '<path d="M16 4l10.400 6v12L16 28 5.600 22V10z"/><circle cx="16" cy="16" r="5.500"/><path d="M11.500 14l9 1.500M11.500 18l9 1.500" stroke-opacity=".6"/>',
    engrenage: '<circle cx="16" cy="16" r="3.5"/><path d="M16 4l2 3 3.5-1 .8 3.6 3.6.8-1 3.5 3 2.1-3 2 1 3.5-3.6.8-.8 3.6-3.5-1-2 3-2-3-3.5 1-.8-3.6-3.6-.8 1-3.5-3-2 3-2.1-1-3.5 3.6-.8.8-3.6 3.5 1z"/>',
    editer: '<path d="M16 4l10 5.500v13L16 28 6 22.500v-13z"/><circle cx="6" cy="9.500" r="1.800" fill="currentColor"/><circle cx="16" cy="15" r="1.800" fill="currentColor"/><circle cx="26" cy="9.500" r="1.800" fill="currentColor"/><path d="M6 9.500l10 5.500 10-5.500M16 15v13"/>',
    terminer: '<path d="M16 4l10 5.500v13L16 28 6 22.500v-13z"/><path d="M11 16l3.500 3.500L21 12"/>',
    convertir: '<path d="M4 12l6-3 6 3v7l-6 3-6-3z" fill="currentColor" fill-opacity=".2"/><path d="M17 15h5M20 12.500l2.500 2.500-2.500 2.500"/><path d="M24 9l4 2v7l-4 2-4-2v-7z"/><circle cx="24" cy="9" r="1.400" fill="currentColor"/><circle cx="28" cy="11" r="1.400" fill="currentColor"/><circle cx="20" cy="11" r="1.400" fill="currentColor"/>',
    cubeEd: '<path d="M16 5l10 5v12l-10 5-10-5V10z"/><path d="M6 10l10 5 10-5M16 15v12"/><circle cx="16" cy="15" r="1.600" fill="currentColor"/>',
    planEd: '<path d="M4 18l12-6 12 6-12 6z"/><circle cx="4" cy="18" r="1.600" fill="currentColor"/><circle cx="16" cy="12" r="1.600" fill="currentColor"/><circle cx="28" cy="18" r="1.600" fill="currentColor"/><circle cx="16" cy="24" r="1.600" fill="currentColor"/>',
    cylEd: '<ellipse cx="16" cy="8" rx="9" ry="3.500"/><path d="M7 8v16c0 2 4 3.500 9 3.500s9-1.500 9-3.500V8M11 11v16M21 11v16"/>',
    selSommet: '<path d="M6 24L16 6l10 18z" stroke-opacity=".45"/><circle cx="16" cy="6" r="3" fill="currentColor"/><circle cx="6" cy="24" r="2"/><circle cx="26" cy="24" r="2"/>',
    selArete: '<path d="M6 24L16 6l10 18z" stroke-opacity=".45"/><path d="M6 24L16 6" stroke-width="3.400"/>',
    selFace: '<path d="M6 24L16 6l10 18z" fill="currentColor" fill-opacity=".35"/>',
    selTout: '<rect x="5" y="5" width="22" height="22" rx="2" stroke-dasharray="3 2.500"/><path d="M10 16l4 4 8-9"/>',
    selBoite: '<rect x="5" y="7" width="18" height="14" stroke-dasharray="3 2.500"/><path d="M19 17l9 4-4 1.500-1.500 4z" fill="currentColor"/>',
    xray: '<path d="M16 4l10 5.500v13L16 28 6 22.500v-13z" stroke-dasharray="2.500 2.500"/><path d="M6 22.500l10-5.500 10 5.500M16 17V4" stroke-dasharray="2.500 2.500"/><circle cx="16" cy="17" r="3"/>',
    extruder: '<path d="M5 25l11-5 11 5-11 5z" fill="currentColor" fill-opacity=".2"/><path d="M5 25V15l11-5 11 5v10M16 20V10M5 15l11 5 11-5"/><path d="M16 2v6M13 5l3-3 3 3"/>',
    inserer: '<path d="M4 16l12-7 12 7-12 7z"/><path d="M10 16l6-3.500 6 3.500-6 3.500z" fill="currentColor" fill-opacity=".3"/><path d="M4 16h6M28 16h-6M16 9v3.500M16 23v-3.500"/>',
    boucle: '<path d="M6 9l10-5 10 5v14l-10 5-10-5z"/><path d="M6 16l10 5 10-5" stroke-width="2.600" stroke-dasharray="3 2"/>',
    biseauter: '<path d="M5 27V11l6-6h16v22z"/><path d="M5 11l6 6M11 5v12h16"/>',
    couteau: '<path d="M4 26L20 10l4 4L8 30z" fill="currentColor" fill-opacity=".2"/><path d="M20 10l4-4 4 4-4 4"/><path d="M6 6l4 4M2 13l5 1" stroke-dasharray="2 2"/>',
    remplir: '<path d="M6 9l10-5 10 5v14l-10 5-10-5z" stroke-dasharray="3 2"/><path d="M9 12l7-4 7 4v8l-7 4-7-4z" fill="currentColor" fill-opacity=".35"/>',
    relier: '<rect x="5" y="5" width="22" height="22" rx="1"/><circle cx="5" cy="5" r="2.400" fill="currentColor"/><circle cx="27" cy="27" r="2.400" fill="currentColor"/><path d="M5 5l22 22" stroke-width="2.400"/>',
    dissoudre: '<rect x="5" y="5" width="22" height="22" rx="1"/><path d="M16 5v22" stroke-dasharray="2 3"/><path d="M12 13l8 6M20 13l-8 6"/>',
    fusionnerEd: '<circle cx="7" cy="8" r="2.400"/><circle cx="25" cy="8" r="2.400"/><circle cx="16" cy="24" r="3.400" fill="currentColor"/><path d="M9 10l5 10M23 10l-5 10"/>',
    fusionAuto: '<circle cx="8" cy="16" r="3"/><circle cx="24" cy="16" r="3" fill="currentColor"/><path d="M11 16h7M15 13l3 3-3 3"/><path d="M5 26h22" stroke-dasharray="2 2"/>',
    supprimerEd: '<path d="M6 24L16 6l10 18z" stroke-dasharray="3 2.500"/><path d="M11 13l10 10M21 13L11 23"/>',
    deplacerEd: '<path d="M16 3v26M3 16h26M16 3l-3.500 3.500M16 3l3.500 3.500M16 29l-3.500-3.500M16 29l3.500-3.500M3 16l3.500-3.500M3 16l3.500 3.500M29 16l-3.500-3.500M29 16l-3.500 3.500"/>',
    glisser: '<path d="M4 24h24M4 8h24" stroke-opacity=".45"/><path d="M4 24L28 8" stroke-opacity=".45"/><circle cx="12" cy="18.700" r="2.800" fill="currentColor"/><path d="M17 15.300l5-3.300M19.500 10.500l2.500 1.500-1 3"/>',
    echelleEd: '<rect x="4" y="14" width="14" height="14"/><path d="M14 4h14v14" stroke-dasharray="3 2.500"/><path d="M14 18L27 5M21 5h6v6"/>',
    tournerEd: '<path d="M26 16a10 10 0 1 1-3.500-7.600"/><path d="M23 3v6h-6"/><circle cx="16" cy="16" r="2" fill="currentColor"/>',
    normales: '<path d="M4 22l12-6 12 6-12 6z"/><path d="M16 22V6M13 9l3-3 3 3M8 20V12M24 20V12"/>',
    diagnostic: '<circle cx="14" cy="14" r="8.500"/><path d="M20.500 20.500L28 28M10.500 14l2.500 2.500 4.500-5"/>',
    reparer: '<path d="M5 25L13 9l10 16z"/><path d="M13 9l-1.500 16M5 25l13-8"/><path d="M21 9.500l2.500 2.500 5-6"/>',
    doubles: '<path d="M4 22l9-5 9 5-9 5z"/><path d="M10 14l9-5 9 5-9 5z" stroke-dasharray="2.500 2.500"/><path d="M22 4l6 6M28 4l-6 6"/>',
    retourner: '<path d="M5 24L16 6l11 18z"/><path d="M16 13v6M13 16.500l3 3 3-3"/>',
    boucher: '<path d="M16 4l10 5.500v13L16 28 6 22.500v-13z"/><path d="M12 13l4-2.500 4 2.500v5l-4 2.500-4-2.500z" fill="currentColor" fill-opacity=".3"/>',
    defauts: '<path d="M16 4l10 5.500v13L16 28 6 22.500v-13z" stroke-dasharray="2.500 2.500"/><path d="M6 9.500l10 5.500 10-5.500" stroke-width="2.600"/>',
    importe: '<path d="M4 25L13 8l11 17z"/><path d="M13 8l-2 17M4 25l14-8.500"/><path d="M25 3v9M20.500 7.500h9"/>',
    fige: '<path d="M16 4l10 5v14l-10 5-10-5V9z"/><path d="M6 9l10 5 10-5M16 14v14M6 23l10-9M26 23l-10-9"/>',
    dupliquer: '<rect x="5" y="5" width="15" height="15" rx="1.5"/><path d="M12 24v2.5a1.5 1.5 0 0 0 1.5 1.5H26a1.5 1.5 0 0 0 1.5-1.5V14A1.5 1.5 0 0 0 26 12.5h-2.5"/>',
    supprimer: '<path d="M6 9h20M12 9V5.5h8V9M8.5 9l1.2 17.5h12.6L23.5 9M13 14v8M19 14v8"/>',
    plein: '<rect x="6" y="6" width="20" height="20" rx="2"/><path d="M6 13l7-7M6 20L20 6M8 26L26 8M15 26l11-11M22 26l4-4"/>',
    creux: '<rect x="5" y="5" width="22" height="22" rx="2"/><circle cx="16" cy="16" r="6.5" stroke-dasharray="3 3"/>',
    poser: '<path d="M16 4v15M10 13l6 6 6-6M5 25h22"/>',
    centrer: '<circle cx="16" cy="16" r="6"/><path d="M16 3v8M16 21v8M3 16h8M21 16h8"/>',
    tourner: '<path d="M26 16a10 10 0 1 1-3.5-7.6"/><path d="M23 3v6h-6"/>',
    coucher: '<rect x="6" y="4" width="8" height="18" rx="1" stroke-dasharray="3 3"/><rect x="10" y="20" width="18" height="8" rx="1"/><path d="M18 8a8 8 0 0 1 6 7M24 11v4h-4"/>',
    masquer: '<path d="M4 16s4.5-8 12-8 12 8 12 8-4.5 8-12 8S4 16 4 16z"/><circle cx="16" cy="16" r="3.5"/><path d="M6 27L26 5"/>',
    afficher: '<path d="M4 16s4.5-8 12-8 12 8 12 8-4.5 8-12 8S4 16 4 16z"/><circle cx="16" cy="16" r="3.5"/>',
    fusionner: '<path d="M12.5 7a8 8 0 0 1 3.5.8A8 8 0 1 1 16 23.2 8 8 0 1 1 12.5 7z"/>',
    iso: '<path d="M16 4l10 5.5v13L16 28 6 22.5v-13zM6 9.5l10 5.5 10-5.5M16 15v13"/>',
    dessus: '<path d="M16 5l11 6-11 6-11-6z" fill="currentColor" fill-opacity=".18"/><path d="M5 11v10l11 6 11-6V11M16 17v10"/>',
    face: '<path d="M5 11l11 6v10L5 21z" fill="currentColor" fill-opacity=".18"/><path d="M5 11l11-6 11 6-11 6M27 11v10l-11 6"/>',
    droite: '<path d="M27 11l-11 6v10l11-6z" fill="currentColor" fill-opacity=".18"/><path d="M27 11L16 5 5 11l11 6M5 11v10l11 6"/>',
    arriere: '<path d="M16 5l11 6v10l-11-6z" stroke-dasharray="2.5 2.5"/><path d="M16 5L5 11v10l11 6 11-6M5 11l11 6 11-6M16 17v10"/>',
    gauche: '<path d="M16 5L5 11v10l11-6z" stroke-dasharray="2.5 2.5"/><path d="M16 5l11 6v10l-11 6-11-6M5 11l11 6 11-6M16 17v10"/>',
    section: '<path d="M16 5l11 6v10l-11 6z"/><path d="M16 5L5 11v10l11 6" stroke-dasharray="2.5 2.5"/><path d="M16 12l11 6M16 18l11 6M16 24l5 3" stroke-width="1.1"/>',
    vues1: '<rect x="4" y="6" width="24" height="20" rx="1.5"/>',
    vues2: '<rect x="4" y="6" width="24" height="20" rx="1.5"/><path d="M16 6v20"/>',
    vues3: '<rect x="4" y="6" width="24" height="20" rx="1.5"/><path d="M16 6v20M16 16h12"/>',
    vues4: '<rect x="4" y="6" width="24" height="20" rx="1.5"/><path d="M16 6v20M4 16h24"/>',
    cadrer: '<path d="M5 11V5h6M21 5h6v6M27 21v6h-6M11 27H5v-6"/><rect x="11" y="11" width="10" height="10" rx="1"/>',
    cadrerSel: '<path d="M5 11V5h6M21 5h6v6M27 21v6h-6M11 27H5v-6"/><circle cx="16" cy="16" r="4.5"/>',
    ombre: '<circle cx="16" cy="16" r="10" fill="currentColor" fill-opacity=".25"/>',
    aretes: '<path d="M16 4l10 5.5v13L16 28 6 22.5v-13z" fill="currentColor" fill-opacity=".18"/><path d="M6 9.5l10 5.5 10-5.5M16 15v13"/>',
    filaire: '<path d="M16 4l10 5.5v13L16 28 6 22.5v-13zM6 9.5l10 5.5 10-5.5M16 15v13" stroke-dasharray="3 2.5"/>',
    surplombs: '<path d="M5 26h22M9 26V8h14l-8 8v10"/><path d="M17.5 13.5l5 5" stroke-dasharray="2 2.5"/>',
    controle: '<path d="M16 4l10 4v7c0 6.5-4.3 11-10 13C10.300 26 6 21.500 6 15V8z"/><path d="M11.500 16l3.300 3.300 6-6.500"/>',
    imprimante: '<path d="M6 5h20v22H6zM6 22h20M10 5v5h12V5M16 10v4M13 17h6l-3 3z"/>',
    stl: '<path d="M16 4v15M10 13l6 6 6-6M6 22v5h20v-5"/>',
    livre: '<path d="M16 8c-3-2.500-7-3-11-2.500v19C9 24 13 24.500 16 27c3-2.500 7-3 11-2.500v-19C23 5 19 5.500 16 8zM16 8v19"/>',
    tableau: '<rect x="4" y="6" width="24" height="20" rx="1.500"/><path d="M4 12h24M4 19h24M12 6v20"/>',
    aide: '<circle cx="16" cy="16" r="11"/><path d="M12.500 13a3.600 3.600 0 1 1 5.200 3.200c-1.100.600-1.700 1.300-1.700 2.600"/><circle cx="16" cy="22.500" r=".600"/>',
    licence: '<circle cx="16" cy="16" r="11"/><path d="M14 13.500a3 3 0 1 0 0 5M22 13.500a3 3 0 1 0 0 5"/>',
    /* laboratoire de physique */
    detail: '<path d="M16 4l12 7v14l-12 7-12-7V11z"/><path d="M16 11l6 3.500v7l-6 3.500-6-3.500v-7z"/><path d="M16 4v7M28 11l-6 3.500M28 25l-6-3.500M16 28v-7M4 25l6-3.500M4 11l6 3.500" opacity=".55"/>',
    sculpture: '<path d="M16 4c6 0 10 4.500 10 10 0 7-4 9-4 13H10c0-4-4-6-4-13C6 8.500 10 4 16 4z"/><path d="M12 11c1.500-1.500 3-2 4-2M19 14c1 .500 1.500 1.500 1.500 2.500"/>',
    brtirer: '<path d="M16 28V11"/><path d="M10 17l6-6 6 6"/><path d="M5 28h22" opacity=".45"/>',
    brgonfler: '<circle cx="16" cy="17" r="8"/><path d="M16 5v3M26 10l-2 2M6 10l2 2M16 29v-1"/>',
    brlisser: '<path d="M4 20c5 0 5-7 10-7s5 7 10 7 4-4 4-4"/><path d="M4 25h24" opacity=".4"/>',
    braplatir: '<path d="M5 14h22"/><path d="M8 20h16M11 25h10" opacity=".5"/><path d="M16 4v7"/>',
    brpincer: '<path d="M16 5v22"/><path d="M9 26c3-5 3-11 0-16M23 26c-3-5-3-11 0-16"/>',
    brdeplacer: '<circle cx="12" cy="16" r="6"/><path d="M19 16h8M23 12l4 4-4 4"/>',
    symx: '<path d="M16 4v24" stroke-dasharray="3 3"/><path d="M12 10L5 16l7 6zM20 10l7 6-7 6z"/>',
    symy: '<path d="M4 16h24" stroke-dasharray="3 3"/><path d="M10 12l6-7 6 7zM10 20l6 7 6-7z"/>',
    symz: '<path d="M6 6l20 20" stroke-dasharray="3 3"/><circle cx="10" cy="20" r="4"/><circle cx="22" cy="12" r="4"/>',
    copier: '<rect x="11" y="4" width="16" height="20" rx="2"/><path d="M21 28H7a2 2 0 0 1-2-2V9"/>',
    couper: '<circle cx="8" cy="24" r="4"/><circle cx="24" cy="24" r="4"/><path d="M10.800 21.200L24 5M21.200 21.200L8 5"/>',
    coller: '<rect x="7" y="6" width="18" height="22" rx="2"/><path d="M12 6V4h8v2"/><path d="M11 14h10M11 19h10M11 24h6"/>',
    agrandir: '<path d="M5 27V17M5 27h10"/><rect x="13" y="5" width="14" height="14"/><path d="M5 27L13 19"/>',
    reduire: '<path d="M15 27H5V17"/><rect x="13" y="5" width="14" height="14"/><path d="M13 19L5 27"/>',
    taille: '<rect x="5" y="9" width="22" height="14"/><path d="M5 5v3M27 5v3M5 6.500h22"/><path d="M11 23v3M21 23v3"/>',
    segment: '<path d="M5 25L27 7"/><circle cx="5" cy="25" r="2.600"/><circle cx="27" cy="7" r="2.600"/>',
    arcbombe: '<path d="M5 25C9 9 23 6 27 7"/><path d="M5 25L27 7" stroke-dasharray="3 3" opacity=".5"/><circle cx="5" cy="25" r="2.600"/><circle cx="27" cy="7" r="2.600"/>',
    demicercle: '<path d="M6 22a10 10 0 0 1 20 0"/><path d="M6 22h20"/><circle cx="6" cy="22" r="2.400"/><circle cx="26" cy="22" r="2.400"/>',
    arc3pts: '<path d="M4 24C8 10 22 6 28 12"/><circle cx="4" cy="24" r="2.400"/><circle cx="28" cy="12" r="2.400"/><circle cx="14" cy="10.500" r="2.400"/>',
    spline: '<path d="M4 24c6 0 4-14 10-14s4 12 10 12 4-8 4-8"/><circle cx="4" cy="24" r="2.200"/><circle cx="14" cy="10" r="2.200"/><circle cx="28" cy="14" r="2.200"/>',
    cible: '<circle cx="16" cy="16" r="9"/><circle cx="16" cy="16" r="2.200"/><path d="M16 3v5M16 24v5M3 16h5M24 16h5"/>',
    mesure: '<path d="M3 20l17-17 9 9-17 17z"/><path d="M8 15l3 3M12 11l4.500 4.500M16 7l3 3"/>',
    boite: '<path d="M16 4l11 6v12l-11 6-11-6V10z" stroke-dasharray="4 3"/><path d="M5 10l11 6 11-6M16 16v12" stroke-dasharray="4 3" opacity=".6"/>',
    cercle: '<circle cx="16" cy="16" r="10"/><circle cx="16" cy="6" r="2.600"/><circle cx="26" cy="16" r="2.600"/><circle cx="16" cy="26" r="2.600"/><circle cx="6" cy="16" r="2.600"/>',
    ligne: '<rect x="3" y="11" width="8" height="10"/><rect x="13" y="11" width="8" height="10"/><rect x="23" y="11" width="6" height="10"/>',
    tournage: '<path d="M6 28V4"/><path d="M11 28h5l1-4 4-3 1-6-4-4 1-5h-9z"/><path d="M6 16h5"/><circle cx="6" cy="16" r="1.400"/>',
    phTout: '<path d="M4 27h24"/><rect x="6" y="17" width="10" height="10"/><circle cx="23" cy="22" r="5"/><path d="M11 15V9M8.500 11.500L11 9l2.500 2.500M19 7h8M19 11h5"/>',
    phGravite: '<path d="M4 27h24"/><path d="M10 26V12h8v14z"/><circle cx="14" cy="18" r="1.500"/><path d="M14 18v8M24 5v12M21 14l3 3 3-3"/>',
    phChoc: '<rect x="12" y="4" width="8" height="8" rx="1"/><path d="M16 14v5M13.500 17l2.500 2.500 2.500-2.500M4 27h24M9 23l-3-2M23 23l3-2M16 23v-2"/>',
    phVent: '<path d="M3 11h15a3.500 3.500 0 1 0-3.500-3.500M3 17h21a3.500 3.500 0 1 1-3.500 3.500M3 23h9"/>',
    phPoulie: '<path d="M4 4h24M16 4v5"/><circle cx="16" cy="13" r="4"/><path d="M12 13v13M20 13v6"/><rect x="16.500" y="19" width="7" height="7"/><path d="M10 26l2 2 2-2"/>',
    phEngrenage: '<circle cx="11" cy="13" r="5"/><circle cx="11" cy="13" r="1.500"/><path d="M11 5v3M11 18v3M3 13h3M16 13h3M5.300 7.300l2.100 2.100M14.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M14.600 9.400l2.100-2.100"/><circle cx="23" cy="22" r="4"/><path d="M23 15.500v2.500M23 26v2.500M16.500 22H19M27 22h2.500"/>',
    phVis: '<path d="M10 4h12v5H10zM13 9v19h6V9"/><path d="M13 12l6 2M13 16l6 2M13 20l6 2M13 24l6 2"/>',
    phFlexion: '<path d="M4 12c6 4 18 4 24 0M4 16c6 4 18 4 24 0"/><path d="M6 17l-3 6h6zM26 17l-3 6h6z"/><path d="M16 4v8M13.500 9.500L16 12l2.500-2.500"/>',
    phInertie: '<circle cx="16" cy="17" r="10"/><circle cx="16" cy="17" r="3"/><path d="M16 4v26M24 6a12 12 0 0 1 4 6"/><path d="M28 7.500V12h-4.500"/>'
  };
  const svg = (id, t) => '<svg viewBox="0 0 32 32" aria-hidden="true"' + (t ? ' style="width:' + t + 'px;height:' + t + 'px"' : '') + '>' + (I[id] || I.pave) + '</svg>';

  /* ---------- état ---------- */
  const app = ME.app = {};
  const vue = app.vue = ME.Vue($('vue'));
  let P = { nom: 'Sans titre', n: 0, objets: [] }, sel = null, outil = null, onglet = 'creer';
  let annul = [], retab = [], dernier = '';
  const insts = new Map(), caches = new Map(), aretesDe = new WeakMap(), ouverts = {};
  let parts = [], piece = { v: [], f: [] }, analyse = null, notes = [], groupesAretes = [];
  let tranche = null, fantome = null, glisse = null, rafr = [], enRapide = false;
  let ED = null; // le mode Édition d'un maillage (js/edition-ui.js), branché au démarrage
  const enEdition = o => !!(ED && ED.actif && o && ED.id === o.id);
  let cadreLabo = null;
  let SCU = null; // la sculpture numérique (js/sculpture.js)
  const enScu = () => !!(SCU && SCU.actif);
  let ESQ = null; // l'esquisse d'un profil tourné (js/esquisse.js)
  const enEsq = () => !!(ESQ && ESQ.actif);
  let LAB = null; // le laboratoire de physique (js/physique-ui.js) : il anime des copies des pièces, sans toucher au projet
  const enLabo = () => !!(LAB && LAB.actif);
  const defautsDe = new WeakMap(); // les arêtes fautives d'un maillage, calculées une fois

  /* ---------- fenêtres de vue : une à quatre, chacune avec sa vue (3D, plan, face, côté, section) ---------- */
  const TYPES_VUE = [['3d', '3D'], ['dessus', 'Plan (dessus)'], ['face', 'Face'], ['arriere', 'Arrière'], ['droite', 'Côté droit'], ['gauche', 'Côté gauche'], ['section', 'Section']];
  const AXES = { // regard (av), droite de l'écran (dr), haut de l'écran (ha)
    face: { av: [0, 1, 0], dr: [1, 0, 0], ha: [0, 0, 1] }, arriere: { av: [0, -1, 0], dr: [-1, 0, 0], ha: [0, 0, 1] },
    droite: { av: [-1, 0, 0], dr: [0, 1, 0], ha: [0, 0, 1] }, gauche: { av: [1, 0, 0], dr: [0, -1, 0], ha: [0, 0, 1] },
    dessus: { av: [0, 0, -1], dr: [1, 0, 0], ha: [0, 1, 0] }
  };
  const F = [0, 1, 2, 3].map(() => vue.nouvelleFenetre());
  const borne = x => Math.min(0.8, Math.max(0.2, +x || 0.5));
  const vues = { n: 1, types: ['3d', 'dessus', 'face', 'droite'], fx: 0.5, fy: 0.5, axe: 'y', pos: 0 };
  (function relire() { // réglages gardés dans le navigateur : on ne reprend que ce qui est valable
    const g = lire('vues'); if (!g || typeof g !== 'object') return;
    if ([1, 2, 3, 4].includes(g.n)) vues.n = g.n;
    if (Array.isArray(g.types) && g.types.length === 4 && g.types.every(t => TYPES_VUE.some(x => x[0] === t))) vues.types = g.types.slice();
    vues.fx = borne(g.fx); vues.fy = borne(g.fy);
    if (g.axe === 'x') vues.axe = 'x';
    if (typeof g.pos === 'number' && isFinite(g.pos)) vues.pos = Math.max(-250, Math.min(250, Math.round(g.pos)));
  })();
  const sauverVues = () => ecrire('vues', vues);
  const sectionVisible = () => vues.types.slice(0, vues.n).includes('section');
  function places() {
    const x = vues.fx, y = vues.fy;
    return vues.n === 1 ? [[0, 0, 1, 1]] : vues.n === 2 ? [[0, 0, x, 1], [x, 0, 1 - x, 1]]
      : vues.n === 3 ? [[0, 0, x, 1], [x, 0, 1 - x, y], [x, y, 1 - x, 1 - y]] : [[0, 0, x, y], [x, 0, 1 - x, y], [0, y, x, 1 - y], [x, y, 1 - x, 1 - y]];
  }
  function reglerVue(i) {
    const f = F[i], t = vues.types[i];
    if (t === '3d') { f.ortho = null; f.plan = null; }
    else if (t === 'section') { // on regarde de face (coupe en travers de Y) ou de côté (en travers de X) ; ce qui est devant le plan est retiré
      if (vues.axe === 'x') { f.ortho = AXES.droite; f.plan = [-1, 0, 0, -vues.pos]; } else { f.ortho = AXES.face; f.plan = [0, 1, 0, vues.pos]; }
    } else { f.ortho = AXES[t]; f.plan = null; }
  }
  /* la fenêtre 3D qui porte le cube de vues : l'active si elle est en 3D, sinon la première en 3D */
  function i3d() { const t = vues.types.slice(0, vues.n); return t[vue.active] === '3d' ? vue.active : t.indexOf('3d'); }
  const cam3d = () => F[Math.max(0, i3d())].cam;
  function placerVues() {
    const pl = places(), z = $('cadres'), pc = x => (x * 100).toFixed(3) + '%';
    pl.forEach((r, i) => { F[i].r = r; });
    [...z.querySelectorAll('.cadre')].forEach((c, i) => {
      const r = pl[i]; c.style.left = pc(r[0]); c.style.top = pc(r[1]); c.style.width = pc(r[2]); c.style.height = pc(r[3]);
      c.classList.toggle('actif', vues.n > 1 && i === vue.active);
    });
    for (const s of z.querySelectorAll('.sep')) {
      const k = s.dataset.sep;
      if (k === 'v') { s.style.left = pc(vues.fx); s.style.top = '0'; s.style.height = '100%'; }
      else if (k === 'h') { s.style.top = pc(vues.fy); s.style.left = vues.n === 3 ? pc(vues.fx) : '0'; s.style.width = vues.n === 3 ? pc(1 - vues.fx) : '100%'; }
      else { s.style.left = pc(vues.fx); s.style.top = pc(vues.fy); }
    }
    const k = i3d(), cu = $('cube'), bi = $('cubeIso');
    const large = k >= 0 && pl[k][2] * z.clientWidth >= 230 && pl[k][3] * z.clientHeight >= 170; // dans une petite fenêtre, le cube cacherait le menu de vue
    cu.style.display = bi.style.display = large ? '' : 'none';
    if (k >= 0) { const r = pl[k], d = pc(1 - r[0] - r[2]); cu.style.right = 'calc(' + d + ' + 16px)'; cu.style.top = 'calc(' + pc(r[1]) + ' + 14px)'; bi.style.right = 'calc(' + d + ' + 10px)'; bi.style.top = 'calc(' + pc(r[1]) + ' + 100px)'; }
    vue.demander();
  }
  function construireVues() {
    const z = $('cadres'); z.innerHTML = '';
    vue.fenetres = F.slice(0, vues.n); if (vue.active >= vues.n) vue.active = 0;
    for (let i = 0; i < vues.n; i++) {
      reglerVue(i);
      const c = el('div', 'cadre' + (vues.n === 1 ? ' seul' : '')), e = el('div', 'entete'), s = el('select');
      s.innerHTML = TYPES_VUE.map(([k, lib]) => '<option value="' + k + '">' + lib + '</option>').join(''); s.value = vues.types[i];
      s.title = 'Choisir la vue affichée dans cette fenêtre'; s.setAttribute('aria-label', 'Vue de la fenêtre ' + (i + 1));
      s.addEventListener('change', () => choisirVue(i, s.value));
      e.appendChild(s);
      if (vues.types[i] === 'section') {
        const d = el('div', 'coupe'), a = el('select'), g = el('input'), out = el('output'), k = vues.axe === 'x' ? 0 : 1, m = Math.round(reglages.plateau[k] / 2);
        a.innerHTML = '<option value="y">vue de face</option><option value="x">vue de côté</option>'; a.value = vues.axe; a.title = 'Sens du regard sur la coupe'; a.setAttribute('aria-label', 'Sens du regard sur la coupe');
        g.type = 'range'; g.min = -m; g.max = m; g.step = 1; vues.pos = Math.max(-m, Math.min(m, vues.pos)); g.value = vues.pos; g.title = 'Déplacer le plan de coupe'; g.setAttribute('aria-label', 'Position du plan de coupe');
        const montrer = () => { out.textContent = (k ? 'Y' : 'X') + ' = ' + nb(vues.pos, 0) + ' mm'; }; montrer();
        a.addEventListener('change', () => { vues.axe = a.value; vues.pos = 0; sauverVues(); construireVues(); app.majDecor(); });
        g.addEventListener('input', () => { vues.pos = +g.value; for (let j = 0; j < vues.n; j++) reglerVue(j); z.querySelectorAll('.coupe').forEach(x => { x.querySelector('input').value = vues.pos; x.querySelector('output').textContent = (k ? 'Y' : 'X') + ' = ' + nb(vues.pos, 0) + ' mm'; }); app.majDecor(); });
        g.addEventListener('change', sauverVues);
        d.append(a, g, out); e.appendChild(d);
      }
      c.appendChild(e); z.appendChild(c);
    }
    /* séparateurs : on les glisse pour redimensionner les fenêtres */
    const scene = z.parentNode;
    for (const k of vues.n === 1 ? [] : vues.n === 2 ? ['v'] : vues.n === 3 ? ['v', 'h'] : ['v', 'h', 'c']) {
      const s = el('div', 'sep ' + k); s.dataset.sep = k; s.title = 'Glisser pour redimensionner les fenêtres';
      s.addEventListener('pointerdown', ev => { ev.preventDefault(); s.setPointerCapture(ev.pointerId); s.classList.add('glisse'); });
      s.addEventListener('pointermove', ev => {
        if (!s.classList.contains('glisse')) return;
        const r = scene.getBoundingClientRect();
        if (k !== 'h') vues.fx = borne((ev.clientX - r.left) / r.width);
        if (k !== 'v') vues.fy = borne((ev.clientY - r.top) / r.height);
        placerVues();
      });
      const lacher = () => { if (s.classList.contains('glisse')) { s.classList.remove('glisse'); sauverVues(); } };
      s.addEventListener('pointerup', lacher); s.addEventListener('pointercancel', lacher);
      z.appendChild(s);
    }
    placerVues();
  }
  function choisirVue(i, t) { vues.types[i] = t; sauverVues(); construireVues(); app.majDecor(); ruban(); }
  function nbVues(n) { vues.n = n; sauverVues(); construireVues(); app.majDecor(); ruban(); }
  vue.surActive = () => { placerVues(); if (onglet === 'vue') ruban(); };
  window.addEventListener('resize', () => placerVues());
  vue.fenetres = F.slice(0, vues.n); for (let i = 0; i < 4; i++) reglerVue(i);
  /* contour de la pièce coupée par un plan perpendiculaire à l'axe k (0 = X, 1 = Y) */
  function couper(m, k, s) {
    const v = m.v, f = m.f, seg = [];
    for (let t = 0; t < f.length; t += 3) {
      const pts = [];
      for (let j = 0; j < 3; j++) {
        const a = f[t + j] * 3, b = f[t + (j + 1) % 3] * 3, da = v[a + k] - s, db = v[b + k] - s;
        if ((da < 0) !== (db < 0)) { const u = da / (da - db); pts.push(v[a] + (v[b] - v[a]) * u, v[a + 1] + (v[b + 1] - v[a + 1]) * u, v[a + 2] + (v[b + 2] - v[a + 2]) * u); }
      }
      if (pts.length === 6) seg.push(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5]);
    }
    return seg;
  }

  const obj = id => P.objets.find(o => o.id === id);
  /* la taille de l'élément dans SON repère : sa boîte d'origine, multipliée par l'échelle */
  function tailleBrute(o) {
    const c = cache(o); if (c.brut && c.brutSrc === c.local) return c.brut;
    const m = local(o), d = [0, 0, 0];
    if (m.v.length) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < m.v.length; i++) { const k = i % 3; if (m.v[i] < lo[k]) lo[k] = m.v[i]; if (m.v[i] > hi[k]) hi[k] = m.v[i]; }
      for (let k = 0; k < 3; k++) d[k] = hi[k] - lo[k]; }
    c.brut = d; c.brutSrc = c.local; return d;
  }
  const taille = o => { const b = tailleBrute(o), e = ECH(o); return [b[0] * e[0], b[1] * e[1], b[2] * e[2]]; };
  const selO = () => (sel !== null && obj(sel)) || null;
  function inst(o) {
    let i = insts.get(o.id);
    if (!i || i.etat !== o.etat) { i = Object.create(T[o.type].proto); i.etat = o.etat; insts.set(o.id, i); if (i.apresChargement) { try { i.apresChargement(); } catch (e) { /* état abîmé : la construction le dira */ } } }
    return i;
  }
  const cache = o => { let c = caches.get(o.id); if (!c) { c = {}; caches.set(o.id, c); } return c; };

  /* ---------- placer un élément : rotation (X, puis Y, puis Z) et translation ---------- */
  function mat(rot) {
    const [rx, ry, rz] = rot.map(a => a * Math.PI / 180), cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
  }
  /* Chaque élément porte une échelle o.ech = [x, y, z] (1 = taille d'origine). Elle s'applique
     AVANT la rotation : un point local p devient R · (ech ⊙ p) + pos. */
  const ECH = o => { const e = o.ech; return e && e.length === 3 ? e : [1, 1, 1]; };
  const versMonde = (o, q) => { const R = mat(o.rot), e = ECH(o), p = [q[0] * e[0], q[1] * e[1], q[2] * e[2]]; return [R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + o.pos[0], R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + o.pos[1], R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + o.pos[2]]; };
  const dirLocale = (o, d) => { const R = mat(o.rot), e = ECH(o); return [(R[0] * d[0] + R[3] * d[1] + R[6] * d[2]) / e[0], (R[1] * d[0] + R[4] * d[1] + R[7] * d[2]) / e[1], (R[2] * d[0] + R[5] * d[1] + R[8] * d[2]) / e[2]]; };
  const versLocal = (o, p) => dirLocale(o, V.sub(p, o.pos));
  const rayonLocal = (o, r) => ({ o: versLocal(o, r.o), d: dirLocale(o, r.d), avant: dirLocale(o, r.avant) });
  const segMonde = (o, seg) => { const s = new Array(seg.length); for (let i = 0; i < seg.length; i += 3) { const p = versMonde(o, [seg[i], seg[i + 1], seg[i + 2]]); s[i] = p[0]; s[i + 1] = p[1]; s[i + 2] = p[2]; } return s; };

  /* maillage d'un élément dans son repère, puis sur le plateau (gardés en mémoire tant que rien ne change) */
  function local(o, rapide) {
    /* une forme figée ou importée peut peser des dizaines de milliers de triangles : on ne la relit pas en entier à chaque geste */
    const c = cache(o), e = o.etat, k = T[o.type].proto.fige ? 'f' + e.v.length + ':' + e.f.length + ':' + (e.k || '') + ':' + (e.rev || 0) + ':' + e.v[0] + ':' + e.v[e.v.length - 1] + ':' + e.f[1] + ':' + e.f[e.f.length - 2] : JSON.stringify(e);
    if (c.cleE === k && c.local && (!c.estRapide || rapide)) return c.local;
    let m; try { m = inst(o).construire(!!rapide); } catch (e) { m = { v: [], f: [] }; }
    c.local = m; c.cleE = k; c.estRapide = !!rapide; return m;
  }
  function monde(o, rapide) {
    const m = local(o, rapide), c = cache(o), e = ECH(o), k = o.pos.join() + '|' + o.rot.join() + '|' + e.join();
    if (c.cleM === k && c.srcM === m) return c.monde;
    const R = mat(o.rot), n = m.v.length, v = new Array(n), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i += 3) {
      const x = m.v[i] * e[0], y = m.v[i + 1] * e[1], z = m.v[i + 2] * e[2];
      const a = R[0] * x + R[1] * y + R[2] * z + o.pos[0], b = R[3] * x + R[4] * y + R[5] * z + o.pos[1], d = R[6] * x + R[7] * y + R[8] * z + o.pos[2];
      v[i] = a; v[i + 1] = b; v[i + 2] = d;
      if (a < mn[0]) mn[0] = a; if (a > mx[0]) mx[0] = a; if (b < mn[1]) mn[1] = b; if (b > mx[1]) mx[1] = b; if (d < mn[2]) mn[2] = d; if (d > mx[2]) mx[2] = d;
    }
    c.monde = { v, f: m.f, lissage: m.lissage }; c.bb = n ? [mn, mx] : [o.pos.slice(), o.pos.slice()]; c.cleM = k; c.srcM = m; c.final = null;
    return c.monde;
  }
  const chevauche = (a, b) => a[0][0] < b[1][0] - 0.01 && b[0][0] < a[1][0] - 0.01 && a[0][1] < b[1][1] - 0.01 && b[0][1] < a[1][1] - 0.01 && a[0][2] < b[1][2] - 0.01 && b[0][2] < a[1][2] - 0.01;
  function polys(m) {
    const r = [], v = m.v, f = m.f, p = i => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]];
    for (let t = 0; t < f.length; t += 3) { const a = p(f[t]), b = p(f[t + 1]), c = p(f[t + 2]); if (V.len(V.cross(V.sub(b, a), V.sub(c, a))) > 1e-9) r.push(new C.Poly([a, b, c])); }
    return r;
  }
  /* un élément plein, une fois les perçages qui le touchent enlevés (opération booléenne) */
  function final(o, creux) {
    const c = cache(o), m = c.monde, cr = creux.filter(x => chevauche(cache(x).bb, c.bb));
    const k = cr.map(x => x.id + ':' + cache(x).cleE + cache(x).cleM).join(';');
    if (c.final && c.cleF === k && c.srcF === m) return c.final;
    let f = m; c.note = null;
    if (cr.length) {
      const nt = m.f.length / 3 + cr.reduce((s, x) => s + cache(x).monde.f.length / 3, 0);
      if (nt > LIMITE) c.note = 'Perçage non appliqué à « ' + o.nom + ' » : trop de triangles (' + Math.round(nt).toLocaleString('fr-FR') + '). Réduis les facettes, la finesse ou le niveau de subdivision.';
      else try {
        let p = polys(m); for (const x of cr) p = C.enlever(p, polys(cache(x).monde));
        f = C.maillage(p); f.lissage = m.lissage;
      } catch (e) { f = m; c.note = 'Perçage non appliqué à « ' + o.nom + ' » : le calcul n’a pas abouti.'; }
    }
    c.final = f; c.cleF = k; c.srcF = m; return f;
  }
  function aretes(m, angle, sansCalcul) {
    let a = aretesDe.get(m); if (!a) { a = {}; aretesDe.set(m, a); }
    if (!a[angle]) { if (sansCalcul) return null; a[angle] = M.aretesVives(m, angle); }
    return a[angle];
  }

  /* ---------- reconstruire la scène ---------- */
  function rendre(rapide) {
    enRapide = !!rapide;
    const vis = P.objets.filter(o => o.vis !== false);
    for (const o of vis) monde(o, rapide && o.id === sel);
    const creux = vis.filter(o => o.role === 'creux'), pleins = vis.filter(o => o.role !== 'creux');
    notes = []; parts = [];
    for (const o of pleins) { const m = rapide || enEdition(o) ? cache(o).monde : final(o, creux); parts.push({ o, m, dec: 0 }); if (!rapide && cache(o).note) notes.push(cache(o).note); }
    if (parts.length === 1) piece = { v: parts[0].m.v, f: parts[0].m.f }; // une seule pièce : pas de copie (elle peut compter 400 000 triangles)
    else {
      let nv = 0, nf = 0; for (const p of parts) { nv += p.m.v.length; nf += p.m.f.length; }
      const v = new Array(nv), f = new Array(nf); let iv = 0, jf = 0;
      for (const p of parts) { const b = iv / 3, mv = p.m.v, mf = p.m.f; p.dec = jf / 3; for (let i = 0; i < mv.length; i++) v[iv++] = mv[i]; for (let i = 0; i < mf.length; i++) f[jf++] = mf[i] + b; }
      piece = { v, f };
    }
    analyse = M.analyser(piece, { plateau: reglages.plateau, couche: reglages.couche, rapide });
    const a = analyse, pl = reglages.plateau;
    if (!a.vide) {
      if (a.min[0] < -pl[0] / 2 - 0.01 || a.max[0] > pl[0] / 2 + 0.01 || a.min[1] < -pl[1] / 2 - 0.01 || a.max[1] > pl[1] / 2 + 0.01 || a.max[2] > pl[2] + 0.01) a.horsPlateau = true;
      /* une face tournée vers le bas mais posée sur le dessus d'un autre élément n'est pas un surplomb
         (approximation : on compare avec la boîte englobante de l'autre élément) */
      if (parts.length > 1) for (const p of parts) {
        const autres = parts.filter(q => q !== p).map(q => cache(q.o).bb), mf = p.m.f, mv = p.m.v;
        for (let t = 0; t < mf.length / 3; t++) {
          if (!a.surplomb[p.dec + t]) continue;
          const i = mf[t * 3] * 3, j = mf[t * 3 + 1] * 3, k = mf[t * 3 + 2] * 3;
          const gx = (mv[i] + mv[j] + mv[k]) / 3, gy = (mv[i + 1] + mv[j + 1] + mv[k + 1]) / 3, gz = (mv[i + 2] + mv[j + 2] + mv[k + 2]) / 3;
          if (!autres.some(b => gx >= b[0][0] && gx <= b[1][0] && gy >= b[0][1] && gy <= b[1][1] && Math.abs(gz - b[1][2]) < 0.06)) continue;
          a.surplomb[p.dec + t] = 0;
          a.surplombAire -= V.len(V.cross([mv[j] - mv[i], mv[j + 1] - mv[i + 1], mv[j + 2] - mv[i + 2]], [mv[k] - mv[i], mv[k + 1] - mv[i + 1], mv[k + 2] - mv[i + 2]])) / 2;
        }
        a.surplombAire = Math.max(0, a.surplombAire);
      }
      if (!rapide) { // éléments pleins qui se touchent : un seul morceau ; qui se recouvrent : le trancheur les soudera
        const par = pleins.map((_, i) => i), rac = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
        const touche = (x, y) => [0, 1, 2].every(k => x[0][k] <= y[1][k] + 0.05 && y[0][k] <= x[1][k] + 0.05);
        a.recouvre = 0;
        for (let i = 0; i < pleins.length; i++) for (let j = i + 1; j < pleins.length; j++) {
          const x = cache(pleins[i]).bb, y = cache(pleins[j]).bb;
          if (touche(x, y)) par[rac(i)] = rac(j);
          if (chevauche(x, y)) {
            /* une vis et un écrou du même filetage s'emboîtent sans se toucher (le jeu les sépare) : ce n'est pas un recouvrement */
            const p1 = pleins[i], p2 = pleins[j], paire = [p1.type, p2.type].sort().join();
            if (paire === 'ecrou,vis') {
              const A = p1.etat, B = p2.etat, filet = x => 'M' + String(+x.d).replace('.', ',') + ' × ' + String(+x.pas).replace('.', ',') + (x.gauche ? ' LH' : '');
              if (+A.d === +B.d && +A.pas === +B.pas && !!A.gauche === !!B.gauche) continue;
              const ec = p1.type === 'ecrou' ? p1 : p2, vi = ec === p1 ? p2 : p1;
              notes.push('« ' + ec.nom + ' » (' + filet(ec.etat) + ') ne se visse pas sur « ' + vi.nom + ' » (' + filet(vi.etat) + ') : il faut le même diamètre, le même pas et le même sens de filet.');
            }
            a.recouvre++;
          }
        }
        a.assembles = pleins.length - new Set(pleins.map((_, i) => rac(i))).size;
        a.pieces = Math.max(1, a.pieces - a.assembles);
      }
    }
    const morceaux = []; let n = 0; const voir = reglages.surplombs, s = a.surplomb;
    for (const p of parts) {
      const base = COULEURS[(p.o.coul || 0) % COULEURS.length], col = p.o.id === sel ? teinte(base) : base, dec = p.dec;
      /* Pendant qu'on glisse un élément, sa forme ne change pas : on reprend ses triangles déjà préparés et on les décale,
         au lieu de tout recalculer (indispensable pour une grosse pièce importée). */
      const ted = ED && ED.teinte(p.o), c = cache(p.o), cle = p.o.rot.join() + '|' + (p.o.coul || 0) + '|' + (p.o.id === sel) + '|' + voir + (ted ? '|e' + ED.version : ''), g = c.tamp; let t;
      if (rapide && g && g.src === c.local && g.cle === cle && g.t.P.length === p.m.f.length * 3) {
        const dx = p.o.pos[0] - g.pos[0], dy = p.o.pos[1] - g.pos[1], dz = p.o.pos[2] - g.pos[2], A = g.t.P, B = new Float32Array(A.length);
        for (let i = 0; i < A.length; i += 3) { B[i] = A[i] + dx; B[i + 1] = A[i + 1] + dy; B[i + 2] = A[i + 2] + dz; }
        t = { P: B, N: g.t.N, C: g.t.C };
      } else {
        t = M.tampons(p.m, p.m.lissage || 0, i => voir && s[dec + i] ? ROUGE : (ted && ted(i)) || col);
        c.tamp = p.m === c.monde ? { src: c.local, cle, t, pos: p.o.pos.slice() } : null; // un élément percé n'a plus la même forme : pas de reprise
      }
      morceaux.push(t); n += t.P.length;
    }
    const PP = new Float32Array(n), NN = new Float32Array(n), CC = new Float32Array(n); let k = 0;
    for (const t of morceaux) { PP.set(t.P, k); NN.set(t.N, k); CC.set(t.C, k); k += t.P.length; }
    vue.faces = reglages.style !== 'filaire'; vue.maillage(PP, NN, CC);
    groupesAretes = [];
    if (reglages.style !== 'ombre') {
      const fil = reglages.style === 'filaire';
      for (const p of parts) { if (enEdition(p.o)) continue; const ar = aretes(p.m, fil ? 1 : 30, rapide); if (ar) groupesAretes.push({ seg: ar, c: [0.1, 0.13, 0.16, fil ? 0.9 : 0.7] }); }
    }
    if (tranche !== null) tranche = Math.min(tranche, Math.max(1, a.couches));
    app.majDecor(); afficherAnalyse();
  }
  app.maj = function (rapide) {
    rendre(!!rapide);
    for (const r of rafr) r();
    const o = selO(); if (o) { const i = inst(o); if (i.apresMaj) i.apresMaj(); }
  };

  const boite = (a, b) => {
    const s = [], c = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) s.push(...c[i], ...c[j]);
    return s;
  };
  const poigneesObjet = o => {
    const bb = cache(o).bb, cx = (bb[0][0] + bb[1][0]) / 2, cy = (bb[0][1] + bb[1][1]) / 2, a = o.rot[2] * Math.PI / 180;
    const R = Math.max(bb[1][0] - bb[0][0], bb[1][1] - bb[0][1]) / 2 + 14;
    return { xy: [cx, bb[0][1] - 10, bb[0][2]], z: [cx, cy, bb[1][2] + 12], r: [o.pos[0] + R * Math.cos(a), o.pos[1] + R * Math.sin(a), bb[0][2]], haut: [cx, cy, bb[1][2]] };
  };
  const assembler = groupes => {
    let n = 0; for (const g of groupes) n += g.seg.length / 3;
    const A = new Float32Array(n * 3), B = new Float32Array(n * 4); let k = 0;
    for (const g of groupes) { A.set(g.seg, k * 3); for (let i = 0; i < g.seg.length / 3; i++) B.set(g.c, (k + i) * 4); k += g.seg.length / 3; }
    return [A, B];
  };
  /* le laboratoire dessine lui-même : des triangles déjà préparés (repère de la pièce), placés par R (3 × 3) et t */
  app.peindre = function (items, deco) {
    let n = 0; for (const it of items) n += it.P.length;
    const PP = new Float32Array(n), NN = new Float32Array(n), CC = new Float32Array(n); let k = 0;
    for (const it of items) {
      const A = it.P, B = it.N, R = it.R, t = it.t || [0, 0, 0];
      if (!R) { if (it.t) for (let i = 0; i < A.length; i += 3) { PP[k + i] = A[i] + t[0]; PP[k + i + 1] = A[i + 1] + t[1]; PP[k + i + 2] = A[i + 2] + t[2]; } else PP.set(A, k); NN.set(B, k); }
      else for (let i = 0; i < A.length; i += 3) {
        const x = A[i], y = A[i + 1], z = A[i + 2], a = B[i], b = B[i + 1], c = B[i + 2];
        PP[k + i] = R[0] * x + R[1] * y + R[2] * z + t[0]; PP[k + i + 1] = R[3] * x + R[4] * y + R[5] * z + t[1]; PP[k + i + 2] = R[6] * x + R[7] * y + R[8] * z + t[2];
        NN[k + i] = R[0] * a + R[1] * b + R[2] * c; NN[k + i + 1] = R[3] * a + R[4] * b + R[5] * c; NN[k + i + 2] = R[6] * a + R[7] * b + R[8] * c;
      }
      CC.set(it.C, k); k += A.length;
    }
    vue.faces = reglages.style !== 'filaire'; vue.maillage(PP, NN, CC); vue.coupe = null;
    /* ce qui est dessiné, pour cadrer la vue (touche F) */
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], prendre = A => { for (let i = 0; i < A.length; i++) { const j = i % 3; if (A[i] < lo[j]) lo[j] = A[i]; if (A[i] > hi[j]) hi[j] = A[i]; } };
    prendre(PP); for (const g of deco.fant || []) prendre(g.seg);
    cadreLabo = lo[0] <= hi[0] ? [lo, hi] : null;
    vue.traits(...assembler(deco.fant || [])); vue.traitsFins(...assembler(deco.fins || [])); vue.definirPoignees(deco.poig || []); vue.pointsFins(deco.pts || []);
  };
  app.majDecor = function () {
    if (ED) ED.controle();
    if (enLabo()) { LAB.redessiner(); return; }
    const fant = [], poig = [], pts = []; let fins = groupesAretes.slice();
    if (reglages.defauts) for (const x of P.objets) { // arêtes fautives des pièces importées ou fusionnées : ouvertes en rouge, en trop en violet, à l'envers en orange
      const m = x.vis !== false && T[x.type].proto.fige && cache(x).monde; if (!m) continue;
      let d = defautsDe.get(m); if (!d) { if (enRapide) continue; d = R.diagnostic(m); defautsDe.set(m, d); }
      /* un trait de 1 pixel se voit mal : on pose aussi une pastille au milieu de chaque arête fautive (non cliquable) */
      const marquer = (seg, coul) => {
        if (!seg.length) return;
        fant.push({ seg, c: coul });
        const pas = Math.max(1, Math.round(seg.length / 6 / 1500));   // au plus 1 500 pastilles par sorte
        for (let i = 0; i < seg.length; i += 6 * pas) poig.push({ id: '__d', fixe: true, t: 9, c: coul, p: [(seg[i] + seg[i + 3]) / 2, (seg[i + 1] + seg[i + 4]) / 2, (seg[i + 2] + seg[i + 5]) / 2] });
      };
      marquer(d.segOuvertes, [0.86, 0.1, 0.1, 1]);
      marquer(d.segMultiples, [0.55, 0.15, 0.75, 1]);
      marquer(d.segRetournees, [0.95, 0.5, 0.05, 1]);
    }
    const o = selO();
    for (const x of P.objets) if (x.vis !== false && x.role === 'creux' && cache(x).monde) fant.push({ seg: aretes(cache(x).monde, 25), c: x.id === sel ? ORANGE : [0.04, 0.42, 0.49, 0.75] });
    if (enEdition(o)) { // mode Édition : la cage, les éléments choisis, les aperçus ; pas de poignées d'objet
      const d = ED.decor() || {};
      for (const g of d.fantomes || []) fant.push({ seg: segMonde(o, g.seg), c: g.c });
      for (const g of d.fins || []) fins.push({ seg: segMonde(o, g.seg), c: g.c });
      for (const p of d.poignees || []) poig.push(Object.assign({}, p, { p: versMonde(o, p.p) }));
      for (const p of d.points || []) pts.push({ p: versMonde(o, p.p), c: p.c, t: p.t });
    } else if (o && o.vis !== false && cache(o).bb) {
      const i = inst(o), d = i.decor ? i.decor() : {}, bb = cache(o).bb, h = poigneesObjet(o);
      for (const g of d.fantomes || []) fant.push({ seg: segMonde(o, g.seg), c: g.c });
      for (const g of d.fins || []) fins.push({ seg: segMonde(o, g.seg), c: g.c });
      for (const p of d.poignees || []) poig.push(Object.assign({}, p, { p: versMonde(o, p.p) }));
      fant.push({ seg: boite(bb[0], bb[1]), c: [0.76, 0.25, 0.05, 0.55] });
      fant.push({ seg: [...h.haut, ...h.z, o.pos[0], o.pos[1], bb[0][2], ...h.r, h.xy[0], bb[0][1], bb[0][2], ...h.xy], c: [0.2, 0.25, 0.3, 0.5] });
      poig.push({ id: '__xy', p: h.xy, c: [0.14, 0.23, 0.37, 1], t: 17 }, { id: '__z', p: h.z, c: [0.17, 0.48, 0.24, 1], t: 15 }, { id: '__r', p: h.r, c: [0.49, 0.25, 0.6, 1], t: 15 });
    }
    if (enScu()) { const d = SCU.decor(); for (const g of d.fant || []) fant.push(g); }
    if (enEsq()) { const d = ESQ.decor(); for (const g of d.fant || []) fant.push(g); for (const g of d.fins || []) fins.push(g); for (const q of d.poig || []) poig.push(q); }
    if (reglages.boite && analyse && !analyse.vide) {
      fant.push({ seg: boite(analyse.min, analyse.max), c: [0.04, 0.42, 0.49, 0.9] });
      fins.push({ seg: cotes(analyse.min, analyse.max), c: [0.04, 0.42, 0.49, 0.85] });
    }
    if (mesure && mesure.a) {
      const b = mesure.b || mesure.survol, c = [0.85, 0.3, 0.05, 1];
      poig.push({ id: '__m1', fixe: true, p: mesure.a, c, t: 13 });
      if (b) {
        poig.push({ id: '__m2', fixe: true, p: b, c, t: 13 });
        fant.push({ seg: [...mesure.a, ...b], c });
        const a = mesure.a, c1 = [b[0], a[1], a[2]], c2 = [b[0], b[1], a[2]];     // l'escalier des trois écarts
        fins.push({ seg: [...a, ...c1, ...c1, ...c2, ...c2, ...b], c: [0.85, 0.3, 0.05, 0.45] });
      }
    }
    if (outil && fantome) { const [x, y, z] = fantome; fant.push({ seg: [x - 15, y - 15, z, x + 15, y - 15, z, x + 15, y - 15, z, x + 15, y + 15, z, x + 15, y + 15, z, x - 15, y + 15, z, x - 15, y + 15, z, x - 15, y - 15, z, x, y, z, x, y, z + 25], c: ORANGE }); }
    if (tranche !== null && analyse && !analyse.vide) {
      const z = analyse.min[2] + tranche * reglages.couche - 1e-3;
      vue.coupe = z; fant.push({ seg: M.trancher(piece, z), c: [0.76, 0.15, 0.05, 1] });
      fins = fins.map(g => { const s = []; for (let i = 0; i < g.seg.length; i += 6) if (Math.max(g.seg[i + 2], g.seg[i + 5]) <= z + 1e-3) s.push(g.seg[i], g.seg[i + 1], g.seg[i + 2], g.seg[i + 3], g.seg[i + 4], g.seg[i + 5]); return { seg: s, c: g.c }; });
    } else vue.coupe = null;
    if (sectionVisible()) { // trait de coupe sur le plateau (avec le sens du regard) et contour de la matière coupée
      const k = vues.axe === 'x' ? 0 : 1, L = reglages.plateau[1 - k] / 2, s = vues.pos, d = k ? 1 : -1, pt = (a, b) => k ? [a, b, 0] : [b, a, 0], tr = [];
      tr.push(...pt(-L, s), ...pt(L, s));
      for (const a of [-L, L]) tr.push(...pt(a, s), ...pt(a, s + 14 * d), ...pt(a, s + 14 * d), ...pt(a - 3.5, s + 8 * d), ...pt(a, s + 14 * d), ...pt(a + 3.5, s + 8 * d));
      fant.push({ seg: tr, c: [0.14, 0.23, 0.37, 0.95] });
      if (analyse && !analyse.vide) fant.push({ seg: couper(piece, k, s + 1e-3), c: [0.14, 0.23, 0.37, 1] });
    }
    vue.traits(...assembler(fant)); vue.traitsFins(...assembler(fins)); vue.definirPoignees(poig); vue.pointsFins(pts);
  };
  app.cadrer = function (selection) {
    const o = selection && selO(), cad = (a, b) => { for (const f of F) vue.cadrer(a, b, f); }; // les quatre fenêtres, même celles qui ne sont pas affichées
    if (enLabo() && cadreLabo) cad(cadreLabo[0], cadreLabo[1]);
    else if (o && cache(o).bb) cad(cache(o).bb[0], cache(o).bb[1]);
    else if (analyse && !analyse.vide) cad(analyse.min, analyse.max);
    else cad([-60, -60, 0], [60, 60, 60]);
  };

  /* ---------- valider un geste : annulation, sauvegarde, contrôle complet ---------- */
  app.valider = function (remplacer) {
    const j = JSON.stringify(P);
    if (j !== dernier) {
      if (!remplacer) { annul.push(dernier); if (annul.length > 40) annul.shift(); retab = []; }
      /* avec une grosse pièce importée, chaque état pèse plusieurs Mo : on garde moins de retours en arrière */
      let poids = 0; for (const a of annul) poids += a.length; while (poids > 60e6 && annul.length > 2) poids -= annul.shift().length;
      dernier = j; ecrire('projet', j); }
    app.maj(false); majArbre(); majEtat(); ruban();
    if (enLabo()) LAB.recommencer();   // le projet a changé (pièce masquée, dupliquée…) : l'expérience repart avec lui
  };
  function remettre(j) { P = JSON.parse(j); dernier = j; ecrire('projet', j); insts.clear(); caches.clear(); if (!selO()) sel = null; if (ED) ED.apresAnnuler(); tout(); if (enLabo()) LAB.recommencer(); }
  function annuler() { if (annul.length) { retab.push(dernier); remettre(annul.pop()); } }
  function retablir() { if (retab.length) { annul.push(dernier); remettre(retab.pop()); } }
  function tout() { app.maj(false); app.panneau(); majArbre(); majEtat(); ruban(); }
  function installer(p, cadrer) { if (ED) ED.sortir(true); if (LAB) LAB.fermer(true); P = p; insts.clear(); caches.clear(); sel = null; outil = null; tranche = null; annul = []; retab = []; dernier = JSON.stringify(P); ecrire('projet', dernier); tout(); if (cadrer) app.cadrer(); }

  /* ---------- éléments ---------- */
  function creer(type, pos) {
    const t = T[type], n = P.objets.filter(o => o.type === type).length + 1;
    const o = { id: ++P.n, nom: t.nom + ' ' + n, type, etat: t.proto.defaut(), pos: pos || [0, 0, 0], rot: [0, 0, 0], ech: [1, 1, 1], role: 'plein', vis: true, coul: P.objets.length % COULEURS.length };
    P.objets.push(o); return o;
  }
  function selectionner(id) { if (ED && ED.actif && id !== ED.id) ED.sortir(true); sel = id; if (enLabo()) { majArbre(); if (!LAB.marche) LAB.recommencer(); return; } app.maj(false); app.panneau(); majArbre(); majEtat(); ruban(); }
  function poserSurPlateau(o) { monde(o); o.pos[2] = Math.round((o.pos[2] - cache(o).bb[0][2]) * 100) / 100; }
  /* ---------- mesurer : deux points dans la vue, la distance et les écarts ---------- */
  let mesure = null;                       // { a, b, survol } en mm, ou null quand l'outil n'est pas pris
  function prendreMesure(on) {
    if (on) { outil = null; fantome = null; if (ED && ED.actif) ED.sortir(true); if (enLabo()) LAB.fermer(); mesure = mesure || { a: null, b: null }; }
    else mesure = null;
    $('vue').style.cursor = on ? 'crosshair' : 'default';
    majEtat(); ruban(); app.majDecor(); app.panneau();
  }
  /* le point visé, accroché au sommet le plus proche de la facette touchée (sinon : le point cliqué, ou le plateau) */
  function pointMesure(r) {
    const h = viser(r);
    if (h) {
      const m = cache(h.o).monde, f = m.f, v = m.v, i = h.tri * 3;
      let best = null, cote = 0;
      for (let k = 0; k < 3; k++) {
        const j = f[i + k] * 3, q = [v[j], v[j + 1], v[j + 2]], d = V.len(V.sub(q, h.p));
        if (!best || d < best.d) best = { q, d };
        const b = f[i + (k + 1) % 3] * 3;
        cote = Math.max(cote, Math.hypot(v[b] - v[j], v[b + 1] - v[j + 1], v[b + 2] - v[j + 2]));
      }
      const pris = best.d < Math.max(0.6, 0.3 * cote);
      return { p: pris ? best.q : h.p, accroche: pris };
    }
    const p = M.rayonPlan(r, [0, 0, 0], [0, 0, 1]);
    return p && r.d[2] < 0 ? { p, accroche: false } : null;
  }
  function mesureInfo() {
    if (!mesure || !mesure.a || !mesure.b) return null;
    const d = V.sub(mesure.b, mesure.a);
    return { d: V.len(d), dx: Math.abs(d[0]), dy: Math.abs(d[1]), dz: Math.abs(d[2]), plat: Math.hypot(d[0], d[1]) };
  }
  /* les trois cotes d'une boîte, avec leurs traits de rappel */
  function cotes(a, b) {
    const e = Math.max(4, 0.06 * Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2])), s = [], t = e * 0.35;
    const ligne = (p, q, u) => { s.push(...p, ...q); for (const x of [p, q]) s.push(x[0] - u[0] * t, x[1] - u[1] * t, x[2] - u[2] * t, x[0] + u[0] * t, x[1] + u[1] * t, x[2] + u[2] * t); };
    ligne([a[0], b[1] + e, a[2]], [b[0], b[1] + e, a[2]], [0, 0, 1]);                       // la largeur
    ligne([b[0] + e, a[1], a[2]], [b[0] + e, b[1], a[2]], [0, 0, 1]);                       // la profondeur
    ligne([b[0] + e, b[1] + e, a[2]], [b[0] + e, b[1] + e, b[2]], [1, 0, 0]);               // la hauteur
    s.push(a[0], b[1], a[2], a[0], b[1] + e, a[2], b[0], b[1], a[2], b[0], b[1] + e, a[2]);
    s.push(b[0], a[1], a[2], b[0] + e, a[1], a[2], b[0], b[1], a[2], b[0] + e, b[1], a[2]);
    s.push(b[0], b[1], b[2], b[0] + e, b[1] + e, b[2]);
    return s;
  }
  /* ---------- presse-papiers : couper, copier, coller, dupliquer ---------- */
  let presse = null;
  function copier(couper) {
    const o = selO(); if (!o) return dire('Choisis d’abord un élément.', true);
    presse = copie(o); delete presse.id;
    if (couper) { commande('supprimer'); dire('« ' + o.nom + ' » coupé. Ctrl + V pour le coller.'); }
    else dire('« ' + o.nom + ' » copié. Ctrl + V pour le coller.');
    ruban();
  }
  function coller() {
    if (!presse) return dire('Le presse-papiers est vide : copie d’abord un élément (Ctrl + C).', true);
    if (P.objets.length >= LIMITE_OBJETS) return dire('Trop d’éléments dans le projet.', true);
    const c = copie(presse); c.id = ++P.n;
    c.nom = c.nom.replace(/ \(copie( \d+)?\)$/, '') + ' (copie)';
    const n = P.objets.filter(x => x.nom.indexOf(c.nom) === 0).length; if (n) c.nom = c.nom.replace(/\)$/, ' ' + (n + 1) + ')');
    c.pos = [c.pos[0] + 10, c.pos[1] + 10, c.pos[2]];
    P.objets.push(c); sel = c.id; app.valider(); app.panneau(); dire('Collé : « ' + c.nom + ' ».');
  }
  /* ---------- l'échelle ---------- */
  function mettreEchelle(o, k, axe) {
    const e = ECH(o).slice();
    if (axe === undefined) for (let i = 0; i < 3; i++) e[i] = Math.min(50, Math.max(0.02, e[i] * k));
    else e[axe] = Math.min(50, Math.max(0.02, e[axe] * k));
    o.ech = e.map(x => Math.round(x * 10000) / 10000);
    monde(o); if (cache(o).bb[0][2] < 0) poserSurPlateau(o);
  }
  function prendreOutil(type) { outil = type; fantome = null; $('vue').style.cursor = type ? 'crosshair' : 'default'; majEtat(); ruban(); app.majDecor(); }
  const COMMANDES = {
    dupliquer(o) { const c = copie(o); c.id = ++P.n; c.nom = o.nom + ' (copie)'; c.pos[0] += 10; c.pos[1] += 10; P.objets.push(c); sel = c.id; },
    supprimer(o) { P.objets = P.objets.filter(x => x !== o); sel = null; },
    plein(o) { o.role = 'plein'; },
    creux(o) { o.role = 'creux'; },
    poser(o) { poserSurPlateau(o); },
    centrer(o) { monde(o); const bb = cache(o).bb; o.pos[0] = Math.round(o.pos[0] - (bb[0][0] + bb[1][0]) / 2); o.pos[1] = Math.round(o.pos[1] - (bb[0][1] + bb[1][1]) / 2); },
    tourner(o) { o.rot[2] = (o.rot[2] + 90) % 360; },
    agrandir(o) { mettreEchelle(o, 1.1); },
    reduire(o) { mettreEchelle(o, 1 / 1.1); },
    tailleOrigine(o) { o.ech = [1, 1, 1]; monde(o); if (cache(o).bb[0][2] < 0) poserSurPlateau(o); },
    coucher(o) { o.rot[0] = (o.rot[0] + 90) % 360; poserSurPlateau(o); },
    masquer(o) { o.vis = false; },
    afficherTout() { for (const o of P.objets) o.vis = true; },
    fusionner() {
      const vis = P.objets.filter(o => o.vis !== false), pleins = vis.filter(o => o.role !== 'creux'), creux = vis.filter(o => o.role === 'creux');
      if (!pleins.length) return dire('Rien à fusionner : il faut au moins un élément plein visible.', true);
      const nt = vis.reduce((s, o) => s + monde(o).f.length / 3, 0);
      if (nt > LIMITE) return dire('Fusion impossible : trop de triangles (' + Math.round(nt).toLocaleString('fr-FR') + ', limite ' + LIMITE.toLocaleString('fr-FR') + '). Réduis les facettes ou la finesse.', true);
      let m;
      try {
        let p = polys(monde(pleins[0]));
        for (const o of pleins.slice(1)) p = C.unir(p, polys(monde(o)));
        for (const o of creux) p = C.enlever(p, polys(monde(o)));
        m = C.maillage(p);
      } catch (e) { return dire('La fusion n’a pas abouti.', true); }
      if (!m.f.length || !M.analyser(m, {}).etanche) return dire('La fusion donnerait un maillage qui n’est pas étanche : elle est abandonnée.', true);
      P.objets = P.objets.filter(o => !vis.includes(o));
      const o = creer('fige'); o.nom = 'Fusion ' + P.n; o.etat = { v: m.v.map(x => Math.round(x * 1e4) / 1e4), f: Array.from(m.f) }; o.coul = pleins[0].coul; sel = o.id;
      dire('Éléments fusionnés en un seul maillage (' + (m.f.length / 3) + ' triangles).');
    }
  };
  function commande(nom) {
    const o = selO(); if (!o && !['afficherTout', 'fusionner'].includes(nom)) return;
    COMMANDES[nom](o); app.valider(); app.panneau();
  }

  /* ---------- briques de la fenêtre Propriétés (les mêmes que dans Model Educ) ---------- */
  const ui = {
    nb,
    titre: (p, t) => p.appendChild(el('h4', '', t)),
    note: (p, h) => p.appendChild(el('p', 'note', h)),
    aide: (p, h) => p.appendChild(el('p', 'aide', h)),
    info: (p, h) => p.appendChild(el('div', 'info', h)),
    bloc: (p, cls) => p.appendChild(el('div', cls)),
    curseur(p, o) {
      const d = el('div', 'curseur'), tete = el('div', 'tete'), out = el('output'), inp = el('input'), decimales = o.pas < 1 ? (o.pas < 0.1 ? 2 : 1) : 0;
      tete.append(el('label', '', o.nom), out);
      inp.type = 'range'; inp.min = o.min; inp.max = o.max; inp.step = o.pas; inp.setAttribute('aria-label', o.nom);
      const montrer = () => { inp.value = o.obj[o.cle]; out.textContent = nb(o.obj[o.cle], decimales) + (o.unite ? ' ' + o.unite : ''); };
      montrer(); rafr.push(montrer);
      inp.addEventListener('input', () => { o.obj[o.cle] = +inp.value; montrer(); if (!o.sansMaj) app.maj(true); });
      inp.addEventListener('change', () => { o.obj[o.cle] = +inp.value; if (o.apres) o.apres(); app.valider(); if (o.refaire) app.panneau(); });
      d.append(tete, inp); p.appendChild(d);
      if (o.aide) ui.aide(p, o.aide);
    },
    choix(p, o) {
      const d = el('div', 'choix'), r = el('div', 'rangee'); d.append(el('div', 'nom', o.nom), r);
      for (const [val, lib] of o.options) {
        const b = el('button', String(o.obj[o.cle]) === String(val) ? 'actif' : '', lib); b.type = 'button';
        b.addEventListener('click', () => { o.obj[o.cle] = val; app.valider(); if (o.apres) o.apres(); app.panneau(); });
        r.appendChild(b);
      }
      p.appendChild(d);
      if (o.aide) ui.aide(p, o.aide);
    },
    boutons(p, liste) {
      const r = el('div', 'rangee');
      for (const [lib, fn, opt] of liste) {
        const b = el('button', opt ? ['fort', 'actif', 'danger', 'large'].filter(k => opt[k]).join(' ') : '', lib); b.type = 'button';
        if (opt && opt.inactif) b.disabled = true;
        b.addEventListener('click', fn); r.appendChild(b);
      }
      p.appendChild(r);
    },
    case(p, o) {
      const l = el('label', 'case'), c = el('input'); c.type = 'checkbox'; c.checked = !!o.obj[o.cle]; c.disabled = !!o.fige;
      c.addEventListener('change', () => { o.obj[o.cle] = c.checked ? 1 : 0; app.valider(); });
      l.append(c, el('span', '', o.nom)); p.appendChild(l);
    }
  };

  /* ---------- fenêtre Propriétés ---------- */
  function bloc(p, cle, titre, cls) {
    const d = el('details', 'bloc' + (cls ? ' ' + cls : '')), s = el('summary'); s.textContent = titre;
    d.open = ouverts[cle] !== false; d.addEventListener('toggle', () => { ouverts[cle] = d.open; });
    const c = el('div', 'dedans'); d.append(s, c); p.appendChild(d); return c;
  }
  let idChamp = 0;
  function ligne(g, nom, champ) { const id = 'ch' + (++idChamp), l = el('label'); l.textContent = nom; l.htmlFor = id; champ.id = id; g.append(l, champ); return champ; }
  function nombre(val, pas, apres) { const i = el('input'); i.type = 'number'; i.step = pas; i.value = val; i.addEventListener('change', () => { const x = parseFloat(i.value); if (isFinite(x)) apres(x); else i.value = val; }); return i; }
  app.panneau = function () {
    if (ED) ED.controle();
    const p = $('proprietes'), haut = p.scrollTop; p.innerHTML = ''; rafr = [];
    const o = selO();
    if (enScu()) { $('propSous').textContent = 'sculpture'; SCU.panneau(p, ui, bloc); p.scrollTop = haut; return; }
    if (enEsq()) { $('propSous').textContent = 'esquisse'; ESQ.panneau(p, ui, bloc); p.scrollTop = haut; return; }
    if (enLabo()) { $('propSous').textContent = 'laboratoire'; LAB.panneau(p, ui, bloc); p.scrollTop = haut; return; }
    if (mesure) {
      const b = bloc(p, 'mesure', 'Mesure', 'forme'), i = mesureInfo();
      ui.note(b, 'Clique <b>deux points</b> dans la vue. Le point s’<b>accroche au sommet</b> le plus proche de la facette visée ; sinon il se pose à l’endroit cliqué, ou sur le plateau.');
      if (i) ui.info(b, 'Distance : <b>' + nb(i.d, 2) + ' mm</b><br>Écart X ' + nb(i.dx, 2) + ' · Y ' + nb(i.dy, 2) + ' · Z ' + nb(i.dz, 2) + ' mm<br>Distance à plat (X-Y) : ' + nb(i.plat, 2) + ' mm');
      else ui.aide(b, mesure.a ? 'Premier point posé. Clique le second.' : 'Clique le premier point.');
      ui.boutons(b, [['Nouvelle mesure', () => { mesure = { a: null, b: null }; app.majDecor(); majEtat(); app.panneau(); }, { inactif: !mesure.a }], ['Quitter · Échap', () => prendreMesure(false)]]);
    }
    if (!o) {
      $('propSous').textContent = 'projet';
      const g = el('div', 'grille'); bloc(p, 'projet', 'Projet').appendChild(g);
      const n = el('input'); n.type = 'text'; n.maxLength = 60; n.value = P.nom; n.addEventListener('change', () => { P.nom = n.value.trim() || 'Sans titre'; app.valider(); }); ligne(g, 'Nom', n);
      const v = el('span', 'valeur'); v.textContent = P.objets.length + ' élément' + (P.objets.length > 1 ? 's' : ''); ligne(g, 'Contenu', v);
      const pl = el('span', 'valeur'); pl.textContent = reglages.plateau.join(' × ') + ' mm'; ligne(g, 'Plateau', pl);
      const b = bloc(p, 'debut', 'Pour commencer', 'forme');
      b.appendChild(el('p', 'note', 'Aucun élément n’est sélectionné. Dans l’onglet <b>Créer</b>, choisis un outil puis clique sur le plateau. Clique ensuite un élément pour voir ses propriétés ici.'));
      ui.boutons(b, [['Changer d’imprimante…', () => ouvrirFenetre('fenImprimante')]]);
    } else {
      const t = T[o.type]; $('propSous').textContent = t.nom;
      const g = el('div', 'grille'); bloc(p, 'identite', 'Sélection — ' + t.nom).appendChild(g);
      const n = el('input'); n.type = 'text'; n.maxLength = 40; n.value = o.nom; n.addEventListener('change', () => { o.nom = n.value.trim() || t.nom; app.valider(); }); ligne(g, 'Nom', n);
      const me = el('span', 'valeur'); me.textContent = t.methode; ligne(g, 'Méthode', me);
      const r = el('select'); r.innerHTML = '<option value="plein">Plein (ajoute de la matière)</option><option value="creux">Perçage (enlève de la matière)</option>'; r.value = o.role === 'creux' ? 'creux' : 'plein';
      r.addEventListener('change', () => { o.role = r.value; app.valider(); }); ligne(g, 'Rôle', r);
      const pa = el('div', 'pastilles');
      COULEURS.forEach((c, i) => { const b = el('button', (o.coul || 0) === i ? 'actif' : ''); b.type = 'button'; b.style.background = 'rgb(' + c.map(x => Math.round(x * 255)).join(',') + ')'; b.setAttribute('aria-label', 'Couleur ' + (i + 1)); b.addEventListener('click', () => { o.coul = i; app.valider(); app.panneau(); }); pa.appendChild(b); });
      const lc = el('label'); lc.textContent = 'Couleur'; g.append(lc, pa);

      if (enEdition(o)) { ED.panneau(p, ui, bloc); p.scrollTop = haut; return; }
      const g2 = el('div', 'grille'), bp = bloc(p, 'position', 'Position sur le plateau'); bp.appendChild(g2);
      const trio = (nom, tab, pas, apres) => {
        const d = el('div', 'trois'), champs = [];
        ['X', 'Y', 'Z'].forEach((axe, k) => { const l = el('label'), i = nombre(tab[k], pas, x => { tab[k] = x; if (apres) apres(); app.valider(); app.panneau(); }); i.setAttribute('aria-label', nom + ' ' + axe); l.append(axe, i); d.appendChild(l); champs.push(i); });
        const l = el('label'); l.textContent = nom; g2.append(l, d);
        rafr.push(() => champs.forEach((i, k) => { if (document.activeElement !== i) i.value = Math.round(tab[k] * 100) / 100; }));
      };
      trio('Position (mm)', o.pos, 1);
      trio('Rotation (°)', o.rot, 5, () => { monde(o); if (cache(o).bb[0][2] < 0) poserSurPlateau(o); });
      ui.boutons(bp, [['Poser sur le plateau', () => commande('poser')], ['Centrer', () => commande('centrer')]]);
      ui.aide(bp, 'Dans la vue : poignée bleue = déplacer, verte = monter, violette = tourner. Au clavier : les <b>flèches</b> déplacent de 1 mm (10 mm avec Maj, 0,1 mm avec Ctrl), <b>Page haut</b> et <b>Page bas</b> montent et descendent.');

      /* ---- Taille : l'échelle, lisible en millimètres ---- */
      const bt = bloc(p, 'taille', 'Taille'), g3 = el('div', 'grille'); bt.appendChild(g3);
      const brut = tailleBrute(o), ech = ECH(o);
      const lien = el('label', 'case'), cl = el('input'); cl.type = 'checkbox'; cl.checked = o.lien !== false;
      cl.addEventListener('change', () => { o.lien = cl.checked; app.valider(true); });
      lien.append(cl, el('span', '', 'Garder les proportions'));
      const dim = [];
      const trio2 = () => {
        const d = el('div', 'trois');
        ['X', 'Y', 'Z'].forEach((axe, k) => {
          const l = el('label'), i = nombre(Math.round(brut[k] * ech[k] * 100) / 100, 0.5, x => {
            if (!(x > 0.05) || !(brut[k] > 1e-6)) return app.panneau();
            const f = x / (brut[k] * ech[k]);
            if (cl.checked) mettreEchelle(o, f); else mettreEchelle(o, f, k);
            app.valider(); app.panneau();
          });
          i.setAttribute('aria-label', 'Taille ' + axe); l.append(axe, i); d.appendChild(l); dim.push(i);
        });
        const l = el('label'); l.textContent = 'Dimensions (mm)'; g3.append(l, d);
        rafr.push(() => { const e2 = ECH(o); dim.forEach((i, k) => { if (document.activeElement !== i) i.value = Math.round(brut[k] * e2[k] * 100) / 100; }); });
      };
      trio2();
      const pc = el('span', 'valeur'); pc.textContent = ech.every(x => Math.abs(x - ech[0]) < 1e-9) ? nb(ech[0] * 100, 1) + ' %' : ech.map(x => nb(x * 100, 0) + ' %').join(' · ');
      ligne(g3, 'Échelle', pc);
      bt.appendChild(lien);
      ui.boutons(bt, [
        ['Agrandir 10 %', () => commande('agrandir')],
        ['Réduire 10 %', () => commande('reduire')],
        ['Taille d’origine', () => commande('tailleOrigine'), { inactif: ech.every(x => Math.abs(x - 1) < 1e-9) }]
      ]);
      ui.aide(bt, 'L’échelle agit sur <b>n’importe quel volume</b>, quelle que soit la façon dont il a été construit. Les cotes de la forme, elles, restent celles du bloc ci-dessous : l’échelle les multiplie.');

      const bf = bloc(p, 'forme', 'Forme — ' + t.methode, 'forme');
      try { inst(o).panneau(bf, ui); } catch (e) { bf.appendChild(el('p', 'aide', 'Les réglages de cet élément ne peuvent pas être affichés.')); }
    }
    p.scrollTop = haut;
  };

  /* ---------- arborescence ---------- */
  function majArbre() {
    const a = $('arbre'); a.innerHTML = '';
    $('arbreSous').textContent = P.objets.length ? P.objets.length + ' élément' + (P.objets.length > 1 ? 's' : '') : '';
    if (!P.objets.length) { a.appendChild(el('p', 'vide', 'Le plateau est vide.')); return; }
    for (const o of P.objets) {
      const l = el('div', 'ligne' + (o.id === sel ? ' actif' : '') + (o.vis === false ? ' cache' : ''));
      const b = el('button', 'nomObj', svg(o.type)); b.type = 'button'; const s = el('span'); s.textContent = o.nom; b.appendChild(s);
      b.addEventListener('click', () => selectionner(o.id));
      l.appendChild(b);
      if (o.role === 'creux') l.appendChild(el('span', 'etq', 'perçage'));
      const oe = el('button', 'oeil', svg(o.vis === false ? 'masquer' : 'afficher')); oe.type = 'button'; oe.title = o.vis === false ? 'Afficher' : 'Masquer'; oe.setAttribute('aria-label', (o.vis === false ? 'Afficher ' : 'Masquer ') + o.nom);
      oe.addEventListener('click', () => { o.vis = o.vis === false; app.valider(); });
      l.appendChild(oe); a.appendChild(l);
    }
  }

  /* ---------- ruban ---------- */
  const ONGLETS = [['creer', 'Créer'], ['modifier', 'Modifier'], ['maillage', 'Maillage'], ['sculpture', 'Sculpture'], ['jeu', 'Jeu'], ['vue', 'Vue'], ['imprimer', 'Imprimer'], ['physique', 'Physique'], ['comprendre', 'Comprendre']];
  const VUES = { iso: [-0.9, 0.5], face: [-Math.PI / 2, 0.0001], arriere: [Math.PI / 2, 0.0001], droite: [0, 0.0001], gauche: [Math.PI, 0.0001], dessus: [-Math.PI / 2, Math.PI / 2 - 0.001] };
  function allerVue(nom) {
    const [az, e1] = VUES[nom], c = cam3d(), a0 = c.az, e0 = c.el, t0 = performance.now();
    let d = az - a0; d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const pas = t => { const k = Math.min(1, (t - t0) / 320), s = k * k * (3 - 2 * k); c.az = a0 + d * s; c.el = e0 + (e1 - e0) * s; vue.demander(); if (k < 1) requestAnimationFrame(pas); };
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { c.az = az; c.el = e1; vue.demander(); } else requestAnimationFrame(pas);
  }
  function ruban() {
    const r = $('ruban'), o = selO(); r.innerHTML = '';
    const G = nom => { const g = el('div', 'groupe'), z = el('div', 'outils'); g.append(z, el('div', 'nom', nom)); r.appendChild(g); return z; };
    const B = (z, ic, lib, fn, opt) => {
      const b = el('button', 'outil' + (opt && opt.actif ? ' actif' : ''), svg(ic) + '<span>' + lib + '</span>' + (opt && opt.touche ? '<kbd class="rac">' + opt.touche + '</kbd>' : '')); b.type = 'button';
      if (opt && opt.titre) b.title = opt.titre; if (opt && opt.inactif) b.disabled = true; if (opt && opt.actif !== undefined) b.setAttribute('aria-pressed', !!opt.actif);
      b.addEventListener('click', fn); z.appendChild(b); return b;
    };
    if (onglet === 'creer') {
      B(G('Sélection'), 'fleche', 'Sélectionner', () => prendreOutil(null), { actif: !outil, titre: 'Choisir un élément dans la vue (Échap)' });
      let z = null, groupe = null;
      for (const k in T) {
        const t = T[k]; if (!t.groupe) continue;
        if (t.groupe !== groupe) { groupe = t.groupe; z = G(groupe); }
        B(z, k, t.nom, () => prendreOutil(outil === k ? null : k), { actif: outil === k, titre: t.nom + ' — ' + t.methode + '. Clique ensuite sur le plateau.' });
      }
      B(G('Importer'), 'importe', 'Fichier STL', () => $('fichierSTL').click(), { titre: 'Insérer dans le projet une pièce venue d’un autre logiciel (fichier .stl)' });
    } else if (onglet === 'sculpture' && enScu()) {
      SCU.ruban(G, B);
    } else if (onglet === 'sculpture') {
      let z = G('Commencer');
      B(z, 'sculpture', 'Nouvelle boule', () => app.sculpter(true), { titre: 'Poser une boule de « terre numérique » et entrer dans le mode Sculpture' });
      B(z, 'brtirer', 'Sculpter la pièce', () => app.sculpter(false), { inactif: !o || !T[o.type].proto.sculptable, titre: 'Entrer dans le mode Sculpture avec la sculpture choisie' });
      z = G('Finesse de la nouvelle boule');
      for (const [n, lib] of [[3, 'Grosse maille'], [4, 'Normale'], [5, 'Fine']]) B(z, 'maillage', lib, () => { reglages.sculptNiv = n; sauverReglages(); ruban(); }, { actif: (reglages.sculptNiv || 4) === n, titre: ['1 280', '5 120', '20 480'][n - 3] + ' triangles' });
      z = G('Comprendre');
      B(z, 'livre', 'La méthode', () => texte('Sculpture numérique', T.sculpture.proto.comprendre));
    } else if (onglet === 'jeu' && enEsq()) {
      ESQ.ruban(G, B);
    } else if (onglet === 'jeu') {
      /* Tout ce qu'il faut pour une pièce de jeu — pion, tour, fou, dame, roi — rassemblé sur un seul onglet. */
      const sans = !o;
      let z = G('Tourner la pièce');
      B(z, 'segment', 'Dessiner un profil', () => app.esquisser(true), { titre: 'Ouvrir une esquisse : un plan vertical où l’on trace l’axe de rotation puis le profil, segment par segment' });
      B(z, 'cible', 'Reprendre ce profil', () => app.esquisser(false), { inactif: !o || o.type !== 'tournage', titre: 'Rouvrir l’esquisse de la pièce tournée choisie : son axe et ses points reviennent dans le plan' });
      B(z, 'tournage', 'Profil tourné', () => prendreOutil(outil === 'tournage' ? null : 'tournage'), { actif: outil === 'tournage', titre: 'Le corps de la pièce : un profil coté tourné autour de l’axe. Clique ensuite sur le plateau.' });
      B(z, 'revolution', 'Révolution', () => prendreOutil(outil === 'revolution' ? null : 'revolution'), { actif: outil === 'revolution', titre: 'Variante souple : une courbe NURBS tournée autour de l’axe' });
      z = G('Ajouter');
      for (const k of ['pave', 'cylindre', 'sphere', 'prisme']) B(z, k, T[k].nom, () => prendreOutil(outil === k ? null : k), { actif: outil === k, titre: T[k].nom + ' — pour la croix du roi, les créneaux, la tête du cavalier, un bouton…' });
      z = G('Creuser');
      B(z, 'plein', 'Plein', () => commande('plein'), { inactif: sans, actif: !!o && o.role !== 'creux', titre: 'L’élément ajoute de la matière' });
      B(z, 'creux', 'Perçage', () => commande('creux'), { inactif: sans, actif: !!o && o.role === 'creux', titre: 'L’élément creuse les pièces qu’il traverse : un créneau, une fente, un cran de couronne' });
      z = G('Répéter');
      B(z, 'cercle', 'En cercle', () => ouvrirRepeter('cercle'), { inactif: sans, titre: 'Les créneaux d’une tour, la couronne d’une dame : un seul perçage, recopié autour de l’axe' });
      B(z, 'ligne', 'En ligne', () => ouvrirRepeter('ligne'), { inactif: sans, titre: 'Aligner des copies à intervalles réguliers' });
      z = G('Mesurer');
      B(z, 'mesure', 'Mesurer', () => prendreMesure(!mesure), { actif: !!mesure, titre: 'Clique deux points dans la vue : la distance et les écarts X, Y, Z s’affichent' });
      B(z, 'boite', 'Boîte englobante', () => { reglages.boite = !reglages.boite; sauverReglages(); app.majDecor(); ruban(); }, { actif: reglages.boite, titre: 'Montrer ou cacher l’encombrement : la plus petite boîte qui contient la pièce, et ses trois cotes' });
      z = G('Finir');
      B(z, 'poser', 'Poser', () => commande('poser'), { inactif: sans, titre: 'Poser la pièce bien à plat sur le plateau' });
      B(z, 'centrer', 'Centrer', () => commande('centrer'), { inactif: sans });
      B(z, 'fusionner', 'Fusionner', () => commande('fusionner'), { inactif: !P.objets.length, titre: 'Unir tout en un seul maillage, perçages appliqués' });
      B(z, 'stl', 'Exporter en STL', exporter, { titre: 'Le fichier à donner au trancheur' });
      z = G('Modèle');
      B(z, 'tableau', 'Jeu d’échecs', () => { const x = EXEMPLES.find(e => e.nom === 'Jeu d’échecs'); if (x && confirmer()) nouveau(x.nom, x.faire); }, { titre: 'Charger les six pièces d’exemple, pour les regarder et les mesurer' });
      B(z, 'livre', 'La méthode', () => { const a = ME.ateliers.find(x => x.id === 'tournage'); texte('Tournage', a.comprendre); });
    } else if (onglet === 'maillage') {
      ED.ruban(G, B);
    } else if (onglet === 'physique') {
      LAB.ruban(G, B);
    } else if (onglet === 'modifier') {
      const sans = !o; let z = G('Presse-papiers');
      B(z, 'couper', 'Couper', () => copier(true), { inactif: sans, touche: 'Ctrl X' });
      B(z, 'copier', 'Copier', () => copier(false), { inactif: sans, touche: 'Ctrl C' });
      B(z, 'coller', 'Coller', coller, { inactif: !presse, touche: 'Ctrl V', titre: 'Coller l’élément copié, décalé de 10 mm' });
      B(z, 'dupliquer', 'Dupliquer', () => commande('dupliquer'), { inactif: sans, touche: 'Ctrl D', titre: 'Copier l’élément choisi juste à côté' });
      B(z, 'supprimer', 'Supprimer', () => commande('supprimer'), { inactif: sans, touche: 'Suppr' });
      z = G('Taille');
      B(z, 'agrandir', 'Agrandir', () => commande('agrandir'), { inactif: sans, titre: 'Agrandir de 10 % — n’importe quel volume, quelle que soit sa méthode de construction' });
      B(z, 'reduire', 'Réduire', () => commande('reduire'), { inactif: sans, titre: 'Réduire de 10 %' });
      B(z, 'taille', 'Taille d’origine', () => commande('tailleOrigine'), { inactif: sans, titre: 'Revenir à l’échelle 100 %. Les dimensions exactes se tapent dans Propriétés › Taille.' });
      z = G('Maillage');
      B(z, 'convertir', 'En maillage', () => { onglet = 'maillage'; ED.convertir(true); }, { inactif: sans, touche: 'Tab', titre: 'Transformer l’élément en maillage éditable (sommets, arêtes, faces) et passer en mode Édition' });
      z = G('Rôle');
      B(z, 'plein', 'Plein', () => commande('plein'), { inactif: sans, actif: !!o && o.role !== 'creux', titre: 'L’élément ajoute de la matière' });
      B(z, 'creux', 'Perçage', () => commande('creux'), { inactif: sans, actif: !!o && o.role === 'creux', titre: 'L’élément enlève de la matière aux éléments pleins qu’il traverse' });
      z = G('Placer');
      B(z, 'poser', 'Poser', () => commande('poser'), { inactif: sans, titre: 'Poser l’élément sur le plateau' });
      B(z, 'centrer', 'Centrer', () => commande('centrer'), { inactif: sans, titre: 'Amener l’élément au centre du plateau' });
      B(z, 'cercle', 'Déplacer au clavier', () => dire('Flèches : 1 mm · Maj + flèches : 10 mm · Ctrl + flèches : 0,1 mm · Page haut / Page bas : monter et descendre.'), { inactif: sans, titre: 'Rappel des raccourcis de déplacement' });
      B(z, 'tourner', 'Tourner 90°', () => commande('tourner'), { inactif: sans, titre: 'Quart de tour autour de l’axe vertical' });
      B(z, 'coucher', 'Coucher', () => commande('coucher'), { inactif: sans, titre: 'Basculer l’élément d’un quart de tour, puis le reposer' });
      z = G('Répéter');
      B(z, 'cercle', 'En cercle', () => ouvrirRepeter('cercle'), { inactif: sans, titre: 'Recopier l’élément plusieurs fois autour d’un axe vertical : créneaux d’une tour, couronne, dents, trous sur un cercle' });
      B(z, 'ligne', 'En ligne', () => ouvrirRepeter('ligne'), { inactif: sans, titre: 'Recopier l’élément à intervalles réguliers dans une direction' });
      B(G('Assembler'), 'fusionner', 'Fusionner', () => commande('fusionner'), { inactif: !P.objets.length, titre: 'Unir les éléments pleins visibles, enlever les perçages, et ne garder qu’un seul maillage' });
      z = G('Réparer le maillage'); const cr = cibleRep(), sansR = !cr, tr = 'Pour une pièce importée (fichier STL) ou une forme fusionnée. ';
      B(z, 'diagnostic', 'Diagnostic', () => app.reparer('diagnostic'), { inactif: sansR, titre: tr + 'Compter les défauts du maillage et les montrer dans la vue, sans rien changer.' });
      B(z, 'reparer', 'Tout réparer', () => app.reparer('tout'), { inactif: sansR, titre: tr + 'Recoudre, ôter les objets en double, remettre les faces à l’endroit, boucher les trous.' });
      B(z, 'doubles', 'Ôter les doubles', () => app.reparer('doubles'), { inactif: sansR, titre: tr + 'Ôter les objets présents deux fois au même endroit.' });
      B(z, 'retourner', 'Retourner les faces', () => app.reparer('retourner'), { inactif: sansR, titre: tr + 'Remettre à l’endroit les triangles tournés vers l’intérieur.' });
      B(z, 'boucher', 'Boucher les trous', () => app.reparer('boucher'), { inactif: sansR, titre: tr + 'Recoudre les arêtes qui ne se correspondent pas et fermer les petits trous.' });
      B(z, 'defauts', 'Montrer les défauts', () => { reglages.defauts = !reglages.defauts; sauverReglages(); app.majDecor(); ruban(); }, { actif: reglages.defauts, titre: 'Dessiner les arêtes fautives : ouvertes en rouge, en trop en violet, faces à l’envers en orange' });
      z = G('Affichage');
      B(z, 'masquer', 'Masquer', () => commande('masquer'), { inactif: sans, titre: 'Un élément masqué n’est ni contrôlé ni exporté' });
      B(z, 'afficher', 'Tout afficher', () => commande('afficherTout'), { inactif: !P.objets.some(x => x.vis === false) });
    } else if (onglet === 'vue') {
      let z = G('Fenêtres');
      for (const n of [1, 2, 3, 4]) B(z, 'vues' + n, n + (n > 1 ? ' vues' : ' vue'), () => nbVues(n), { actif: vues.n === n, titre: 'Afficher ' + n + (n > 1 ? ' fenêtres de vue côte à côte : glisse les séparateurs pour les redimensionner' : ' seule fenêtre de vue') });
      z = G(vues.n > 1 ? 'Vue de la fenêtre active' : 'Vue affichée');
      const ta = vues.types[vue.active];
      for (const [k, ic, lib] of [['3d', 'iso', '3D'], ['dessus', 'dessus', 'Plan'], ['face', 'face', 'Face'], ['arriere', 'arriere', 'Arrière'], ['droite', 'droite', 'Côté droit'], ['gauche', 'gauche', 'Côté gauche'], ['section', 'section', 'Section']])
        B(z, ic, lib, () => { if (k === '3d' && ta === '3d') allerVue('iso'); else choisirVue(vue.active, k); }, { actif: ta === k, titre: k === 'section' ? 'Coupe verticale de la pièce : le curseur de la fenêtre déplace le plan de coupe' : k === '3d' ? 'Vue 3D en perspective (un second clic la remet de trois quarts)' : 'Vue ' + lib.toLowerCase() + ', sans perspective' });
      z = G('Cadrage');
      B(z, 'cadrer', 'Tout', () => app.cadrer(), { titre: 'Cadrer toute la pièce (touche F)' });
      B(z, 'cadrerSel', 'Sélection', () => app.cadrer(true), { inactif: !o });
      z = G('Style d’affichage');
      for (const [k, lib] of [['ombre', 'Ombré'], ['aretes', 'Ombré + arêtes'], ['filaire', 'Filaire']]) B(z, k, lib, () => { reglages.style = k; sauverReglages(); app.maj(false); ruban(); }, { actif: reglages.style === k });
      z = G('Analyse');
      B(z, 'boite', 'Boîte englobante', () => { reglages.boite = !reglages.boite; sauverReglages(); app.majDecor(); ruban(); }, { actif: reglages.boite, titre: 'Montrer ou cacher l’encombrement de la pièce et ses trois cotes' });
      B(z, 'mesure', 'Mesurer', () => prendreMesure(!mesure), { actif: !!mesure, titre: 'Clique deux points dans la vue : la distance et les écarts X, Y, Z' });
      B(G('Surplombs'), 'surplombs', 'Surplombs', () => { reglages.surplombs = !reglages.surplombs; sauverReglages(); app.maj(false); ruban(); }, { actif: reglages.surplombs, titre: 'Colorer en rouge les faces en surplomb de plus de 45°' });
    } else if (onglet === 'imprimer') {
      B(G('Contrôle'), 'controle', 'Volet de contrôle', () => { reglages.controle = !reglages.controle; sauverReglages(); majVolet(); ruban(); }, { actif: reglages.controle });
      const z = G('Aperçu des couches'), d = el('div', 'reglage'), l1 = el('div', 'ligne'), cas = el('input'), lab = el('label'), selc = el('select'), cur = el('input'), txt = el('div');
      cas.type = 'checkbox'; cas.checked = tranche !== null; lab.append(cas, ' Trancher la pièce');
      selc.innerHTML = '<option value="0.1">0,1 mm</option><option value="0.2">0,2 mm</option><option value="0.3">0,3 mm</option>'; selc.value = String(reglages.couche); selc.title = 'Hauteur de couche'; selc.setAttribute('aria-label', 'Hauteur de couche');
      cur.type = 'range'; cur.min = 1; cur.setAttribute('aria-label', 'Couche affichée');
      const montrer = () => {
        const n = analyse && !analyse.vide ? Math.max(1, analyse.couches) : 1; cur.max = n; cur.disabled = tranche === null;
        if (tranche !== null) { cur.value = tranche; txt.textContent = 'Couche ' + tranche + ' sur ' + n + ' · ' + nb(tranche * reglages.couche, 1) + ' mm'; }
        else txt.textContent = analyse && !analyse.vide ? n + ' couches de ' + nb(reglages.couche, 1) + ' mm' : 'Pièce vide';
      };
      cas.addEventListener('change', () => { tranche = cas.checked && analyse && !analyse.vide ? Math.max(1, Math.round(analyse.couches / 2)) : null; app.majDecor(); montrer(); });
      selc.addEventListener('change', () => { reglages.couche = +selc.value; sauverReglages(); const actif = tranche !== null; tranche = null; app.maj(false); if (actif && !analyse.vide) { tranche = Math.max(1, Math.round(analyse.couches / 2)); app.majDecor(); } montrer(); });
      cur.addEventListener('input', () => { tranche = +cur.value; app.majDecor(); montrer(); });
      l1.append(lab, selc); d.append(l1, cur, txt); z.appendChild(d); montrer();
      B(G('Imprimante'), 'imprimante', 'Mon imprimante', () => ouvrirFenetre('fenImprimante'));
      B(G('Fichier'), 'stl', 'Exporter en STL', exporter);
    } else {
      let z = G('Méthodes');
      B(z, 'livre', 'La méthode', () => { const t = T[o.type]; texte(t.methode, t.proto.comprendre || ''); }, { inactif: !o, titre: 'Expliquer la méthode de modélisation de l’élément sélectionné' });
      B(z, 'tableau', 'Comparer', () => ouvrirFenetre('fenComparer'));
      z = G('Application');
      B(z, 'aide', 'Prise en main', () => texte('Prise en main', AIDE));
      B(z, 'licence', 'À propos', () => texte('À propos de Model Educ Studio', APROPOS));
    }
    document.querySelectorAll('#onglets [data-onglet]').forEach(b => b.classList.toggle('actif', b.dataset.onglet === onglet));
    $('btnAnnuler').disabled = !annul.length; $('btnRetablir').disabled = !retab.length;
  }

  /* ---------- barre d'état, bulle, volet ---------- */
  function majEtat() {
    const o = selO();
    const ct = ED && ED.actif ? ED.consigne() : '';
    const mi = mesureInfo();
    if (enScu()) { $('etMessage').textContent = SCU.message(); }
    else if (enEsq()) { $('etMessage').textContent = ESQ.message(); }
    else if (mesure) { $('etMessage').textContent = mi ? 'Mesure : ' + nb(mi.d, 2) + ' mm (X ' + nb(mi.dx, 2) + ' · Y ' + nb(mi.dy, 2) + ' · Z ' + nb(mi.dz, 2) + ') — clique pour une nouvelle mesure · Échap : quitter' : mesure.a ? 'Mesure : clique le second point' : 'Mesure : clique le premier point (il s’accroche au sommet le plus proche)'; }
    else $('etMessage').textContent = enLabo() ? LAB.message() : ED && ED.actif ? ED.message() : outil ? 'Clique sur le plateau (ou sur un élément) pour poser : ' + T[outil].nom + ' — Échap pour annuler'
      : o ? '« ' + o.nom + ' » sélectionné — poignée bleue : déplacer · verte : monter · violette : tourner · Suppr : supprimer'
        : 'Clic : sélectionner · glisser : tourner la vue · clic droit ou Maj + glisser : déplacer la vue · molette : zoom';
    const c = $('consigne'); c.classList.toggle('montre', !!(outil || ct || mesure || enEsq())); c.textContent = enEsq() ? ESQ.consigne() : mesure ? (mesureInfo() ? 'Mesure : ' + nb(mesureInfo().d, 2) + ' mm' : mesure.a ? 'Clique le second point' : 'Clique le premier point') : ct || (outil ? 'Outil ' + T[outil].nom + ' : clique pour poser l’élément' : '');
    $('etCompte').textContent = P.objets.length + ' élément' + (P.objets.length > 1 ? 's' : '');
    $('nomProjet').textContent = '— ' + P.nom;
    document.title = P.nom + ' — Model Educ Studio';
  }
  let minuterie = 0;
  function dire(t, alerte) { const b = $('bulle'); b.textContent = t; b.className = 'montre' + (alerte ? ' alerte' : ''); clearTimeout(minuterie); minuterie = setTimeout(() => { b.className = ''; }, alerte ? 5200 : 3200); }
  function majVolet() { $('voletImp').classList.toggle('ferme', !reglages.controle); vue.demander(); }

  /* ---------- contrôle d'imprimabilité ---------- */
  function afficherAnalyse() {
    const a = analyse, v = $('verdict'), pu = $('etVerdict'), cm2 = x => nb(x / 100, 1) + ' cm²', lignes = [];
    const ligne = (nom, val, cls) => lignes.push('<dt>' + nom + '</dt><dd class="' + (cls || '') + '">' + val + '</dd>');
    const verdict = (cls, titre, detail) => { v.className = cls; v.innerHTML = titre + '<small>' + detail + '</small>'; pu.className = 'puce ' + cls; pu.lastElementChild.textContent = titre; };
    $('remarques').innerHTML = '';
    if (a.vide) { verdict('erreur', 'Aucune matière', 'Il n’y a aucun élément plein visible : rien à imprimer.'); $('mesures').innerHTML = ''; return; }
    if (a.rapide) verdict('alerte', 'Calcul en cours…', 'Le contrôle complet se fait quand tu relâches.');
    else {
      const pb = [], av = [];
      if (!a.etanche) pb.push('le maillage n’est pas étanche');
      if (a.volume <= 0) pb.push('le volume est nul ou retourné');
      if (a.horsPlateau) pb.push('la pièce dépasse du plateau');
      if (a.sousPlateau) pb.push('un élément passe sous le plateau');
      if (a.decolle) av.push('rien ne touche le plateau');
      if (a.pieces > 1) av.push(a.pieces + ' morceaux séparés');
      if (!a.decolle && a.contact < 100) av.push('très peu de contact avec le plateau (risque de décollement)');
      if (a.surplombAire > 50) av.push('surplombs : des supports seront nécessaires');
      if (pb.length) verdict('erreur', 'À corriger avant d’imprimer', pb.join(' ; ') + '.');
      else if (av.length) verdict('alerte', 'Imprimable, avec précautions', av.join(' ; ') + '.');
      else verdict('ok', 'Prête à imprimer', 'Maillage étanche, bien posée, sans support.');
      const s = n => n > 1 ? 's' : '';
      ligne('Maillage', a.etanche ? 'étanche' : [a.ouvertes ? a.ouvertes + ' arête' + s(a.ouvertes) + ' ouverte' + s(a.ouvertes) : '', a.nonVariete ? a.nonVariete + ' arête' + s(a.nonVariete) + ' à plus de 2 faces' : '', a.retournees ? a.retournees + ' face' + s(a.retournees) + ' à l’envers' : ''].filter(Boolean).join(', '), a.etanche ? 'bien' : 'mal');
    }
    ligne('Dimensions', nb(a.dims[0]) + ' × ' + nb(a.dims[1]) + ' × ' + nb(a.dims[2]) + ' mm', a.horsPlateau ? 'mal' : '');
    ligne('Volume', (a.recouvre ? '≈ ' : '') + nb(Math.abs(a.volume) / 1000, 1) + ' cm³');
    ligne('Masse PLA', '≈ ' + nb(a.masse, a.masse < 10 ? 1 : 0) + ' g');
    ligne('Surplombs', cm2(a.surplombAire), a.surplombAire > 50 ? 'moyen' : '');
    ligne('Contact', cm2(a.contact), a.contact < 100 ? 'moyen' : '');
    ligne('Morceaux', a.rapide ? '…' : (a.assembles ? '≈ ' : '') + a.pieces, !a.rapide && a.pieces > 1 ? 'moyen' : '');
    ligne('Triangles', a.nbTri.toLocaleString('fr-FR'));
    $('mesures').innerHTML = lignes.join('');
    const rem = notes.slice();
    if (!a.rapide && !a.etanche && P.objets.some(o => o.vis !== false && T[o.type].proto.fige)) rem.push('Maillage non étanche : onglet Modifier, groupe « Réparer le maillage ». Le diagnostic montre les défauts ; « Tout réparer » les corrige.');
    if (!a.rapide && a.partagees) rem.push(a.partagees.toLocaleString('fr-FR') + ' arêtes sont communes à plusieurs volumes fermés qui se touchent (murs contre dalle, poteau sur semelle…). Ce n’est pas un défaut : le trancheur les soude.');
    if (a.recouvre) rem.push('Des éléments pleins se recouvrent. Le trancheur les soudera ; le volume et la masse comptent deux fois la partie commune. « Fusionner » (onglet Modifier) donne un seul maillage exact.');
    for (const t of rem) { const li = el('li'); li.textContent = t; $('remarques').appendChild(li); }
  }

  /* ---------- la vue : clics, survol, poignées ---------- */
  function viser(r) {
    const pl = r.fenetre && r.fenetre.plan;
    if (pl) { // dans une section, la matière retirée ne se clique pas : le rayon part du plan de coupe
      const n = [pl[0], pl[1], pl[2]], den = V.dot(r.d, n), t = Math.abs(den) > 1e-9 ? (pl[3] - V.dot(r.o, n)) / den : 0;
      if (t > 0) r = { o: V.add(r.o, V.mul(r.d, t)), d: r.d };
    }
    let mieux = null;
    for (const o of P.objets) { if (o.vis === false || !cache(o).monde) continue; const h = M.rayon(cache(o).monde, r.o, r.d); if (h && (!mieux || h.t < mieux.t)) { mieux = h; mieux.o = o; } }
    return mieux;
  }
  function pointDePose(r) {
    const h = viser(r);
    if (h && h.n[2] > 0.5) return [Math.round(h.p[0]), Math.round(h.p[1]), Math.round(h.p[2] * 10) / 10];
    const p = M.rayonPlan(r, [0, 0, 0], [0, 0, 1]);
    if (p && r.d[2] < 0) return [Math.round(p[0]), Math.round(p[1]), 0];
    if (r.ortho && Math.abs(r.d[2]) < 1e-6) { // vue de face ou de côté : on pose sur le plateau, dans le plan vertical qui passe par son centre
      const q = M.rayonPlan(r, [0, 0, 0], r.d); return q ? [Math.round(q[0]), Math.round(q[1]), 0] : null;
    }
    return null;
  }
  vue.surClic = (r, ev) => {
    if (enEsq()) return ESQ.clic(r, ev);
    if (enLabo()) return LAB.clic(r);
    if (mesure) {
      const q = pointMesure(r); if (!q) return;
      if (!mesure.a || mesure.b) mesure = { a: q.p, b: null };
      else mesure.b = q.p;
      mesure.survol = null; app.majDecor(); majEtat(); app.panneau(); return;
    }
    if (ED && ED.actif) { ED.controle(); if (ED.actif) return ED.clic(r, ev); }
    if (outil) {
      const p = pointDePose(r); if (!p) return;
      const o = creer(outil, p); sel = o.id; outil = null; fantome = null; $('vue').style.cursor = 'default';
      app.valider(); app.panneau();
      if (onglet === 'creer') { /* on reste sur l'onglet : l'élève enchaîne les créations */ }
      return;
    }
    const h = viser(r), o = selO();
    if (h && h.o.id !== sel) return selectionner(h.o.id);
    if (o) { const i = inst(o); if (i.clic && (h || o.type === 'voxels')) return i.clic(rayonLocal(o, r), ev); }
    if (!h && sel !== null) selectionner(null);
  };
  vue.surPinceauDebut = (r, ev) => enScu() && SCU.debut(r, ev);
  vue.surPinceauGlisse = (r, ev) => { if (enScu()) SCU.glisse(r, ev); };
  vue.surPinceauFin = () => { if (enScu()) SCU.fin(); };
  vue.surSurvol = (r, ev) => {
    if (r.ortho && Math.abs(r.d[2]) < 0.5) { // vue de face, de côté ou section : on lit une cote horizontale et la hauteur
      const q = M.rayonPlan(r, [0, 0, 0], r.d);
      $('etSouris').textContent = q ? (Math.abs(r.d[0]) > 0.5 ? 'Y ' + nb(q[1], 0) : 'X ' + nb(q[0], 0)) + ' · Z ' + nb(q[2], 0) + ' mm' : '';
    } else {
      const p = M.rayonPlan(r, [0, 0, 0], [0, 0, 1]);
      $('etSouris').textContent = p && r.d[2] < 0 ? 'X ' + nb(p[0], 0) + ' · Y ' + nb(p[1], 0) + ' mm' : '';
    }
    if (enScu()) return SCU.survolSouris(r, ev);
    if (enEsq()) return ESQ.survolSouris(r, ev);
    if (enLabo()) return;
    if (mesure) {
      const q = mesure.a && !mesure.b ? pointMesure(r) : null, p = q && q.p;
      if ((p && p.join()) !== (mesure.survol && mesure.survol.join())) { mesure.survol = p; app.majDecor(); }
      return;
    }
    if (ED && ED.actif) return ED.survol(r, ev);
    if (outil) { const q = pointDePose(r); if ((q && q.join()) !== (fantome && fantome.join())) { fantome = q; app.majDecor(); } return; }
    const o = selO(); if (o) { const i = inst(o); if (i.survol) i.survol(rayonLocal(o, r), ev); }
  };
  vue.surPoigneeDebut = id => {
    const o = selO(); if (!o || enEdition(o) || enLabo()) return;
    if (typeof id === 'string' && id.startsWith('__')) { glisse = { pos: o.pos.slice(), bas: cache(o).bb[0][2] }; return; }
    const i = inst(o); if (i.poigneeDebut) { i.poigneeDebut(id); app.majDecor(); }
  };
  vue.surPoigneeGlisse = (id, r, p0) => {
    const o = selO(); if (!o || enEdition(o) || enLabo()) return;
    if (id === '__xy') { const p = M.rayonPlan(r, p0, Math.abs(r.d[2]) < 0.02 ? r.avant : [0, 0, 1]); if (!p) return; /* de face ou de côté : on glisse dans le plan de l’écran */ o.pos[0] = Math.round(glisse.pos[0] + p[0] - p0[0]); o.pos[1] = Math.round(glisse.pos[1] + p[1] - p0[1]); app.maj(true); }
    else if (id === '__z') { if (Math.hypot(r.avant[0], r.avant[1]) < 1e-6) return; /* en plan, on ne voit pas la hauteur */ const n = V.norm([r.avant[0], r.avant[1], 0]), p = M.rayonPlan(r, p0, n); if (!p) return; o.pos[2] = Math.max(glisse.pos[2] - glisse.bas, Math.round(glisse.pos[2] + p[2] - p0[2])); app.maj(true); }
    else if (id === '__r') { const p = M.rayonPlan(r, p0, [0, 0, 1]); if (!p) return; o.rot[2] = ((Math.round(Math.atan2(p[1] - o.pos[1], p[0] - o.pos[0]) * 180 / Math.PI / 5) * 5) % 360 + 360) % 360; app.maj(true); }
    else { const i = inst(o); if (i.poigneeGlisse) i.poigneeGlisse(id, rayonLocal(o, r), versLocal(o, p0)); }
  };
  vue.surPoigneeFin = (id, bouge) => {
    const o = selO(); if (!o || enEdition(o) || enLabo()) return;
    if (typeof id === 'string' && id.startsWith('__')) { glisse = null; app.valider(); app.panneau(); return; }
    const i = inst(o); if (i.poigneeFin) i.poigneeFin(id, bouge);
  };

  /* ---------- cube de vues ---------- */
  const cube = $('cubeCorps');
  for (const [k, lib, tr] of [['face', 'Face', ''], ['arriere', 'Arrière', 'rotateY(180deg)'], ['droite', 'Droite', 'rotateY(90deg)'], ['gauche', 'Gauche', 'rotateY(-90deg)'], ['dessus', 'Dessus', 'rotateX(90deg)'], ['', 'Dessous', 'rotateX(-90deg)']]) {
    const b = el('button', '', lib); b.type = 'button'; b.style.transform = tr + ' translateZ(28px)';
    if (k) { b.title = 'Vue : ' + lib; b.addEventListener('click', () => allerVue(k)); } else { b.disabled = true; b.tabIndex = -1; }
    cube.appendChild(b);
  }
  let azVu = null, elVu = null;
  (function suivre() {
    const c = cam3d();
    if (c.az !== azVu || c.el !== elVu) { azVu = c.az; elVu = c.el; cube.style.transform = 'rotateX(' + (-c.el) + 'rad) rotateY(' + (-(c.az + Math.PI / 2)) + 'rad)'; }
    requestAnimationFrame(suivre);
  })();
  $('cubeIso').addEventListener('click', () => allerVue('iso'));

  /* ---------- fichiers ---------- */
  function telecharger(nom, donnees, type) {
    const url = URL.createObjectURL(new Blob([donnees], { type })), a = el('a');
    a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const nomFichier = () => (P.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'projet');
  function exporter() {
    if (!analyse || analyse.vide) return dire('Rien à exporter : aucun élément plein visible.', true);
    telecharger(nomFichier() + '.stl', M.stl(piece), 'model/stl');
    dire(analyse.etanche ? 'Fichier STL enregistré (unités : mm).' : 'STL enregistré, mais le maillage n’est pas étanche : le trancheur risque de le refuser.', !analyse.etanche);
  }
  const enregistrer = () => { telecharger(nomFichier() + '.modeleduc.json', JSON.stringify({ format: 'model-educ-studio', version: 1, projet: P }), 'application/json'); dire('Projet enregistré dans tes téléchargements.'); };
  /* Un fichier ouvert peut être abîmé ou venir d'ailleurs : on ne garde que ce qui se reconstruit. */
  function verifier(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.objets)) return null;
    const bon = { nom: typeof p.nom === 'string' && p.nom.trim() ? p.nom.trim().slice(0, 60) : 'Sans titre', n: 0, objets: [] }; let rejets = 0;
    const trois = t => Array.isArray(t) && t.length === 3 && t.every(x => typeof x === 'number' && isFinite(x) && Math.abs(x) < 1e5);
    for (const o of p.objets.slice(0, 200)) {
      const t = o && T[o.type]; let ok = !!t && o.etat && typeof o.etat === 'object' && trois(o.pos) && trois(o.rot);
      if (ok) { try { const i = Object.create(t.proto); i.etat = copie(o.etat); if (i.apresChargement) i.apresChargement(); const m = i.construire(true); ok = !!m && m.v.length % 3 === 0 && m.f.length % 3 === 0 && m.v.every(x => typeof x === 'number' && isFinite(x)) && m.f.every(x => Number.isInteger(x) && x >= 0 && x < m.v.length / 3); } catch (e) { ok = false; } }
      if (!ok) { rejets++; continue; }
      bon.objets.push({ id: ++bon.n, nom: typeof o.nom === 'string' && o.nom.trim() ? o.nom.trim().slice(0, 40) : t.nom, type: o.type, etat: copie(o.etat), pos: o.pos.slice(), rot: o.rot.slice(), ech: trois(o.ech) && o.ech.every(x => x > 0.01 && x < 100) ? o.ech.slice() : [1, 1, 1], role: o.role === 'creux' ? 'creux' : 'plein', vis: o.vis !== false, coul: Number.isInteger(o.coul) ? Math.abs(o.coul) % COULEURS.length : 0 });
    }
    bon.rejets = rejets; return bon;
  }
  $('fichierOuvrir').addEventListener('change', ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    if (f.size > 20e6) return dire('Ce fichier est trop gros pour être un projet Model Educ Studio.', true);
    const lecteur = new FileReader();
    lecteur.onload = () => {
      let p = null; try { const d = JSON.parse(lecteur.result); p = verifier(d && d.format === 'model-educ-studio' ? d.projet : null); } catch (e) { p = null; }
      if (!p) return dire('Ce fichier n’est pas un projet Model Educ Studio : rien n’a été changé.', true);
      const rejets = p.rejets; delete p.rejets; installer(p, true); fermerFenetres();
      dire(rejets ? 'Projet ouvert. ' + rejets + ' élément' + (rejets > 1 ? 's illisibles ont été écartés.' : ' illisible a été écarté.') : 'Projet ouvert.', !!rejets);
    };
    lecteur.onerror = () => dire('Le fichier n’a pas pu être lu.', true);
    lecteur.readAsText(f);
  });

  /* ---------- insérer un fichier STL ---------- */
  const MAX_STL = 400000; // triangles : au-delà, la page devient trop lente
  /* Lit un STL binaire ou texte. Rend { v, f } (sommets soudés, pièce centrée et posée sur z = 0), { trop: n } ou null. */
  function lireSTL(buf) {
    const dv = new DataView(buf), nb = buf.byteLength >= 84 ? dv.getUint32(80, true) : -1; let t;
    if (nb > 0 && 84 + nb * 50 === buf.byteLength) { // binaire : 80 octets d'en-tête, le nombre de triangles, puis 50 octets par triangle
      if (nb > MAX_STL) return { trop: nb };
      t = new Float64Array(nb * 9);
      for (let i = 0; i < nb; i++) for (let k = 0; k < 9; k++) t[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true);
    } else { // texte : des lignes « vertex x y z »
      const txt = new TextDecoder().decode(buf), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, l = []; let m;
      while ((m = re.exec(txt))) { l.push(+m[1], +m[2], +m[3]); if (l.length > MAX_STL * 9 + 9) return { trop: Math.round((txt.match(/vertex/g) || []).length / 3) }; }
      if (l.length < 9 || l.length % 9) return null;
      t = Float64Array.from(l);
    }
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i++) { const x = t[i]; if (!isFinite(x) || Math.abs(x) > 1e6) return null; const k = i % 3; if (x < mn[k]) mn[k] = x; if (x > mx[k]) mx[k] = x; }
    /* soudure des sommets : le pas suit la taille de la pièce (une maquette de bâtiment réduite a des détails très fins) */
    const dec = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2]], carte = new Map(), v = [], f = [];
    const q = Math.max(1e-9, Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) * 1e-6), arr = x => Math.round(x * 1e7) / 1e7;
    for (let i = 0; i < t.length; i += 9) {
      const ids = [];
      for (let j = 0; j < 3; j++) {
        const kx = Math.round((t[i + j * 3] - dec[0]) / q), ky = Math.round((t[i + j * 3 + 1] - dec[1]) / q), kz = Math.round((t[i + j * 3 + 2] - dec[2]) / q), cle = kx + ',' + ky + ',' + kz;
        let id = carte.get(cle); if (id === undefined) { id = v.length / 3; carte.set(cle, id); v.push(arr(kx * q), arr(ky * q), arr(kz * q)); }
        ids.push(id);
      }
      if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) f.push(ids[0], ids[1], ids[2]); // un triangle écrasé n'apporte rien
    }
    return f.length ? { v, f, dims: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] } : null;
  }
  function insererSTL(fichier) {
    if (!fichier) return;
    if (fichier.size > 150e6) return dire('Ce fichier est trop gros pour l’application (plus de 150 Mo).', true);
    const lecteur = new FileReader();
    lecteur.onload = () => {
      let m = null; try { m = lireSTL(lecteur.result); } catch (e) { m = null; }
      if (!m) return dire('Ce fichier n’est pas un STL lisible : rien n’a été ajouté.', true);
      if (m.trop) return dire('Ce STL compte ' + m.trop.toLocaleString('fr-FR') + ' triangles : c’est trop pour l’application (limite ' + MAX_STL.toLocaleString('fr-FR') + '). Simplifie-le d’abord dans un autre logiciel.', true);
      const o = creer('importe'), pl = reglages.plateau, d = m.dims;
      o.nom = (fichier.name.replace(/\.stl$/i, '').trim() || 'Pièce importée').slice(0, 40); o.etat = { v: m.v, f: m.f, k: 100 };
      /* un STL n'a pas d'unité : s'il déborde du plateau, on le réduit pour qu'il y tienne (l'élève peut revenir à 100 %) */
      const r = Math.min(pl[0] / d[0], pl[1] / d[1], pl[2] / d[2]);
      if (r < 1) o.etat.k = Math.max(5, Math.floor(r * 100 / 5) * 5);
      sel = o.id; outil = null; fermerFenetres(); app.valider(); app.panneau(); app.cadrer();
      const n = (m.f.length / 3).toLocaleString('fr-FR');
      if (m.f.length / 3 > 100000 && r >= 1) return dire('STL inséré : ' + n + ' triangles. C’est une pièce lourde : les déplacements et le contrôle prennent une à deux secondes.', true);
      dire(r < 1 ? 'STL inséré (' + n + ' triangles). Il dépassait du plateau : son échelle est réglée à ' + o.etat.k + ' %.' : 'STL inséré : ' + n + ' triangles, lus en millimètres.', r < 1);
    };
    lecteur.onerror = () => dire('Le fichier n’a pas pu être lu.', true);
    lecteur.readAsArrayBuffer(fichier);
  }
  $('fichierSTL').addEventListener('change', ev => { const f = ev.target.files[0]; ev.target.value = ''; insererSTL(f); });

  /* ---------- réparer le maillage d'une pièce importée ou fusionnée ---------- */
  function cibleRep() {
    const o = selO(); if (o && T[o.type].proto.fige) return o;
    const l = P.objets.filter(x => x.vis !== false && T[x.type].proto.fige); return l.length === 1 ? l[0] : null;
  }
  const NOMS_REP = { diagnostic: 'Diagnostic du maillage', tout: 'Réparation du maillage', doubles: 'Objets en double', retourner: 'Faces retournées', boucher: 'Trous et coutures' };
  app.reparer = function (quoi) {
    const o = cibleRep();
    if (!o) return dire('Sélectionne d’abord une pièce importée (fichier STL) ou une forme fusionnée : ce sont les seules dont le maillage peut avoir des défauts.', true);
    /* sur une grosse pièce le calcul prend plusieurs secondes : on l'annonce, puis on laisse l'écran se redessiner */
    if (o.etat.f.length > 60000 && !app.reparer.lance) { dire('Étude du maillage en cours… (' + (o.etat.f.length / 3).toLocaleString('fr-FR') + ' triangles, quelques secondes)'); app.reparer.lance = true; return void setTimeout(() => { try { app.reparer(quoi); } finally { app.reparer.lance = false; } }, 80); }
    let r; try { r = R.reparer({ v: o.etat.v, f: o.etat.f }, quoi === 'diagnostic' ? 'tout' : quoi); } catch (e) { r = null; }
    if (!r || !r.f.length) return dire('La réparation n’a pas abouti : rien n’a été changé.', true);
    const diag = quoi === 'diagnostic', e = r.etapes, n = x => (x || 0).toLocaleString('fr-FR'), pl = (x, un, des) => n(x) + ' ' + (x > 1 ? des : un);
    if (diag) { if (!reglages.defauts) { reglages.defauts = true; sauverReglages(); } sel = o.id; tout(); }
    else {
      const arr = x => Math.round(x * 1e7) / 1e7;
      /* rev : les sommets peuvent être les mêmes et seul l'ordre des triangles changer — la mémoire des formes doit le voir */
      o.etat = Object.assign({}, o.etat, { v: r.v.map(arr), f: r.f, rev: (o.etat.rev || 0) + 1 }); sel = o.id; poserSurPlateau(o);
      app.valider(); app.panneau();
    }
    const A = r.avant, B = r.apres, lignes = [['Arêtes ouvertes (trous, coutures)', A.ouvertes, B.ouvertes], ['Arêtes portant un triangle en trop', A.multiples, B.multiples], ['Arêtes entre deux faces de sens contraire', A.retournees, B.retournees]];
    const fait = [];
    if (e.ecrases) fait.push('<b>' + pl(e.ecrases, 'triangle écrasé', 'triangles écrasés') + '</b> (sans surface) ' + (diag ? 'à ôter' : 'ôté' + (e.ecrases > 1 ? 's' : '')) + '.');
    if (e.recousus) fait.push('<b>' + pl(e.recousus, 'couture', 'coutures') + '</b> : deux faces voisines n’étaient pas découpées pareil (un sommet posé au milieu de l’arête de l’autre). ' + (diag ? 'À recoudre.' : e.recousus > 1 ? 'Recousues.' : 'Recousue.'));
    if (e.coquesEnDouble || e.trianglesEnDouble) fait.push('<b>' + pl(e.coquesEnDouble, 'objet en double', 'objets en double') + '</b> (' + n(e.trianglesEnDouble) + ' triangles) : ' + (e.coquesEnDouble > 1 ? 'les mêmes volumes étaient présents' : 'le même volume était présent') + ' deux fois, exactement au même endroit. ' + (diag ? 'À ôter.' : 'Un seul exemplaire est gardé.'));
    if (e.retournes) fait.push('<b>' + pl(e.retournes, 'triangle à l’envers', 'triangles à l’envers') + '</b> : ' + (e.retournes > 1 ? 'leurs faces tournaient' : 'sa face tournait') + ' le dos à l’extérieur. ' + (diag ? 'À retourner.' : e.retournes > 1 ? 'Retournés.' : 'Retourné.'));
    if (e.coquesRetournees) fait.push('<b>' + pl(e.coquesRetournees, 'volume entier à l’envers', 'volumes entiers à l’envers') + '</b>. ' + (diag ? 'À retourner.' : e.coquesRetournees > 1 ? 'Retournés.' : 'Retourné.'));
    if (e.bouches) fait.push('<b>' + pl(e.bouches, 'trou', 'trous') + '</b> ' + (diag ? 'à fermer' : 'fermé' + (e.bouches > 1 ? 's' : '')) + ' par des triangles en éventail.');
    if (e.laisses) fait.push('<b>' + pl(e.laisses, 'bord', 'bords') + '</b> que l’application ne sait pas fermer (bord trop long ou qui ne se referme pas).');
    const bilan = B.etanche
      ? '<p><b style="color:var(--ok)">' + (diag ? (A.etanche ? 'Ce maillage est déjà étanche.' : 'Après réparation, le maillage serait étanche.') : 'Le maillage est maintenant étanche.') + '</b> Il est fait de ' + pl(r.coques, 'volume fermé', 'volumes fermés') + ', en ' + pl(r.morceaux, 'morceau qui se tient', 'morceaux qui se tiennent') + '.</p>'
      : '<p><b style="color:var(--erreur)">' + (diag ? 'Même après réparation, il resterait des défauts.' : 'Il reste des défauts que l’application ne sait pas corriger.') + '</b> Ils sont dessinés dans la vue. Il faudra reprendre la pièce dans le logiciel d’origine, ou laisser le trancheur la réparer.</p>';
    texte(NOMS_REP[quoi] + ' — « ' + o.nom.replace(/[<&]/g, '') + ' »',
      '<p>Un maillage est <b>étanche</b> quand chaque arête sépare exactement deux triangles, tournés du même côté : alors on sait où est la matière.</p>' +
      '<table class="rapport"><thead><tr><th></th><th>' + (diag ? 'Aujourd’hui' : 'Avant') + '</th><th>' + (diag ? 'Après réparation' : 'Après') + '</th></tr></thead><tbody>' +
      lignes.map(l => '<tr><td>' + l[0] + '</td><td class="n ' + (l[1] ? 'mal' : 'bien') + '">' + n(l[1]) + '</td><td class="n ' + (l[2] ? 'mal' : 'bien') + '">' + n(l[2]) + '</td></tr>').join('') +
      '<tr><td>Triangles</td><td class="n">' + n(A.triangles) + '</td><td class="n">' + n(B.triangles) + '</td></tr></tbody></table>' +
      (fait.length ? '<p><b>' + (diag ? 'Ce que l’application a trouvé' : 'Ce que l’application a fait') + '</b></p><ul class="etapes">' + fait.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '<p>Aucun défaut à corriger par cet outil.</p>') +
      bilan +
      (B.partagees ? '<p>' + n(B.partagees) + ' arêtes sont communes à plusieurs volumes fermés qui se touchent (un mur contre une dalle, un poteau sur sa semelle). Ce n’est pas un défaut : le trancheur les soude.</p>' : '') +
      (diag && !A.etanche ? '<p class="legende">Dans la vue : <i style="background:#db1a1a"></i>arêtes ouvertes · <i style="background:#8c26bf"></i>triangle en trop · <i style="background:#f2800d"></i>faces de sens contraire. Pour corriger : onglet <b>Modifier</b>, <b>Tout réparer</b>.</p>' : '') +
      (!diag ? '<p>Un retour en arrière est possible : <kbd>Ctrl</kbd> + <kbd>Z</kbd>.</p>' : ''));
  };

  /* ---------- l'exemple « Jeu d'échecs » : tout est construit avec les outils de l'atelier ----------
     Chaque pièce = un PROFIL TOURNÉ (le corps, de révolution), plus ce qui ne tourne pas : les créneaux
     de la tour et la couronne de la dame sont un seul perçage RÉPÉTÉ EN CERCLE, la croix du roi deux pavés,
     la tête du cavalier un pavé taillé en biais. Hauteurs : pion 32 → roi 56 mm, bases Ø 20 à 25. */
  const ECHECS = (() => {
    const arc = (cz, R, d0, d1, n) => {            // un arc de cercle décrit par n+1 points (une bille, une tête)
      const l = [];
      for (let k = 0; k <= n; k++) { const a = (d0 + (d1 - d0) * k / n) * Math.PI / 180; l.push({ r: Math.round(R * Math.cos(a) * 100) / 100, z: Math.round((cz + R * Math.sin(a)) * 100) / 100, c: 0 }); }
      return l;
    };
    const socle = (R, h1, h2, r2) => [{ r: R, z: 0, c: 1 }, { r: R, z: h1, c: 2.5 }, { r: r2, z: h2, c: 2 }];
    return { arc, socle };
  })();
  function jeuDEchecs() {
    const { arc, socle } = ECHECS, X = { pion: -92, tour: -56, cavalier: -20, fou: 16, dame: 52, roi: 88 };
    const tourne = (nom, x, pts, creux) => { const o = creer('tournage', [x, 0, 0]); o.nom = nom; o.etat = { pts, n: 32, creux: creux || 0, prof: 2.5, sel: 0 }; o.coul = 4; return o; };
    const bloc = (nom, pos, lx, ly, lz, role, rot) => { const o = creer('pave', pos); o.nom = nom; o.etat = { lx, ly, lz }; o.role = role || 'plein'; if (rot) o.rot = rot; o.coul = 4; return o; };
    /* la répétition en cercle, faite ici en code : c'est exactement ce que donne Modifier › Répéter › En cercle */
    const enCercle = (nom, n, x, rayon, z, lx, ly, lz) => {
      for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n; bloc(nom + ' ' + (k + 1), [Math.round((x + rayon * Math.cos(a)) * 100) / 100, Math.round(rayon * Math.sin(a) * 100) / 100, z], lx, ly, lz, 'creux', [0, 0, Math.round(a * 180 / Math.PI * 100) / 100]); }
    };

    /* Le pion : socle, collerette, col, bille. 32 mm. */
    tourne('Pion', X.pion, [...socle(10, 2.5, 6, 6.5), { r: 4.2, z: 13, c: 1.5 }, { r: 5.8, z: 16.5, c: 3 }, { r: 3.4, z: 20, c: 1.5 }, ...arc(25.8, 6, -55, 90, 8)], 12);
    /* La tour : fût droit, dessus creusé, quatre créneaux répétés en cercle. 36 mm. */
    tourne('Tour', X.tour, [...socle(11.5, 3, 7, 7.6), { r: 6.4, z: 22, c: 1.5 }, { r: 8.6, z: 26, c: 2 }, { r: 8.6, z: 36, c: 1 }], 14);
    { const o = creer('cylindre', [X.tour, 0, 29]); o.nom = 'Creux de la tour'; o.etat = { d: 10, h: 9, n: 24 }; o.role = 'creux'; }
    enCercle('Créneau', 4, X.tour, 9, 30, 9, 5.5, 8);
    /* Le cavalier : socle tourné, tête en pavé taillée en biais, naseau et crinière. 40 mm. */
    tourne('Cavalier', X.cavalier, [...socle(11.5, 3, 7, 7.6), { r: 5.6, z: 16, c: 2 }, { r: 6.4, z: 20, c: 2 }], 14);
    bloc('Encolure', [X.cavalier, -1, 18], 9, 11, 19, 'plein', [-20, 0, 0]);
    bloc('Tête du cavalier', [X.cavalier, 1.5, 30], 9, 15, 8);
    bloc('Museau', [X.cavalier, 6.5, 33], 12, 10, 6, 'creux', [-150, 0, 0]);
    bloc('Oreille', [X.cavalier, -4.5, 37.5], 4, 4, 4.5);
    /* Le fou : mitre ovale fendue en biais, bouton au sommet. 44 mm. */
    tourne('Fou', X.fou, [...socle(10.5, 2.5, 6.5, 7), { r: 4.4, z: 17, c: 2 }, { r: 6.6, z: 21, c: 3 }, { r: 3.8, z: 24.5, c: 1.5 }, ...arc(32, 6.6, -58, 90, 9)], 12);
    bloc('Fente du fou', [X.fou, 1.5, 28], 16, 2.4, 9, 'creux', [0, 28, 0]);
    { const o = creer('sphere', [X.fou, 0, 36]); o.nom = 'Bouton du fou'; o.etat = { d: 7, n: 20 }; o.coul = 4; }
    /* La dame : couronne de huit crans répétés en cercle, bille au sommet. 50 mm. */
    tourne('Dame', X.dame, [...socle(12, 3, 7, 8), { r: 5.8, z: 20, c: 2 }, { r: 7.4, z: 24, c: 3 }, { r: 5.4, z: 28, c: 1.5 }, { r: 9.4, z: 35, c: 2.5 }, { r: 9.4, z: 40, c: 1 }, { r: 4.6, z: 42.5, c: 1.5 }, ...arc(46, 3.6, -50, 90, 6)], 15);
    enCercle('Cran de la couronne', 8, X.dame, 9.6, 35.5, 7, 3.4, 6);
    /* Le roi : même corps, plus haut, surmonté d'une croix faite de deux pavés. 56 mm. */
    tourne('Roi', X.roi, [...socle(12.5, 3, 7.5, 8.5), { r: 6.2, z: 22, c: 2 }, { r: 8, z: 26, c: 3 }, { r: 5.8, z: 30, c: 1.5 }, { r: 9.6, z: 37, c: 2.5 }, { r: 9.6, z: 42, c: 1 }, { r: 4.2, z: 45, c: 1.5 }], 16);
    bloc('Croix (montant)', [X.roi, 0, 44], 4, 3.4, 12);
    bloc('Croix (traverse)', [X.roi, 0, 48], 10, 3.4, 3.6);
  }

  const EXEMPLES = [
    { nom: 'Support percé', texte: 'un pavé, une nervure et deux perçages : les opérations booléennes',
      faire() { let o = creer('pave'); o.nom = 'Semelle'; o.etat = { lx: 70, ly: 40, lz: 10 }; o = creer('pave', [0, 0, 10]); o.nom = 'Nervure'; o.etat = { lx: 8, ly: 40, lz: 24 };
        for (const x of [-22, 22]) { o = creer('cylindre', [x, 0, -2]); o.nom = 'Perçage ' + (x < 0 ? 1 : 2); o.etat = { d: 8, h: 14, n: 32 }; o.role = 'creux'; } } },
    { nom: 'Vase sur son socle', texte: 'une courbe NURBS tournée autour d’un axe, posée sur un prisme',
      faire() { let o = creer('prisme'); o.nom = 'Socle'; o.etat = { d: 76, h: 6, n: 8 }; o = creer('revolution', [0, 0, 6]); o.nom = 'Vase'; } },
    { nom: 'Trois méthodes côte à côte', texte: 'une équerre paramétrique, une forme subdivisée, des boules qui fusionnent',
      faire() { creer('equerre', [-70, 0, 0]); creer('subdivision', [0, 0, 0]); creer('boules', [70, 0, 0]); } },
    { nom: 'Jeu d’échecs', texte: 'six pièces tournées, des créneaux et une couronne répétés en cercle : de la conception à l’impression',
      faire: jeuDEchecs }
  ];
  function nouveau(nom, faire) { const p = { nom, n: 0, objets: [] }; P = p; if (faire) faire(); installer(P, true); fermerFenetres(); }
  const confirmer = () => !P.objets.length || window.confirm('Le projet en cours sera remplacé. Continuer ?\n(Enregistre-le d’abord si tu veux le garder.)');

  /* ---------- menu Fichier, onglets, fenêtres ---------- */
  function ouvrirFenetre(id) { $(id).classList.add('ouvert'); const b = $(id).querySelector('[data-fermer], button'); if (b) b.focus(); }
  function fermerFenetres() { document.querySelectorAll('.voile.ouvert').forEach(v => v.classList.remove('ouvert')); }
  function texte(titre, html) { $('fenTexteTitre').textContent = titre; $('fenTexteCorps').innerHTML = html; ouvrirFenetre('fenTexte'); }
  document.querySelectorAll('.voile').forEach(v => v.addEventListener('click', e => { if ((e.target === v && v.id !== 'fenAccueil') || e.target.hasAttribute('data-fermer')) v.classList.remove('ouvert'); }));
  const AIDE = `
<p><b>1. Créer.</b> Dans l’onglet <b>Créer</b>, clique un outil (Pavé, Révolution, Voxels…), puis clique sur le plateau : l’élément est posé là. Un clic sur le dessus d’un élément pose le nouveau dessus.</p>
<p><b>2. Régler.</b> L’élément sélectionné montre ses réglages dans la fenêtre <b>Propriétés</b>, à gauche : nom, rôle, position, puis sa forme. Les points de contrôle, les faces ou les cubes se manipulent directement dans la vue.</p>
<p><b>3. Placer.</b> Dans la vue, la poignée <b>bleue</b> déplace l’élément sur le plateau, la <b>verte</b> le monte, la <b>violette</b> le fait tourner. Au clavier, les <b>flèches</b> déplacent de 1 mm — <kbd>Maj</kbd> pour 10 mm, <kbd>Ctrl</kbd> pour 0,1 mm — et <kbd>Page haut</kbd> / <kbd>Page bas</kbd> montent et descendent.</p>
<p><b>4. Redimensionner.</b> Fenêtre <b>Propriétés</b>, bloc <b>Taille</b> : les trois <b>dimensions en millimètres</b> se tapent directement, et <b>Garder les proportions</b> fait suivre les deux autres. L’échelle marche sur <b>n’importe quel volume</b>, quelle que soit la méthode qui l’a construit — un pavé, une pièce tournée, une forme subdivisée, un fichier STL importé. Le ruban <b>Modifier</b> a aussi <b>Agrandir</b>, <b>Réduire</b> et <b>Taille d’origine</b>. Les cotes de la forme elle-même (longueur d’un pavé, diamètre d’un cylindre) restent dans le bloc <b>Forme</b> : l’échelle les multiplie.</p>
<p><b>Copier et coller.</b> Onglet <b>Modifier</b>, groupe <b>Presse-papiers</b>, ou au clavier : <kbd>Ctrl</kbd> + <kbd>C</kbd> copier, <kbd>Ctrl</kbd> + <kbd>X</kbd> couper, <kbd>Ctrl</kbd> + <kbd>V</kbd> coller (la copie arrive décalée de 10 mm), <kbd>Ctrl</kbd> + <kbd>D</kbd> dupliquer sur place, <kbd>Suppr</kbd> supprimer.</p>
<p><b>Insérer un fichier STL.</b> Onglet <b>Créer</b>, bouton <b>Fichier STL</b> (ou menu Fichier) : une pièce dessinée dans un autre logiciel arrive sur le plateau, centrée et posée. Elle se déplace, se tourne, se perce et se contrôle comme les autres ; seule son <b>échelle</b> se règle.</p>
<p><b>L’onglet Jeu.</b> Tous les outils d’une <b>pièce de jeu</b> (pion, tour, cavalier, fou, dame, roi) réunis au même endroit, dans l’ordre du travail : <b>Tourner la pièce</b> (profil tourné, révolution), <b>Ajouter</b> ce qui ne tourne pas (pavé, cylindre, sphère, prisme), <b>Creuser</b> (plein ou perçage), <b>Répéter</b> (en cercle, en ligne), <b>Mesurer</b> (mesure et boîte englobante), <b>Finir</b> (poser, centrer, fusionner, exporter en STL) et <b>Modèle</b> (le jeu d’échecs d’exemple, la méthode du tournage). Ce sont les mêmes outils que dans les autres onglets : rien de nouveau à apprendre, tout est simplement rassemblé.</p>
<p><b>Mesurer.</b> Onglet <b>Jeu</b> ou <b>Vue</b>, bouton <b>Mesurer</b> : clique <b>deux points</b> dans la vue. Chaque point s’<b>accroche au sommet</b> le plus proche de la facette visée ; sinon il se pose à l’endroit cliqué, ou sur le plateau. La <b>distance</b>, les <b>écarts X, Y et Z</b> et la distance <b>à plat</b> s’affichent dans Propriétés et dans la barre du bas ; dans la vue, un trait relie les deux points et un escalier fin montre les trois écarts. Un nouveau clic recommence une mesure, <kbd>Échap</kbd> quitte l’outil.</p>
<p><b>Boîte englobante.</b> Même groupe, bouton <b>Boîte englobante</b> : il montre ou cache la plus petite boîte qui contient toute la pièce, avec ses <b>trois cotes</b> (largeur, profondeur, hauteur). C’est l’<b>encombrement</b> : ce qu’il faut connaître pour savoir si la pièce entre dans l’imprimante, dans une boîte de jeu, ou à côté de ses voisines.</p>
<p><b>Sculpter.</b> Onglet <b>Sculpture</b>, bouton <b>Nouvelle boule</b> : une boule de « terre numérique » arrive sur le plateau et le mode Sculpture s’ouvre. <b>Glisse sur la pièce pour la déformer, glisse à côté pour tourner la vue.</b> Six brosses : <b>Tirer</b> (sortir la matière), <b>Gonfler</b>, <b>Lisser</b>, <b>Aplatir</b>, <b>Pincer</b> (faire une arête) et <b>Déplacer</b> (tirer une zone comme avec le pouce) — touches <kbd>1</kbd> à <kbd>6</kbd>. <kbd>Maj</kbd> lisse tant qu’on l’appuie, <kbd>Alt</kbd> creuse au lieu de sortir, <kbd>[</kbd> et <kbd>]</kbd> changent la taille du pinceau. La <b>symétrie</b> refait le même geste de l’autre côté : indispensable pour un visage ou un animal. Le <b>détail dynamique</b> recoupe tout seul les triangles trop étirés sous le pinceau : la matière reste fine là où on sculpte, et on peut tirer une longue pointe sans que le maillage se distende. La <b>finesse du détail</b> règle la taille des plus petits triangles — plus c’est fin, plus la sculpture tient le détail, plus le fichier est lourd. <kbd>Échap</kbd> quitte.</p>
<p><b>Dessiner un profil (esquisse).</b> Onglet <b>Jeu</b>, bouton <b>Dessiner un profil</b> : on travaille sur un <b>plan vertical</b>, comme sur une feuille. On trace d’abord l’<b>axe de rotation</b> — deux clics, où l’on veut, droit ou penché — puis les points du <b>profil</b>, tous du même côté de l’axe. Avant chaque point, on choisit dans le ruban comment il sera relié au précédent : <b>droite</b>, <b>arc</b>, <b>demi-cercle</b>, <b>arc par 3 points</b> (on clique d’abord le point du milieu) ou <b>spline</b>. La pièce se construit sous les yeux à chaque clic.</p>
<p><b>Les clics s’accrochent.</b> Sur une pièce déjà posée, le point se colle au <b>sommet</b> le plus proche (repère vert) : c’est ainsi qu’on pose une pièce exactement sur une autre. Près de l’axe, il se colle à l’<b>axe</b> (repère bleu) pour fermer le profil. Ailleurs il se pose sur la <b>grille</b>, au pas choisi (0,5 · 1 · 5 mm), ou librement. L’axe peut aussi être <b>repris d’une autre pièce</b> : on la choisit dans la liste et l’esquisse prend son axe de révolution. <kbd>Suppr</kbd> efface le dernier point, <kbd>Entrée</kbd> termine, <kbd>Échap</kbd> aussi. Le plan de travail se choisit : de face, de côté, ou tourné d’un angle.</p>
<p><b>Tourner une pièce (profil tourné).</b> Onglets <b>Jeu</b> et <b>Créer</b>, groupe <b>Tournage</b> : le profil <b>passe par les points</b> que tu poses, ce qui permet de lire les cotes directement. Tire les points dans la vue, ou tape le rayon et la cote dans <b>Propriétés</b>. Chaque segment se trace comme dans une esquisse de CAO : <b>droite</b>, <b>arc de cercle</b> (réglé par son bombé), <b>demi-cercle</b> (qui le reste quand on bouge les points), <b>arc par 3 points</b> (on attrape le point violet dans la vue) ou <b>spline</b>. Entre deux droites, un sommet peut recevoir un <b>congé</b>. On choisit l’<b>axe de révolution</b> — vertical, ou couché en X ou en Y — et l’<b>épaisseur de la peau</b> : au-delà de 0, la pièce devient une <b>coque</b> de cette épaisseur, ouverte par le dessous, bien plus légère et bien plus rapide à imprimer. Sans peau, l’<b>évidement sous la base</b> creuse un simple logement, pour alléger ou coller un feutre. C’est la méthode des pieds, des boutons, des barreaux — et des pièces de jeu : pion, tour, fou, dame, roi.</p>
<p><b>Répéter un élément.</b> Onglets <b>Jeu</b> et <b>Modifier</b>, groupe <b>Répéter</b> : <b>En cercle</b> recopie l’élément autour d’un axe (les créneaux d’une tour, la couronne d’une dame, les rayons d’une roue) ; <b>En ligne</b> le recopie à intervalles réguliers. Pour le cercle, tu choisis l’<b>axe de rotation</b> : <b>vertical</b>, <b>horizontal</b> dans le sens X ou Y, ou bien <b>l’axe d’une pièce existante</b> — l’application lit alors l’axe propre de cette pièce, qu’il soit vertical, horizontal ou incliné (une pièce couchée a un axe couché). Tu donnes ensuite le <b>point de passage</b> (X, Y, Z), que le bouton « Prendre la pièce choisie » remplit tout seul. Autour d’un axe horizontal, des copies passent sous le plateau : « Poser » les remonte. Un élément en <b>perçage</b> répété creuse autant de fois la pièce qu’il traverse.</p>
<p><b>Vis et écrous normalisés.</b> Onglet <b>Créer</b>, groupe <b>Visserie</b> : une vis (tête hexagonale, tête CHC ou tige filetée) ou un écrou, au filetage métrique ISO. Dans <b>Propriétés</b>, choisis le diamètre (M2 à M24), le <b>pas</b> parmi ceux de la norme ISO 261 (pas gros ou pas fin), la longueur et le sens du filet ; la désignation normalisée s’affiche. Le <b>jeu pour l’impression</b> laisse la vis entrer dans un écrou imprimé.</p>
<p><b>Éditer un maillage (comme dans Blender).</b> Choisis un élément et appuie sur <kbd>Tab</kbd> (ou onglet <b>Maillage</b>) : un pavé, un cylindre, une pièce importée… devient un <b>maillage éditable</b>. En <b>mode Édition</b>, choisis des sommets (<kbd>1</kbd>), des arêtes (<kbd>2</kbd>) ou des faces (<kbd>3</kbd>) — <kbd>Maj</kbd> + clic pour en ajouter, <kbd>A</kbd> pour tout — puis un outil : Extruder <kbd>E</kbd>, Insérer <kbd>I</kbd>, Couper en boucle <kbd>Ctrl</kbd> <kbd>R</kbd>, Biseauter <kbd>Ctrl</kbd> <kbd>B</kbd>, Remplir <kbd>F</kbd>, Relier <kbd>J</kbd>, Couteau <kbd>K</kbd>, Dissoudre <kbd>Ctrl</kbd> <kbd>X</kbd>, Fusionner <kbd>M</kbd>, Glisser <kbd>G</kbd> <kbd>G</kbd>, Déplacer <kbd>G</kbd>, Échelle <kbd>S</kbd>, Tourner <kbd>R</kbd>, Supprimer <kbd>X</kbd>. Bouge la souris, clique pour valider, <kbd>Échap</kbd> pour annuler ; on peut taper une valeur, et <kbd>X</kbd> <kbd>Y</kbd> <kbd>Z</kbd> pour rester sur un axe. Le bloc <b>Ajuster</b> corrige ensuite la dernière opération. <kbd>Tab</kbd> pour terminer.</p>
<p><b>Réparer un maillage.</b> Une pièce importée n’est pas toujours <b>étanche</b>. Onglet <b>Modifier</b>, groupe <b>Réparer le maillage</b> : le <b>Diagnostic</b> compte les défauts et les dessine dans la vue ; <b>Tout réparer</b> recoud les arêtes, ôte les objets en double, remet les faces à l’endroit et bouche les petits trous.</p>
<p><b>Laboratoire de physique.</b> Onglet <b>Physique</b> : neuf expériences sur les pièces du projet. <b>Tout à la fois</b> (toutes les pièces deviennent de vrais objets : elles tombent, se heurtent, s’empilent, glissent, rebondissent, tournent, le vent les pousse et un choc violent les casse — tous les principes agissent ensemble), <b>Gravité</b> (centre de gravité, polygone d’appui, basculement), <b>Chocs</b> (chute réglable, rebonds, force du choc, casse selon le matériau), <b>Soufflerie</b> (le vent pousse toutes les pièces ; échelle 1/1 à 1/200, comme un essai sur maquette), <b>Poulies</b> (poulie fixe, mobile, palans), <b>Engrenages</b> (les roues de même module et au bon entraxe s’entraînent), <b>Vissage</b> (toutes les paires vis / écrou du projet : l’écrou ne prend que si le filetage est le même, puis serrage jusqu’à la rupture), <b>Flexion</b> (poutre sur deux appuis, en console ou encastrée aux deux bouts, avec son poids propre, jusqu’à la rupture) et <b>Inertie</b> (même couple, démarrages différents). Clique une pièce pour la choisir, choisis le <b>matériau</b>, puis <kbd>Espace</kbd> pour lancer. Le projet n’est pas modifié ; <kbd>Échap</kbd> pour quitter. Les valeurs sont des ordres de grandeur.</p>
<p><b>4. Percer et assembler.</b> Onglet <b>Modifier</b> : un élément passé en <b>Perçage</b> enlève de la matière aux éléments pleins qu’il traverse. <b>Fusionner</b> remplace tous les éléments par un seul maillage.</p>
<p><b>5. Regarder.</b> Glisser : tourner la vue 3D. Clic droit ou <kbd>Maj</kbd> + glisser : déplacer la vue. Molette : zoom. Le <b>cube</b> en haut à droite de la vue 3D la tourne vers la face, le dessus, le côté.</p>
<p><b>6. Plusieurs vues.</b> Onglet <b>Vue</b> : affiche 1, 2, 3 ou 4 fenêtres. Le <b>menu déroulant en haut à gauche</b> de chaque fenêtre choisit ce qu’elle montre : 3D, plan (dessus), face, arrière, côté droit, côté gauche ou <b>section</b>. Glisse les <b>séparateurs</b> entre les fenêtres pour les redimensionner. Les vues en plan, de face, de côté et la section sont sans perspective : on y glisse pour déplacer la vue, et on peut y sélectionner et déplacer les éléments comme en 3D.</p>
<p><b>La section</b> coupe la pièce par un plan vertical : le curseur de la fenêtre déplace ce plan, la matière coupée est hachurée, et un trait de coupe fléché apparaît sur le plateau dans les autres vues.</p>
<p><b>7. Imprimer.</b> Le volet <b>Impression 3D</b> dit si la pièce est imprimable. L’onglet <b>Imprimer</b> montre les couches et exporte le fichier STL.</p>
<p><b>Raccourcis.</b> <kbd>Ctrl</kbd> + <kbd>Z</kbd> annuler · <kbd>Ctrl</kbd> + <kbd>Y</kbd> rétablir · <kbd>Ctrl</kbd> + <kbd>C</kbd> copier · <kbd>Ctrl</kbd> + <kbd>X</kbd> couper · <kbd>Ctrl</kbd> + <kbd>V</kbd> coller · <kbd>Ctrl</kbd> + <kbd>D</kbd> dupliquer · <kbd>Suppr</kbd> supprimer · <kbd>flèches</kbd> déplacer de 1 mm (<kbd>Maj</kbd> 10 mm, <kbd>Ctrl</kbd> 0,1 mm) · <kbd>Page haut</kbd> / <kbd>Page bas</kbd> monter et descendre · <kbd>Tab</kbd> éditer le maillage · <kbd>F</kbd> cadrer · <kbd>Échap</kbd> lâcher l’outil ou la sélection.</p>
<p><b>À la souris.</b> Clic : choisir un élément · glisser : tourner la vue · clic droit ou <kbd>Maj</kbd> + glisser : déplacer la vue · molette : zoomer.</p>`;
  const APROPOS = `
<p>Version ${VERSION}. <b>Model Educ Studio est un outil pédagogique, pas un logiciel professionnel.</b> Il fait manipuler, dans une interface à ruban, sept méthodes de modélisation 3D, les règles de base de l’impression 3D et quelques lois de la mécanique. Il ne remplace ni un logiciel de CAO (Fusion 360, FreeCAD, Blender, Revit…), ni un trancheur (Cura, PrusaSlicer, Bambu Studio).</p>
<p><b>Ce que le contrôle vérifie.</b> Maillage étanche, dimensions et plateau, volume, surplombs à plus de 45°, surface de contact, morceaux séparés. <b>Ce qu’il ne vérifie pas :</b> l’épaisseur minimale des parois, les faces qui se traversent, les ponts. La masse est un ordre de grandeur (PLA à 1,24 g/cm³, coque de 0,8 mm, remplissage à 15 %).</p>
<p><b>Ce que le laboratoire de physique simplifie.</b> Les pièces sont supposées pleines et faites d’un seul matériau ; les valeurs des matériaux sont des ordres de grandeur. Les contacts entre pièces sont calculés sur leur <b>enveloppe convexe</b> : un creux ne retient pas une autre pièce. La flexion suit la théorie des poutres ; le choc compare l’énergie apportée à celle que la matière peut encaisser ; le vent suit la formule F = ½ ρ v² Cx S, sans les règles de l’Eurocode 1. Ce n’est pas un logiciel de calcul de structure.</p>
<p><b>Limites des perçages et de la fusion.</b> Ces opérations booléennes sont calculées dans la page ; au-delà de ${LIMITE.toLocaleString('fr-FR')} triangles, elles ne sont pas appliquées et l’application le dit.</p>
<p><b>Fichiers.</b> Un STL inséré est lu en millimètres, jusqu’à ${MAX_STL.toLocaleString('fr-FR')} triangles ; un projet qui contient une grosse pièce importée peut ne pas tenir dans la mémoire du navigateur : enregistre-le en fichier. L’export STL est en millimètres. Le projet est gardé dans ce navigateur, sur cet ordinateur seulement ; « Enregistrer le projet » en fait un fichier. Rien n’est envoyé sur Internet.</p>
<p><b>Fonctionnement.</b> Tout est calculé dans la page, sans bibliothèque extérieure : l’application marche aussi hors ligne, en ouvrant index.html.</p>
<p>Sur une idée de <b>Jean-Philippe Amat</b>, lycée Urbain Vitry, Toulouse · Créateur : Claude. Licence Creative Commons <b>CC BY-NC-SA 4.0</b> : partage et adaptation autorisés, avec mention de l’auteur, sans usage commercial, sous la même licence.</p>`;

  const menu = $('menuFichier');
  const fermerMenu = () => { menu.classList.remove('ouvert'); $('btnFichier').setAttribute('aria-expanded', 'false'); };
  const entree = (lib, raccourci, fn) => { const b = el('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.append(lib); if (raccourci) b.appendChild(el('small', '', raccourci)); b.addEventListener('click', () => { fermerMenu(); fn(); }); menu.appendChild(b); };
  entree('Nouveau projet', '', () => { if (confirmer()) nouveau('Sans titre'); });
  entree('Ouvrir un fichier…', '.json', () => { if (confirmer()) $('fichierOuvrir').click(); });
  entree('Insérer un fichier STL…', '.stl', () => $('fichierSTL').click());
  entree('Enregistrer le projet', '.json', enregistrer);
  menu.appendChild(el('hr')); menu.appendChild(el('div', 'rubrique', 'Exemples'));
  for (const ex of EXEMPLES) entree(ex.nom, '', () => { if (confirmer()) nouveau(ex.nom, ex.faire); });
  menu.appendChild(el('hr'));
  entree('Exporter en STL', 'pour le trancheur', exporter);
  menu.appendChild(el('hr'));
  entree('Écran d’ouverture', '', ouvrirAccueil);
  entree('À propos et licence', '', () => texte('À propos de Model Educ Studio', APROPOS));
  $('btnFichier').addEventListener('click', e => { e.stopPropagation(); const ouvert = menu.classList.toggle('ouvert'); $('btnFichier').setAttribute('aria-expanded', ouvert); if (ouvert) menu.querySelector('button').focus(); });
  document.addEventListener('click', e => { if (!menu.contains(e.target)) fermerMenu(); });

  const barre = $('onglets'), avant = barre.querySelector('.titre');
  for (const [k, lib] of ONGLETS) { const b = el('button', '', lib); b.type = 'button'; b.dataset.onglet = k; b.addEventListener('click', () => { onglet = k; if (enLabo() && !['physique', 'vue', 'comprendre'].includes(k)) LAB.fermer(); ruban(); }); barre.insertBefore(b, avant); }
  $('btnAnnuler').addEventListener('click', annuler); $('btnRetablir').addEventListener('click', retablir);
  $('exporter').addEventListener('click', exporter);
  $('etLicence').addEventListener('click', () => texte('À propos de Model Educ Studio', APROPOS));

  window.addEventListener('keydown', e => {
    const saisie = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName), k = e.key.toLowerCase();
    if (!saisie && !document.querySelector('.voile.ouvert') && !menu.classList.contains('ouvert')) {
      if (enScu() && !e.ctrlKey && !e.metaKey && SCU.touche(e)) { e.preventDefault(); return; }
      if (enEsq() && !e.ctrlKey && !e.metaKey && ESQ.touche(e)) { e.preventDefault(); return; }
      if (enLabo() && !e.ctrlKey && !e.metaKey && LAB.touche(e)) { e.preventDefault(); return; }
      if (ED && ED.actif && ED.touche(e)) { e.preventDefault(); return; }
      if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && selO() && !enLabo()) { e.preventDefault(); ED.entrer(); return; }
    }
    if (e.key === 'Escape') { if (menu.classList.contains('ouvert')) return fermerMenu(); if (document.querySelector('.voile.ouvert:not(#fenAccueil)')) return fermerFenetres(); if (enScu()) return SCU.sortir(); if (enEsq()) return; if (mesure) return prendreMesure(false); if (outil) return prendreOutil(null); if (sel !== null && !saisie) selectionner(null); return; }
    if (saisie || document.querySelector('.voile.ouvert')) return;
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); annuler(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); retablir(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); commande('dupliquer'); }
    else if ((e.ctrlKey || e.metaKey) && k === 'c') { e.preventDefault(); copier(false); }
    else if ((e.ctrlKey || e.metaKey) && k === 'x') { e.preventDefault(); copier(true); }
    else if ((e.ctrlKey || e.metaKey) && k === 'v') { e.preventDefault(); coller(); }
    else if (e.key === 'Delete') commande('supprimer');
    else if (/^Arrow(Left|Right|Up|Down)$|^Page(Up|Down)$/.test(e.key)) {
      /* déplacer au clavier : 1 mm, 10 mm avec Maj, 0,1 mm avec Ctrl — comme dans les logiciels de dessin */
      const o = selO(); if (!o) return;
      e.preventDefault();
      const d = e.shiftKey ? 10 : (e.ctrlKey || e.metaKey) ? 0.1 : 1;
      const v = { ArrowLeft: [-d, 0, 0], ArrowRight: [d, 0, 0], ArrowUp: [0, d, 0], ArrowDown: [0, -d, 0], PageUp: [0, 0, d], PageDown: [0, 0, -d] }[e.key];
      for (let i = 0; i < 3; i++) o.pos[i] = Math.round((o.pos[i] + v[i]) * 100) / 100;
      monde(o); if (cache(o).bb[0][2] < -1e-9) poserSurPlateau(o);
      app.valider(); app.panneau();
    }
    else if (k === 'f' && !e.ctrlKey && !e.metaKey) app.cadrer(!!selO());
  });

  /* tableau de comparaison */
  const COMPARER = [
    ['Solides et booléens', 'Pavé, Cylindre, Cône, Sphère, Tore, Prisme + Perçage, Fusionner', 'Des solides simples unis ou soustraits', 'Supports, boîtiers, pièces percées', 'Formes souples', 'Tinkercad, OpenSCAD'],
    ['Courbes NURBS', 'Révolution', 'Des courbes pilotées par des points de contrôle', 'Vase, carrosserie, objet design', 'Formes ramifiées', 'Rhino, Alias, Fusion 360'],
    ['Révolution d’un profil coté', 'Profil tourné + Répéter en cercle', 'Un profil qui passe par des points cotés, tourné autour d’un axe', 'Pieds, boutons, barreaux, pièces de jeu', 'Tout ce qui n’est pas de révolution', 'La fonction Révolution de SolidWorks, Fusion 360, FreeCAD'],
    ['Maillage polygonal', 'Polygones', 'Des sommets, des arêtes et des faces déplacés à la main', 'Objets à facettes, retouche de STL', 'Cotes non pilotées', 'Blender, SketchUp'],
    ['Subdivision de surface', 'Subdivision', 'Une cage grossière adoucie par le calcul', 'Formes organiques, poignées', 'Cotes précises', 'Blender, Maya, 3ds Max'],
    ['Surfaces implicites', 'Boules, Gyroïde', 'Une formule qui dit « dedans » ou « dehors »', 'Formes qui fusionnent, treillis', 'Arêtes vives', 'nTop, métaballes de Blender'],
    ['Volumique (voxels)', 'Voxels', 'Des petits cubes pleins ou vides', 'Volumes scannés, sculpture par blocs', 'Courbes en escalier', 'MagicaVoxel, imagerie médicale'],
    ['Sculpture numérique', 'Sculpture (onglet Sculpture)', 'De la matière poussée au pinceau sur un maillage dense', 'Personnages, créatures, reliefs, bijoux', 'Tout ce qui demande des cotes', 'ZBrush, Blender (mode Sculpture), Nomad Sculpt'],
    ['Paramétrique', 'Équerre, Boîte, Roue dentée, Vis, Écrou', 'Des cotes, des relations, un arbre de construction', 'Pièces mécaniques, familles de pièces', 'Demande de prévoir la construction', 'SolidWorks, Onshape, FreeCAD, Revit']
  ];
  $('tableComparer').innerHTML = '<thead><tr><th>Méthode</th><th>Outils du ruban</th><th>On décrit la pièce par…</th><th>Idéale pour</th><th>Moins à l’aise pour</th><th>Vrais logiciels</th></tr></thead><tbody>' + COMPARER.map(l => '<tr>' + l.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody>';

  /* ---------- répéter un élément : en cercle (créneaux, couronne) ou en ligne ---------- */
  const LIMITE_OBJETS = 150;
  function ouvrirRepeter(motif) {
    const o = selO(); if (!o) return dire('Choisis d’abord l’élément à répéter.', true);
    $('repMotif').value = motif;
    /* la liste des pièces dont on peut reprendre l'axe */
    const sl = $('repAxePiece'), avant = sl.value; sl.innerHTML = '';
    for (const x of P.objets) { const op = document.createElement('option'); op.value = x.id; op.textContent = x.nom; sl.appendChild(op); }
    sl.value = [...sl.options].some(op => op.value === avant) ? avant : String(o.id);
    $('repCX').value = 0; $('repCY').value = 0; $('repCZ').value = 0;
    majRepeter(); ouvrirFenetre('fenRepeter');
  }
  /* l'axe demandé : une direction et un point de passage */
  function axeRepeter() {
    const d = $('repAxeDir').value, p = [+$('repCX').value || 0, +$('repCY').value || 0, +$('repCZ').value || 0];
    if (d !== 'piece') return { u: d === 'x' ? [1, 0, 0] : d === 'y' ? [0, 1, 0] : [0, 0, 1], p, nom: d === 'z' ? 'vertical' : 'horizontal, dans le sens ' + d.toUpperCase() };
    const o = obj(+$('repAxePiece').value);
    if (!o) return { u: [0, 0, 1], p, nom: 'vertical' };
    const R = mat(o.rot), u = V.norm([R[2], R[5], R[8]]);                    // l'axe propre de la pièce : son Z local, vu dans le monde
    const dr = Math.abs(u[2]) > 0.999 ? 'vertical' : Math.abs(u[0]) > 0.999 ? 'horizontal, dans le sens X' : Math.abs(u[1]) > 0.999 ? 'horizontal, dans le sens Y' : Math.abs(u[2]) < 0.001 ? 'horizontal' : 'incliné';
    return { u, p, nom: dr + ', celui de « ' + o.nom + ' »' };
  }
  function majRepeter() {
    const o = selO(), cercle = $('repMotif').value === 'cercle', surPiece = $('repAxeDir').value === 'piece';
    document.querySelectorAll('#fenRepeter .repC').forEach(x => { x.style.display = cercle ? '' : 'none'; });
    document.querySelectorAll('#fenRepeter .repL').forEach(x => { x.style.display = cercle ? 'none' : ''; });
    if (cercle) document.querySelectorAll('#fenRepeter .repP').forEach(x => { x.style.display = surPiece ? '' : 'none'; });
    $('repSujet').innerHTML = o ? 'L’élément <b>« ' + o.nom + ' »</b> sera recopié. Les copies gardent son rôle : un <b>perçage</b> répété creuse autant de fois la pièce qu’il traverse.' : 'Aucun élément choisi.';
    $('repCreer').disabled = !o;
    const n = Math.max(2, Math.min(60, Math.round(+$('repN').value) || 2));
    let t;
    if (!cercle) t = 'Chaque copie est décalée du pas indiqué par rapport à la précédente.';
    else {
      const a = axeRepeter();
      t = 'Axe ' + a.nom + ', passant par (' + nb(a.p[0], 1) + ' · ' + nb(a.p[1], 1) + ' · ' + nb(a.p[2], 1) + '). Pour des créneaux ou une couronne, pose l’axe sur celui de la pièce à creuser.';
      if (Math.abs(a.u[2]) < 0.999) t += ' Attention : autour d’un axe horizontal ou incliné, des copies passent sous le plateau — « Poser » les remonte.';
    }
    $('repAide').textContent = t + ' ' + (n - 1) + ' copie' + (n > 2 ? 's seront créées' : ' sera créée') + ' en plus de l’original.';
  }
  function repeter() {
    const o = selO(); if (!o) return;
    const n = Math.max(2, Math.min(60, Math.round(+$('repN').value) || 2));
    if (P.objets.length + n - 1 > LIMITE_OBJETS) return dire('Trop d’éléments : le projet est limité à ' + LIMITE_OBJETS + '. Réduis le nombre de copies, ou fusionne d’abord.', true);
    const faire = k => { const c = copie(o); c.id = ++P.n; c.nom = o.nom + ' ' + (k + 1); P.objets.push(c); return c; };
    if ($('repMotif').value === 'cercle') {
      const ax = axeRepeter(), total = +$('repAngle').value || 360, tourner = $('repTourner').checked;
      const complet = Math.abs(total - 360) < 1e-9, pas = total * Math.PI / 180 / (complet ? n : n - 1);
      const Q = ME.Phys, r0 = V.sub(o.pos, ax.p), R0 = Q.deEuler(o.rot);
      for (let k = 1; k < n; k++) {
        const c = faire(k), Rk = Q.rot(ax.u, pas * k);                      // rotation autour d'un axe quelconque (Rodrigues)
        c.pos = V.add(ax.p, Q.app(Rk, r0)).map(x => Math.round(x * 100) / 100);
        if (tourner) c.rot = Q.versEuler(Q.mul(Rk, R0));
      }
    } else {
      const px = +$('repPX').value || 0, py = +$('repPY').value || 0, pz = +$('repPZ').value || 0;
      for (let k = 1; k < n; k++) { const c = faire(k); c.pos[0] = Math.round((o.pos[0] + px * k) * 100) / 100; c.pos[1] = Math.round((o.pos[1] + py * k) * 100) / 100; c.pos[2] = Math.round((o.pos[2] + pz * k) * 100) / 100; }
    }
    app.valider(); app.panneau(); fermerFenetres();
    dire((n - 1) + ' copie' + (n > 2 ? 's créées' : ' créée') + ' de « ' + o.nom + ' » (Ctrl + Z pour revenir).');
  }
  $('repMotif').addEventListener('change', majRepeter);
  $('repN').addEventListener('input', majRepeter);
  $('repAxeDir').addEventListener('change', () => { if ($('repAxeDir').value === 'piece') prendrePointPiece(+$('repAxePiece').value); majRepeter(); });
  $('repAxePiece').addEventListener('change', () => { prendrePointPiece(+$('repAxePiece').value); majRepeter(); });
  for (const id of ['repCX', 'repCY', 'repCZ', 'repAngle']) $(id).addEventListener('input', majRepeter);
  function prendrePointPiece(id) { const o = obj(id); if (!o) return; $('repCX').value = Math.round(o.pos[0] * 100) / 100; $('repCY').value = Math.round(o.pos[1] * 100) / 100; $('repCZ').value = Math.round(o.pos[2] * 100) / 100; }
  $('repAxe').addEventListener('click', () => { const o = selO(); if (!o) return; $('repAxeDir').value = 'piece'; $('repAxePiece').value = String(o.id); prendrePointPiece(o.id); majRepeter(); });
  $('repCreer').addEventListener('click', repeter);

  /* imprimante */
  function majPlateau() {
    const pl = reglages.plateau; vue.plateau(pl[0], pl[1]);
    $('plX').value = pl[0]; $('plY').value = pl[1]; $('plZ').value = pl[2];
    const s = $('choixPlateau'), v = pl.join(','); s.value = [...s.options].some(o => o.value === v) ? v : 'perso';
  }
  $('choixPlateau').addEventListener('change', e => { if (e.target.value !== 'perso') { reglages.plateau = e.target.value.split(',').map(Number); sauverReglages(); majPlateau(); app.maj(false); app.panneau(); } });
  ['plX', 'plY', 'plZ'].forEach((id, k) => $(id).addEventListener('change', e => { reglages.plateau[k] = Math.min(500, Math.max(50, Math.round(+e.target.value) || 220)); sauverReglages(); majPlateau(); app.maj(false); app.panneau(); }));

  /* écran d'ouverture */
  function ouvrirAccueil() {
    const garde = P.objets.length > 0;
    $('accReprendre').style.display = garde ? '' : 'none';
    $('accReprendreTexte').textContent = '« ' + P.nom + ' », ' + P.objets.length + ' élément' + (P.objets.length > 1 ? 's' : '') + ' gardé' + (P.objets.length > 1 ? 's' : '') + ' dans ce navigateur';
    ouvrirFenetre('fenAccueil'); (garde ? $('accReprendre') : $('accNouveau')).focus();
  }
  $('accNouveau').addEventListener('click', () => { if (confirmer()) nouveau('Sans titre'); });
  $('accReprendre').addEventListener('click', fermerFenetres);
  $('accSTL').addEventListener('click', () => $('fichierSTL').click());
  for (const ex of EXEMPLES) { const b = el('button', '', '<b>' + ex.nom + '</b><span>' + ex.texte + '</span>'); b.type = 'button'; b.addEventListener('click', () => { if (confirmer()) nouveau(ex.nom, ex.faire); }); $('accExemples').appendChild(b); }

  /* ---------- le mode Édition d'un maillage ---------- */
  ED = ME.creerEdition({
    app, vue, reglages, sauverReglages, nb, selO, inst, local, versMonde, dirLocale, rayonLocal, dire,
    canvas: $('vue'), scene: document.querySelector('.scene'),
    creer, choisir: id => { sel = id; }, compter: test => P.objets.filter(test).length,
    setOnglet: k => { onglet = k; }, valider: r => app.valider(r), tout, panneau: () => app.panneau(), majEtat, majDecor: () => app.majDecor(), ruban
  });
  app.editer = () => ED.entrer();

  /* ---------- le laboratoire de physique ---------- */
  /* maillage d'un élément dans son repère, perçages compris (on ramène le maillage percé, calculé sur le plateau, dans le repère de l'élément) */
  function maillageLocal(o) {
    const vis = P.objets.filter(x => x.vis !== false), creux = vis.filter(x => x.role === 'creux');
    for (const x of vis) monde(x);
    const f = o.role === 'creux' ? cache(o).monde : final(o, creux), c = cache(o);
    if (f === c.monde) return local(o);
    const R = mat(o.rot), v = new Array(f.v.length);
    for (let i = 0; i < v.length; i += 3) {
      const x = f.v[i] - o.pos[0], y = f.v[i + 1] - o.pos[1], z = f.v[i + 2] - o.pos[2];
      v[i] = R[0] * x + R[3] * y + R[6] * z; v[i + 1] = R[1] * x + R[4] * y + R[7] * z; v[i + 2] = R[2] * x + R[5] * y + R[8] * z;
    }
    return { v, f: f.f, lissage: f.lissage };
  }
  LAB = ME.creerLabo({
    app, nb, dire, mat, viser, creer, maillageLocal, majEtat, ruban, tout, edition: ED,
    objets: () => P.objets, selO, couleur: o => COULEURS[(o.coul || 0) % COULEURS.length],
    choisir: id => { sel = id; }, setOnglet: k => { onglet = k; }, valider: r => app.valider(r), panneau: () => app.panneau(), cadrer: () => app.cadrer(),
    peindre: (items, deco) => app.peindre(items, deco)
  });
  app.labo = LAB;

  /* ---------- l'esquisse d'un profil tourné ---------- */
  ESQ = ME.creerEsquisse({
    app, vue, nb, mat, viser, cache, obj, dire, majEtat, ruban, tout,
    objets: () => P.objets, selO, creer,
    choisir: id => { sel = id; }, setOnglet: k => { onglet = k; },
    valider: r => app.valider(r), panneau: () => app.panneau(), redessiner: () => app.majDecor(),
    supprimer: x => { P.objets = P.objets.filter(y => y !== x); if (sel === x.id) sel = null; },
    vueDePlan: pl => { const k = pl === 'cote' ? 'droite' : 'face'; if (vues.types[vue.active] !== k) choisirVue(vue.active, k); }
  });
  app.esquisse = ESQ;

  /* ---------- la sculpture numérique ---------- */
  SCU = ME.creerSculpture({
    app, nb, obj, cache, rayonLocal, dire, tout, ruban, cadrer: () => app.cadrer(true),
    choisir: id => { sel = id; }, setOnglet: k => { onglet = k; },
    valider: r => app.valider(r), panneau: () => app.panneau(), redessiner: () => app.majDecor(),
    echelle: o => { const e = o.ech || [1, 1, 1]; return (e[0] + e[1] + e[2]) / 3 || 1; }
  });
  app.sculpture = SCU;
  app.sculpter = function (neuf) {
    if (ED && ED.actif) ED.sortir(true); if (enLabo()) LAB.fermer(); if (enEsq()) ESQ.sortir(true); if (mesure) prendreMesure(false);
    let o = selO();
    if (neuf || !o || !T[o.type].proto.sculptable) {
      o = creer('sculpture', [0, 0, 0]);
      o.etat = Object.assign(ME.icosphere(25, reglages.sculptNiv || 4), { rev: 0 });
      sel = o.id; app.valider();
    }
    SCU.entrer(o);
  };
  app.esquisser = function (neuf) {
    if (ED && ED.actif) ED.sortir(true); if (enLabo()) LAB.fermer(); if (mesure) prendreMesure(false);
    let o = selO();
    if (neuf || !o || o.type !== 'tournage') { o = creer('tournage', [0, 0, 0]); o.etat.pts = []; sel = o.id; }
    ESQ.entrer(o);
  };

  /* ---------- démarrage ---------- */
  majPlateau(); majVolet(); construireVues();
  const garde = verifier(lire('projet'));
  if (garde) delete garde.rejets;
  installer(garde || { nom: 'Sans titre', n: 0, objets: [] }, true);
  ouvrirAccueil();

  /* pour les essais */
  app.essai = { etat: () => ({ P, sel, outil, onglet, analyse, notes, piece, annul: annul.length, retab: retab.length }), creer, selectionner, commande, installer, nouveau, verifier, EXEMPLES, prendreOutil, allerVue, cache, obj, vues, F, choisirVue, nbVues, lireSTL, insererSTL, cibleRep, ED: () => ED, setOnglet: k => { onglet = k; ruban(); } };
})(globalThis.ME = globalThis.ME || {});
