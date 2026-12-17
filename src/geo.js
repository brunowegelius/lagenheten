// geo.js — ren geometri utan three.js.
// Bygger nät per material. Varje hörn får också en provpunkt (bake) för ljusberäkningen:
// hörnets läge flyttat en aning in mot ytans mitt och ut från ytan, så att strålarna
// inte börjar inne i en angränsande vägg.

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

// 4x4-matriser, kolumnvis (samma ordning som three.js Matrix4.elements).
export const m4 = {
  ident: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  translate: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  point: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
  dir: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
};

const UP = [0, 1, 0];

export class MeshData {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.bake = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
}

// Delar sträckan 0..len i jämna steg om högst `cell`, med fasta linjer där något börjar eller slutar.
export function lines(len, cell, must = []) {
  const m = [0, len];
  for (const x of must) if (x > 1e-4 && x < len - 1e-4) m.push(x);
  m.sort((a, b) => a - b);
  const fixed = [m[0]];
  for (let i = 1; i < m.length; i++) if (m[i] - fixed[fixed.length - 1] > 1e-4) fixed.push(m[i]);
  const out = [];
  for (let i = 0; i + 1 < fixed.length; i++) {
    const a = fixed[i], b = fixed[i + 1];
    const n = Math.max(1, Math.ceil((b - a) / cell - 1e-6));
    for (let k = 0; k < n; k++) out.push(a + ((b - a) * k) / n);
  }
  out.push(len);
  return out;
}

