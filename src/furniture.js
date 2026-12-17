// furniture.js — möbler. Varje sort byggs kring origo med ryggen mot −z och står på golvet.
// w = bredd (x), d = djup (z), h = höjd. Måtten går att ändra i appen.
import { Builder } from './geo.js';
import { MELA, JATTEBO_COVERS } from './matdefs.js';
import { EGNA } from './egna.js';
import { catalogEntry } from './kit.js';

const C = { cell: 0.25 }, S = { cell: 1 };
const legs = (b, mat, w, d, h, t = 0.04, inset = 0.03) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(mat, [sx * (w / 2 - inset) - t / 2, 0, sz * (d / 2 - inset) - t / 2], [sx * (w / 2 - inset) + t / 2, h, sz * (d / 2 - inset) + t / 2], { skip: '-y+y', cell: 1 });
};
const cushion = (b, mat, x0, y0, z0, x1, y1, z1) => b.box(mat, [x0 + 0.01, y0, z0 + 0.01], [x1 - 0.01, y1, z1 - 0.01], { skip: '-y', cell: 0.3 });

function sofaRun(b, mat, x0, x1, z0, z1, h, backSide, armL, armR) {
  // sits med ryggstöd längs z0
  const seat = 0.42;
  b.box(mat, [x0, 0.06, z0], [x1, 0.3, z1], { skip: '-y+y', cell: 0.3 });
  cushion(b, mat, x0 + (armL ? 0.16 : 0), 0.3, z0 + 0.2, x1 - (armR ? 0.16 : 0), seat, z1);
  if (backSide) { b.box(mat, [x0, 0.3, z0], [x1, h * 0.82, z0 + 0.2], { skip: '-y', cell: 0.3 }); cushion(b, mat, x0 + (armL ? 0.16 : 0.02), seat, z0 + 0.18, x1 - (armR ? 0.16 : 0.02), h, z0 + 0.36); }
  if (armL) b.box(mat, [x0, 0.3, z0], [x0 + 0.16, 0.6, z1], { skip: '-y', cell: 0.3 });
  if (armR) b.box(mat, [x1 - 0.16, 0.3, z0], [x1, 0.6, z1], { skip: '-y', cell: 0.3 });
  for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [z0 + 0.08, z1 - 0.08]) b.box('black', [x - 0.02, 0, z - 0.02], [x + 0.02, 0.06, z + 0.02], S);
}

function shelves(b, mat, w, d, h, n, books) {
  const t = 0.02;
  b.box(mat, [-w / 2, 0, -d / 2], [-w / 2 + t, h, d / 2], C); b.box(mat, [w / 2 - t, 0, -d / 2], [w / 2, h, d / 2], C);
  b.box(mat, [-w / 2 + t, 0, -d / 2], [w / 2 - t, h, -d / 2 + 0.008], { skip: '-x+x-y+y', cell: 0.3 });
  for (let i = 0; i <= n; i++) {
    const y = 0.04 + ((h - 0.06) * i) / n;
    b.box(mat, [-w / 2 + t, y, -d / 2 + 0.008], [w / 2 - t, y + t, d / 2], { skip: '-x+x-z', cell: 0.3 });
    if (books && i < n) {
      const gap = (h - 0.06) / n - t, bh = Math.min(gap - 0.04, 0.26), fill = ((i * 37) % 5) / 10 + 0.55;
      b.box('books', [-w / 2 + t + 0.01, y + t, -d / 2 + 0.03], [-w / 2 + t + 0.01 + (w - 2 * t - 0.02) * fill, y + t + bh, d / 2 - 0.05], { skip: '-y-z', cell: 0.3 });
    }
  }
}

function chest(b, mat, w, d, h, rows, legH = 0.12, cols = 1) {
  b.box(mat, [-w / 2, legH, -d / 2], [w / 2, h, d / 2 - 0.018], { skip: '-y', cell: 0.3 });
  const rh = (h - legH) / rows, cw = w / cols;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    b.box(mat, [-w / 2 + c * cw + 0.003, legH + r * rh + 0.003, d / 2 - 0.018], [-w / 2 + (c + 1) * cw - 0.003, legH + (r + 1) * rh - 0.003, d / 2], { skip: '-z', cell: 0.5 });
    b.box('handle', [-w / 2 + (c + 0.5) * cw - 0.06, legH + (r + 0.5) * rh - 0.006, d / 2], [-w / 2 + (c + 0.5) * cw + 0.06, legH + (r + 0.5) * rh + 0.006, d / 2 + 0.014], S);
  }
  if (legH > 0.02) legs(b, mat, w, d, legH, 0.035, 0.04);
}

