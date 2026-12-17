// kit.js — möbler som beskrivs med data (egna.js) i stället för egen kod.
// En möbel är en sort (kind) med mått, delar och material. Byggs kring origo med ryggen mot −z, på golvet.
// Hur en ny möbel läggs till står i egna.js.
import { v3 } from './geo.js';
import { MATS, CLOTH } from './matdefs.js';
import { H as CEILING } from './plan.js';

const rad = (deg) => (deg * Math.PI) / 180;

// ---------- material ----------
// Färdiga träslag och ytor. Trä har ådring (veneer) och färgen är trädets medelfärg.
const wood = (c, r = 0.42) => ({ c, r, tex: 'veneer', ts: [0.4, 1.2], env: 0.35 });
export const TONES = {
  ek: wood('#cfa071'),
  'ek ljus': wood('#dcc19a', 0.45),
  'ek mörk': wood('#7d5a3c'),
  'valnöt': wood('#6b4a34', 0.4),
  teak: wood('#a86b3f'),
  'björk': wood('#dfc8a4', 0.45),
  furu: wood('#d6ae78', 0.45),
  vit: { c: '#ecebe6', r: 0.75, env: 0.12 },
  svart: { c: '#1b1b1c', r: 0.5, env: 0.4 },
  'svart metall': { c: '#1c1c1d', r: 0.45, m: 0.6, env: 0.6 },
  'mässing': { c: '#c9a25c', r: 0.3, m: 1, env: 1 },
  krom: { c: '#d8d9da', r: 0.12, m: 1, env: 1 },
  glas: 'glass',
};
// Ett material ur egna.js: namn i TONES, en nyckel i MATS, en färg ('#d9d6cf' blir matt lack)
// eller { ton, c, tyg, r }, där tyg är chenille, boucle, cord (manchester) eller weave (slät väv).
function resolve(v, id) {
  if (typeof v === 'string' && MATS[v]) return v;
  if (typeof v === 'string' && typeof TONES[v] === 'string') return TONES[v];
  let def;
  if (typeof v === 'string' && TONES[v]) def = { ...TONES[v] };
  else if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) def = { c: v, r: 0.55, env: 0.3 };
  else if (v && typeof v === 'object') {
    const base = typeof TONES[v.ton] === 'object' ? TONES[v.ton] : {};
    def = { ...base, ...(v.tyg && CLOTH[v.tyg] ? { ...CLOTH[v.tyg], r: 0.96 } : {}), ...(v.c ? { c: v.c } : {}), ...(v.r !== undefined ? { r: v.r } : {}), ...(v.img ? { img: v.img, repeat: !!v.repeat, ts: v.ts } : {}) };
    if (!def.c) def.c = '#bdb8ae';
    if (def.img && !def.r) def.r = 0.7;
  } else throw new Error(`okänt material ${JSON.stringify(v)} (${id})`);
  MATS[id] = def;
  return id;
}
const DEFAULT_MAT = {
  cabinet: { body: 'ek', front: (m) => m.body, legs: (m) => m.body, handle: 'svart metall' },
  table: { top: 'ek', legs: (m) => m.top },
  sofa: { fabric: { c: '#a59f96', tyg: 'weave' }, legs: 'ek' },
  bed: { frame: { c: '#c9c3b8', tyg: 'weave' }, mattress: 'mattress', linen: 'linen', legs: 'ek' },
  rug: { rug: { c: '#d8d2c6', tyg: 'weave' } },
  box: { body: 'custom' },
  art: { frame: 'svart', picture: '#9a9488' },
  lamp: { shade: 'lampGlass', base: 'svart metall' },
  plant: { pot: 'pot', leaves: 'plant', stem: '#5b4a3a' },
  chair: { frame: 'ek', seat: (m) => m.frame },
  parts: {},
};
export function materials(key, s) {
  const want = { ...(DEFAULT_MAT[s.kind] ?? {}), ...(s.mat ?? {}) }, out = {};
  for (const [part, v] of Object.entries(want)) if (typeof v !== 'function') out[part] = resolve(v, `e_${key}_${part}`);
  for (const [part, v] of Object.entries(want)) if (typeof v === 'function') out[part] = v(out);
  // en bild täcker tavlans motiv eller mattan en gång, om inget annat sägs (ts)
  for (const [part, id] of Object.entries(out)) {
    const def = MATS[id];
    if (!def?.img || def.ts) continue;
    const fw = s.frame ?? 0.02, pp = s.mat?.passepartout ? s.passepartout ?? 0.05 : 0;
    def.ts = s.kind === 'art' && part === 'picture' ? [s.w - 2 * (fw + pp), s.h - 2 * (fw + pp)] : [s.w, s.kind === 'rug' ? s.d : s.h];
  }
  // mönstrad matta: ränder, rutor eller bård i mattans egna färger, ritat i textures.js
  if (s.kind === 'rug' && s.pattern) {
    const p = s.pattern, cols = (p.colors ?? ['#d8d2c6', '#6f6a60']).map((c) => (TONES[c]?.c ?? c));
    const mean = '#' + [1, 3, 5].map((i) => Math.round(cols.reduce((q, c) => q + parseInt(c.slice(i, i + 2), 16), 0) / cols.length).toString(16).padStart(2, '0')).join('');
    out.rug = `e_${key}_rug`;
    MATS[out.rug] = { c: mean, r: 1, tex: `rugpat|${p.type ?? 'stripes'}|${cols.join(',')}|${p.n ?? 7}|${s.w}|${s.d}`, ts: [s.w, s.d] };
  }
  return out;
}

