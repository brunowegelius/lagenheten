// bake.js — ljusberäkningen. Fördelar strålföljningen på workers och räknar sedan
// ihop ljuset (direkt himmelsljus genom fönstren, studsat ljus, lampor) för varje hörn.
import { NONE, INTERIOR } from './trace.js';
import { smooth } from './collect.js';

export const R_HEMI = 40;      // strålar över halvklotet per hörn
export const S_PORTAL = 4;     // 4 × 4 strålar mot varje fönster

export class Baker {
  constructor(workerUrl, count) {
    this.n = Math.max(1, count ?? Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    this.workers = [];
    this.url = workerUrl;
    this.epoch = 0;
    this.pending = new Map();
    this.reqId = 0;
    this.ready = false;
  }

  _spawn() {
    while (this.workers.length < this.n) {
      const w = new Worker(this.url, { type: 'module' });
      w.onmessage = (e) => this._onMessage(e.data);
      w.onerror = (e) => console.error('Ljusberäkningen stannade:', e.message || e);
      this.workers.push(w);
    }
  }

  _onMessage(m) {
    if (m.epoch !== this.epoch) return;
    if (m.type === 'traced') {
      this.hemi.set(m.hemi, m.v0 * R_HEMI);
      this.parts.push(m);
      this.onProgress?.(this.parts.length / this.n);
      if (this.parts.length === this.n) this._assemble();
    } else {
      const p = this.pending.get(m.id);
      if (!p) return;
      if (m.type === 'sun') p.out.set(m.vis, m.v0); else p.out.set(m.B, m.v0 * 3);
      if (--p.left === 0) { this.pending.delete(m.id); p.resolve(p.out); }
    }
  }

  _assemble() {
    const V = this.V;
    this.parts.sort((a, b) => a.v0 - b.v0);
    let total = 0;
    for (const p of this.parts) total += p.code.length;
    this.pPtr = new Uint32Array(V + 1); this.pCode = new Int32Array(total); this.pWgt = new Float32Array(total);
    let off = 0;
    for (const p of this.parts) {
      for (let i = 0; i <= p.v1 - p.v0; i++) this.pPtr[p.v0 + i] = off + p.ptr[i];
      this.pCode.set(p.code, off); this.pWgt.set(p.wgt, off);
      off += p.code.length;
    }
    this.parts = [];
    this.ready = true;
    this._tracedResolve?.();
  }

  // Ny geometri: P provpunkter, N normaler, flags, rho (ytornas färg), tri, triVert, portals.
  setGeometry(g) {
    this._spawn();
    this.epoch++;
    this.ready = false;
    this.V = g.P.length / 3;
    this.flags = g.flags; this.rho = g.rho; this.graph = g.graph;
    this.hemi = new Int32Array(this.V * R_HEMI);
    this.parts = [];
    for (const p of this.pending.values()) p.resolve(null);
    this.pending.clear();
    const done = new Promise((res) => { this._tracedResolve = res; });
    const step = Math.ceil(this.V / this.n);
    this.workers.forEach((w, i) => {
      const v0 = Math.min(this.V, i * step), v1 = Math.min(this.V, v0 + step);
      w.postMessage({ type: 'geo', epoch: this.epoch, tri: g.tri, triVert: g.triVert, P: g.P, N: g.N, flags: g.flags, portals: g.portals, v0, v1, R: R_HEMI, S: S_PORTAL });
    });
    return done;
  }

  _ask(type, payload, out) {
    const id = ++this.reqId;
    return new Promise((resolve) => {
      this.pending.set(id, { left: this.workers.length, out, resolve });
      for (const w of this.workers) w.postMessage({ type, id, ...payload });
    });
  }
  sunVisibility(dir) { return this._ask('sun', { dir }, new Uint8Array(this.V)); }
  lampLight(lamps) { return lamps.length ? this._ask('lamps', { lamps }, new Float32Array(this.V * 3)) : Promise.resolve(new Float32Array(this.V * 3)); }

  // Räknar ihop ljuset. Returnerar B per hörn (himmel + studs + lampor), utan direkt sol.
  gather({ table, sunB, sunDir }, N, sunVis, lampB, bounces = 4, opt = {}) {
    return gather({ V: this.V, hemi: this.hemi, pPtr: this.pPtr, pCode: this.pCode, pWgt: this.pWgt, flags: this.flags, rho: this.rho, R: R_HEMI }, { table, sunB, sunDir }, N, sunVis, lampB, bounces, { graph: this.graph, ...opt });
  }

  dispose() { for (const w of this.workers) w.terminate(); this.workers = []; }
}

// Själva hopräkningen, fristående så att den kan testas utan workers.
// opt.graph: jämna ut ljuset över grannhörn. opt.neutral: vitt ljus utan färgton.
export function gather(d, light, N, sunVis, lampB, bounces = 4, opt = {}) {
  const { V, hemi, pPtr, pCode, pWgt, flags, rho, R } = d;
  const { table, sunB, sunDir } = light;
  // Direkt sol på varje hörn (används bara som källa för studsat ljus).
  const direct = new Float32Array(V * 3);
  for (let v = 0; v < V; v++) {
    const k = v * 3;
    let s = 0;
    if (sunVis && sunVis[v]) s = Math.max(0, N[k] * sunDir[0] + N[k + 1] * sunDir[1] + N[k + 2] * sunDir[2]);
    direct[k] = sunB[0] * s + (lampB ? lampB[k] : 0);
    direct[k + 1] = sunB[1] * s + (lampB ? lampB[k + 1] : 0);
    direct[k + 2] = sunB[2] * s + (lampB ? lampB[k + 2] : 0);
  }
  let gi = new Float32Array(V * 3), next = new Float32Array(V * 3);
  const out = new Float32Array(V * 3);      // utstrålning per hörn: rho × (direkt + gi)
  for (let it = 0; it < bounces; it++) {
    for (let k = 0; k < V * 3; k++) out[k] = rho[k] * (direct[k] + gi[k]);
    for (let v = 0; v < V; v++) {
      let r = 0, g = 0, b = 0;
      const h0 = v * R;
      for (let i = 0; i < R; i++) {
        const c = hemi[h0 + i];
        if (c === NONE) continue;
        if (c >= 0) { const q = c * 3; r += out[q]; g += out[q + 1]; b += out[q + 2]; }
        else { const q = (-1 - c) * 3; r += table[q]; g += table[q + 1]; b += table[q + 2]; }
      }
      r /= R; g /= R; b /= R;
      if (flags[v] & INTERIOR) {
        for (let i = pPtr[v]; i < pPtr[v + 1]; i++) {
          const c = pCode[i], w = pWgt[i];
          if (c >= 0) { const q = c * 3; r += out[q] * w; g += out[q + 1] * w; b += out[q + 2] * w; }
          else { const q = (-1 - c) * 3; r += table[q] * w; g += table[q + 1] * w; b += table[q + 2] * w; }
        }
      }
      const k = v * 3; next[k] = r; next[k + 1] = g; next[k + 2] = b;
    }
    const t = gi; gi = next; next = t;
    if (opt.graph) smooth(gi, opt.graph, 2);
  }
  if (lampB) for (let k = 0; k < V * 3; k++) gi[k] += lampB[k];
  if (opt.graph) smooth(gi, opt.graph, opt.iters ?? 6);
  if (opt.neutral) for (let k = 0; k < V * 3; k += 3) { const y = 0.2126 * gi[k] + 0.7152 * gi[k + 1] + 0.0722 * gi[k + 2]; gi[k] = gi[k + 1] = gi[k + 2] = y; }
  return gi;
}
