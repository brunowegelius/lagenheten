// collect.js — samlar alla nät till en enda lista med provpunkter och trianglar för ljusberäkningen.
import { m4 } from './geo.js';
import { albedo } from './matdefs.js';
import { ROOMS, roomAt } from './plan.js';
import { INTERIOR, EXTERIOR } from './trace.js';

// chunks: [{ md, mat, matrix?, kind: 'int' | 'ext' }]. Returnerar fälten som Baker.setGeometry vill ha.
export function collectBake(chunks, portals) {
  let V = 0, T = 0, TA = 0;
  for (const c of chunks) { V += c.md.pos.length / 3; TA += c.md.idx.length / 3; if (c.occlude !== false) T += c.md.idx.length / 3; }
  const W = new Float32Array(V * 3), triAll = new Uint32Array(TA * 3);
  let ta = 0;
  const P = new Float32Array(V * 3), N = new Float32Array(V * 3), rho = new Float32Array(V * 3);
  const flags = new Uint8Array(V), room = new Int8Array(V).fill(-1);
  const tri = new Float32Array(T * 9), triVert = new Uint32Array(T * 3);
  let v = 0, t = 0;
  const offsets = new Map();
  for (const c of chunks) {
    const { md } = c, n = md.pos.length / 3, a = albedo(c.mat), m = c.matrix;
    offsets.set(c, [v, n]);
    const world = m ? new Float32Array(n * 3) : md.pos;
    for (let i = 0; i < n; i++) {
      const k = i * 3, o = (v + i) * 3;
      let b = [md.bake[k], md.bake[k + 1], md.bake[k + 2]], nn = [md.nrm[k], md.nrm[k + 1], md.nrm[k + 2]];
      if (m) {
        const p = m4.point(m, [md.pos[k], md.pos[k + 1], md.pos[k + 2]]);
        world[k] = p[0]; world[k + 1] = p[1]; world[k + 2] = p[2];
        b = m4.point(m, b); nn = m4.dir(m, nn);
      }
      P[o] = b[0]; P[o + 1] = b[1]; P[o + 2] = b[2];
      W[o] = world[k]; W[o + 1] = world[k + 1]; W[o + 2] = world[k + 2];
      N[o] = nn[0]; N[o + 1] = nn[1]; N[o + 2] = nn[2];
      rho[o] = a[0]; rho[o + 1] = a[1]; rho[o + 2] = a[2];
      flags[v + i] = c.kind === 'ext' ? EXTERIOR : INTERIOR;
      if (c.kind !== 'ext') { const r = roomAt(b[0], b[2]); room[v + i] = r ? ROOMS.indexOf(r) : -1; }
    }
    for (let i = 0; i < md.idx.length; i++) triAll[ta++] = v + md.idx[i];
    // det som inte skuggar (fönsterkarmar, balkongdörrar) får ljus men står inte i vägen för strålarna
    if (c.occlude !== false) for (let i = 0; i < md.idx.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const q = md.idx[i + j] * 3;
        tri[t * 9 + j * 3] = world[q]; tri[t * 9 + j * 3 + 1] = world[q + 1]; tri[t * 9 + j * 3 + 2] = world[q + 2];
        triVert[t * 3 + j] = v + md.idx[i + j];
      }
      t++;
    }
    v += n;
  }
  const g = { P, N, W, rho, flags, room, tri, triVert, triAll, portals: new Float32Array(portals), V, T, offsets };
  g.graph = smoothGraph(g);
  return g;
}

// Medelljushet per rum (utstrålning: ytans färg × ljus), och medelfärg. gi i enheten B.
export function roomStats(g, gi) {
  const n = ROOMS.length, sum = new Float64Array(n * 3), irr = new Float64Array(n * 3), cnt = new Float64Array(n);
  for (let v = 0; v < g.V; v++) {
    const r = g.room[v];
    if (r < 0) continue;
    const k = v * 3;
    sum[r * 3] += g.rho[k] * gi[k]; sum[r * 3 + 1] += g.rho[k + 1] * gi[k + 1]; sum[r * 3 + 2] += g.rho[k + 2] * gi[k + 2];
    irr[r * 3] += gi[k]; irr[r * 3 + 1] += gi[k + 1]; irr[r * 3 + 2] += gi[k + 2];
    cnt[r]++;
  }
  return ROOMS.map((room, i) => {
    const c = cnt[i] || 1, rgb = [sum[i * 3] / c, sum[i * 3 + 1] / c, sum[i * 3 + 2] / c];
    // rgb: ytornas ljushet. light: ljusets färg (utan ytornas egen färg), för vitbalansen.
    return { id: room.id, n: cnt[i], rgb, light: [irr[i * 3] / c, irr[i * 3 + 1] / c, irr[i * 3 + 2] / c], lum: 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] };
  });
}