// ---------- delar ----------
// Liggande skiva: ådringen längs x. Stående skiva: ådringen uppåt.
const FLAT = { swapUV: true, cell: 0.3 }, STAND = { cell: 0.3 };

// Fyrhörning med normalen utåt (out). p0 → p1 nedtill, p3 → p2 upptill: ådringen går nedifrån och upp.
function quadOut(b, mat, p0, p1, p2, p3, out) {
  const n = v3.cross(v3.sub(p2, p0), v3.sub(p3, p1));
  if (v3.dot(n, out) >= 0) b.quad4(mat, p0, p1, p2, p3, { cell: 0.3 });
  else b.quad4(mat, p1, p0, p3, p2, { cell: 0.3 });
}
// Ett ben från yTop ned till golvet. c: mitten upptill [x, z], foot: mitten nedtill. a, f: halva
// tjockleken upptill och nedtill (smalnar av mot golvet). round: runt i stället för fyrkantigt.
export function leg(b, mat, c, foot, yTop, a, f, round = false) {
  if (round) {
    // ett snett ben lyfts så att fotens lägsta kant precis når golvet
    const tilt = Math.hypot(c[0] - foot[0], c[1] - foot[1]) / Math.hypot(c[0] - foot[0], yTop, c[1] - foot[1]), lift = f * tilt;
    const yv = v3.norm([c[0] - foot[0], yTop - lift, c[1] - foot[1]]), xv = v3.norm(v3.cross(yv, [0, 0, 1])), zv = v3.cross(xv, yv);
    const L = Math.hypot(c[0] - foot[0], yTop - lift, c[1] - foot[1]);
    b.push([xv[0], xv[1], xv[2], 0, yv[0], yv[1], yv[2], 0, zv[0], zv[1], zv[2], 0, foot[0], lift, foot[1], 1]);
    b.cyl(mat, [0, 0, 0], f, L, 12, { r1: a, top: false, bottom: true });
    b.pop();
    return;
  }
  const T = (sx, sz) => [c[0] + sx * a, yTop, c[1] + sz * a], B = (sx, sz) => [foot[0] + sx * f, 0, foot[1] + sz * f];
  for (const [p, q, out] of [[[1, -1], [1, 1], [1, 0, 0]], [[-1, 1], [-1, -1], [-1, 0, 0]], [[-1, 1], [1, 1], [0, 0, 1]], [[1, -1], [-1, -1], [0, 0, -1]]]) {
    quadOut(b, mat, B(...p), B(...q), T(...q), T(...p), out);
  }
  quadOut(b, mat, B(-1, -1), B(1, -1), B(1, 1), B(-1, 1), [0, -1, 0]);
}
// Fyra ben under en låda som är w bred, går från z0 till z1 och har underkanten på yTop.
// L: { type: 'straight' | 'splay', shape: 'round', top, foot (tjocklek i m), inset: [från sidan, från fram/bak], angle: [grader i x, i z] }
export function legsUnder(b, mat, w, z0, z1, yTop, L, roundTop = false) {
  const a = (L.top ?? 0.04) / 2, f = (L.foot ?? L.top ?? 0.04) / 2;
  const [ix, iz] = L.inset ?? [0.05, 0.04], [ax, az] = L.type === 'splay' ? L.angle ?? [10, 6] : [0, 0];
  const zc = (z0 + z1) / 2, hw = roundTop ? (w / 2) * 0.62 : w / 2 - ix, hd = roundTop ? ((z1 - z0) / 2) * 0.62 : (z1 - z0) / 2 - iz;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * hw, cz = zc + sz * hd;
    // fötterna stannar innanför måtten (tillverkarnas mått är hela möbeln, benen inräknade)
    const fx = sx * Math.min(hw + Math.tan(rad(ax)) * yTop, w / 2 - f), fz = zc + sz * Math.min(hd + Math.tan(rad(az)) * yTop, (z1 - z0) / 2 - f);
    leg(b, mat, [cx, cz], [Math.abs(fx) < Math.abs(cx) ? cx : fx, Math.abs(fz - zc) < Math.abs(cz - zc) ? cz : fz], yTop, a, f, L.shape === 'round');
  }
}
// Handtag på en front vars framsida ligger vid z. kind: 'knob' (knopp), 'bar' (stång), 'none'. vertical: stången står.
function handle(b, mat, kind, x, y, z, vertical) {
  if (!kind || kind === 'none') return;
  if (kind === 'knob') { b.box(mat, [x - 0.013, y - 0.013, z], [x + 0.013, y + 0.013, z + 0.022], { cell: 1 }); return; }
  const [hx, hy] = vertical ? [0.006, 0.06] : [0.06, 0.006];
  b.box(mat, [x - hx, y - hy, z], [x + hx, y + hy, z + 0.022], { cell: 1 });
}

