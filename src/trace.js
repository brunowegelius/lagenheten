// trace.js — själva strålföljningen för ljusberäkningen. Körs i en worker (bake-worker.js) och i testerna.
//
// För varje provpunkt lagras vad strålarna träffar, inte hur ljust det är där. Då kan ljuset
// räknas om direkt när klockan ändras, utan nya strålar.
//   hemi: R strålar över halvklotet. Värdet är ett hörnindex (träffad yta), eller NONE.
//   portaler: strålar mot fönster och balkongdörr. Värdet är ett hörnindex utomhus eller
//   en himmelsruta (−1 − ruta), med en vikt.
import { buildBVH, closest, occluded } from './bvh.js';
import { skyCell } from './sun.js';

export const NONE = -2147483648;
export const INTERIOR = 1, EXTERIOR = 2;

export function makeTracer({ tri, triVert, P, N, flags }) {
  const bvh = buildBVH(tri);
  const hit = bvh.hit;

  const hitVertex = (t) => {
    const u = hit.u, v = hit.v, w = 1 - u - v;
    return triVert[t * 3 + (w >= u && w >= v ? 0 : u >= v ? 1 : 2)];
  };

  function trace(v0, v1, portals, R, S) {
    const n = v1 - v0;
    const hemi = new Int32Array(n * R);
    const disk = new Float32Array(R * 3);
    for (let k = 0; k < R; k++) {
      const r = Math.sqrt((k + 0.5) / R), th = k * 2.399963229728653;
      disk[k * 3] = r * Math.cos(th); disk[k * 3 + 1] = r * Math.sin(th); disk[k * 3 + 2] = Math.sqrt(Math.max(0, 1 - r * r));
    }
    const np = portals.length / 12;
    const ptr = new Uint32Array(n + 1);
    let cap = n * 8, code = new Int32Array(cap), wgt = new Float32Array(cap), len = 0;
    for (let i = 0; i < n; i++) {
      const v = v0 + i, k = v * 3;
      const px = P[k], py = P[k + 1], pz = P[k + 2], nx = N[k], ny = N[k + 1], nz = N[k + 2];
      const interior = (flags[v] & INTERIOR) !== 0;
      // tangentbas
      let tx, ty, tz;
      if (Math.abs(ny) < 0.9) { const l = Math.hypot(nz, nx) || 1; tx = nz / l; ty = 0; tz = -nx / l; } else { const l = Math.hypot(ny, nz) || 1; tx = 0; ty = -nz / l; tz = ny / l; }
      const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
      // Samma strålmönster för alla hörn på en yta. Slumpade mönster ger prickar i ljuset.
      for (let r = 0; r < R; r++) {
        const x = disk[r * 3], y = disk[r * 3 + 1], z = disk[r * 3 + 2];
        const dx = tx * x + bx * y + nx * z, dy = ty * x + by * y + ny * z, dz = tz * x + bz * y + nz * z;
        const t = closest(bvh, px, py, pz, dx, dy, dz);
        let c;
        if (t < 0) c = interior ? NONE : -1 - skyCell(dx, dy, dz);
        else { c = hitVertex(t); if (interior && (flags[c] & EXTERIOR)) c = NONE; }
        hemi[i * R + r] = c;
      }
      if (interior) {
        for (let p = 0; p < np; p++) {
          const q = p * 12;
          const ox = portals[q], oy = portals[q + 1], oz = portals[q + 2];
          const ux = portals[q + 3], uy = portals[q + 4], uz = portals[q + 5];
          const vx = portals[q + 6], vy = portals[q + 7], vz = portals[q + 8];
          const mx = portals[q + 9], my = portals[q + 10], mz = portals[q + 11];   // normal in mot rummet
          // provpunkten måste ligga på rumssidan
          if ((px - ox) * mx + (py - oy) * my + (pz - oz) * mz < 0.005) continue;
          // och ytan måste vara vänd mot någon del av öppningen
          let facing = false;
          for (let c = 0; c < 4 && !facing; c++) {
            const a = c & 1, b = c >> 1;
            if ((ox + ux * a + vx * b - px) * nx + (oy + uy * a + vy * b - py) * ny + (oz + uz * a + vz * b - pz) * nz > 0.01) facing = true;
          }
          if (!facing) continue;
          const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / (S * S);
          for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
            const s = (a + 0.5) / S, t2 = (b + 0.5) / S;
            let dx = ox + ux * s + vx * t2 - px, dy = oy + uy * s + vy * t2 - py, dz = oz + uz * s + vz * t2 - pz;
            const r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2);
            dx /= r; dy /= r; dz /= r;
            const cx = dx * nx + dy * ny + dz * nz, cy = -(dx * mx + dy * my + dz * mz);
            if (cx <= 0 || cy <= 0) continue;
            if (occluded(bvh, px, py, pz, dx, dy, dz, r - 0.002)) continue;   // något inne i rummet står i vägen
            const t = closest(bvh, px, py, pz, dx, dy, dz);
            if (len === cap) { cap *= 2; const c2 = new Int32Array(cap); c2.set(code); code = c2; const w2 = new Float32Array(cap); w2.set(wgt); wgt = w2; }
            code[len] = t < 0 ? -1 - skyCell(dx, dy, dz) : hitVertex(t);
            wgt[len] = (cx * cy * area) / (Math.PI * Math.max(r2, 0.03));
            len++;
          }
        }
      }
      ptr[i + 1] = len;
    }
    return { hemi, ptr, code: code.slice(0, len), wgt: wgt.slice(0, len) };
  }

  // Ser provpunkten solen?
  function sun(v0, v1, dir) {
    const vis = new Uint8Array(v1 - v0);
    for (let v = v0; v < v1; v++) {
      const k = v * 3;
      if (N[k] * dir[0] + N[k + 1] * dir[1] + N[k + 2] * dir[2] <= 0.001) continue;
      if (!occluded(bvh, P[k], P[k + 1], P[k + 2], dir[0], dir[1], dir[2])) vis[v - v0] = 1;
    }
    return vis;
  }

  // Ljus från lamporna. lamps: 8 tal per lampa (x, y, z, r, g, b, typ, räckvidd). Typ 1 lyser nedåt.
  function lamps(v0, v1, list) {
    const B = new Float32Array((v1 - v0) * 3);
    const nl = list.length / 8;
    for (let v = v0; v < v1; v++) {
      const k = v * 3, px = P[k], py = P[k + 1], pz = P[k + 2];
      let r = 0, g = 0, b = 0;
      for (let l = 0; l < nl; l++) {
        const q = l * 8;
        let dx = list[q] - px, dy = list[q + 1] - py, dz = list[q + 2] - pz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > list[q + 7] * list[q + 7]) continue;
        const d = Math.sqrt(d2); dx /= d; dy /= d; dz /= d;
        const c = dx * N[k] + dy * N[k + 1] + dz * N[k + 2];
        if (c <= 0) continue;
        let f = c / Math.max(d2, 0.06);
        if (list[q + 6] === 1) { if (dy <= 0.05) continue; f *= Math.pow(dy, 1.5) * 2.2; }
        if (occluded(bvh, px, py, pz, dx, dy, dz, d - 0.03)) continue;
        r += list[q + 3] * f; g += list[q + 4] * f; b += list[q + 5] * f;
      }
      const o = (v - v0) * 3; B[o] = r; B[o + 1] = g; B[o + 2] = b;
    }
    return B;
  }

  return { trace, sun, lamps, bvh };
}