const inner = (r) => (r && !r.outside ? r : null);
// Närmaste rum inomhus, för det som sitter i väggarna (smygar, karmar, trösklar).
export function nearestRoom(x, z, max = 0.7) {
  let best = null, bd = max;
  for (const r of ROOMS) {
    if (r.outside) continue;
    for (const q of r.rects) {
      const d = Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - z, 0, z - q[3]));
      if (d < bd) { bd = d; best = r; }
    }
  }
  return best;
}

// De trianglar i ett nät vars mittpunkt uppfyller villkoret.
export function filterMesh(md, pred) {
  const p = { pos: [], nrm: [], uv: [], bake: [], idx: [] }, m = new Map();
  for (let i = 0; i < md.idx.length; i += 3) {
    const t = [md.idx[i], md.idx[i + 1], md.idx[i + 2]];
    const cx = (md.pos[t[0] * 3] + md.pos[t[1] * 3] + md.pos[t[2] * 3]) / 3, cz = (md.pos[t[0] * 3 + 2] + md.pos[t[1] * 3 + 2] + md.pos[t[2] * 3 + 2]) / 3;
    if (!pred(cx, cz)) continue;
    for (const v of t) {
      let n = m.get(v);
      if (n === undefined) { n = p.pos.length / 3; m.set(v, n); p.pos.push(md.pos[v * 3], md.pos[v * 3 + 1], md.pos[v * 3 + 2]); p.nrm.push(md.nrm[v * 3], md.nrm[v * 3 + 1], md.nrm[v * 3 + 2]); p.uv.push(md.uv[v * 2], md.uv[v * 2 + 1]); p.bake.push(md.bake[v * 3], md.bake[v * 3 + 1], md.bake[v * 3 + 2]); }
      p.idx.push(n);
    }
  }
  return p;
}

// Delar ett nät per rum, efter vilket rum varje triangel vetter mot. Används för rummens speglingar och för att visa ett rum för sig.
export function splitByRoom(md) {
  const parts = new Map(), maps = new Map();
  for (let i = 0; i < md.idx.length; i += 3) {
    const a = md.idx[i], b = md.idx[i + 1], c = md.idx[i + 2];
    const cx = (md.pos[a * 3] + md.pos[b * 3] + md.pos[c * 3]) / 3, cz = (md.pos[a * 3 + 2] + md.pos[b * 3 + 2] + md.pos[c * 3 + 2]) / 3;
    const r = inner(roomAt(cx + md.nrm[a * 3] * 0.12, cz + md.nrm[a * 3 + 2] * 0.12)) ?? inner(roomAt(cx, cz)) ?? nearestRoom(cx, cz);
    const key = r ? r.id : '';
    let p = parts.get(key), m = maps.get(key);
    if (!p) { p = { pos: [], nrm: [], uv: [], bake: [], idx: [] }; parts.set(key, p); m = new Map(); maps.set(key, m); }
    for (const v of [a, b, c]) {
      let n = m.get(v);
      if (n === undefined) {
        n = p.pos.length / 3; m.set(v, n);
        p.pos.push(md.pos[v * 3], md.pos[v * 3 + 1], md.pos[v * 3 + 2]); p.nrm.push(md.nrm[v * 3], md.nrm[v * 3 + 1], md.nrm[v * 3 + 2]);
        p.uv.push(md.uv[v * 2], md.uv[v * 2 + 1]); p.bake.push(md.bake[v * 3], md.bake[v * 3 + 1], md.bake[v * 3 + 2]);
      }
      p.idx.push(n);
    }
  }
  return parts;
}