// ---------- sorter ----------
// Skåp, byrå, TV-bänk, skänk, hylla. sections: facken från vänster sett framifrån:
// 'door' (lucka), 'doors' (två luckor), 'drawers:3' (lådor), 'open:1' (öppet med hyllplan), 'glass:2' (glaslucka och hyllplan).
// widths: facken bredder i förhållande till varandra (förval lika breda).
// fronts: 'inset' (fronterna sitter inne i stommen, förval) eller 'overlay' (fronterna täcker stommens kanter).
// top: skivans tjocklek, panel: övriga skivor. legs.type: 'none', 'plinth' (sockel), 'straight', 'splay'. handle: 'none', 'knob', 'bar'.
function cabinet(b, w, d, h, s, M) {
  const L = s.legs ?? { type: 'none' }, t = s.panel ?? 0.018, tt = s.top ?? t, ft = 0.018, g = 0.0025, bk = 0.008;
  const y0 = L.type === 'none' ? 0 : L.h ?? 0.1;
  const over = s.fronts === 'overlay', zf = over ? d / 2 - ft : d / 2, zb = -d / 2, zi = zb + bk;
  const yi0 = y0 + t, yi1 = h - tt;
  // stomme
  b.box(M.body, [-w / 2, h - tt, zb], [w / 2, h, zf], FLAT);
  b.box(M.body, [-w / 2, y0, zb], [w / 2, yi0, zf], FLAT);
  b.box(M.body, [-w / 2, yi0, zb], [-w / 2 + t, yi1, zf], { ...STAND, skip: '-y+y' });
  b.box(M.body, [w / 2 - t, yi0, zb], [w / 2, yi1, zf], { ...STAND, skip: '-y+y' });
  if (s.back !== false) b.box(M.body, [-w / 2 + t, yi0, zb], [w / 2 - t, yi1, zi], { ...STAND, skip: '-x+x-y+y' });
  // fack
  const secs = s.sections ?? ['door'], n = secs.length, rel = s.widths ?? secs.map(() => 1), sum = rel.reduce((p, q) => p + q, 0);
  const inner = w - 2 * t - (n - 1) * t, tall = h > 0.95;
  let x = -w / 2 + t;
  secs.forEach((sec, i) => {
    const x0 = x, x1 = x + (inner * rel[i]) / sum; x = x1 + t;
    if (i < n - 1) b.box(M.body, [x1, yi0, zi], [x1 + t, yi1, zf], { ...STAND, skip: '-y+y' });
    const [kind, arg] = String(sec).split(':'), num = arg !== undefined ? Math.max(0, Math.round(+arg)) : null;
    const fx0 = over ? (i === 0 ? -w / 2 : x0 - t / 2) : x0, fx1 = over ? (i === n - 1 ? w / 2 : x1 + t / 2) : x1;
    const fy0 = over ? y0 : yi0, fy1 = over ? h - tt : yi1, fz0 = over ? zf : zf - ft - (s.recess ?? 0.002), fz1 = fz0 + ft;
    const front = (mat, a0, a1, c0, c1) => b.box(mat, [a0 + g, c0 + g, fz0], [a1 - g, c1 - g, fz1], { cell: 0.3, skip: '-z' });
    const doorHandleY = tall ? Math.min(fy1 - 0.1, 1.0) : fy1 - 0.06;
    const shelvesIn = (k) => {
      const zs = Math.min(fz0, zf) - 0.02, gap = (yi1 - yi0 - k * t) / (k + 1);
      for (let j = 0; j <= k; j++) {
        const y = yi0 + j * (gap + t);
        if (j > 0) b.box(M.body, [x0, y - t, zi], [x1, y, zs], FLAT);
        // books: böcker på varje hyllplan (olika fyllnad, högst 26 cm höga)
        if (s.books && gap > 0.12) { const fill = 0.55 + ((i * 3 + j * 7) % 5) / 10, bh = Math.min(gap - 0.04, 0.26); b.box('books', [x0 + 0.01, y, zi + 0.02], [x0 + 0.01 + (x1 - x0 - 0.02) * Math.min(fill, 0.95), y + bh, zs - 0.03], { skip: '-y-z', cell: 0.3 }); }
      }
    };
    if (kind === 'open') shelvesIn(num ?? 1);
    else if (kind === 'glass') {
      shelvesIn(num ?? 2);
      const fw = 0.04;
      for (const [a0, a1, c0, c1] of [[fx0, fx0 + fw, fy0, fy1], [fx1 - fw, fx1, fy0, fy1], [fx0 + fw, fx1 - fw, fy0, fy0 + fw], [fx0 + fw, fx1 - fw, fy1 - fw, fy1]]) b.box(M.front, [a0 + g, c0 + g, fz0], [a1 - g, c1 - g, fz1], { cell: 0.3 });
      b.grid('glass', [fx0 + fw, fy0 + fw, fz0 + ft / 2], [1, 0, 0], [0, 1, 0], fx1 - fx0 - 2 * fw, fy1 - fy0 - 2 * fw, { cell: 9 });
      handle(b, M.handle, s.handle, (fx0 + fx1) / 2 < 0 ? fx1 - 0.035 : fx0 + 0.035, doorHandleY, fz1, true);
    } else if (kind === 'doors') {
      const m = (fx0 + fx1) / 2;
      front(M.front, fx0, m, fy0, fy1); front(M.front, m, fx1, fy0, fy1);
      handle(b, M.handle, s.handle, m - 0.035, doorHandleY, fz1, true); handle(b, M.handle, s.handle, m + 0.035, doorHandleY, fz1, true);
    } else if (kind === 'drawers') {
      const k = Math.max(1, num ?? 3), dh = (fy1 - fy0) / k;
      for (let j = 0; j < k; j++) { front(M.front, fx0, fx1, fy0 + j * dh, fy0 + (j + 1) * dh); handle(b, M.handle, s.handle, (fx0 + fx1) / 2, fy0 + (j + 0.68) * dh, fz1, false); }
    } else {
      front(M.front, fx0, fx1, fy0, fy1);
      const mid = (fx0 + fx1) / 2;
      handle(b, M.handle, s.handle, mid < -0.01 ? fx1 - 0.035 : mid > 0.01 ? fx0 + 0.035 : fx1 - 0.035, doorHandleY, fz1, true);
    }
  });
  // ben eller sockel
  if (L.type === 'plinth') b.box(M.legs, [-w / 2 + 0.03, 0, zb + 0.03], [w / 2 - 0.03, y0, zf - 0.05], { cell: 0.3, skip: '-y+y' });
  else if (L.type !== 'none') legsUnder(b, M.legs, w, zb, zf, y0, L);
}