// IKEA JÄTTEBO modulsoffa. Mått från ikea.se: 1-sitsmodul 70 × 95 cm, 1,5-sitsmodul 95 × 95, schäslongmodul
// 95 × 160, armstöd 25 × 95. Höjd 71 (2 cm ben), sitshöjd 46, sitsdjup 69 (ryggen är 26 cm tjock).
// Schäslongmodulen har ett urtag på 25 × 95 cm i bakre ytterhörnet. Där står armstödet, så det gör inte
// soffan bredare: 4-sits med schäslong är 25 + 95 + 95 + 95 = 310 cm med två armstöd.
// Hörn byggs som hos IKEA: armstödet i radens ände blir rygg i hörnet, och modulerna som går ut från
// änden står med ryggen utåt (hörnsoffa 6-sits: 310 × 310 cm).
//
// mods: raden från vänster till höger sedd framifrån: 1, 1.5 eller 'c' (schäslong, bara i ändarna).
// armL, armR: armstöd i radens ändar. wingL, wingR: moduler (1 eller 1.5) som går ut från änden,
// närmast raden först. wingArmL, wingArmR: armstöd längst ut. cover: klädsel.
const JW = { 1: 0.7, 1.5: 0.95, c: 0.95 }, SEAT_D = 0.95, CHAISE_D = 1.6, ARM_W = 0.25, CHAISE_SEAT = 0.7;
export function sofaParts(it) {
  let mods = (Array.isArray(it?.mods) ? it.mods : [1.5, 1.5, 1, 'c']).filter((m) => JW[m]).slice(0, 8);
  if (!mods.length) mods = [1.5];
  mods = mods.map((m, i) => (m === 'c' && i !== 0 && i !== mods.length - 1 ? 1.5 : m));
  const wing = (w, end) => (end === 'c' ? [] : (Array.isArray(w) ? w : []).filter((m) => m === 1 || m === 1.5).slice(0, 4));
  const wingL = wing(it?.wingL, mods[0]), wingR = wing(it?.wingR, mods[mods.length - 1]);
  return {
    mods, armL: it?.armL !== false, armR: it?.armR !== false, wingL, wingR,
    wingArmL: !!it?.wingArmL && wingL.length > 0, wingArmR: !!it?.wingArmR && wingR.length > 0,
    cover: JATTEBO_COVERS.some((k) => k.id === it?.cover) ? it.cover : JATTEBO_COVERS[0].id,
  };
}
// Var delarna står (x åt höger, z framåt från ryggen), och soffans yttermått.
export function sofaLayout(it) {
  const p = sofaParts(it), parts = [], n = p.mods.length;
  let x = 0;
  if (p.armL && p.mods[0] !== 'c') { parts.push({ kind: 'arm', x, z: 0, rot: 0 }); x += ARM_W; }
  p.mods.forEach((m, i) => {
    if (m === 'c') {
      const side = i === 0 && n > 1 ? -1 : 1;      // urtaget för armstödet ligger utåt
      parts.push({ kind: 'chaise', x, z: 0, rot: 0, side });
      if (side < 0 ? p.armL : p.armR) parts.push({ kind: 'arm', x: side < 0 ? x : x + CHAISE_SEAT, z: 0, rot: 0 });
    } else parts.push({ kind: 'seat', x, z: 0, rot: 0, w: JW[m] });
    x += JW[m];
  });
  if (p.armR && p.mods[n - 1] !== 'c') { parts.push({ kind: 'arm', x, z: 0, rot: 0 }); x += ARM_W; }
  const W = x;
  let minX = 0, maxX = W, D = p.mods.includes('c') ? CHAISE_D : SEAT_D, z = SEAT_D;
  for (const m of p.wingL) { parts.push({ kind: 'seat', x: 0, z: z + JW[m], rot: Math.PI / 2, w: JW[m] }); z += JW[m]; }
  if (p.wingL.length) { if (p.wingArmL) { parts.push({ kind: 'arm', x: SEAT_D, z, rot: -Math.PI / 2 }); z += ARM_W; } D = Math.max(D, z); maxX = Math.max(maxX, SEAT_D); }
  z = SEAT_D;
  for (const m of p.wingR) { parts.push({ kind: 'seat', x: W, z, rot: -Math.PI / 2, w: JW[m] }); z += JW[m]; }
  if (p.wingR.length) { if (p.wingArmR) { parts.push({ kind: 'arm', x: W, z, rot: -Math.PI / 2 }); z += ARM_W; } D = Math.max(D, z); minX = Math.min(minX, W - SEAT_D); }
  const r3 = (v) => +v.toFixed(3);
  return { p, parts, w: r3(maxX - minX), d: r3(D), h: 0.71, ox: -(minX + maxX) / 2, oz: -D / 2 };
}
// Soffan i ord: "Armstöd + 1,5 + 1,5 + 1 + schäslong med armstöd."
export function sofaText(it) {
  const p = sofaParts(it), n = p.mods.length, sv = (m) => String(m).replace('.', ',');
  const row = p.mods.map((m, i) => (m === 'c' ? ((i === 0 && n > 1 ? p.armL : p.armR) ? 'schäslong med armstöd' : 'schäslong') : sv(m)));
  if (p.armL && p.mods[0] !== 'c') row.unshift('armstöd');
  if (p.armR && p.mods[n - 1] !== 'c') row.push('armstöd');
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const wing = (w, arm) => [...w.map(sv), ...(arm ? ['armstöd'] : [])].join(' + ');
  return [cap(row.join(' + ')) + '.', p.wingL.length ? `Ut från vänster ände: ${wing(p.wingL, p.wingArmL)}.` : '', p.wingR.length ? `Ut från höger ände: ${wing(p.wingR, p.wingArmR)}.` : ''].filter(Boolean).join(' ');
}
// Spegelvänd soffa.
export function sofaMirror(it) {
  const p = sofaParts(it);
  return { mods: [...p.mods].reverse(), armL: p.armR, armR: p.armL, wingL: p.wingR, wingR: p.wingL, wingArmL: p.wingArmR, wingArmR: p.wingArmL };
}
// Delarna byggs i egna mått (x 0 till bredden, ryggen vid z 0, framsidan mot +z) som mjuka kroppar:
// rygg, stomme och sittdyna med rundade kanter och lite stoppning, på fyra små svarta ben.
const feet = (b, pts) => { for (const [x, z] of pts) b.cyl('black', [x, 0, z], 0.022, 0.024, 10, { top: false }); };
const jbBack = (b, M, x0, x1) => b.soft(M, [[x0, 0, x1, 0.26]], 0.02, 0.71, { r: 0.04, crown: 0.004, puff: { '+z': 0.006 }, grain: 'up', flat: true });
function jbSeat(b, M, w) {
  jbBack(b, M, 0, w);
  b.soft(M, [[0.004, 0.262, w - 0.004, 0.946]], 0.02, 0.236, { r: 0.012, skip: '+y-z', cell: 0.16, flat: true });
  b.soft(M, [[0, 0.256, w, 0.95]], 0.232, 0.46, { r: 0.035, crown: 0.008, skip: '-z', flat: true });
  feet(b, [[0.07, 0.07], [w - 0.07, 0.07], [0.07, 0.88], [w - 0.07, 0.88]]);
}
function jbChaise(b, M, side) {
  // side 1: urtaget till höger (x 0,70 till 0,95), −1: till vänster
  const R = (a, z0, c, z1) => (side > 0 ? [a, z0, c, z1] : [0.95 - c, z0, 0.95 - a, z1]);
  const back = R(0, 0, CHAISE_SEAT, 0.26);
  jbBack(b, M, back[0], back[2]);
  b.soft(M, [R(0.004, 0.262, CHAISE_SEAT - 0.004, 0.95), R(0.004, 0.95, 0.946, CHAISE_D - 0.004)], 0.02, 0.236, { r: 0.012, skip: '+y', cell: 0.16, flat: true });
  b.soft(M, [R(0, 0.256, CHAISE_SEAT, 0.95), R(0, 0.95, 0.95, CHAISE_D)], 0.232, 0.46, { r: 0.035, crown: 0.008, flat: true });
  feet(b, [R(0.07, 0, 0.07, 0), R(CHAISE_SEAT - 0.07, 0, CHAISE_SEAT - 0.07, 0)].map((q) => [q[0], 0.07]).concat([[0.07, CHAISE_D - 0.07], [0.88, CHAISE_D - 0.07]]));
}
function jbArm(b, M) {
  b.soft(M, [[0, 0, ARM_W, SEAT_D]], 0.02, 0.71, { r: 0.045, crown: 0.003, grain: 'up', flat: true });
  feet(b, [[0.125, 0.08], [0.125, 0.87]]);
}
function jattebo(b, it) {
  const L = sofaLayout(it), M = 'jb_' + L.p.cover;
  for (const q of L.parts) b.at(q.x + L.ox, 0, q.z + L.oz, q.rot, () => (q.kind === 'arm' ? jbArm(b, M) : q.kind === 'chaise' ? jbChaise(b, M, q.side) : jbSeat(b, M, q.w)));
}
// MELA: hela rutor om cirka 12 cm, så många som ryms i måttet (170 × 240 cm har 14 × 20 rutor i Jotex bild).
const MELA_CELL = 0.12;