export class Builder {
  constructor(opts = {}) {
    this.meshes = new Map();
    this.cell = opts.cell ?? 0.125;
    this.m = m4.ident();
    this.stack = [];
  }
  mesh(mat) {
    let d = this.meshes.get(mat);
    if (!d) { d = new MeshData(); this.meshes.set(mat, d); }
    return d;
  }
  push(m) { this.stack.push(this.m); this.m = m4.mul(this.m, m); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  // Kör f med en förflyttning och vridning kring y.
  at(x, y, z, rot, f) { this.push(m4.mul(m4.translate(x, y, z), m4.rotY(rot || 0))); f(this); this.pop(); }

  _v(d, p, n, uv, bp) {
    const P = m4.point(this.m, p), N = m4.dir(this.m, n), B = m4.point(this.m, bp);
    d.pos.push(P[0], P[1], P[2]); d.nrm.push(N[0], N[1], N[2]); d.uv.push(uv[0], uv[1]); d.bake.push(B[0], B[1], B[2]);
    return d.pos.length / 3 - 1;
  }

  // Plan yta: origo o, enhetsvektorer u och v, bredd w och höjd h. Normalen är u × v.
  // holes: [[a0, a1, b0, b1], …] i ytans egna mått. keep(a, b): behåll rutan med den mittpunkten?
  grid(mat, o, u, v, w, h, opt = {}) {
    if (w <= 1e-5 || h <= 1e-5) return;
    const cell = opt.cell ?? this.cell;
    const holes = opt.holes ?? [];
    const us = lines(w, cell, [...holes.flatMap((q) => [q[0], q[1]]), ...(opt.extraU ?? [])]);
    const vs = lines(h, opt.cellV ?? cell, [...holes.flatMap((q) => [q[2], q[3]]), ...(opt.extraV ?? [])]);
    const nu = us.length - 1, nv = vs.length - 1;
    const exists = new Uint8Array(nu * nv);
    const W = nu + 1;
    const acc = new Float64Array(W * (nv + 1) * 3);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const ca = (us[i] + us[i + 1]) / 2, cb = (vs[j] + vs[j + 1]) / 2;
      let ok = true;
      for (const q of holes) if (ca > q[0] && ca < q[1] && cb > q[2] && cb < q[3]) { ok = false; break; }
      if (ok && opt.keep && !opt.keep(ca, cb)) ok = false;
      if (!ok) continue;
      exists[j * nu + i] = 1;
      for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const k = ((j + dj) * W + i + di) * 3;
        acc[k] += ca; acc[k + 1] += cb; acc[k + 2] += 1;
      }
    }
    const d = this.mesh(mat);
    const n = v3.cross(u, v);
    const uvo = opt.uvo ?? [0, 0];
    const inset = opt.inset ?? 0.02;
    const lift = opt.lift ?? 0.004;
    const vid = new Int32Array(W * (nv + 1)).fill(-1);
    const vert = (i, j) => {
      const k = j * W + i;
      if (vid[k] >= 0) return vid[k];
      const a = us[i], b = vs[j];
      let da = acc[k * 3] / acc[k * 3 + 2] - a, db = acc[k * 3 + 1] / acc[k * 3 + 2] - b;
      const L = Math.hypot(da, db);
      if (L > inset) { da *= inset / L; db *= inset / L; }
      const p = [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b];
      const bp = [p[0] + u[0] * da + v[0] * db + n[0] * lift, p[1] + u[1] * da + v[1] * db + n[1] * lift, p[2] + u[2] * da + v[2] * db + n[2] * lift];
      const uv = opt.swapUV ? [uvo[0] + b, uvo[1] + a] : [uvo[0] + a, uvo[1] + b];
      return (vid[k] = this._v(d, p, n, uv, bp));
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (!exists[j * nu + i]) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), e = vert(i, j + 1);
      d.idx.push(a, b, c, a, c, e);
    }
  }

  // Fyrhörning med fria hörn (p0 → p1 → p2 → p3 moturs sett från framsidan).
  quad4(mat, p0, p1, p2, p3, opt = {}) {
    const cell = opt.cell ?? this.cell;
    const w = Math.max(v3.len(v3.sub(p1, p0)), v3.len(v3.sub(p2, p3)));
    const h = Math.max(v3.len(v3.sub(p3, p0)), v3.len(v3.sub(p2, p1)));
    const nu = Math.max(1, Math.ceil(w / cell)), nv = Math.max(1, Math.ceil(h / cell));
    const n = v3.norm(v3.cross(v3.sub(p2, p0), v3.sub(p3, p1)));
    const c = v3.mul(v3.add(v3.add(p0, p1), v3.add(p2, p3)), 0.25);
    const d = this.mesh(mat);
    const base = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv;
      const p = v3.lerp(v3.lerp(p0, p1, s), v3.lerp(p3, p2, s), t);
      let toC = v3.sub(c, p); const L = v3.len(toC);
      const edge = i === 0 || j === 0 || i === nu || j === nv;
      toC = edge && L > 1e-6 ? v3.mul(toC, Math.min(0.02, L) / L) : [0, 0, 0];
      const bp = v3.add(v3.add(p, toC), v3.mul(n, 0.004));
      base.push(this._v(d, p, n, [s * w, t * h], bp));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base[j * (nu + 1) + i], b = a + 1, e = base[(j + 1) * (nu + 1) + i], f = e + 1;
      d.idx.push(a, b, f, a, f, e);
    }
  }

  // Låda mellan två hörn. skip: sidor som inte byggs, till exempel '-y' (botten) eller '-z+x'.
  // swapUV: mönstret vrids ett kvarts varv (trä i liggande skivor får ådringen längs x).
  box(mat, min, max, opt = {}) {
    const skip = opt.skip ?? '';
    const [x0, y0, z0] = min, [x1, y1, z1] = max;
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const o = { cell: opt.cell, uvo: opt.uvo, swapUV: opt.swapUV };
    const f = (name, m) => (typeof mat === 'object' ? (mat[name] ?? mat.all) : m);
    if (!skip.includes('+x')) this.grid(f('+x', mat), [x1, y0, z1], [0, 0, -1], UP, dz, dy, o);
    if (!skip.includes('-x')) this.grid(f('-x', mat), [x0, y0, z0], [0, 0, 1], UP, dz, dy, o);
    if (!skip.includes('+z')) this.grid(f('+z', mat), [x0, y0, z1], [1, 0, 0], UP, dx, dy, o);
    if (!skip.includes('-z')) this.grid(f('-z', mat), [x1, y0, z0], [-1, 0, 0], UP, dx, dy, o);
    if (!skip.includes('+y')) this.grid(f('+y', mat), [x0, y1, z1], [1, 0, 0], [0, 0, -1], dx, dz, o);
    if (!skip.includes('-y')) this.grid(f('-y', mat), [x0, y0, z0], [1, 0, 0], [0, 0, 1], dx, dz, o);
  }
  // Låda angiven med mittpunkt på golvet: (cx, y0, cz), bredd, höjd, djup.
  boxAt(mat, cx, y0, cz, w, h, dpt, opt) { this.box(mat, [cx - w / 2, y0, cz - dpt / 2], [cx + w / 2, y0 + h, cz + dpt / 2], opt); }

  // Stående cylinder: bottenmitt c, radie r (r1 upptill om den smalnar), höjd h.
  cyl(mat, c, r, h, seg = 12, opt = {}) {
    const d = this.mesh(mat);
    const r1 = opt.r1 ?? r;
    const rows = Math.max(1, Math.ceil(h / (opt.cell ?? 0.3)));
    const base = d.pos.length / 3;
    const slope = (r - r1) / h;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, rr = r + (r1 - r) * t, y = c[1] + h * t;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const nx = Math.cos(a), nz = Math.sin(a);
        const n = v3.norm([nx, slope, nz]);
        const p = [c[0] + nx * rr, y, c[2] + nz * rr];
        this._v(d, p, n, [(i / seg) * 2 * Math.PI * r, h * t], v3.add(p, v3.mul(n, 0.004)));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + 1, e = a + seg + 1, f = e + 1;
      d.idx.push(a, e, f, a, f, b);
    }
    const cap = (y, rr, up) => {
      const b0 = d.pos.length / 3;
      const n = [0, up ? 1 : -1, 0];
      const cc = [c[0], y, c[2]];
      this._v(d, cc, n, [0, 0], v3.add(cc, v3.mul(n, 0.004)));
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const p = [c[0] + Math.cos(a) * rr, y, c[2] + Math.sin(a) * rr];
        const bp = [c[0] + Math.cos(a) * rr * 0.9, y + n[1] * 0.004, c[2] + Math.sin(a) * rr * 0.9];
        this._v(d, p, n, [Math.cos(a) * rr, Math.sin(a) * rr], bp);
      }
      for (let i = 0; i < seg; i++) up ? d.idx.push(b0, b0 + 2 + i, b0 + 1 + i) : d.idx.push(b0, b0 + 1 + i, b0 + 2 + i);
    };
    if (opt.top !== false && r1 > 1e-4) cap(c[1] + h, r1, true);
    if (opt.bottom) cap(c[1], r, false);
  }

  // Klot (eller ellipsoid med ry, rz).
  sphere(mat, c, r, seg = 16, opt = {}) {
    const d = this.mesh(mat);
    const ry = opt.ry ?? r, rz = opt.rz ?? r;
    const rows = Math.max(4, Math.round(seg / 2));
    const base = d.pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const th = (j / rows) * Math.PI;
      for (let i = 0; i <= seg; i++) {
        const ph = (i / seg) * Math.PI * 2;
        const s = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const p = [c[0] + s[0] * r, c[1] + s[1] * ry, c[2] + s[2] * rz];
        const n = v3.norm([s[0] / r, s[1] / ry, s[2] / rz]);
        this._v(d, p, n, [i / seg, j / rows], v3.add(p, v3.mul(n, 0.004)));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + 1, e = a + seg + 1, f = e + 1;
      d.idx.push(a, b, f, a, f, e);
    }
  }

  // Prisma: en månghörning i planet (punkter [x, z]) dragen från y0 till y1.
  // Sidorna vetter utåt, eller inåt med inward. sides: vilka kanter som byggs (index), annars alla.
  prism(mat, poly, y0, y1, opt = {}) {
    let pts = poly.slice();
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    // area > 0: medurs på ritningen (x åt höger, z nedåt), då ligger insidan till höger om färdriktningen.
    const cw = area > 0;
    if (cw !== !!opt.inward) pts.reverse();
    const sideMat = typeof mat === 'object' ? mat.side : mat;
    const n = pts.length;
    if (opt.sides !== false) {
      for (let i = 0; i < n; i++) {
        if (Array.isArray(opt.sides) && !opt.sides.includes(i)) continue;
        const a = pts[i], b = pts[(i + 1) % n];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 1e-5) continue;
        this.grid(sideMat, [a[0], y0, a[1]], [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L], UP, L, y1 - y0, { cell: opt.cell });
      }
    }
    const cap = (y, up, m) => {
      const d = this.mesh(m);
      let cx = 0, cz = 0;
      for (const p of pts) { cx += p[0] / n; cz += p[1] / n; }
      const nn = [0, up ? 1 : -1, 0];
      const b0 = this._v(d, [cx, y, cz], nn, [cx, cz], [cx, y + nn[1] * 0.004, cz]);
      for (const p of pts) this._v(d, [p[0], y, p[1]], nn, [p[0], p[1]], [p[0] + (cx - p[0]) * 0.1, y + nn[1] * 0.004, p[1] + (cz - p[1]) * 0.1]);
      for (let i = 0; i < n; i++) {
        const a = b0 + 1 + i, b = b0 + 1 + ((i + 1) % n);
        // pts går moturs på ritningen när sidorna vetter utåt
        const flip = !!opt.inward;
        (up !== flip) ? d.idx.push(b0, a, b) : d.idx.push(b0, b, a);
      }
    };
    if (opt.top) cap(y1, !opt.inward, typeof mat === 'object' ? (mat.top ?? mat.side) : mat);
    if (opt.bottom) cap(y0, !!opt.inward, typeof mat === 'object' ? (mat.bottom ?? mat.side) : mat);
  }

  // Liggande eller lutande rör mellan två punkter.
  tube(mat, a, b, r, seg = 8) {
    const d = this.mesh(mat);
    const ax = v3.sub(b, a); const L = v3.len(ax); if (L < 1e-6) return;
    const w = v3.mul(ax, 1 / L);
    const t = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = v3.norm(v3.cross(t, w)), v = v3.cross(w, u);
    const base = d.pos.length / 3;
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= seg; i++) {
      const an = (i / seg) * Math.PI * 2;
      const n = v3.add(v3.mul(u, Math.cos(an)), v3.mul(v, Math.sin(an)));
      const p = v3.add(v3.add(a, v3.mul(w, L * j)), v3.mul(n, r));
      this._v(d, p, n, [i / seg, j * L], v3.add(p, v3.mul(n, 0.004)));
    }
    for (let i = 0; i < seg; i++) {
      const p0 = base + i, p1 = p0 + 1, q0 = p0 + seg + 1, q1 = q0 + 1;
      d.idx.push(p0, p1, q1, p0, q1, q0);
    }
  }

  // Mjuk kropp, till exempel en dyna: en eller flera rektanglar i planet ([x0, z0, x1, z1], kant i kant,
  // som ett L) dragna från y0 till y1, med alla kanter och utåtgående hörn rundade med radien r.
  // Ytan är den inre kroppen (krympt med r) utvidgad med r, så att rundningen följer jämnt runt hörnen.
  // crown lyfter ovansidans mitt (stoppningen), puff buktar en sida ({ '+z': 0.006 }, bara för en ensam rektangel).
  // grain: tygets riktning. 'x': ränder längs x på ovansidan och vågrätt på sidorna. 'up': lodrätt på sidorna.
  // skip: sidor som inte byggs ('+y', '-z' …). Undersidan byggs bara med bottom. flat: sidorna går rakt ned
  // till y0 utan rundning (för kroppar som står på något).
  soft(mat, rects, y0, y1, opt = {}) {
    const cell = opt.cell ?? 0.12, skip = opt.skip ?? '', grain = opt.grain ?? 'x', crown = opt.crown ?? 0, puff = opt.puff ?? {};
    let r = opt.r ?? 0.03;
    for (const q of rects) r = Math.min(r, (q[2] - q[0]) / 2 - 1e-3, (q[3] - q[1]) / 2 - 1e-3);
    r = Math.max(1e-3, Math.min(r, (y1 - y0) / 2 - 1e-3));
    const X0 = Math.min(...rects.map((q) => q[0])), X1 = Math.max(...rects.map((q) => q[2]));
    const Z0 = Math.min(...rects.map((q) => q[1])), Z1 = Math.max(...rects.map((q) => q[3]));
    const inside = (x, z) => rects.some((q) => x > q[0] - 1e-6 && x < q[2] + 1e-6 && z > q[1] - 1e-6 && z < q[3] + 1e-6);
    // linjer i nätet: tätare vid kanterna, där ytan rundas (0°, 15°, 30° och 45° på varje halva av rundningen)
    const T = [1, 0.7321, 0.4226];
    const grid = (edges, lo, hi) => lines(hi - lo, cell, [...new Set(edges)].flatMap((e) => [e, ...T.flatMap((t) => [e - r * t, e + r * t])]).map((v) => v - lo)).map((v) => v + lo);
    const xs = grid(rects.flatMap((q) => [q[0], q[2]]), X0, X1), zs = grid(rects.flatMap((q) => [q[1], q[3]]), Z0, Z1), ys = grid(opt.flat ? [y1] : [y0, y1], y0, y1);
    const yLow = opt.flat ? y0 : y0 + r;
    const nx = xs.length - 1, nz = zs.length - 1, ny = ys.length - 1;
    const cellIn = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && inside((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
    // den inre kroppen: allt som ligger minst r från kanten (remsor av rutor)
    let inner;
    if (rects.length === 1) inner = [[X0 + r, Z0 + r, X1 - r, Z1 - r]];
    else {
      inner = [];
      const e = r - 1e-5;
      for (let j = 0; j < nz; j++) {
        let run = null;
        for (let i = 0; i <= nx; i++) {
          let deep = i < nx && cellIn(i, j);
          if (deep) for (const x of [xs[i] - e, (xs[i] + xs[i + 1]) / 2, xs[i + 1] + e]) for (const z of [zs[j] - e, (zs[j] + zs[j + 1]) / 2, zs[j + 1] + e]) if (!inside(x, z)) deep = false;
          if (deep) { if (!run) run = [xs[i], zs[j], xs[i + 1], zs[j + 1]]; else run[2] = xs[i + 1]; }
          else if (run) { inner.push(run); run = null; }
        }
      }
    }
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const closest = (p) => {
      let bx = 0, bz = 0, bd = Infinity;
      for (const q of inner) { const qx = clamp(p[0], q[0], q[2]), qz = clamp(p[2], q[1], q[3]), dd = (p[0] - qx) ** 2 + (p[2] - qz) ** 2; if (dd < bd) { bd = dd; bx = qx; bz = qz; } }
      return [bx, clamp(p[1], yLow, y1 - r), bz];
    };
    // kroppens kanter i planet, för stoppningens höjd
    const segs = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!cellIn(i, j)) continue;
      if (!cellIn(i, j - 1)) segs.push([xs[i], zs[j], xs[i + 1], zs[j]]);
      if (!cellIn(i, j + 1)) segs.push([xs[i], zs[j + 1], xs[i + 1], zs[j + 1]]);
      if (!cellIn(i - 1, j)) segs.push([xs[i], zs[j], xs[i], zs[j + 1]]);
      if (!cellIn(i + 1, j)) segs.push([xs[i + 1], zs[j], xs[i + 1], zs[j + 1]]);
    }
    const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const A = opt.spread ?? 0.14;
    const lift = (x, z) => {
      if (!crown || !inside(x, z)) return 0;
      let m = Infinity;
      for (const g of segs) { const dx = x - clamp(x, g[0], g[2]), dz = z - clamp(z, g[1], g[3]); m = Math.min(m, dx * dx + dz * dz); }
      return crown * ease(Math.sqrt(m) / A);
    };
    // sidornas bukt (en ensam rektangel): störst mitt på sidan, noll vid kanterna
    const belly = (side, a, y) => {
      const amt = rects.length === 1 ? puff[side] ?? 0 : 0;
      if (!amt) return 0;
      const [lo, hi] = side[1] === 'z' ? [X0, X1] : [Z0, Z1];
      return amt * ease(Math.min(a - lo, hi - a, y - y0, y1 - y) / A);
    };
    const d = this.mesh(mat), E = 0.004;
    // p: punkten på den kantiga kroppens yta. side: '+y' eller sidan den hör till.
    const vertex = (p, side) => {
      const q = closest(p);
      let n = v3.norm(v3.sub(p, q));
      const pos = [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r];
      if (side === '-y') { /* plan undersida */ } else if (side === '+y') {
        const h = lift(p[0], p[2]);
        if (h) { pos[1] += h; n = v3.norm([n[0] - (lift(p[0] + E, p[2]) - lift(p[0] - E, p[2])) / (2 * E), n[1], n[2] - (lift(p[0], p[2] + E) - lift(p[0], p[2] - E)) / (2 * E)]); }
      } else {
        const ax = side[1] === 'z' ? 0 : 2, sgn = side[0] === '+' ? 1 : -1, h = belly(side, p[ax], p[1]);
        if (h) {
          pos[2 - ax] += sgn * h;
          const g = [0, 0, 0];
          g[ax] = (belly(side, p[ax] + E, p[1]) - belly(side, p[ax] - E, p[1])) / (2 * E); g[1] = (belly(side, p[ax], p[1] + E) - belly(side, p[ax], p[1] - E)) / (2 * E);
          const m = [n[0] - g[0], n[1] - g[1], n[2] - g[2]]; m[2 - ax] = n[2 - ax];
          n = v3.norm(m);
        }
      }
      // tygets riktning: v går tvärs över ränderna
      const dy = y1 - p[1];
      let uv;
      if (grain === 'up') uv = side[1] === 'y' ? [p[2], p[0]] : side[1] === 'z' ? [(side[0] === '+' ? Z1 + dy : Z0 - dy), p[0]] : [p[1], p[2]];
      else uv = side[1] === 'y' ? [p[0], p[2]] : side[1] === 'z' ? [p[0], side[0] === '+' ? Z1 + dy : Z0 - dy] : [p[2], dy];
      return this._v(d, pos, n, uv, [pos[0] + n[0] * 0.006, pos[1] + n[1] * 0.006, pos[2] + n[2] * 0.006]);
    };
    const quad = (a, b, c, e) => {
      // Vänd fyrhörningen så att framsidan vetter utåt, alltså åt samma håll som hörnens normaler.
      // Både lägen och normaler är redan flyttade och vridna av byggarens matris, så jämförelsen gäller
      // även för delar som byggs vridna.
      const P = (i) => [d.pos[i * 3], d.pos[i * 3 + 1], d.pos[i * 3 + 2]], N = (i) => [d.nrm[i * 3], d.nrm[i * 3 + 1], d.nrm[i * 3 + 2]];
      const n = v3.cross(v3.sub(P(c), P(a)), v3.sub(P(e), P(b))), out = v3.add(v3.add(N(a), N(b)), v3.add(N(c), N(e)));
      if (v3.dot(n, out) >= 0) d.idx.push(a, b, c, a, c, e); else d.idx.push(a, c, b, a, e, c);
    };
    for (const [side, y] of [['+y', y1], ['-y', y0]]) {
      if (side === '+y' ? skip.includes('+y') : !opt.bottom) continue;
      const ids = new Map();
      const at = (i, j) => { const k = j * (nx + 1) + i; let v = ids.get(k); if (v === undefined) { v = vertex([xs[i], y, zs[j]], side); ids.set(k, v); } return v; };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (cellIn(i, j)) quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
    }
    const wall = (side, line, n, pt) => {
      // line: nätlinjens index, n: antal steg längs väggen, pt(i, y): punkt i steg i
      if (skip.includes(side)) return null;
      const ids = new Map();
      return (i) => {
        const at = (ii, k) => { const key = ii * (ny + 1) + k; let v = ids.get(key); if (v === undefined) { v = vertex(pt(ii, ys[k]), side); ids.set(key, v); } return v; };
        for (let k = 0; k < ny; k++) quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1));
      };
    };
    for (let j = 0; j <= nz; j++) {
      const back = wall('-z', j, nx, (i, y) => [xs[i], y, zs[j]]), front = wall('+z', j, nx, (i, y) => [xs[i], y, zs[j]]);
      for (let i = 0; i < nx; i++) {
        const a = cellIn(i, j - 1), c = cellIn(i, j);
        if (c && !a && back) back(i);
        if (a && !c && front) front(i);
      }
    }
    for (let i = 0; i <= nx; i++) {
      const left = wall('-x', i, nz, (j, y) => [xs[i], y, zs[j]]), right = wall('+x', i, nz, (j, y) => [xs[i], y, zs[j]]);
      for (let j = 0; j < nz; j++) {
        const a = cellIn(i - 1, j), c = cellIn(i, j);
        if (c && !a && left) left(j);
        if (a && !c && right) right(j);
      }
    }
  }

  // Sammanlagt antal hörn och trianglar.
  stats() {
    let v = 0, t = 0;
    for (const d of this.meshes.values()) { v += d.count; t += d.idx.length / 3; }
    return { vertices: v, triangles: t };
  }
}