// Bord: soffbord, matbord, sidobord, skrivbord. shape: 'rect' (förval), 'round', 'oval'. top: skivans tjocklek.
// apron: sargens höjd (bara rektangulära). legs.type: 'straight', 'splay', 'pedestal' (pelarfot).
function table(b, w, d, h, s, M) {
  const L = s.legs ?? { type: 'straight' }, tt = s.top ?? 0.03, round = s.shape === 'round' || s.shape === 'oval', y = h - tt;
  if (round) {
    const poly = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; poly.push([(Math.cos(a) * w) / 2, (Math.sin(a) * d) / 2]); }
    b.prism(M.top, poly, y, h, { top: true, bottom: true, cell: 0.3 });
  } else b.box(M.top, [-w / 2, y, -d / 2], [w / 2, h, d / 2], FLAT);
  if (L.type === 'pedestal') {
    const r = (L.top ?? 0.1) / 2, br = Math.min(w, d) * (L.base ?? 0.3);
    b.cyl(M.legs, [0, 0, 0], br, 0.025, 32, { bottom: false });
    b.cyl(M.legs, [0, 0.025, 0], r, y - 0.025, 16, { top: false });
    return;
  }
  const [ix, iz] = L.inset ?? [0.05, 0.05];
  if (s.apron && !round) {
    const ah = s.apron, a = (L.top ?? 0.04) / 2, ox = w / 2 - ix + a, oz = d / 2 - iz + a;
    b.box(M.top, [-ox, y - ah, -oz], [ox, y, -oz + 0.02], { cell: 0.3, skip: '+y' }); b.box(M.top, [-ox, y - ah, oz - 0.02], [ox, y, oz], { cell: 0.3, skip: '+y' });
    b.box(M.top, [-ox, y - ah, -oz + 0.02], [-ox + 0.02, y, oz - 0.02], { cell: 0.3, skip: '+y' }); b.box(M.top, [ox - 0.02, y - ah, -oz + 0.02], [ox, y, oz - 0.02], { cell: 0.3, skip: '+y' });
  }
  legsUnder(b, M.legs, w, -d / 2, d / 2, y, { ...L, inset: [ix, iz] }, round);
}

