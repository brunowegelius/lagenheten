// architecture.js — väggar, golv, tak, fönster och dörrar.
// Rummen byggs som skal som vetter inåt: varje väggyta ritas från a till c med rummet
// till höger om färdriktningen. Då får varje hörn i nätet en plats som faktiskt syns,
// vilket ljusberäkningen kräver, och översikten kan titta in genom väggarnas baksidor.
import { Builder, m4, v3 } from './geo.js';
import { H, H_BATH, T_OUT, X, Z, BAY, OPEN, ROOMS, THRESHOLDS, ENTRY_STONE, FIRE, BALCONY, WARDROBES, inRect } from './plan.js';

const UP = [0, 1, 0];
const PAINTED = new Set(['wallWhite', 'wallKitchen', 'wallBeige', 'wallGreen', 'wallpaper']);

export function buildArchitecture() {
  const main = new Builder({ cell: 0.125 });   // väggar, golv, snickerier
  const ceil = new Builder({ cell: 0.125 });   // innertak och infällda lampor (göms i översikten)
  const caps = new Builder({ cell: 0.5 });     // väggarnas ovansidor (syns bara i översikten)
  const ext = new Builder({ cell: 0.6 });      // fasad (göms i översikten)
  const balc = new Builder({ cell: 0.4 });     // balkongen
  const frames = new Builder({ cell: 0.5 });   // fönsterkarmar och poster (skuggar inte i ljusberäkningen)
  const plan = new Builder({ cell: 0.5 });     // väggarna som i en ritning: fyllda, med hål för dörrar och fönster
  const openRects = [];                        // hålen genom väggarna, sedda uppifrån (x0, z0, x1, z1)
  const arcs = [];                             // dörrarnas svängbågar till ritningen
  const glass = new Builder({ cell: 9 });
  const colliders = [];                        // { cx, cz, hx, hz, rot }
  const portals = [];                          // fönster och balkongdörr: o, u, v, n (12 tal)
  const doors = [];                            // rörliga dörrblad
  const faces = [];

  // Lokal ram för en väggyta: x längs väggen från läget s, y uppåt, z in mot rummet.
  const frame = (a, c, s) => {
    const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz), u = [dx / L, 0, dz / L];
    return { L, u, n: [-u[2], 0, u[0]], m: m4.mul(m4.translate(a[0] + u[0] * s, 0, a[1] + u[2] * s), m4.rotY(Math.atan2(-u[2], u[0]))) };
  };
  // Läget längs väggen a → c för ett världsläge (x eller z beroende på väggens riktning).
  const along = (a, c, w) => {
    const ax = Math.abs(c[0] - a[0]) > Math.abs(c[1] - a[1]) ? 0 : 1;
    return ((w - a[ax]) / (c[ax] - a[ax])) * Math.hypot(c[0] - a[0], c[1] - a[1]);
  };
  const spanOf = (a, c, h) => (h.s0 !== undefined ? [h.s0, h.s1] : [along(a, c, h.a), along(a, c, h.b)].sort((p, q) => p - q));

  // En väggyta med hål. opt.base: golvlist, opt.collide: hinder för gång.
  function wall(mat, a, c, opt = {}) {
    const f = frame(a, c, 0);
    const y0 = opt.y0 ?? -0.02, y1 = opt.y1 ?? H + 0.02;
    const holes = (opt.holes ?? []).map((h) => { const [s0, s1] = spanOf(a, c, h); return { s0, s1, y0: h.y0, y1: h.y1 }; });
    (opt.b ?? main).grid(mat, [a[0], y0, a[1]], f.u, UP, f.L, y1 - y0, {
      holes: holes.map((h) => [h.s0, h.s1, h.y0 <= 0.001 ? 0 : h.y0 - y0, h.y1 - y0]), inset: 0.03, cell: opt.cell,
    });
    if (opt.b !== ext && (Math.abs(f.u[0]) > 0.999 || Math.abs(f.u[2]) > 0.999)) {
      for (const h of holes) {
        const px = a[0] + f.u[0] * h.s0, pz = a[1] + f.u[2] * h.s0, qx = a[0] + f.u[0] * h.s1, qz = a[1] + f.u[2] * h.s1, bx = -f.n[0] * 0.42, bz = -f.n[2] * 0.42;
        openRects.push([Math.min(px, qx, px + bx, qx + bx), Math.min(pz, qz, pz + bz, qz + bz), Math.max(px, qx, px + bx, qx + bx), Math.max(pz, qz, pz + bz, qz + bz)]);
      }
    }
    const gaps = holes.filter((h) => h.y0 < 0.5).sort((p, q) => p.s0 - q.s0);
    const solid = [];
    let s = 0;
    for (const g of gaps) { if (g.s0 > s + 1e-3) solid.push([s, g.s0]); s = g.s1; }
    if (f.L > s + 1e-3) solid.push([s, f.L]);
    if (opt.collide !== false) {
      for (const [p, q] of solid) {
        const mid = (p + q) / 2;
        colliders.push({ cx: a[0] + f.u[0] * mid - f.n[0] * 0.06, cz: a[1] + f.u[2] * mid - f.n[2] * 0.06, hx: (q - p) / 2, hz: 0.06, rot: Math.atan2(-f.u[2], f.u[0]) });
      }
    }
    if ((opt.base ?? PAINTED.has(mat)) && opt.base !== false) {
      main.push(f.m);
      for (const [p, q] of solid) main.box('paint', [p, 0, 0], [q, 0.07, 0.012], { skip: '-z-y', cell: 0.5 });
      main.pop();
    }
    faces.push({ a, c, mat, holes });
    return f;
  }

  // Smygar i ett hål genom väggen (djup t från ytan och bakåt).
  function reveal(b, a, c, h, t, mats, parts = 'jhs') {
    const [s0, s1] = spanOf(a, c, h);
    const f = frame(a, c, s0), w = s1 - s0, y0 = Math.max(0, h.y0), hh = h.y1 - y0;
    b.push(f.m);
    if (parts.includes('j')) {
      b.grid(mats.jamb, [0, y0, 0], [0, 0, -1], UP, t, hh, { cell: 0.25 });
      b.grid(mats.jamb, [w, y0, -t], [0, 0, 1], UP, t, hh, { cell: 0.25 });
    }
    if (parts.includes('h')) b.grid(mats.head ?? mats.jamb, [0, h.y1, -t], [1, 0, 0], [0, 0, 1], w, t, { cell: 0.25 });
    if (parts.includes('s')) b.grid(mats.sill ?? mats.jamb, [0, y0, 0], [1, 0, 0], [0, 0, -1], w, t, { cell: 0.25 });
    b.pop();
    return { f, w, y0, hh };
  }

  // Foder runt ett dörrhål på väggens yta.
  function casing(a, c, h) {
    const [s0, s1] = spanOf(a, c, h);
    const f = frame(a, c, s0), w = s1 - s0, k = 0.065, d = 0.012;
    main.push(f.m);
    main.box('paint', [-k, 0, 0], [0, h.y1 + k, d], { skip: '-z-y', cell: 0.5 });
    main.box('paint', [w, 0, 0], [w + k, h.y1 + k, d], { skip: '-z-y', cell: 0.5 });
    main.box('paint', [0, h.y1, 0], [w, h.y1 + k, d], { skip: '-z', cell: 0.5 });
    main.pop();
  }

  // Fönster: smyg, fönsterbänk, karm, poster och glas. mull: posternas lägen som andelar av bredden.
  function windowUnit(a, c, h, mull = [0.5], opt = {}) {
    const dR = opt.depth ?? 0.2, fd = 0.075, k = 0.055;
    const { f, w, y0, hh } = reveal(main, a, c, h, dR, { jamb: 'paint' }, opt.door ? 'jh' : 'jh');
    const zf = -dR - fd, zg = -dR - fd / 2;
    main.push(f.m);
    if (!opt.door) main.box('paint', [-0.02, y0 - 0.03, -dR], [w + 0.02, y0, 0.035], { cell: 0.25 });
    else main.box('oakTrim', [-0.01, 0, -dR - fd], [w + 0.01, h.y0 + 0.002, 0.014], { skip: '-y', cell: 0.5 });
    // karm
    frames.push(f.m);
    frames.box('paint', [0, y0, zf], [k, y0 + hh, -dR], { skip: '-x', cell: 0.5 });
    frames.box('paint', [w - k, y0, zf], [w, y0 + hh, -dR], { skip: '+x', cell: 0.5 });
    frames.box('paint', [k, y0 + hh - k, zf], [w - k, y0 + hh, -dR], { skip: '-x+x+y', cell: 0.5 });
    if (!opt.door) {
      frames.box('paint', [k, y0, zf], [w - k, y0 + k, -dR], { skip: '-x+x-y', cell: 0.5 });
      for (const m of mull) frames.box('paint', [w * m - 0.03, y0 + k, zf], [w * m + 0.03, y0 + hh - k, -dR], { skip: '-y+y', cell: 0.5 });
      // bågar: en smal ram innanför karmen i varje luft
      const edges = [k, ...mull.map((m) => w * m), w - k];
      for (let i = 0; i + 1 < edges.length; i++) {
        const x0 = edges[i] + (i ? 0.03 : 0), x1 = edges[i + 1] - (i + 2 < edges.length ? 0.03 : 0), s = 0.04, zb = zg + 0.02;
        frames.box('paint', [x0, y0 + k, zg - 0.02], [x0 + s, y0 + hh - k, zb], { skip: '-x-y+y', cell: 0.5 });
        frames.box('paint', [x1 - s, y0 + k, zg - 0.02], [x1, y0 + hh - k, zb], { skip: '+x-y+y', cell: 0.5 });
        frames.box('paint', [x0 + s, y0 + k, zg - 0.02], [x1 - s, y0 + k + s, zb], { skip: '-x+x-y', cell: 0.5 });
        frames.box('paint', [x0 + s, y0 + hh - k - s, zg - 0.02], [x1 - s, y0 + hh - k, zb], { skip: '-x+x+y', cell: 0.5 });
      }
      glass.push(f.m);
      glass.grid('glass', [k, y0 + k, zg], [1, 0, 0], UP, w - 2 * k, hh - 2 * k, { cell: 9 });
      glass.pop();
    }
    const o = m4.point(main.m, [0, y0, zg]);
    portals.push(...o, ...v3.mul(f.u, w), 0, hh, 0, ...f.n);
    main.pop(); frames.pop();
    // utsidan: smyg i tegel och ett bleck
    const tOut = T_OUT - dR - fd;
    ext.push(f.m);
    ext.grid('brickRed', [0, y0, zf], [0, 0, -1], UP, tOut, hh, { cell: 0.5 });
    ext.grid('brickRed', [w, y0, zf - tOut], [0, 0, 1], UP, tOut, hh, { cell: 0.5 });
    ext.grid('brickRed', [0, y0 + hh, zf - tOut], [1, 0, 0], [0, 0, 1], w, tOut, { cell: 0.5 });
    ext.box('railWhite', [0, y0 - 0.02, zf - tOut - 0.03], [w, y0, zf], { cell: 0.5 });
    ext.pop();
    return { f, w, y0, hh, zf, zg, dR, fd, k };
  }

  // Ett svängt dörrblad. Geometrin byggs runt gångjärnet; base placerar gångjärnet i världen.
  function leaf(name, base, build, opt = {}) {
    const b = new Builder({ cell: 0.25 });
    const g = new Builder({ cell: 9 });
    build(b, g);
    const d = { name, base, builder: b, glass: g, kind: opt.kind ?? 'swing', openAngle: opt.openAngle ?? 0, slide: opt.slide ?? 0, open: opt.open ?? 0, target: opt.open ?? 0, pair: opt.pair, occlude: opt.occlude, w: opt.w ?? 0.74, label: opt.label ?? 'Dörr', fixed: !!opt.fixed, thick: opt.thick ?? 0.04, dir: opt.dir ?? 1 };
    doors.push(d);
    if (d.kind === 'swing') {
      const pts = [];
      for (let k = 0; k <= 16; k++) { const p = m4.point(m4.mul(base, m4.rotY((d.openAngle * k) / 16)), [d.dir * d.w, 0, 0]); pts.push([p[0], p[2]]); }
      const hinge = m4.point(base, [0, 0, 0]);
      arcs.push({ door: name, hinge: [hinge[0], hinge[2]], pts });
    }
    return d;
  }
  // Slätt innerdörrblad med trycke. dir +1: bladet går mot +x från gångjärnet, −1 mot −x.
  const plainLeaf = (w, hgt, dir, z0 = -0.045, mat = 'paint') => (b) => {
    const x0 = dir > 0 ? 0.003 : -w + 0.003, x1 = dir > 0 ? w - 0.003 : -0.003;
    b.box(mat, [x0, 0.008, z0], [x1, hgt, z0 + 0.04]);
    // speglar: en grund ram på vardera sidan
    for (const zz of [z0 - 0.004, z0 + 0.04]) {
      b.box(mat, [x0 + 0.1, 0.12, zz], [x1 - 0.1, 0.14, zz + 0.004], { cell: 1 });
      b.box(mat, [x0 + 0.1, hgt - 0.14, zz], [x1 - 0.1, hgt - 0.12, zz + 0.004], { cell: 1 });
      b.box(mat, [x0 + 0.1, 0.14, zz], [x0 + 0.12, hgt - 0.14, zz + 0.004], { cell: 1 });
      b.box(mat, [x1 - 0.12, 0.14, zz], [x1 - 0.1, hgt - 0.14, zz + 0.004], { cell: 1 });
    }
    const hx = dir > 0 ? x1 - 0.06 : x0 + 0.06;
    for (const [zz, s] of [[z0 - 0.045, 1], [z0 + 0.04, 1]]) {
      b.box('handle', [hx - 0.012, 1.02, zz], [hx + 0.012, 1.06, zz + 0.045], { cell: 1 });
      b.box('handle', [dir > 0 ? hx - 0.11 : hx - 0.01, 1.03, zz + (zz < z0 ? 0 : 0.03)], [dir > 0 ? hx + 0.01 : hx + 0.11, 1.05, zz + (zz < z0 ? 0.015 : 0.045)], { cell: 1 });
    }
  };

  // ---------- Väggar, rum för rum (medurs på ritningen: rummet till höger) ----------
  const win = (o) => ({ a: o.a, b: o.b, y0: o.y0, y1: o.y1 });
  const [bA, bB, bC, bD] = BAY;
  const bayLen = Math.hypot(bB[0] - bA[0], bB[1] - bA[1]);
  const bayDiag = { s0: 0.16, s1: 0.56, y0: OPEN.kitchenWin.y0, y1: OPEN.kitchenWin.y1 };
  const bayFront = { s0: 0.06, s1: bC[0] - bB[0] - 0.06, y0: OPEN.kitchenWin.y0, y1: OPEN.kitchenWin.y1 };

  // Kök och matrum (ett öppet rum)
  wall('wallKitchen', [0, 0], bA, { holes: [win(OPEN.kitchenWin)], base: false });
  wall('wallWhite', bA, bB, { holes: [bayDiag], base: false });
  wall('wallWhite', bB, bC, { holes: [bayFront], base: false });
  wall('wallWhite', bC, bD, { holes: [{ ...bayDiag, s0: bayLen - 0.56, s1: bayLen - 0.16 }], base: false });
  wall('wallWhite', bD, [X.matE, 0]);
  wall('wallpaper', [X.matE, 0], [X.matE, Z.bearN]);
  wall('wallWhite', [X.matE, Z.bearN], [X.bathE1, Z.bearN], { holes: [win(OPEN.matrum)] });
  wall('wallWhite', [X.bathE1, Z.bearN], [X.bathE1, Z.divN]);
  wall('subway', [X.bathE1, Z.divN], [0, Z.divN]);
  wall('wallKitchen', [0, Z.divN], [0, 0], { base: false });
  // Badrum
  wall('bathTile', [0, Z.divS], [X.bathE0, Z.divS]);
  wall('bathTile', [X.bathE0, Z.divS], [X.bathE0, Z.bearN]);
  wall('bathTile', [X.bathE0, Z.bearN], [0, Z.bearN], { holes: [win(OPEN.bathDoor)] });
  wall('bathTile', [0, Z.bearN], [0, Z.divS]);
  // Sovrum 1 (med pelaren i sydöstra hörnet)
  wall('wallBeige', [X.bed1W, 0], [X.e, 0]);
  wall('wallBeige', [X.e, 0], [X.e, Z.pier], { holes: [win(OPEN.bed1Win)] });
  wall('wallBeige', [X.e, Z.pier], [X.pier, Z.pier]);
  wall('wallBeige', [X.pier, Z.pier], [X.pier, Z.bearN], { base: false });
  wall('wallBeige', [X.pier, Z.bearN], [X.bed1W, Z.bearN], { holes: [win(OPEN.bed1Door)], base: false });
  wall('wallBeige', [X.bed1W, Z.bearN], [X.bed1W, 0]);
  // Hall, passage och vardagsrum (ett sammanhängande rum)
  wall('wallWhite', [X.hallW, Z.bearS], [X.bed2W0, Z.bearS], { holes: [win(OPEN.bathDoor), win(OPEN.matrum), win(OPEN.bed1Door)] });
  wall('wallWhite', [X.bed2W0, Z.bearS], [X.bed2W0, Z.bed2S1], { holes: [win(OPEN.bed2Door)] });
  wall('wallWhite', [X.bed2W0, Z.bed2S1], [X.e, Z.bed2S1]);
  wall('wallWhite', [X.e, Z.bed2S1], [X.e, Z.s], { holes: [win(OPEN.livEastWin)] });
  wall('wallWhite', [X.e, Z.s], [X.livW, Z.s], { holes: [win(OPEN.livSouthWin), win(OPEN.balconyDoor)] });
  wall('wallWhite', [X.livW, Z.s], [X.livW, Z.stubN]);
  wall('wallWhite', [X.livW, Z.stubN], [X.stub, Z.stubN]);
  wall('wallWhite', [X.stub, Z.stubN], [X.stub, Z.ward]);
  wall('wallWhite', [X.wardW, Z.niche], [X.hallW, Z.niche]);
  wall('wallWhite', [X.hallW, Z.niche], [X.hallW, Z.bearS], { holes: [win(OPEN.entrance)] });
  // Sovrum 2
  wall('wallGreen', [X.bed2W1, Z.bearS], [X.e, Z.bearS]);
  wall('wallGreen', [X.e, Z.bearS], [X.e, Z.bed2S0], { holes: [win(OPEN.bed2Win)] });
  wall('wallGreen', [X.e, Z.bed2S0], [X.bed2W1, Z.bed2S0]);
  wall('wallGreen', [X.bed2W1, Z.bed2S0], [X.bed2W1, Z.bearS], { holes: [win(OPEN.bed2Door)] });

  // ---------- Smygar och foder i dörröppningarna ----------
  const tBear = Z.bearS - Z.bearN;
  const hallN = [[X.hallW, Z.bearS], [X.bed2W0, Z.bearS]];
  for (const o of [OPEN.bathDoor, OPEN.matrum, OPEN.bed1Door]) {
    reveal(main, hallN[0], hallN[1], o, tBear, { jamb: 'paint' }, 'jh');
    casing(hallN[0], hallN[1], o);
  }
  casing([X.matE, Z.bearN], [X.bathE1, Z.bearN], OPEN.matrum);
  casing([X.pier, Z.bearN], [X.bed1W, Z.bearN], OPEN.bed1Door);
  const bed2W = [[X.bed2W0, Z.bearS], [X.bed2W0, Z.bed2S1]];
  reveal(main, bed2W[0], bed2W[1], OPEN.bed2Door, X.bed2W1 - X.bed2W0, { jamb: 'paint' }, 'jh');
  casing(bed2W[0], bed2W[1], OPEN.bed2Door);
  casing([X.bed2W1, Z.bed2S0], [X.bed2W1, Z.bearS], OPEN.bed2Door);
  const hallW = [[X.hallW, Z.niche], [X.hallW, Z.bearS]];
  reveal(main, hallW[0], hallW[1], OPEN.entrance, 0.09, { jamb: 'paint' }, 'jh');
  casing(hallW[0], hallW[1], OPEN.entrance);

  // ---------- Dörrblad ----------
  {
    // Badrumsdörren: gångjärn i väster, slår ut i hallen.
    const f = frame(hallN[0], hallN[1], along(hallN[0], hallN[1], OPEN.bathDoor.a));
    const w = OPEN.bathDoor.b - OPEN.bathDoor.a;
    leaf('bad', m4.mul(f.m, m4.translate(0, 0, 0)), plainLeaf(w, 2.04, 1), { openAngle: -Math.PI / 2 * 0.97, w, label: 'Badrumsdörren', dir: 1 });
    // Sovrum 1: gångjärn i väster, slår in i sovrummet och står öppen mot väggen.
    const a = [X.pier, Z.bearN], c = [X.bed1W, Z.bearN];
    const f1 = frame(a, c, along(a, c, OPEN.bed1Door.a));
    const w1 = OPEN.bed1Door.b - OPEN.bed1Door.a;
    leaf('sov1', f1.m, plainLeaf(w1, 2.04, -1), { openAngle: Math.PI / 2, open: 1, w: w1, label: 'Dörren till sovrum 1', dir: -1 });
    // Sovrum 2: skjutdörr som går norrut in i väggen.
    const xm = (X.bed2W0 + X.bed2W1) / 2, w2 = OPEN.bed2Door.b - OPEN.bed2Door.a;
    leaf('sov2', m4.translate(xm, 0, OPEN.bed2Door.a), (b) => {
      b.box('paint', [-0.02, 0.008, 0], [0.02, 2.05, w2 + 0.02]);
      for (const xx of [-0.021, 0.021]) b.box('handle', [Math.min(xx, xx * 0.6), 0.95, w2 - 0.09], [Math.max(xx, xx * 0.6), 1.12, w2 - 0.05], { cell: 1 });
    }, { kind: 'slide', slide: -(w2 + 0.01), open: 1, w: w2, label: 'Skjutdörren till sovrum 2' });
    // Ytterdörren (fast): ekfaner, sitter i trapphusväggen.
    const fe = frame(hallW[0], hallW[1], along(hallW[0], hallW[1], OPEN.entrance.b));
    const we = OPEN.entrance.b - OPEN.entrance.a;
    main.push(fe.m);
    main.box('doorWood', [0.02, 0.01, -0.14], [we - 0.02, OPEN.entrance.y1 - 0.02, -0.09], { skip: '-z', cell: 0.5 });
    main.box('steel', [we - 0.1, 1.0, -0.09], [we - 0.07, 1.04, -0.03], { cell: 1 });
    main.box('steel', [we - 0.2, 1.01, -0.045], [we - 0.07, 1.03, -0.03], { cell: 1 });
    main.box('steel', [we - 0.105, 0.86, -0.09], [we - 0.065, 0.9, -0.075], { cell: 1 });
    main.pop();
    colliders.push({ cx: X.hallW - 0.1, cz: (OPEN.entrance.a + OPEN.entrance.b) / 2, hx: 0.05, hz: we / 2, rot: 0 });
  }

  // ---------- Fönster ----------
  const kN = [[0, 0], bA];
  windowUnit(kN[0], kN[1], OPEN.kitchenWin, [0.5]);
  windowUnit(bA, bB, bayDiag, []);
  windowUnit(bB, bC, bayFront, [0.5]);
  windowUnit(bC, bD, { ...bayDiag, s0: bayLen - 0.56, s1: bayLen - 0.16 }, []);
  windowUnit([X.e, 0], [X.e, Z.pier], OPEN.bed1Win, [0.5]);
  windowUnit([X.e, Z.bearS], [X.e, Z.bed2S0], OPEN.bed2Win, [0.5]);
  windowUnit([X.e, Z.bed2S1], [X.e, Z.s], OPEN.livEastWin, [0.5]);
  const livS = [[X.e, Z.s], [X.livW, Z.s]];
  windowUnit(livS[0], livS[1], OPEN.livSouthWin, [0.5]);
  {
    // Balkongdörrarna: en pardörr som slår inåt.
    const u = windowUnit(livS[0], livS[1], OPEN.balconyDoor, [], { door: true });
    const w = u.w, k = u.k, lw = (w - 2 * k) / 2, hgt = u.hh - k, y0 = OPEN.balconyDoor.y0;
    const sash = (dir) => (b, g) => {
      const x0 = dir > 0 ? 0 : -lw, x1 = dir > 0 ? lw : 0, z0 = -0.03, z1 = 0.03, s = 0.085;
      b.box('paint', [x0, 0, z0], [x0 + s, hgt, z1], { cell: 0.5 });
      b.box('paint', [x1 - s, 0, z0], [x1, hgt, z1], { cell: 0.5 });
      b.box('paint', [x0 + s, 0, z0], [x1 - s, 0.2, z1], { skip: '-x+x', cell: 0.5 });
      b.box('paint', [x0 + s, hgt - s, z0], [x1 - s, hgt, z1], { skip: '-x+x', cell: 0.5 });
      b.box('paint', [x0 + s, 0.92, z0], [x1 - s, 0.97, z1], { skip: '-x+x', cell: 0.5 });
      g.grid('glass', [x0 + s, 0.2, 0], [1, 0, 0], UP, lw - 2 * s, hgt - s - 0.2, { cell: 9 });
      const hx = dir > 0 ? x1 - 0.04 : x0 + 0.04;
      b.box('steel', [hx - 0.01, 1.02, z1], [hx + 0.01, 1.14, z1 + 0.035], { cell: 1 });
    };
    // i väggens ram går x västerut; öster om mitten sitter första bladet
    leaf('balkong1', m4.mul(u.f.m, m4.translate(k, y0, u.zg)), sash(1), { openAngle: -Math.PI / 2 * 0.98, w: lw, label: 'Balkongdörren', pair: 'balkong', thick: 0.06, dir: 1, occlude: false });
    leaf('balkong2', m4.mul(u.f.m, m4.translate(w - k, y0, u.zg)), sash(-1), { openAngle: Math.PI / 2 * 0.98, w: lw, label: 'Balkongdörren', pair: 'balkong', thick: 0.06, dir: -1, occlude: false });
  }

  // ---------- Golv ----------
  {
    const grow = (r, e = 0.015) => [r[0] - e, r[1] - e, r[2] + e, r[3] + e];
    const regs = [];
    regs.push({ rect: grow(ENTRY_STONE, 0), mat: 'hallStone', dir: 'ew' });
    const pl = FIRE.plate;
    regs.push({ rect: [pl.x0, pl.z0, pl.x1, pl.z1], mat: 'hearthStone', dir: 'ew', notIn: [X.bed2W0, Z.bearS, X.e, Z.bed2S1] });
    for (const t of THRESHOLDS) regs.push({ rect: t.rect, mat: t.floor, dir: t.dir ?? 'ew' });
    for (const r of ROOMS) if (!r.outside) for (const q of r.rects) regs.push({ rect: grow(q), mat: r.floor, dir: r.dir });
    const classify = (x, z) => {
      for (const r of regs) if (inRect(r.rect, x, z) && !(r.notIn && inRect(r.notIn, x, z))) return r;
      return null;
    };
    const x0 = -0.05, x1 = X.e + 0.05, z0 = -0.05, z1 = Z.s + 0.05;
    const ex = [], ez = [];
    for (const r of regs) { ex.push(r.rect[0] - x0, r.rect[2] - x0); ez.push(z1 - r.rect[1], z1 - r.rect[3]); }
    const combos = new Map();
    for (const r of regs) combos.set(r.mat + '|' + r.dir, r);
    for (const [key, r] of combos) {
      main.grid(r.mat, [x0, 0, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, {
        cell: 0.1, extraU: ex, extraV: ez, swapUV: r.dir === 'ew', inset: 0.03,
        keep: (a, b) => { const q = classify(x0 + a, z1 - b); return !!q && q.mat + '|' + q.dir === key; },
      });
    }
    // burspråkets golv
    main.prism({ side: 'oak', top: 'oak' }, [bA, bB, bC, bD], -0.2, 0, { sides: false, top: true });
    // eklist kring stengolven
    const strip = (xa, za, xb, zb) => main.box('oakTrim', [Math.min(xa, xb), 0, Math.min(za, zb)], [Math.max(xa, xb), 0.004, Math.max(za, zb)], { skip: '-y', cell: 0.5 });
    strip(X.wardW - 0.04, Z.bearS, X.wardW, Z.niche);
    strip(pl.x0, pl.z0, pl.x0 + 0.04, pl.z1); strip(pl.x0, pl.z1 - 0.04, pl.x1, pl.z1); strip(pl.x1 - 0.04, Z.bed2S1, pl.x1, pl.z1);
    strip(pl.x0, pl.z0, X.bed2W0, pl.z0 + 0.04);
  }

  // ---------- Innertak ----------
  {
    for (const [mat, hgt, pick] of [['ceiling', H, (r) => r.h === H && !r.outside], ['ceilingBath', H_BATH, (r) => r.id === 'bad']]) {
      const rects = ROOMS.filter(pick).flatMap((r) => r.rects).map((q) => [q[0] - 0.015, q[1] - 0.015, q[2] + 0.015, q[3] + 0.015]);
      const x0 = -0.05, x1 = X.e + 0.05, z0 = -0.05, z1 = Z.s + 0.05;
      ceil.grid(mat, [x0, hgt, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, {
        cell: 0.125, extraU: rects.flatMap((q) => [q[0] - x0, q[2] - x0]), extraV: rects.flatMap((q) => [q[1] - z0, q[3] - z0]), inset: 0.03,
        keep: (a, b) => rects.some((q) => inRect(q, x0 + a, z0 + b)),
      });
    }
    ceil.prism({ side: 'ceiling', bottom: 'ceiling' }, [bA, bB, bC, bD], H, H + 0.2, { sides: false, bottom: true });
  }

  // ---------- Väggarnas ovansidor: hela i översikten, med hål för dörrar och fönster i ritningen ----------
  const wallTops = (b, mat, cut) => {
    const [oA, oB, oC, oD] = bayOuter();
    const region = [[-T_OUT, -T_OUT, X.e + T_OUT, Z.bearS], [X.stair, Z.bearS, X.livW, Z.hallS + 0.26], [X.livW - T_OUT, Z.bearS, X.e + T_OUT, Z.s + T_OUT]];
    const voids = ROOMS.filter((r) => !r.outside).flatMap((r) => r.rects);
    const holes = cut ? [...openRects, [WARDROBES.hall.x0, WARDROBES.hall.z0, WARDROBES.hall.x1, WARDROBES.hall.z1]] : [];
    const x0 = -T_OUT, x1 = X.e + T_OUT, z0 = -T_OUT, z1 = Z.s + T_OUT;
    const lx = [], lz = [];
    for (const q of [...region, ...voids, ...holes]) { lx.push(q[0] - x0, q[2] - x0); lz.push(z1 - q[1], z1 - q[3]); }
    lx.push(oA[0] - x0, oD[0] - x0); lz.push(z1 - 0);
    b.grid(mat, [x0, H + 0.02, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, {
      cell: 0.5, extraU: lx, extraV: lz,
      keep: (a, c) => {
        const x = x0 + a, z = z1 - c;
        if (!region.some((q) => inRect(q, x, z))) return false;
        if (voids.some((q) => inRect(q, x, z))) return false;
        if (holes.some((q) => inRect(q, x, z))) return false;
        if (z < 0 && x > oA[0] && x < oD[0]) return false;
        return true;
      },
    });
    const y = H + 0.02, P3 = (p) => [p[0], y, p[1]];
    b.quad4(mat, P3(bA), P3(bB), P3(oB), P3(oA), { cell: 1 });
    b.quad4(mat, P3(bB), P3(bC), P3(oC), P3(oB), { cell: 1 });
    b.quad4(mat, P3(bC), P3(bD), P3(oD), P3(oC), { cell: 1 });
  };
  wallTops(caps, 'wallCut', false);
  wallTops(plan, 'planWall', true);
  {
    // burspråkets fönster i ritningen: en ljus ruta genom väggen med en linje för glaset
    const up = (pts, y, mat) => {
      const P = pts.map((p) => [p[0], y, p[1]]);
      const n = v3.cross(v3.sub(P[1], P[0]), v3.sub(P[2], P[0]));
      if (n[1] < 0) P.reverse();
      plan.quad4(mat, P[0], P[1], P[2], P[3], { cell: 9 });
    };
    for (const [p, q, h] of [[bA, bB, bayDiag], [bB, bC, bayFront], [bC, bD, { ...bayDiag, s0: bayLen - 0.56, s1: bayLen - 0.16 }]]) {
      const f = frame(p, q, 0), at = (s, t) => [p[0] + f.u[0] * s - f.n[0] * t, p[1] + f.u[2] * s - f.n[2] * t];
      up([at(h.s0, -0.01), at(h.s1, -0.01), at(h.s1, T_OUT + 0.01), at(h.s0, T_OUT + 0.01)], H + 0.03, 'planPaper');
      up([at(h.s0, 0.2), at(h.s1, 0.2), at(h.s1, 0.225), at(h.s0, 0.225)], H + 0.04, 'planWall');
      up([at(h.s0, 0.26), at(h.s1, 0.26), at(h.s1, 0.285), at(h.s0, 0.285)], H + 0.04, 'planWall');
    }
  }

  // ---------- Fasad ----------
  {
    const [oA, oB, oC, oD] = bayOuter();
    const yb = -5.6, yt = 5.9, xo = X.e + T_OUT, zo = Z.s + T_OUT;
    // hål i fasaden rakt utanför hålen i innerväggen
    const proj = (fa, fc, ia, ic, h) => {
      const [s0, s1] = spanOf(ia, ic, h);
      const fi = frame(ia, ic, 0), dx = fc[0] - fa[0], dz = fc[1] - fa[1], L = Math.hypot(dx, dz);
      const t = (s) => (((ia[0] + fi.u[0] * s - fa[0]) * dx + (ia[1] + fi.u[2] * s - fa[1]) * dz) / L);
      return { s0: Math.min(t(s0), t(s1)), s1: Math.max(t(s0), t(s1)), y0: h.y0, y1: h.y1 };
    };
    const fac = (a, c, holes = []) => wall('brickRed', a, c, { b: ext, y0: yb, y1: yt, holes, base: false, collide: false, cell: 0.6 });
    fac([xo, -T_OUT], oD);
    fac(oD, oC, [proj(oD, oC, bC, bD, { ...bayDiag, s0: bayLen - 0.56, s1: bayLen - 0.16 })]);
    fac(oC, oB, [proj(oC, oB, bB, bC, bayFront)]);
    fac(oB, oA, [proj(oB, oA, bA, bB, bayDiag)]);
    fac(oA, [-28, -T_OUT], [proj(oA, [-28, -T_OUT], [0, 0], bA, win(OPEN.kitchenWin))]);
    fac([xo, zo], [xo, -T_OUT], [OPEN.bed1Win, OPEN.bed2Win, OPEN.livEastWin].map(win));
    fac([-28, zo], [xo, zo], [win(OPEN.livSouthWin), win(OPEN.balconyDoor)]);
    // murpelaren mellan fönstret och balkongdörren syns från balkongen
    // balkong: platta, räcke och plattan ovanför
    const B = BALCONY;
    balc.box('concrete', [B.x0, B.floor - 0.2, B.z0], [B.x1, B.floor, B.z1], { skip: '-z', cell: 0.4 });
    balc.box('balconyFloor', [B.x0 + 0.06, B.floor, B.z0], [B.x1 - 0.06, B.floor + 0.004, B.z1 - 0.06], { skip: '-y-z', cell: 0.25 });
    ext.box('concrete', [B.x0, 2.74, B.z0], [B.x1, 2.94, B.z1], { skip: '-z', cell: 0.4 });
    const rail = (xa, za, xb, zb) => {
      const f = frame([xa, za], [xb, zb], 0);
      balc.push(f.m);
      balc.box('corrugated', [0, B.floor + 0.06, -0.012], [f.L, B.floor + B.rail - 0.08, 0.012], { cell: 0.3 });
      balc.box('railWhite', [0, B.floor + B.rail - 0.05, -0.03], [f.L, B.floor + B.rail, 0.03], { cell: 0.6 });
      balc.box('railWhite', [0, B.floor + B.rail - 0.16, -0.02], [f.L, B.floor + B.rail - 0.12, 0.02], { cell: 0.6 });
      const n = Math.max(1, Math.round(f.L / 0.95));
      for (let i = 0; i <= n; i++) balc.box('railWhite', [(f.L * i) / n - 0.02, B.floor, -0.022], [(f.L * i) / n + 0.02, B.floor + B.rail - 0.05, 0.022], { cell: 0.6 });
      balc.pop();
      colliders.push({ cx: (xa + xb) / 2, cz: (za + zb) / 2, hx: f.L / 2, hz: 0.05, rot: Math.atan2(-f.u[2], f.u[0]) });
    };
    rail(B.x1 - 0.03, B.z0, B.x1 - 0.03, B.z1 - 0.03);
    rail(B.x1 - 0.03, B.z1 - 0.03, B.x0 + 0.03, B.z1 - 0.03);
    rail(B.x0 + 0.03, B.z1 - 0.03, B.x0 + 0.03, B.z0);
    // fasaden mot balkongen hindrar gång utanför dörren
    colliders.push({ cx: (B.x0 + OPEN.balconyDoor.a) / 2, cz: B.z0 - 0.06, hx: (OPEN.balconyDoor.a - B.x0) / 2, hz: 0.06, rot: 0 });
    colliders.push({ cx: (OPEN.balconyDoor.b + B.x1) / 2, cz: B.z0 - 0.06, hx: (B.x1 - OPEN.balconyDoor.b) / 2, hz: 0.06, rot: 0 });
  }

  function bayOuter() {
    const dx = bB[0] - bA[0], dz = bB[1] - bA[1], L = Math.hypot(dx, dz), d = [dx / L, dz / L], out = [d[1], -d[0]];
    const ao = [bA[0] + out[0] * T_OUT, bA[1] + out[1] * T_OUT];
    const at = (z) => { const s = (z - ao[1]) / d[1]; return [ao[0] + d[0] * s, z]; };
    const oA = at(-T_OUT), oB = at(Z.bay - T_OUT), xc = (bA[0] + bD[0]) / 2;
    return [oA, oB, [2 * xc - oB[0], oB[1]], [2 * xc - oA[0], oA[1]]];
  }

  // Osynliga skuggkroppar: bjälklaget ovanför och resten av huset. De stänger ute sol och himmel
  // där modellen annars vore öppen (väggarnas hålrum, grannlägenheterna).
  const cast = new Builder({ cell: 6 });
  cast.box('caster', [-28, 2.56, -T_OUT - 0.5], [X.e + T_OUT, 2.86, Z.s + T_OUT], { cell: 6 });
  cast.box('caster', [-28, -5, -T_OUT], [-T_OUT, 2.56, Z.s + T_OUT], { cell: 6 });
  cast.box('caster', [-T_OUT, -5, Z.bearS + 0.05], [X.stair, 2.56, Z.s + T_OUT], { cell: 6 });
  cast.box('caster', [X.stair, -5, Z.hallS + 0.26], [X.livW - T_OUT, 2.56, Z.s + T_OUT], { cell: 6 });

  return { main, ceil, caps, ext, balc, glass, frames, plan, arcs, cast, colliders, portals, doors, faces };
}