export const CATALOG = {
  jattebo: { name: 'JÄTTEBO modulsoffa', w: 3.8, d: 1.6, h: 0.71, slot: 'sofa', modular: true, size: (it) => { const L = sofaLayout(it); return { w: L.w, d: L.d, h: L.h }; }, build(b, w, d, h, it) { jattebo(b, it); } },
  mela: { name: 'MELA bomullsmatta', w: 2.4, d: 1.7, h: 0.011, flat: true, slot: 'rug', colors: MELA, build(b, w, d, h, it) {
    const id = MELA.some((m) => m.id === it?.color) ? it.color : MELA[0].id;
    const nx = Math.max(1, Math.round(w / MELA_CELL)), nz = Math.max(1, Math.round(d / MELA_CELL)), tw = nx * MELA_CELL, td = nz * MELA_CELL;
    b.push([w / tw, 0, 0, 0, 0, 1, 0, 0, 0, 0, d / td, 0, 0, 0, 0, 1]);
    b.box({ '+y': 'mela_' + id, all: 'melaEdge_' + id }, [-tw / 2, 0, -td / 2], [tw / 2, h, td / 2], { skip: '-y', cell: 0.2 });
    b.pop();
  } },
  hornsoffa: { name: 'Hörnsoffa', w: 2.9, d: 2.2, h: 0.82, slot: 'sofa', build(b, w, d, h) {
    const run = 0.95;
    sofaRun(b, 'fabricGrey', -w / 2, w / 2 - run, -d / 2, -d / 2 + run, h, true, true, false);
    // divandelen i höger ände, med rygg längs både −z och +x
    b.box('fabricGrey', [w / 2 - run, 0.06, -d / 2], [w / 2, 0.3, d / 2], { skip: '-y+y', cell: 0.3 });
    cushion(b, 'fabricGrey', w / 2 - run, 0.3, -d / 2 + 0.2, w / 2 - 0.2, 0.42, d / 2);
    b.box('fabricGrey', [w / 2 - run, 0.3, -d / 2], [w / 2, h * 0.82, -d / 2 + 0.2], { skip: '-y', cell: 0.3 });
    b.box('fabricGrey', [w / 2 - 0.2, 0.3, -d / 2 + 0.2], [w / 2, h * 0.82, d / 2 - 0.9], { skip: '-y', cell: 0.3 });
    cushion(b, 'fabricGrey', w / 2 - run + 0.02, 0.42, -d / 2 + 0.18, w / 2 - 0.2, h, -d / 2 + 0.36);
    for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) b.box('black', [w / 2 - 0.1, 0, z - 0.02], [w / 2 - 0.06, 0.06, z + 0.02], S);
    b.box('fabricGreen', [-w / 2 + 0.2, 0.42, -d / 2 + 0.36], [-w / 2 + 0.65, 0.78, -d / 2 + 0.5], C);
  } },
  soffa: { name: 'Soffa', w: 2.1, d: 0.92, h: 0.8, build(b, w, d, h) { sofaRun(b, 'fabricLight', -w / 2, w / 2, -d / 2, d / 2, h, true, true, true); } },
  fatolj: { name: 'Fåtölj', w: 0.8, d: 0.85, h: 0.8, build(b, w, d, h) {
    cushion(b, 'leather', -w / 2 + 0.06, 0.28, -d / 2 + 0.12, w / 2 - 0.06, 0.42, d / 2);
    b.box('leather', [-w / 2 + 0.06, 0.4, -d / 2], [w / 2 - 0.06, h, -d / 2 + 0.14], C);
    for (const s of [-1, 1]) { b.tube('chrome', [s * (w / 2 - 0.02), 0.02, -d / 2 + 0.05], [s * (w / 2 - 0.02), 0.02, d / 2 - 0.02], 0.014); b.tube('chrome', [s * (w / 2 - 0.02), 0.02, d / 2 - 0.02], [s * (w / 2 - 0.02), 0.55, d / 2 - 0.05], 0.014); b.tube('chrome', [s * (w / 2 - 0.02), 0.55, d / 2 - 0.05], [s * (w / 2 - 0.02), 0.55, -d / 2 + 0.05], 0.014); b.tube('chrome', [s * (w / 2 - 0.02), 0.55, -d / 2 + 0.05], [s * (w / 2 - 0.02), 0.02, -d / 2 + 0.05], 0.014); }
  } },
  soffbord: { name: 'Soffbord', w: 0.9, d: 0.9, h: 0.42, build(b, w, d, h) {
    b.box('lacquer', [-w / 2, 0.1, -d / 2], [w / 2, 0.13, d / 2], C);
    for (const s of [-1, 1]) b.box('lacquer', [s * (w / 2) - (s > 0 ? 0.025 : 0), 0.13, -d / 2], [s * (w / 2) + (s > 0 ? 0 : 0.025), h - 0.012, d / 2], C);
    b.box('tableGlass', [-w / 2, h - 0.012, -d / 2], [w / 2, h, d / 2], C);
    legs(b, 'chrome', w, d, 0.1, 0.02, 0.06);
  } },
  matbord: { name: 'Matbord', w: 2.2, d: 0.95, h: 0.74, build(b, w, d, h) {
    b.box('woodLight', [-w / 2, h - 0.035, -d / 2], [w / 2, h, d / 2], { cell: 0.2 });
    legs(b, 'woodLight', w, d, h - 0.035, 0.07, 0.12);
    b.box('woodLight', [-w / 2 + 0.15, h - 0.11, -0.02], [w / 2 - 0.15, h - 0.035, 0.02], S);
  } },
  stol: { name: 'Stol', w: 0.46, d: 0.5, h: 0.8, build(b, w, d, h) {
    b.box('woodLight', [-w / 2, 0.43, -d / 2 + 0.04], [w / 2, 0.455, d / 2], C);
    b.box('woodLight', [-w / 2 + 0.01, 0.62, -d / 2], [w / 2 - 0.01, h, -d / 2 + 0.022], C);
    legs(b, 'woodLight', w, d - 0.04, 0.43, 0.03, 0.03);
    for (const s of [-1, 1]) b.box('woodLight', [s * (w / 2 - 0.03) - 0.015, 0.43, -d / 2 + 0.005], [s * (w / 2 - 0.03) + 0.015, 0.64, -d / 2 + 0.03], S);
  } },
  sang: { name: 'Säng', w: 1.8, d: 2.1, h: 0.58, build(b, w, d, h) {
    b.box('woodDark', [-w / 2, 0.08, -d / 2], [w / 2, 0.3, d / 2], { skip: '-y+y', cell: 0.4 });
    b.box('mattress', [-w / 2 + 0.01, 0.3, -d / 2 + 0.01], [w / 2 - 0.01, h - 0.06, d / 2 - 0.01], { skip: '-y', cell: 0.3 });
    b.box('linen', [-w / 2 - 0.03, 0.2, -d / 2 + 0.45], [w / 2 + 0.03, h, d / 2 + 0.03], { skip: '-y', cell: 0.3 });
    for (const s of [-1, 1]) b.box('linen', [s * w / 4 - Math.min(0.34, w / 4 - 0.05), h - 0.06, -d / 2 + 0.06], [s * w / 4 + Math.min(0.34, w / 4 - 0.05), h + 0.08, -d / 2 + 0.44], { skip: '-y', cell: 0.3 });
    legs(b, 'black', w, d, 0.08, 0.05, 0.08);
  } },
  nattduksbord: { name: 'Sängbord', w: 0.45, d: 0.35, h: 0.5, build(b, w, d, h) { b.box('lacquer', [-w / 2, h - 0.2, -d / 2], [w / 2, h, d / 2], C); b.box('lacquer', [-w / 2 + 0.003, h - 0.13, d / 2], [w / 2 - 0.003, h - 0.01, d / 2 + 0.015], S); } },
  byra: { name: 'Byrå', w: 0.8, d: 0.45, h: 0.8, build(b, w, d, h) { chest(b, 'woodOak', w, d, h, 3); } },
  skank: { name: 'Skänk', w: 1.6, d: 0.42, h: 0.62, build(b, w, d, h) { chest(b, 'woodLight', w, d, h, 2, 0.16, 3); } },
  tvbank: { name: 'TV-bänk', w: 2.2, d: 0.42, h: 0.45, build(b, w, d, h) { chest(b, 'woodLight', w, d, h, 1, 0.1, 3); } },
  // 77 tum: bildytan är 195,6 cm diagonalt, alltså 170,5 × 95,9 cm. Med 6 mm ram: 171,7 × 97,1 cm.
  tv77: { name: 'TV 77 tum', w: 1.717, d: 0.047, h: 0.971, y: 0.62, build(b, w, d, h) { b.box('black', [-w / 2, 0, -d / 2], [w / 2, h, d / 2 - 0.003], C); b.box('screen', [-w / 2 + 0.006, 0.006, d / 2 - 0.003], [w / 2 - 0.006, h - 0.006, d / 2], { skip: '-z', cell: 0.5 }); } },
  tv: { name: 'TV på väggen', w: 1.45, d: 0.06, h: 0.84, y: 0.95, build(b, w, d, h) { b.box('black', [-w / 2, 0, -d / 2], [w / 2, h, d / 2 - 0.004], C); b.box('screen', [-w / 2 + 0.012, 0.012, d / 2 - 0.004], [w / 2 - 0.012, h - 0.012, d / 2], { skip: '-z', cell: 0.5 }); } },
  bokhylla: { name: 'Bokhylla', w: 0.8, d: 0.3, h: 2.0, build(b, w, d, h) { shelves(b, 'lacquer', w, d, h, Math.max(2, Math.round(h / 0.36)), true); } },
  laghylla: { name: 'Låg hylla', w: 1.5, d: 0.4, h: 0.78, build(b, w, d, h) { shelves(b, 'lacquer', w, d, h, 2, true); } },
  vitrinskap: { name: 'Vitrinskåp', w: 1.0, d: 0.42, h: 2.0, build(b, w, d, h) {
    b.box('cabinetWhite', [-w / 2, 0, -d / 2], [w / 2, 0.9, d / 2], { skip: '-y', cell: 0.3 });
    shelves(b, 'cabinetWhite', w, d - 0.06, h, 5, false);
    b.box('tableGlass', [-w / 2 + 0.03, 0.95, d / 2 - 0.04], [w / 2 - 0.03, h - 0.04, d / 2 - 0.034], S);
  } },
  garderob: { name: 'Garderob', w: 1.0, d: 0.6, h: 2.1, build(b, w, d, h) { b.box('cabinetWhite', [-w / 2, 0, -d / 2], [w / 2, h, d / 2 - 0.018], { skip: '-y', cell: 0.4 }); for (const s of [-1, 1]) { b.box('cabinetWhite', [s > 0 ? 0.002 : -w / 2 + 0.002, 0.05, d / 2 - 0.018], [s > 0 ? w / 2 - 0.002 : -0.002, h - 0.003, d / 2], { skip: '-z', cell: 0.5 }); b.box('handle', [s * 0.04 - 0.006, 0.95, d / 2], [s * 0.04 + 0.006, 1.15, d / 2 + 0.02], S); } } },
  skrivbord: { name: 'Skrivbord', w: 2.0, d: 0.62, h: 0.74, build(b, w, d, h) {
    b.box('woodLight', [-w / 2, h - 0.03, -d / 2], [w / 2, h, d / 2], { cell: 0.2 });
    b.box('lacquer', [w / 2 - 0.4, 0, -d / 2 + 0.03], [w / 2 - 0.03, h - 0.03, d / 2 - 0.03], { skip: '-y+y', cell: 0.3 });
    for (let i = 0; i < 5; i++) b.box('lacquer', [w / 2 - 0.397, 0.03 + i * 0.136, d / 2 - 0.03], [w / 2 - 0.033, 0.16 + i * 0.136, d / 2 - 0.015], S);
    for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) b.box('lacquer', [-w / 2 + 0.05, 0, z - 0.015], [-w / 2 + 0.08, h - 0.03, z + 0.015], S);
  } },
  kontorsstol: { name: 'Kontorsstol', w: 0.6, d: 0.6, h: 0.92, build(b, w, d, h) {
    b.box('lacquer', [-0.23, 0.44, -0.2], [0.23, 0.5, 0.24], C); b.box('lacquer', [-0.22, 0.52, -0.25], [0.22, h, -0.19], C);
    b.cyl('chrome', [0, 0.06, 0], 0.025, 0.38, 8);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.tube('chrome', [0, 0.07, 0], [Math.cos(a) * 0.28, 0.05, Math.sin(a) * 0.28], 0.015, 6); }
  } },
  matta: { name: 'Vit matta', w: 3.0, d: 2.0, h: 0.014, flat: true, slot: 'rug', build(b, w, d, h) { b.box('rug', [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: '-y', cell: 0.2 }); } },
  mattaGra: { name: 'Matta, grå', w: 1.7, d: 2.9, h: 0.008, flat: true, build(b, w, d, h) { b.box('rugGrey', [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: '-y', cell: 0.2 }); } },
  mattaRandig: { name: 'Matta, randig', w: 2.6, d: 1.5, h: 0.008, flat: true, build(b, w, d, h) { b.box('rugBlue', [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: '-y', cell: 0.2 }); } },
  bank: { name: 'Bänk', w: 1.0, d: 0.35, h: 0.45, build(b, w, d, h) { b.box('woodOak', [-w / 2, h - 0.05, -d / 2], [w / 2, h, d / 2], C); legs(b, 'woodOak', w, d, h - 0.05, 0.05, 0.06); } },
  vaxt: { name: 'Växt', w: 0.5, d: 0.5, h: 1.1, build(b, w, d, h) {
    const r = Math.min(w, d) / 2;
    b.cyl('pot', [0, 0, 0], r * 0.5, Math.min(0.32, h * 0.3), 12, { r1: r * 0.62 });
    b.sphere('plant', [0, h * 0.62, 0], r, 10, { ry: h * 0.38 });
  } },
  golvlampa: { name: 'Golvlampa', w: 0.4, d: 0.4, h: 1.6, build(b, w, d, h) { b.cyl('chrome', [0, 0, 0], 0.14, 0.02, 14); b.tube('chrome', [0, 0.02, 0], [0, h - 0.25, 0], 0.012); b.cyl('fabricLight', [0, h - 0.28, 0], 0.2, 0.28, 16, { r1: 0.16 }); } },
  piedestal: { name: 'Pall', w: 0.36, d: 0.36, h: 0.46, build(b, w, d, h) { b.box('lacquer', [-w / 2, h - 0.03, -d / 2], [w / 2, h, d / 2], S); legs(b, 'lacquer', w, d, h - 0.03, 0.025, 0.02); } },
  balkongsoffa: { name: 'Balkongsoffa', w: 1.9, d: 0.78, h: 0.68, build(b, w, d, h) { b.box('rugGrey', [-w / 2, 0.02, -d / 2], [w / 2, 0.28, d / 2], { skip: '-y', cell: 0.3 }); b.box('rugGrey', [-w / 2, 0.28, -d / 2], [w / 2, h, -d / 2 + 0.1], { skip: '-y', cell: 0.3 }); cushion(b, 'fabricLight', -w / 2, 0.28, -d / 2 + 0.1, w / 2, 0.42, d / 2); } },
  runtbord: { name: 'Runt bord', w: 0.5, d: 0.5, h: 0.45, build(b, w, d, h) { b.cyl('lacquer', [0, h - 0.02, 0], Math.min(w, d) / 2, 0.02, 20, { bottom: true }); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.tube('lacquer', [Math.cos(a) * 0.15, h - 0.02, Math.sin(a) * 0.15], [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], 0.01, 6); } } },
  egen: { name: 'Egen möbel', w: 1.0, d: 0.5, h: 0.8, build(b, w, d, h) { b.box('custom', [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: '-y', cell: 0.25 }); } },
};