// Soffa och fåtölj. seat: sitthöjd, back: ryggens djup, armW / armH: armstödens bredd och höjd (arms: false utan),
// cushions: antal sittdynor, legs: { type: 'straight' | 'splay' | 'none', h }.
function sofa(b, w, d, h, s, M) {
  const L = s.legs ?? { type: 'straight', h: 0.1 }, legH = L.type === 'none' ? 0 : L.h ?? 0.1, seatH = s.seat ?? 0.44, bd = s.back ?? 0.2;
  const aw = s.arms === false ? 0 : s.armW ?? 0.16, ah = s.armH ?? 0.6, x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
  const n = s.cushions ?? Math.max(1, Math.round((w - 2 * aw) / 0.7)), cw = (w - 2 * aw) / n, baseTop = seatH - 0.13, under = legH > 0;
  b.soft(M.fabric, [[x0 + aw, z0 + bd * 0.5, x1 - aw, z1]], legH, baseTop, { r: 0.02, flat: true, bottom: under, cell: 0.2 });
  for (let i = 0; i < n; i++) b.soft(M.fabric, [[x0 + aw + i * cw + 0.003, z0 + bd, x0 + aw + (i + 1) * cw - 0.003, z1]], baseTop, seatH, { r: 0.04, crown: 0.01, cell: 0.16 });
  b.soft(M.fabric, [[x0 + aw, z0, x1 - aw, z0 + bd]], legH, h, { r: 0.05, crown: 0.004, grain: 'up', flat: true, bottom: under, cell: 0.16 });
  if (aw > 0) for (const ax of [x0, x1 - aw]) b.soft(M.fabric, [[ax, z0, ax + aw, z1]], legH, ah, { r: 0.05, crown: 0.003, flat: true, bottom: under, cell: 0.16 });
  if (legH > 0) legsUnder(b, M.legs, w, z0, z1, legH, { top: 0.035, inset: [0.06, 0.06], ...L });
}

// Säng. w: bredd, d: längd med gavel, h: gavelns höjd. frame: ramens överkant, mattress: madrassens tjocklek,
// headboard: gavelns tjocklek, made: bäddad (täcke och kuddar).
function bed(b, w, d, h, s, M) {
  const L = s.legs ?? { type: 'straight', h: 0.08, top: 0.05 }, legH = L.type === 'none' ? 0 : L.h ?? 0.08;
  const fh = s.frame ?? 0.3, mh = s.mattress ?? 0.2, hb = s.headboard ?? 0.08, z0 = -d / 2, z1 = d / 2, top = fh + mh;
  b.soft(M.frame, [[-w / 2, z0 + hb, w / 2, z1]], legH, fh, { r: 0.02, flat: true, bottom: legH > 0, cell: 0.3 });
  b.soft(M.mattress, [[-w / 2 + 0.02, z0 + hb + 0.01, w / 2 - 0.02, z1 - 0.02]], fh, top, { r: 0.03, cell: 0.3 });
  b.soft(M.frame, [[-w / 2, z0, w / 2, z0 + hb]], legH, h, { r: 0.03, crown: 0.004, grain: 'up', flat: true, cell: 0.2 });
  if (s.made !== false) {
    b.soft(M.linen, [[-w / 2 + 0.005, z0 + hb + 0.45, w / 2 - 0.005, z1 + 0.01]], top - 0.06, top + 0.05, { r: 0.04, crown: 0.01, cell: 0.25 });
    const pw = Math.min(0.6, (w - 0.1) / 2);
    for (const sx of w > 1.2 ? [-1, 1] : [0]) b.soft(M.linen, [[sx * (w / 4) - pw / 2 * (sx ? 1 : 1.3), z0 + hb + 0.05, sx * (w / 4) + pw / 2 * (sx ? 1 : 1.3), z0 + hb + 0.42]], top, top + 0.13, { r: 0.05, crown: 0.02, cell: 0.2 });
  }
  if (legH > 0) legsUnder(b, M.legs, w, z0, z1, legH, { inset: [0.06, 0.06], ...L });
}

