// bvh.js — strålföljning mot trianglar. Används av ljusberäkningen (i en worker) och av testerna.

// tri: Float32Array med 9 tal per triangel (tre hörn). Returnerar ett träd med omordnade trianglar.
export function buildBVH(tri) {
  const n = tri.length / 9;
  const cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n);
  const lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = i * 9;
    for (let a = 0; a < 3; a++) {
      const p = tri[k + a], q = tri[k + 3 + a], r = tri[k + 6 + a];
      lo[i * 3 + a] = Math.min(p, q, r); hi[i * 3 + a] = Math.max(p, q, r);
    }
    cx[i] = (lo[i * 3] + hi[i * 3]) / 2; cy[i] = (lo[i * 3 + 1] + hi[i * 3 + 1]) / 2; cz[i] = (lo[i * 3 + 2] + hi[i * 3 + 2]) / 2;
  }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  const maxNodes = Math.max(1, 2 * n);
  const bounds = new Float32Array(maxNodes * 6);
  const first = new Int32Array(maxNodes), count = new Int32Array(maxNodes), axis = new Uint8Array(maxNodes);
  let nodes = 1;
  const stack = [0, 0, n];
  const cen = [cx, cy, cz];
  while (stack.length) {
    const end = stack.pop(), start = stack.pop(), node = stack.pop();
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let c0 = [Infinity, Infinity, Infinity], c1 = [-Infinity, -Infinity, -Infinity];
    for (let i = start; i < end; i++) {
      const t = order[i] * 3;
      if (lo[t] < x0) x0 = lo[t]; if (lo[t + 1] < y0) y0 = lo[t + 1]; if (lo[t + 2] < z0) z0 = lo[t + 2];
      if (hi[t] > x1) x1 = hi[t]; if (hi[t + 1] > y1) y1 = hi[t + 1]; if (hi[t + 2] > z1) z1 = hi[t + 2];
      const o = order[i];
      if (cx[o] < c0[0]) c0[0] = cx[o]; if (cx[o] > c1[0]) c1[0] = cx[o];
      if (cy[o] < c0[1]) c0[1] = cy[o]; if (cy[o] > c1[1]) c1[1] = cy[o];
      if (cz[o] < c0[2]) c0[2] = cz[o]; if (cz[o] > c1[2]) c1[2] = cz[o];
    }
    bounds.set([x0, y0, z0, x1, y1, z1], node * 6);
    const cnt = end - start;
    if (cnt <= 4) { first[node] = start; count[node] = cnt; continue; }
    const ext = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]];
    const ax = ext[0] > ext[1] ? (ext[0] > ext[2] ? 0 : 2) : (ext[1] > ext[2] ? 1 : 2);
    const mid = (c0[ax] + c1[ax]) / 2, ca = cen[ax];
    let i = start, j = end - 1;
    while (i <= j) {
      if (ca[order[i]] < mid) i++;
      else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; }
    }
    if (i === start || i === end) i = (start + end) >> 1;   // alla mittpunkter lika: dela på mitten
    const left = nodes; nodes += 2;
    first[node] = left; count[node] = 0; axis[node] = ax;
    stack.push(left, start, i, left + 1, i, end);
  }
  // Trianglarna i trädets ordning: hörn 0 och två kanter.
  const T = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    const k = order[i] * 9, o = i * 9;
    T[o] = tri[k]; T[o + 1] = tri[k + 1]; T[o + 2] = tri[k + 2];
    T[o + 3] = tri[k + 3] - tri[k]; T[o + 4] = tri[k + 4] - tri[k + 1]; T[o + 5] = tri[k + 5] - tri[k + 2];
    T[o + 6] = tri[k + 6] - tri[k]; T[o + 7] = tri[k + 7] - tri[k + 1]; T[o + 8] = tri[k + 8] - tri[k + 2];
  }
  return { T, order, bounds: bounds.subarray(0, nodes * 6), first: first.subarray(0, nodes), count: count.subarray(0, nodes), axis: axis.subarray(0, nodes), stack: new Int32Array(128), hit: { t: 0, u: 0, v: 0, tri: -1 } };
}