// Våra möbler (egna.js) läggs in i katalogen.
for (const [key, spec] of Object.entries(EGNA)) CATALOG[key] = catalogEntry(key, spec);

// Listan under Möbler. Våra möbler först. Byt soffa och Byt matta byter ut soffan respektive mattan i vardagsrummet.
export const CATALOG_GROUPS = [
  { title: 'Våra möbler', keys: Object.keys(EGNA) },
  { title: 'Byt soffa', keys: ['jattebo', 'hornsoffa'] },
  { title: 'Byt matta', keys: ['mela', 'matta'] },
  { title: 'Lägg till', keys: ['soffa', 'fatolj', 'soffbord', 'matbord', 'stol', 'sang', 'nattduksbord', 'byra', 'skank', 'tvbank', 'tv77', 'tv', 'bokhylla', 'laghylla', 'vitrinskap', 'garderob', 'skrivbord', 'kontorsstol', 'bank', 'piedestal', 'mattaGra', 'mattaRandig', 'golvlampa', 'vaxt', 'balkongsoffa', 'runtbord', 'egen'] },
];
export const CATALOG_ORDER = CATALOG_GROUPS.flatMap((g) => g.keys);
// Uppgifter som sparas för en möbel, utöver sort, läge och vridning.
export const ITEM_FIELDS = ['w', 'd', 'h', 'y', 'color', 'cover', 'mods', 'armL', 'armR', 'wingL', 'wingR', 'wingArmL', 'wingArmR'];