// Matta. shape: 'rect' (förval), 'round' (rund eller oval). pattern: { type: 'stripes' | 'checks' | 'border' | 'plain',
// colors: ['#…', '#…'], n: ränder eller rutor över bredden, för bård dess bredd i cm }. Eller mat.rug med en bild.
function rug(b, w, d, h, s, M) {
  if (s.shape === 'round' || s.shape === 'oval') {
    // ritad med hörnet i origo och flyttad tillbaka, så att ovansidans uv går från 0 till w och d som för en rektangel
    const poly = []; for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; poly.push([((1 + Math.cos(a)) * w) / 2, ((1 + Math.sin(a)) * d) / 2]); }
    b.push([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -w / 2, 0, -d / 2, 1]);
    b.prism(M.rug, poly, 0, h, { top: true, cell: 0.2 });
    b.pop();
    return;
  }
  b.box(M.rug, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: '-y', cell: 0.2 });
}

// Tavla, poster, spegel, foto. Hänger med baksidan mot väggen och underkanten på höjden y (förval: mitten 1,5 m över golvet).
// frame: ramens bredd (0 = duk på blindram), d: djup. mat: frame, picture (färg, 'mirror' eller { img: 'bilder/fil.jpg', c: medelfärg }),
// passepartout (färg, då med bredden passepartout i m).
function art(b, w, d, h, s, M) {
  const fw = s.frame ?? 0.02, pp = M.passepartout ? s.passepartout ?? 0.05 : 0, z0 = -d / 2, z1 = d / 2, F = { cell: 0.3 };
  if (fw <= 0) {
    b.box(M.frame, [-w / 2, 0, z0], [w / 2, h, z1], { cell: 0.3, skip: '+z' });
    b.grid(M.picture, [-w / 2, 0, z1], [1, 0, 0], [0, 1, 0], w, h, { cell: 0.3 });
    return;
  }
  b.box(M.frame, [-w / 2, 0, z0], [-w / 2 + fw, h, z1], F); b.box(M.frame, [w / 2 - fw, 0, z0], [w / 2, h, z1], F);
  b.box(M.frame, [-w / 2 + fw, 0, z0], [w / 2 - fw, fw, z1], F); b.box(M.frame, [-w / 2 + fw, h - fw, z0], [w / 2 - fw, h, z1], F);
  const zp = z1 - 0.008, ix0 = -w / 2 + fw, ix1 = w / 2 - fw, iy0 = fw, iy1 = h - fw;
  if (pp > 0) for (const [a0, c0, a1, c1] of [[ix0, iy0, ix0 + pp, iy1], [ix1 - pp, iy0, ix1, iy1], [ix0 + pp, iy0, ix1 - pp, iy0 + pp], [ix0 + pp, iy1 - pp, ix1 - pp, iy1]]) b.grid(M.passepartout, [a0, c0, zp], [1, 0, 0], [0, 1, 0], a1 - a0, c1 - c0, { cell: 0.3 });
  b.grid(M.picture, [ix0 + pp, iy0 + pp, zp - (pp > 0 ? 0.002 : 0)], [1, 0, 0], [0, 1, 0], ix1 - ix0 - 2 * pp, iy1 - iy0 - 2 * pp, { cell: 0.3 });
}

// Lampa. type: 'floor' (golvlampa), 'table' (bordslampa), 'pendant' (taklampa, hänger från taket och har y = takhöjden − h).
// shade: 'cone', 'cylinder', 'globe'. shadeD, shadeH: skärmens diameter och höjd (förval w och 30 % av h). baseD: fotens diameter.
// mat: shade (förval lampGlass, som lyser när lamporna är tända), base.
function lamp(b, w, d, h, s, M) {
  const type = s.type ?? 'floor', form = s.shade ?? (type === 'pendant' ? 'globe' : 'cone'), sr = (s.shadeD ?? Math.min(w, d)) / 2;
  const sh = form === 'globe' ? sr * 2 : s.shadeH ?? Math.min(0.35, h * 0.3), y0 = type === 'pendant' ? 0 : h - sh;
  if (type === 'pendant') { b.tube('cord', [0, sh, 0], [0, h, 0], 0.003, 6); b.cyl(M.base, [0, h - 0.025, 0], 0.05, 0.025, 16); }
  else {
    const br = (s.baseD ?? (type === 'table' ? sr * 1.1 : sr * 1.3)) / 2, bh = type === 'table' ? Math.min(h * 0.5, 0.25) : 0.025;
    if (type === 'table') b.cyl(M.base, [0, 0, 0], br, bh, 20, { r1: br * 0.55 });
    else b.cyl(M.base, [0, 0, 0], br, bh, 20);
    b.tube(M.base, [0, bh, 0], [0, y0 + sh * 0.3, 0], type === 'table' ? 0.008 : 0.011, 8);
  }
  if (form === 'globe') b.sphere(M.shade, [0, y0 + sr, 0], sr, 20);
  else b.cyl(M.shade, [0, y0, 0], sr, sh, 28, { r1: form === 'cylinder' ? sr : sr * 0.6, bottom: true });
}

