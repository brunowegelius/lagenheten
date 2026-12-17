// fixtures.js — fast inredning: kök, badrum, garderober, öppen spis, element och lampor.
import { Builder, m4 } from './geo.js';
import { H, H_BATH, X, Z, BAY, OPEN, FIRE, WARDROBES } from './plan.js';

const UP = [0, 1, 0];
const WARM = [1.0, 0.8, 0.58];
const J = (k) => WARM.map((c) => c * k);

export function buildFixtures() {
  const b = new Builder({ cell: 0.2 });      // fast inredning
  const ceil = new Builder({ cell: 0.5 });   // infällda spottar (göms med innertaket)
  const shades = new Builder({ cell: 0.5 }); // lampskärmar: lyser, skuggar inte
  const caps = new Builder({ cell: 1 });     // ovansidor i takhöjd (syns bara i översikten)
  const cap = (x0, z0, x1, z1) => caps.grid('wallCut', [x0, H + 0.02, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, { cell: 1 });
  const colliders = [];
  const lamps = [];                          // { p: [x, y, z], j: [r, g, b], type, range }
  const col = (x0, z0, x1, z1) => colliders.push({ cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, rot: 0 });
  const C = { cell: 0.5 }, C1 = { cell: 1 };

  const spot = (x, z, y = H, k = 0.0011, bath = false) => {
    ceil.cyl('paint', [x, y - 0.006, z], 0.047, 0.006, 14, { bottom: true, top: false });
    shades.cyl(bath ? 'spotBath' : 'spot', [x, y - 0.008, z], 0.034, 0.002, 12, { bottom: true, top: false });
    lamps.push({ p: [x, y - 0.03, z], j: J(k), type: 1, range: 5, bath });
  };

  // ---------- Kök ----------
  {
    const zF = 1.46, zW = Z.divN, y0 = 0.1, y1 = 0.88, G = 'cabinetGrey';
    b.box(G, [0.6, 0, zF + 0.05], [3.98, y0, zW], { skip: '+z-y+y', cell: 0.5 });
    b.box(G, [0.6, y0, zF], [3.98, y1, zW], { skip: '+z-y+y-x', cell: 0.5 });
    b.box(G, [3.98, 0, 1.44], [4.0, y1, zW], { skip: '+z-y', cell: 0.5 });
    const front = (xa, xb, ya, yb) => b.box(G, [xa + 0.0015, ya + 0.0015, zF - 0.018], [xb - 0.0015, yb - 0.0015, zF], { skip: '+z', cell: 0.5 });
    const barH = (xc, y, len = 0.16) => { b.box('handle', [xc - len / 2, y, zF - 0.05], [xc + len / 2, y + 0.012, zF - 0.038], C1); b.box('handle', [xc - len / 2 + 0.01, y, zF - 0.04], [xc - len / 2 + 0.022, y + 0.012, zF - 0.018], C1); b.box('handle', [xc + len / 2 - 0.022, y, zF - 0.04], [xc + len / 2 - 0.01, y + 0.012, zF - 0.018], C1); };
    const barV = (x, y, len = 0.16) => { b.box('handle', [x, y, zF - 0.05], [x + 0.012, y + len, zF - 0.038], C1); b.box('handle', [x, y + 0.01, zF - 0.04], [x + 0.012, y + 0.022, zF - 0.018], C1); b.box('handle', [x, y + len - 0.022, zF - 0.04], [x + 0.012, y + len - 0.01, zF - 0.018], C1); };
    const drawers = (xa, xb) => { let y = y0; for (const h of [0.34, 0.26, 0.18]) { front(xa, xb, y, y + h); barH((xa + xb) / 2, y + h - 0.06); y += h; } };
    front(0.6, 1.0, y0, y1); barV(0.93, 0.66);
    front(1.0, 1.6, y0, y1); barH(1.3, 0.8, 0.3);                       // diskmaskin
    front(1.6, 2.0, y0, y1); barV(1.93, 0.66);
    front(2.0, 2.4, y0, y1); barV(2.05, 0.66);
    drawers(2.4, 3.0);
    front(3.0, 3.6, y0, y0 + 0.07); front(3.0, 3.6, 0.78, y1);          // ugnens låda och täcklist
    b.box('blackGlass', [3.004, 0.175, zF - 0.022], [3.596, 0.7, zF], { skip: '+z', cell: 0.5 });
    b.box('steel', [3.004, 0.7, zF - 0.024], [3.596, 0.775, zF], { skip: '+z', cell: 0.5 });
    b.box('steel', [3.06, 0.635, zF - 0.065], [3.54, 0.655, zF - 0.045], C1);
    b.box('steel', [3.07, 0.635, zF - 0.05], [3.09, 0.655, zF - 0.022], C1); b.box('steel', [3.51, 0.635, zF - 0.05], [3.53, 0.655, zF - 0.022], C1);
    drawers(3.6, 3.98);
    // västra väggen: lådhurts och kyl/frys
    b.box(G, [0, 0, 0.84], [0.582, y1, 1.46], { skip: '-x-y+y+z', cell: 0.5 });
    { let y = y0; for (const h of [0.34, 0.26, 0.18]) { b.box(G, [0.582, y + 0.0015, 0.8415], [0.6, y + h - 0.0015, 1.4385], { skip: '-x', cell: 0.5 }); b.box('handle', [0.618, y + h - 0.06, 1.06], [0.63, y + h - 0.048, 1.22], C1); b.box('handle', [0.6, y + h - 0.06, 1.07], [0.618, y + h - 0.048, 1.082], C1); b.box('handle', [0.6, y + h - 0.06, 1.198], [0.618, y + h - 0.048, 1.21], C1); y += h; } }
    b.box(G, [0, 0, 0.1], [0.6, 2.42, 0.12], { skip: '-x-y', cell: 0.5 });
    b.box(G, [0, 0, 0.82], [0.6, 2.42, 0.84], { skip: '-x-y', cell: 0.5 });
    b.box('fridge', [0.02, 0.03, 0.125], [0.67, 1.9, 0.815], { skip: '-x-y', cell: 0.5 });
    b.box('handle', [0.67, 0.735, 0.125], [0.672, 0.74, 0.815], C1);
    b.box('steel', [0.672, 0.85, 0.15], [0.7, 1.45, 0.17], C1); b.box('steel', [0.672, 0.36, 0.15], [0.7, 0.66, 0.17], C1);
    b.box(G, [0, 1.93, 0.12], [0.582, 2.42, 0.82], { skip: '-x', cell: 0.5 });
    for (const [za, zb] of [[0.12, 0.47], [0.47, 0.82]]) { b.box(G, [0.582, 1.9315, za + 0.0015], [0.6, 2.4185, zb - 0.0015], { skip: '-x', cell: 0.5 }); b.box('handle', [0.6, 1.96, (za + zb) / 2 - 0.006], [0.63, 1.972, (za + zb) / 2 + 0.006], C1); }
    // bänkskiva med diskho
    b.box('worktop', [0, 0.88, 1.42], [4.0, 0.92, Z.divN], { skip: '+y+z-x', cell: 0.5 });
    b.grid('worktop', [0, 0.92, Z.divN], [1, 0, 0], [0, 0, -1], 4.0, Z.divN - 1.42, { holes: [[1.93, 2.33, Z.divN - 1.93, Z.divN - 1.55]], swapUV: true, cell: 0.15 });
    b.box('worktop', [0, 0.88, 0.84], [0.62, 0.92, 1.42], { skip: '-x+z', cell: 0.2 });
    b.prism('steel', [[1.93, 1.55], [2.33, 1.55], [2.33, 1.93], [1.93, 1.93]], 0.75, 0.9205, { inward: true, bottom: true, cell: 0.2 });
    b.box('steel', [1.42, 0.92, 1.54], [1.93, 0.9225, 1.94], { skip: '-y', cell: 0.5 });
    for (const [xa, za, xb, zb] of [[1.91, 1.53, 2.35, 1.55], [1.91, 1.93, 2.35, 1.95], [1.91, 1.55, 1.93, 1.93], [2.33, 1.55, 2.35, 1.93]]) b.box('steel', [xa, 0.92, za], [xb, 0.9225, zb], { skip: '-y', cell: 1 });
    b.cyl('chrome', [2.13, 0.92, 1.985], 0.022, 0.05, 10);
    b.tube('chrome', [2.13, 0.97, 1.985], [2.13, 1.27, 1.985], 0.011);
    b.tube('chrome', [2.13, 1.27, 1.985], [2.13, 1.34, 1.94], 0.011); b.tube('chrome', [2.13, 1.34, 1.94], [2.13, 1.34, 1.84], 0.011);
    b.tube('chrome', [2.13, 1.34, 1.84], [2.13, 1.27, 1.79], 0.011); b.tube('chrome', [2.13, 1.27, 1.79], [2.13, 1.16, 1.79], 0.013);
    b.box('chrome', [2.15, 0.99, 1.975], [2.22, 1.005, 1.995], C1);
    b.box('blackGlass', [3.02, 0.92, 1.5], [3.58, 0.926, 2.0], { skip: '-y', cell: 0.5 });
    // fläkt
    b.box('steel', [3.0, 1.62, 1.54], [3.6, 1.67, Z.divN], { skip: '+z+y', cell: 0.5 });
    b.box('handle', [3.03, 1.616, 1.57], [3.57, 1.62, 2.01], { skip: '+y', cell: 1 });
    const hb = [[3.0, 1.67, 1.54], [3.6, 1.67, 1.54], [3.6, 1.67, Z.divN], [3.0, 1.67, Z.divN]], ht = [[3.17, 1.93, 1.8], [3.43, 1.93, 1.8], [3.43, 1.93, Z.divN], [3.17, 1.93, Z.divN]];
    b.quad4('steel', hb[1], hb[0], ht[0], ht[1], C); b.quad4('steel', hb[0], hb[3], ht[3], ht[0], C); b.quad4('steel', hb[2], hb[1], ht[1], ht[2], C);
    b.box('steel', [3.17, 1.93, 1.8], [3.43, H, Z.divN], { skip: '+z+y-y', cell: 0.5 });
    cap(3.17, 1.8, 3.43, Z.divN);
    // överskåp
    b.box(G, [0.37, 1.42, 1.67], [2.9, 2.42, Z.divN], { skip: '+z', cell: 0.5 });
    b.box(G, [0, 1.42, 0.84], [0.37, 2.42, Z.divN], { skip: '-x+z', cell: 0.5 });
    const up = (xa, xb, ya = 1.42, yb = 2.42) => b.box(G, [xa + 0.0015, ya + 0.0015, 1.652], [xb - 0.0015, yb - 0.0015, 1.67], { skip: '+z', cell: 0.5 });
    for (const [xa, xb] of [[0.39, 0.7], [0.7, 1.15], [1.15, 1.6], [1.6, 2.0], [2.0, 2.3]]) { up(xa, xb); b.box('handle', [xb - 0.06, 1.47, 1.622], [xb - 0.048, 1.63, 1.634], C1); b.box('handle', [xb - 0.06, 1.48, 1.634], [xb - 0.048, 1.492, 1.652], C1); b.box('handle', [xb - 0.06, 1.608, 1.634], [xb - 0.048, 1.62, 1.652], C1); }
    up(2.3, 2.9, 1.81, 2.42); b.box('handle', [2.36, 1.86, 1.622], [2.372, 2.02, 1.634], C1);
    b.box('blackGlass', [2.305, 1.43, 1.648], [2.895, 1.8, 1.67], { skip: '+z', cell: 0.5 });
    b.box('steel', [2.305, 1.76, 1.646], [2.895, 1.8, 1.67], { skip: '+z', cell: 0.5 });
    for (const [za, zb] of [[0.84, 1.14], [1.14, 1.44], [1.44, 1.652]]) { b.box(G, [0.37, 1.4215, za + 0.0015], [0.388, 2.4185, zb - 0.0015], { skip: '-x', cell: 0.5 }); }
    // kakel mellan bänk och skåp på västra väggen
    b.grid('subway', [0.003, 0.92, Z.divN], [0, 0, -1], UP, Z.divN - 0.84, 0.5, { cell: 0.25 });
    col(0, 1.42, 4.0, Z.divN); col(0, 0.1, 0.68, 1.42);
    for (const x of [0.9, 1.75, 2.6, 3.45]) spot(x, 0.95);
  }

  // ---------- Badrum ----------
  {
    const zn = Z.divS, zs = Z.bearN, xe = X.bathE0, W = 'ceramic';
    // badkar
    b.box(W, [0, 0, zn + 0.01], [0.74, 0.57, zs - 0.01], { skip: '-x-y+y', cell: 0.3 });
    b.grid(W, [0, 0.57, zs - 0.01], [1, 0, 0], [0, 0, -1], 0.74, zs - zn - 0.02, { holes: [[0.06, 0.68, 0.07, zs - zn - 0.09]], cell: 0.2 });
    b.prism(W, [[0.06, zn + 0.08], [0.68, zn + 0.08], [0.68, zs - 0.08], [0.06, zs - 0.08]], 0.14, 0.5705, { inward: true, bottom: true, cell: 0.25 });
    b.box('chrome', [0.3, 0.62, zn], [0.44, 0.67, zn + 0.06], C1);
    // nedsänkt låda ovanför badkaret (ventilation)
    b.box('ceilingBath', [0, 2.08, zn], [0.46, H_BATH, zs], { skip: '-x-z+z', cell: 0.3 });
    b.cyl('paint', [0.23, 2.074, zn + 0.45], 0.07, 0.006, 14, { bottom: true, top: false });
    // dusch
    b.tube('chrome', [1.25, 1.12, zn + 0.03], [1.25, 2.2, zn + 0.03], 0.011);
    b.tube('chrome', [1.25, 2.2, zn + 0.03], [1.25, 2.2, zn + 0.45], 0.011);
    b.cyl('handle', [1.25, 2.172, zn + 0.45], 0.125, 0.014, 18, { bottom: true });
    b.box('chrome', [1.1, 1.1, zn], [1.4, 1.15, zn + 0.07], C1);
    b.box('steel', [1.5, 0, 2.95], [1.72, 0.003, 3.05], { skip: '-y', cell: 1 });
    // wc
    b.box(W, [2.11, 0.42, zn], [2.47, 0.84, zn + 0.17], { skip: '-z', cell: 0.3 });
    b.box(W, [2.18, 0, zn + 0.02], [2.4, 0.3, zn + 0.42], { skip: '-y', cell: 0.3 });
    b.sphere(W, [2.29, 0.27, zn + 0.42], 0.185, 14, { ry: 0.15, rz: 0.27 });
    b.sphere(W, [2.29, 0.415, zn + 0.42], 0.19, 14, { ry: 0.022, rz: 0.265 });
    // tvättmaskin i nordöstra hörnet, fronten mot väster
    b.box('lacquer', [xe - 0.6, 0, zn + 0.01], [xe, 0.85, zn + 0.61], { skip: '-y+x', cell: 0.3 });
    b.box('screen', [xe - 0.602, 0.74, zn + 0.3], [xe - 0.6, 0.82, zn + 0.58], C1);
    b.push(m4.mul(m4.translate(xe - 0.6, 0.4, zn + 0.31), m4.rotZ(Math.PI / 2)));
    b.cyl('rubber', [0, 0, 0], 0.2, 0.025, 20); b.cyl('tableGlass', [0, 0.025, 0], 0.15, 0.012, 20);
    b.pop();
    // kommod med handfat
    const v0 = zn + 0.68, v1 = v0 + 0.6;
    b.box('cabinetWhite', [xe - 0.44, 0.3, v0], [xe, 0.8, v1], { skip: '+x', cell: 0.3 });
    for (const [ya, yb] of [[0.3, 0.55], [0.55, 0.8]]) { b.box('cabinetWhite', [xe - 0.458, ya + 0.002, v0 + 0.002], [xe - 0.44, yb - 0.002, v1 - 0.002], { skip: '+x', cell: 0.5 }); b.box('handle', [xe - 0.49, yb - 0.06, v0 + 0.22], [xe - 0.478, yb - 0.048, v1 - 0.22], C1); }
    b.box(W, [xe - 0.46, 0.8, v0 - 0.005], [xe, 0.9, v1 + 0.005], { skip: '+x+y', cell: 0.3 });
    b.grid(W, [xe - 0.46, 0.9, v1 + 0.005], [1, 0, 0], [0, 0, -1], 0.46, 0.61, { holes: [[0.05, 0.36, 0.05, 0.56]], cell: 0.2 });
    b.prism(W, [[xe - 0.41, v0 + 0.045], [xe - 0.1, v0 + 0.045], [xe - 0.1, v1 - 0.045], [xe - 0.41, v1 - 0.045]], 0.82, 0.9005, { inward: true, bottom: true, cell: 0.3 });
    b.cyl('chrome', [xe - 0.05, 0.9, (v0 + v1) / 2], 0.018, 0.12, 10); b.tube('chrome', [xe - 0.05, 1.0, (v0 + v1) / 2], [xe - 0.17, 0.98, (v0 + v1) / 2], 0.012);
    // spegelskåp med belysning
    b.box('cabinetWhite', [xe - 0.14, 1.25, v0], [xe, 1.9, v1], { skip: '+x-x', cell: 0.3 });
    b.grid('mirror', [xe - 0.14, 1.25, v0], [0, 0, 1], UP, 0.6, 0.65, { cell: 0.3 });
    for (const z of [v0 + 0.03, v1 - 0.05]) shades.box('spotBath', [xe - 0.143, 1.32, z], [xe - 0.141, 1.83, z + 0.02], C1);
    lamps.push({ p: [xe - 0.3, 1.6, (v0 + v1) / 2], j: J(0.0005), type: 0, range: 3.5, bath: true });
    // rörschakt och handdukshängare
    b.box('bathTile', [1.77, 0, zs - 0.24], [2.35, H_BATH, zs], { skip: '+z-y', cell: 0.2 });
    b.tube('handle', [0.95, 1.55, zs - 0.06], [1.55, 1.55, zs - 0.06], 0.009);
    b.box('handle', [0.95, 1.54, zs - 0.06], [0.97, 1.56, zs], C1); b.box('handle', [1.53, 1.54, zs - 0.06], [1.55, 1.56, zs], C1);
    col(0, zn, 0.74, zs); col(2.11, zn, 2.47, zn + 0.7); col(xe - 0.6, zn, xe, zn + 0.61); col(xe - 0.46, v0, xe, v1); col(1.77, zs - 0.24, 2.35, zs);
    for (const x of [1.15, 2.15, 3.15]) spot(x, 3.0, H_BATH, 0.0011, true);
  }

  // ---------- Garderober ----------
  {
    const wardrobe = (w, facing) => {
      // facing −1: fronterna mot norr (−z), +1: mot söder
      const zf = facing < 0 ? w.z0 : w.z1, zb = facing < 0 ? w.z1 : w.z0, s = facing < 0 ? 1 : -1;
      b.box('cabinetWhite', [w.x0, 0, Math.min(zf + s * 0.02, zb)], [w.x1, H, Math.max(zf + s * 0.02, zb)], { skip: '-y+y' + (facing < 0 ? '+z' : '-z'), cell: 0.4 });
      b.box('cabinetWhite', [w.x0, 0.0, Math.min(zf + s * 0.05, zf + s * 0.02)], [w.x1, 0.06, Math.max(zf + s * 0.05, zf + s * 0.02)], C);
      const dw = (w.x1 - w.x0) / (w.n * 2);
      for (let i = 0; i < w.n * 2; i++) {
        const xa = w.x0 + i * dw + 0.0015, xb = w.x0 + (i + 1) * dw - 0.0015;
        for (const [ya, yb] of [[0.06, 2.0], [2.003, H - 0.02]]) b.box('cabinetWhite', [xa, ya, Math.min(zf, zf + s * 0.019)], [xb, yb, Math.max(zf, zf + s * 0.019)], { skip: facing < 0 ? '+z' : '-z', cell: 0.4 });
      }
      b.box('cabinetWhite', [w.x0, H - 0.02, Math.min(zf, zf + s * 0.019)], [w.x1, H, Math.max(zf, zf + s * 0.019)], C);
      col(w.x0, w.z0, w.x1, w.z1);
    };
    wardrobe(WARDROBES.hall, -1);
    wardrobe(WARDROBES.bed1, -1);
    cap(WARDROBES.bed1.x0, WARDROBES.bed1.z0, WARDROBES.bed1.x1, WARDROBES.bed1.z1);
    // elcentralens lucka i hallen
    b.box('paint', [0.85, 0.28, Z.bearS], [1.4, 1.72, Z.bearS + 0.018], { skip: '-z', cell: 0.5 });
    // hatthylla i nischen vid entrén
    b.box('paint', [X.hallW, 1.74, Z.niche - 0.28], [X.wardW - 0.02, 1.765, Z.niche], { skip: '-x+z', cell: 0.4 });
    b.box('paint', [X.hallW + 0.1, 1.58, Z.niche - 0.03], [X.wardW - 0.12, 1.63, Z.niche], { skip: '+z', cell: 0.5 });
    for (let i = 0; i < 5; i++) b.box('steel', [X.hallW + 0.2 + i * 0.22, 1.59, Z.niche - 0.07], [X.hallW + 0.215 + i * 0.22, 1.605, Z.niche - 0.03], C1);
    for (const x of [1.25, 2.6, 3.95]) spot(x, (Z.bearS + Z.ward) / 2);
    spot(6.15, 5.2); spot(6.15, 6.4);
  }

  // ---------- Öppen spis ----------
  {
    const F = FIRE, c = F.col, P = 'plaster';
    const arc = [];
    for (let a = 270; a >= 110; a -= 20) arc.push([c.x + c.r * Math.cos((a * Math.PI) / 180), c.z + c.r * Math.sin((a * Math.PI) / 180)]);
    const poly = [[X.bed2W0, c.z - c.r], ...arc, [F.x0, c.z + 0.33], [F.x0, F.back], [X.bed2W0, F.back]];
    b.prism(P, poly, 0, H, { cell: 0.25, sides: [...Array(poly.length - 1).keys()] });
    // bakmur, östra vangen och tegelfodret
    b.box(P, [X.bed2W0, 0, Z.bed2S1], [F.cheek, H, F.back], { skip: '-z-y+y-x', cell: 0.25 });
    b.box(P, [F.x1 + 0.11, 0, F.back], [F.cheek, F.rimY, F.front], { skip: '-z-y+y', cell: 0.25 });
    b.box('brickYellow', [F.x1, F.hearthY, F.back], [F.x1 + 0.11, F.rimY, F.front], { skip: '-z-y+y+x', cell: 0.2 });
    b.grid('soot', [F.x0, F.hearthY, F.back + 0.002], [1, 0, 0], UP, F.x1 - F.x0, F.rimY - F.hearthY, { cell: 0.2 });
    b.grid('soot', [F.x0 + 0.002, F.hearthY, F.back], [0, 0, 1], UP, c.z + 0.33 - F.back, F.rimY - F.hearthY, { cell: 0.2 });
    // härden: tegel på kant på en sockel av sten
    b.box('hearthStone', [7.17, 0, F.back], [F.cheek + 0.02, 0.07, F.rim + 0.0], { skip: '-y+y-z', cell: 0.3 });
    b.box('brickYellow', [7.15, 0.07, F.back], [F.cheek + 0.04, F.hearthY, F.rim + 0.03], { skip: '-y-z', cell: 0.2 });
    b.cyl('iron', [7.2, F.hearthY, F.rim - 0.02], 0.013, F.rimY - F.hearthY + 0.02, 8, { top: false });
    // kupan
    const x0 = c.x - c.r, x1 = F.cheek, z0 = Z.bed2S1, z1 = F.rim, yr = F.rimY, ys = yr + 0.12;
    b.box(P, [x0, yr, z0], [x1, ys, z1], { skip: '-z+y-y', cell: 0.25 });
    b.grid('soot', [x0, yr + 0.06, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, { cell: 0.3 });
    b.grid(P, [x0, yr, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, { cell: 0.3, holes: [[F.x0 - x0 - 0.02, F.x1 - x0 + 0.02, F.back - z0, z1 - z0 - 0.06]] });
    const tb = [[7.2, H, 7.45], [8.05, H, 7.45], [8.05, H, z0], [7.2, H, z0]];
    b.quad4(P, [x0, ys, z1], [x1, ys, z1], tb[1], tb[0], { cell: 0.25 });
    b.quad4(P, [x0, ys, z0], [x0, ys, z1], tb[0], tb[3], { cell: 0.25 });
    b.quad4(P, [x1, ys, z1], [x1, ys, z0], tb[2], tb[1], { cell: 0.25 });
    caps.prism({ side: 'wallCut', top: 'wallCut' }, poly, H, H + 0.02, { sides: false, top: true });
    cap(X.bed2W0, Z.bed2S1, F.cheek, 7.45);
    col(c.x - c.r, c.z - c.r, X.bed2W0, c.z + c.r); col(7.15, F.back - 0.16, F.cheek + 0.04, F.rim + 0.03);
  }

  // ---------- Element under fönstren ----------
  {
    const radiator = (ox, oz, rot, w, hgt = 0.6) => {
      b.at(ox, 0, oz, rot, (q) => {
        const n = Math.round(w / 0.046), x0 = -(n * 0.046) / 2;
        for (let i = 0; i < n; i++) q.box('radiator', [x0 + i * 0.046 + 0.004, 0.13, 0.04], [x0 + (i + 1) * 0.046 - 0.004, 0.13 + hgt, 0.15], { skip: '-y', cell: 0.35 });
        q.box('radiator', [x0, 0.16, 0.07], [x0 + n * 0.046, 0.19, 0.12], C); q.box('radiator', [x0, 0.07 + hgt, 0.07], [x0 + n * 0.046, 0.1 + hgt, 0.12], C);
        q.tube('radiator', [x0 + 0.05, 0, 0.095], [x0 + 0.05, 0.16, 0.095], 0.011); q.tube('radiator', [x0 + n * 0.046 - 0.05, 0, 0.095], [x0 + n * 0.046 - 0.05, 0.16, 0.095], 0.011);
      });
      const c = Math.cos(rot), s = Math.sin(rot);
      colliders.push({ cx: ox + s * 0.09, cz: oz + c * 0.09, hx: w / 2, hz: 0.09, rot });
    };
    const mid = (o) => (o.a + o.b) / 2;
    radiator(mid(OPEN.kitchenWin), 0, 0, 1.38);
    radiator((BAY[1][0] + BAY[2][0]) / 2, BAY[1][1], 0, 0.87, 0.55);
    radiator(X.e, mid(OPEN.bed1Win), -Math.PI / 2, 1.1);
    radiator(X.e, mid(OPEN.bed2Win), -Math.PI / 2, 1.0);
    radiator(X.e, mid(OPEN.livEastWin), -Math.PI / 2, 1.0);
    radiator(mid(OPEN.livSouthWin), Z.s, Math.PI, 0.87);
    // gardinskenor i taket
    const railX = (xa, xb, z) => b.box('paint', [xa, H - 0.03, z - 0.02], [xb, H, z + 0.02], { skip: '+y', cell: 1 });
    const railZ = (x, za, zb) => b.box('paint', [x - 0.02, H - 0.03, za], [x + 0.02, H, zb], { skip: '+y', cell: 1 });
    railX(OPEN.kitchenWin.a - 0.3, OPEN.kitchenWin.b + 0.3, 0.12);
    railX(BAY[0][0] + 0.05, BAY[3][0] - 0.05, 0.1);
    railZ(X.e - 0.12, OPEN.bed1Win.a - 0.3, OPEN.bed1Win.b + 0.3);
    railZ(X.e - 0.12, OPEN.bed2Win.a - 0.3, OPEN.bed2Win.b + 0.3);
    railZ(X.e - 0.12, OPEN.livEastWin.a - 0.3, OPEN.livEastWin.b + 0.3);
    railX(OPEN.livSouthWin.a - 0.3, OPEN.balconyDoor.b + 0.3, Z.s - 0.12);
  }

  // ---------- Taklampor ----------
  {
    const cord = (x, z, y) => { b.tube('cord', [x, y, z], [x, H, z], 0.004, 6); b.cyl('paint', [x, H - 0.025, z], 0.05, 0.025, 12, { bottom: true, top: false }); };
    // matrummet: kotte av träfaner
    cord(5.28, 1.75, 1.95);
    shades.sphere('lampWood', [5.28, 1.72, 1.75], 0.24, 16, { ry: 0.25 });
    lamps.push({ p: [5.28, 1.55, 1.75], j: J(0.0017), type: 0, range: 6 });
    // vardagsrummet: tre glober
    for (const [dx, dz, y, r] of [[0, 0, 1.72, 0.13], [0.16, 0.1, 2.02, 0.09], [-0.12, 0.13, 1.92, 0.1]]) {
      b.tube('cord', [8.95 + dx, y, 9.55 + dz], [8.95 + dx * 0.3, H, 9.55 + dz * 0.3], 0.003, 6);
      shades.sphere('lampGlass', [8.95 + dx, y, 9.55 + dz], r, 14);
      lamps.push({ p: [8.95 + dx, y - r - 0.03, 9.55 + dz], j: J(0.0008), type: 0, range: 6 });
    }
    b.cyl('chrome', [8.97, H - 0.03, 9.58], 0.09, 0.03, 14, { bottom: true, top: false });
    // sovrum 1: armatur med fem glober
    b.tube('chrome', [8.75, 2.2, 1.9], [8.75, H, 1.9], 0.01, 8);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, x = 8.75 + Math.cos(a) * 0.22, z = 1.9 + Math.sin(a) * 0.22;
      b.tube('chrome', [8.75, 2.22, 1.9], [x, 2.2, z], 0.006, 6);
      shades.sphere('lampGlass', [x, 2.2, z], 0.075, 12);
    }
    lamps.push({ p: [8.75, 2.05, 1.9], j: J(0.0017), type: 0, range: 6 });
    // sovrum 2: en stor glob
    cord(9.2, 5.5, 2.3);
    shades.sphere('lampGlass', [9.2, 2.1, 5.5], 0.2, 16);
    lamps.push({ p: [9.2, 1.85, 5.5], j: J(0.0015), type: 0, range: 5 });
  }

  return { main: b, ceil, shades, caps, colliders, lamps };
}