export function buildItem(item) {
  const def = CATALOG[item.type] ?? CATALOG.egen;
  const s = itemSize(item);
  const b = new Builder({ cell: 0.25 });
  def.build(b, s.w, s.d, s.h, item);
  return b;
}
// Möbelns mått. Modulsoffans mått följer av modulerna.
export function itemSize(item) {
  const def = CATALOG[item.type] ?? CATALOG.egen;
  if (def.size) return { ...def.size(item), y: 0, flat: false };
  return { w: item.w ?? def.w, d: item.d ?? def.d, h: item.h ?? def.h, y: item.y ?? def.y ?? 0, flat: !!def.flat };
}
// Sparade möbleringar från en tidigare version: sorter som har bytt namn, och soffan som då hade
// ett armstöd (arm) i ena änden, en schäslong (chaise) i den andra och kunde vara spegelvänd (flip).
const OLD = { jattebo3: [1.5, 1.5], jattebo4: [1, 1, 1.5], jattebo5: [1, 1, 1.5, 1.5] };
export function normalizeItem(it) {
  if (OLD[it.type]) { it.mods = OLD[it.type]; it.type = 'jattebo'; it.arm = true; }
  if (it.type === 'jattebo' && (it.arm !== undefined || it.chaise !== undefined || it.flip !== undefined)) {
    const seats = (Array.isArray(it.mods) ? it.mods : [1.5, 1.5, 1]).filter((m) => m === 1 || m === 1.5);
    const chaise = it.chaise !== false, arm = it.arm !== false;
    let mods = chaise ? [...seats, 'c'] : seats, armL = arm, armR = chaise;     // schäslongen får sitt armstöd, som hos IKEA
    if (it.flip) { mods = mods.reverse(); [armL, armR] = [armR, armL]; }
    Object.assign(it, { mods, armL, armR });
    delete it.arm; delete it.chaise; delete it.flip;
  }
  return it;
}