// Växt i kruka. form: 'bush' (buske), 'tree' (träd med stam, till exempel fikus eller olivträd), 'tall' (upprätta blad, svärmorstunga).
// potD, potH: krukans diameter och höjd. mat: pot, leaves, stem.
function plant(b, w, d, h, s, M) {
  const pr = (s.potD ?? Math.min(w, d) * 0.6) / 2, ph = s.potH ?? Math.min(0.35, h * 0.3), R = Math.min(w, d) / 2, form = s.form ?? 'bush';
  b.cyl(M.pot, [0, 0, 0], pr * 0.8, ph, 18, { r1: pr });
  let k = 7; const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  if (form === 'tree') {
    b.tube(M.stem, [0, ph, 0], [0.01, h * 0.62, 0], Math.max(0.012, R * 0.06), 8);
    const cy = h - R * 0.75;
    b.sphere(M.leaves, [0, h - R * 0.45, 0], R * 0.45, 12);      // kronans topp når höjden h
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.283, rr = R * (0.25 + rnd() * 0.4); b.sphere(M.leaves, [Math.cos(a) * rr, cy + (rnd() - 0.5) * R * 0.6, Math.sin(a) * rr], R * (0.35 + rnd() * 0.2), 12); }
  } else if (form === 'tall') {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + rnd(), rr = R * (0.2 + 0.5 * rnd()), lh = (h - ph) * (i ? 0.6 + rnd() * 0.4 : 1); b.sphere(M.leaves, [Math.cos(a) * rr, ph + lh / 2, Math.sin(a) * rr], Math.max(0.025, R * 0.16), 10, { ry: lh / 2 }); }
  } else {
    const ch = h - ph;
    for (let i = 0; i < 10; i++) { const a = rnd() * 6.283, rr = R * 0.45 * rnd(), r0 = Math.min(R * (0.4 + rnd() * 0.25), ch * 0.4); b.sphere(M.leaves, [Math.cos(a) * rr, ph + r0 * 0.8 + rnd() * Math.max(0, ch - r0 * 1.8), Math.sin(a) * rr], r0, 12); }
  }
}

// Stol, pall, karmstol. seat: sitthöjd, back: 'panel' (ryggbricka), 'slats' (spjälor), 'upholstered' (klädd rygg), 'none' (pall).
// upholstered: klädd sits. arms: armstöd. mat: frame, seat.
function chair(b, w, d, h, s, M) {
  const L = s.legs ?? { type: 'straight', top: 0.035 }, sy = s.seat ?? 0.45, up = !!s.upholstered, st = up ? 0.07 : 0.03, back = s.back ?? 'panel';
  const z0 = -d / 2, z1 = d / 2, p = 0.03;
  if (up) b.soft(M.seat, [[-w / 2, z0, w / 2, z1]], sy - st, sy, { r: 0.02, crown: 0.006, bottom: true, cell: 0.2 });
  else b.box(M.frame, [-w / 2, sy - st, z0], [w / 2, sy, z1], FLAT);
  legsUnder(b, M.frame, w, z0, z1, sy - st, { inset: [0.03, 0.03], ...L });
  if (back === 'none') return;
  if (back === 'upholstered') { b.soft(M.seat, [[-w / 2, z0, w / 2, z0 + 0.07]], sy, h, { r: 0.03, crown: 0.004, grain: 'up', flat: true, cell: 0.2 }); }
  else {
    for (const sx of [-1, 1]) b.box(M.frame, [sx < 0 ? -w / 2 + 0.01 : w / 2 - 0.01 - p, sy, z0 + 0.005], [sx < 0 ? -w / 2 + 0.01 + p : w / 2 - 0.01, h, z0 + 0.005 + p], STAND);
    const bx0 = -w / 2 + 0.01 + p, bx1 = w / 2 - 0.01 - p;
    if (back === 'slats') {
      b.box(M.frame, [bx0, h - 0.06, z0 + 0.01], [bx1, h, z0 + 0.03], FLAT);
      const n = Math.max(2, Math.round((bx1 - bx0) / 0.08));
      for (let i = 1; i < n; i++) { const x = bx0 + ((bx1 - bx0) * i) / n; b.box(M.frame, [x - 0.01, sy + 0.04, z0 + 0.012], [x + 0.01, h - 0.06, z0 + 0.026], STAND); }
      b.box(M.frame, [bx0, sy + 0.02, z0 + 0.01], [bx1, sy + 0.05, z0 + 0.03], FLAT);
    } else b.box(M.frame, [bx0, Math.max(sy + 0.1, h - 0.2), z0 + 0.01], [bx1, h, z0 + 0.03], FLAT);
  }
  if (s.arms) for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.02);
    b.box(M.frame, [x - 0.02, sy + 0.2, z0 + 0.03], [x + 0.02, sy + 0.23, z1 - 0.03], FLAT);
    b.box(M.frame, [x - 0.015, sy, z1 - 0.07], [x + 0.015, sy + 0.2, z1 - 0.04], STAND);
  }
}