// Närmaste träff längs strålen. Returnerar triangelns ursprungliga index eller −1. Träffen ligger i bvh.hit.
export function closest(bvh, ox, oy, oz, dx, dy, dz, tmax = Infinity) {
  const { T, bounds, first, count, stack, order, axis } = bvh;
  const ix = 1 / (dx || 1e-20), iy = 1 / (dy || 1e-20), iz = 1 / (dz || 1e-20);
  const neg0 = dx < 0, neg1 = dy < 0, neg2 = dz < 0;
  let best = tmax, bi = -1, bu = 0, bv = 0, sp = 0;
  stack[sp++] = 0;
  while (sp) {
    const node = stack[--sp], b = node * 6;
    let t0 = (bounds[b] - ox) * ix, t1 = (bounds[b + 3] - ox) * ix;
    let tn = t0 < t1 ? t0 : t1, tf = t0 < t1 ? t1 : t0;
    t0 = (bounds[b + 1] - oy) * iy; t1 = (bounds[b + 4] - oy) * iy;
    let a = t0 < t1 ? t0 : t1, c = t0 < t1 ? t1 : t0;
    if (a > tn) tn = a; if (c < tf) tf = c;
    t0 = (bounds[b + 2] - oz) * iz; t1 = (bounds[b + 5] - oz) * iz;
    a = t0 < t1 ? t0 : t1; c = t0 < t1 ? t1 : t0;
    if (a > tn) tn = a; if (c < tf) tf = c;
    if (tf < 0 || tn > tf || tn > best) continue;
    const cnt = count[node];
    if (cnt === 0) {
      // den närmaste halvan först
      const l = first[node], ax = axis[node];
      if (ax === 0 ? neg0 : ax === 1 ? neg1 : neg2) { stack[sp++] = l; stack[sp++] = l + 1; } else { stack[sp++] = l + 1; stack[sp++] = l; }
      continue;
    }
    const s = first[node];
    for (let i = s; i < s + cnt; i++) {
      const k = i * 9;
      const e1x = T[k + 3], e1y = T[k + 4], e1z = T[k + 5], e2x = T[k + 6], e2y = T[k + 7], e2z = T[k + 8];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      const inv = 1 / det;
      const tx = ox - T[k], ty = oy - T[k + 1], tz = oz - T[k + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t > 1e-4 && t < best) { best = t; bi = i; bu = u; bv = v; }
    }
  }
  const h = bvh.hit; h.t = best; h.u = bu; h.v = bv; h.tri = bi < 0 ? -1 : order[bi];
  return h.tri;
}

// Finns det något i vägen inom tmax?
export function occluded(bvh, ox, oy, oz, dx, dy, dz, tmax = Infinity) {
  const { T, bounds, first, count, stack } = bvh;
  const ix = 1 / (dx || 1e-20), iy = 1 / (dy || 1e-20), iz = 1 / (dz || 1e-20);
  let sp = 0;
  stack[sp++] = 0;
  while (sp) {
    const node = stack[--sp], b = node * 6;
    let t0 = (bounds[b] - ox) * ix, t1 = (bounds[b + 3] - ox) * ix;
    let tn = t0 < t1 ? t0 : t1, tf = t0 < t1 ? t1 : t0;
    t0 = (bounds[b + 1] - oy) * iy; t1 = (bounds[b + 4] - oy) * iy;
    let a = t0 < t1 ? t0 : t1, c = t0 < t1 ? t1 : t0;
    if (a > tn) tn = a; if (c < tf) tf = c;
    t0 = (bounds[b + 2] - oz) * iz; t1 = (bounds[b + 5] - oz) * iz;
    a = t0 < t1 ? t0 : t1; c = t0 < t1 ? t1 : t0;
    if (a > tn) tn = a; if (c < tf) tf = c;
    if (tf < 0 || tn > tf || tn > tmax) continue;
    const cnt = count[node];
    if (cnt === 0) { stack[sp++] = first[node]; stack[sp++] = first[node] + 1; continue; }
    const s = first[node];
    for (let i = s; i < s + cnt; i++) {
      const k = i * 9;
      const e1x = T[k + 3], e1y = T[k + 4], e1z = T[k + 5], e2x = T[k + 6], e2y = T[k + 7], e2z = T[k + 8];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) continue;
      const inv = 1 / det;
      const tx = ox - T[k], ty = oy - T[k + 1], tz = oz - T[k + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t > 1e-4 && t < tmax) return true;
    }
  }
  return false;
}