const R = Math.PI / 2;
// Möbleringen i annonsens bilder (säljarens möbler, förenklade).
export const PRESET_LISTING = [
  // vardagsrum
  { type: 'matta', x: 7.9, z: 9.45, rot: 0 },
  { type: 'hornsoffa', x: 9.53, z: 9.7, rot: -R },
  { type: 'soffbord', x: 8.55, z: 9.55, rot: 0 },
  { type: 'tvbank', x: 5.06, z: 9.9, rot: R },
  { type: 'tv77', x: 4.858, z: 9.9, rot: R },
  { type: 'bokhylla', x: 4.99, z: 7.75, rot: R, w: 0.8, h: 1.9 },
  { type: 'byra', x: 5.07, z: 6.75, rot: R, w: 0.6, d: 0.45, h: 0.75 },
  { type: 'laghylla', x: 9.2, z: 7.21, rot: 0, w: 1.4 },
  { type: 'byra', x: 7.26, z: 6.28, rot: -R },
  { type: 'vaxt', x: 6.3, z: 10.75, rot: 0, h: 1.2 },
  { type: 'piedestal', x: 6.3, z: 4.33, rot: 0 },
  // matrum och kök
  { type: 'mattaGra', x: 5.28, z: 1.8, rot: 0 },
  { type: 'matbord', x: 5.28, z: 1.8, rot: R },
  ...[1.0, 1.8, 2.6].flatMap((z) => [{ type: 'stol', x: 4.62, z, rot: R }, { type: 'stol', x: 5.94, z, rot: -R }]),
  { type: 'stol', x: 5.28, z: 0.5, rot: 0 }, { type: 'stol', x: 5.28, z: 3.1, rot: Math.PI },
  { type: 'vitrinskap', x: 4.24, z: 3.05, rot: R },
  { type: 'mattaGra', x: 2.1, z: 0.88, rot: R, w: 0.7, d: 2.4 },
  // sovrum 1
  { type: 'mattaRandig', x: 8.4, z: 2.65, rot: 0 },
  { type: 'sang', x: 8.95, z: 1.1, rot: 0 },
  { type: 'nattduksbord', x: 7.78, z: 0.22, rot: 0 }, { type: 'nattduksbord', x: 10.12, z: 0.22, rot: 0 },
  { type: 'skank', x: 6.9, z: 1.75, rot: R, w: 1.5 },
  { type: 'tv', x: 6.72, z: 1.75, rot: R, w: 1.25, h: 0.72, y: 1.0 },
  { type: 'fatolj', x: 7.2, z: 0.55, rot: R * 0.5 },
  // sovrum 2
  { type: 'mattaGra', x: 9.2, z: 5.5, rot: 0, w: 1.2, d: 1.8 },
  { type: 'skrivbord', x: 8.75, z: 4.44, rot: 0 },
  { type: 'kontorsstol', x: 8.4, z: 5.05, rot: Math.PI },
  { type: 'soffa', x: 9.65, z: 6.36, rot: Math.PI, w: 1.9 },
  // hall och balkong
  { type: 'bank', x: 1.1, z: 5.25, rot: Math.PI },
  { type: 'mattaGra', x: 0.98, z: 4.62, rot: 0, w: 0.6, d: 0.9 },
  { type: 'balkongsoffa', x: 6.3, z: 12.68, rot: Math.PI },
  { type: 'runtbord', x: 7.75, z: 12.3, rot: 0 },
];