// Fritt sammansatt möbel för allt annat: parts är en lista med delar i möbelns egna mått (meter, origo mitt på golvet,
// ryggen mot −z). Varje del har mat (en nyckel i mat, förval body) och en av:
//   box: [x0, y0, z0, x1, y1, z1] (grain: 'x' för liggande trä)   cyl: [x, y, z, r, höjd] (r1: radie upptill)
//   sphere: [x, y, z, r] (ry, rz)                                soft: [x0, z0, x1, z1, y0, y1] (r, crown, flat, bottom)
//   tube: [ax, ay, az, bx, by, bz, r]                            leg: [cx, cz, fotx, fotz, yTop, halv bredd upptill, nedtill] (round)
// Ändras måtten i appen skalas delarna med.
function parts(b, w, d, h, s, M) {
  const k = [w / s.w, h / s.h, d / s.d], scaled = k.some((v) => Math.abs(v - 1) > 1e-9);
  if (scaled) b.push([k[0], 0, 0, 0, 0, k[1], 0, 0, 0, 0, k[2], 0, 0, 0, 0, 1]);
  for (const p of s.parts ?? []) {
    const m = M[p.mat ?? 'body'] ?? (MATS[p.mat] ? p.mat : 'custom');
    if (p.box) b.box(m, p.box.slice(0, 3), p.box.slice(3), { cell: 0.3, swapUV: p.grain === 'x', skip: p.skip });
    else if (p.cyl) b.cyl(m, p.cyl.slice(0, 3), p.cyl[3], p.cyl[4], p.seg ?? 20, { r1: p.r1, bottom: p.bottom });
    else if (p.sphere) b.sphere(m, p.sphere.slice(0, 3), p.sphere[3], p.seg ?? 16, { ry: p.ry, rz: p.rz });
    else if (p.soft) b.soft(m, [p.soft.slice(0, 4)], p.soft[4], p.soft[5], { r: p.r ?? 0.03, crown: p.crown, flat: p.flat, bottom: p.bottom, grain: p.grain, cell: 0.16 });
    else if (p.tube) b.tube(m, p.tube.slice(0, 3), p.tube.slice(3, 6), p.tube[6], 10);
    else if (p.leg) leg(b, m, p.leg.slice(0, 2), p.leg.slice(2, 4), p.leg[4], p.leg[5], p.leg[6], p.round);
  }
  if (scaled) b.pop();
}
function box(b, w, d, h, s, M) { b.box(M.body, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: '-y', cell: 0.25 }); }

const KINDS = { cabinet, table, sofa, bed, rug, box, art, lamp, plant, chair, parts };

// En post i egna.js som post i katalogen (samma form som de andra möblerna i furniture.js).
export function catalogEntry(key, s) {
  if (!KINDS[s.kind] && typeof s.build !== 'function') throw new Error(`${key}: okänd sort ${s.kind}`);
  const M = materials(key, s);
  return {
    name: s.name, w: s.w, d: s.d, h: s.h, swap: s.swap, flat: s.kind === 'rug', own: true,
    y: s.y ?? (s.kind === 'art' ? +(1.5 - s.h / 2).toFixed(3) : s.kind === 'lamp' && s.type === 'pendant' ? +(CEILING - s.h).toFixed(3) : undefined),
    build(b, w, d, h) { (s.build ?? ((...a) => KINDS[s.kind](...a)))(b, w, d, h, s, M); },
  };
}