// Graf för utjämning: hörn på samma plats med samma normal räknas som ett, och grannar är hörn i samma triangel.
export function smoothGraph(g) {
  const { V, W, N, triAll } = g;
  const group = new Int32Array(V), ids = new Map();
  let nG = 0;
  for (let v = 0; v < V; v++) {
    const k = v * 3;
    const key = `${Math.round(W[k] * 500)},${Math.round(W[k + 1] * 500)},${Math.round(W[k + 2] * 500)},${Math.round(N[k] * 3)},${Math.round(N[k + 1] * 3)},${Math.round(N[k + 2] * 3)}`;
    let id = ids.get(key);
    if (id === undefined) { id = nG++; ids.set(key, id); }
    group[v] = id;
  }
  const pairs = new Set();
  for (let i = 0; i < triAll.length; i += 3) {
    const a = group[triAll[i]], b = group[triAll[i + 1]], c = group[triAll[i + 2]];
    for (const [p, q] of [[a, b], [b, c], [c, a]]) if (p !== q) pairs.add(p < q ? p * nG + q : q * nG + p);
  }
  const deg = new Uint32Array(nG + 1);
  for (const k of pairs) { const p = Math.floor(k / nG), q = k - p * nG; deg[p + 1]++; deg[q + 1]++; }
  for (let i = 0; i < nG; i++) deg[i + 1] += deg[i];
  const ptr = deg.slice(), fill = deg.slice(0, nG), nbr = new Uint32Array(pairs.size * 2);
  for (const k of pairs) { const p = Math.floor(k / nG), q = k - p * nG; nbr[fill[p]++] = q; nbr[fill[q]++] = p; }
  return { group, nG, ptr, nbr };
}

// Jämnar ut ett värde per hörn (tre tal per hörn) över grannarna. Tar bort bruset från strålarna.
export function smooth(val, graph, iters = 4, self = 1) {
  const { group, nG, ptr, nbr } = graph, V = group.length;
  let a = new Float32Array(nG * 3), b = new Float32Array(nG * 3);
  const cnt = new Float32Array(nG);
  for (let v = 0; v < V; v++) { const q = group[v] * 3, k = v * 3; a[q] += val[k]; a[q + 1] += val[k + 1]; a[q + 2] += val[k + 2]; cnt[group[v]]++; }
  for (let i = 0; i < nG; i++) { const c = cnt[i] || 1; a[i * 3] /= c; a[i * 3 + 1] /= c; a[i * 3 + 2] /= c; }
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < nG; i++) {
      let r = a[i * 3] * self, gg = a[i * 3 + 1] * self, bb = a[i * 3 + 2] * self;
      const p0 = ptr[i], p1 = ptr[i + 1];
      for (let p = p0; p < p1; p++) { const q = nbr[p] * 3; r += a[q]; gg += a[q + 1]; bb += a[q + 2]; }
      const w = self + (p1 - p0);
      b[i * 3] = r / w; b[i * 3 + 1] = gg / w; b[i * 3 + 2] = bb / w;
    }
    const t = a; a = b; b = t;
  }
  for (let v = 0; v < V; v++) { const q = group[v] * 3, k = v * 3; val[k] = a[q]; val[k + 1] = a[q + 1]; val[k + 2] = a[q + 2]; }
  return val;
}

// Hur ojämnt ljuset är: medelavvikelsen mellan ett hörn och dess grannar, som andel av nivån.
export function roughness(val, graph, pick) {
  const { group, nG, ptr, nbr } = graph, V = group.length;
  const a = new Float32Array(nG), ok = new Uint8Array(nG);
  for (let v = 0; v < V; v++) { a[group[v]] = 0.2126 * val[v * 3] + 0.7152 * val[v * 3 + 1] + 0.0722 * val[v * 3 + 2]; if (!pick || pick(v)) ok[group[v]] = 1; }
  let sum = 0, n = 0;
  for (let i = 0; i < nG; i++) {
    const d = ptr[i + 1] - ptr[i];
    if (!ok[i] || d < 3) continue;
    let m = 0;
    for (let p = ptr[i]; p < ptr[i + 1]; p++) m += a[nbr[p]];
    m /= d;
    if (m < 1e-9) continue;
    sum += Math.abs(a[i] - m) / m; n++;
  }
  return n ? sum / n : 0;
}
