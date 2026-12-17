// textures.js — mönster ritade i kod (inga bildfiler). Alla går att upprepa utan skarv.
// abs: mönstret har egna färger. Annars är det en gråskala kring vitt som färgas av materialet.

import { MELA } from './matdefs.js';

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

// Brus på varje bildpunkt.
function speckle(ctx, w, h, amount, seed) {
  const im = ctx.getImageData(0, 0, w, h), d = im.data, r = rng(seed);
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(im, 0, 0);
}
// Mjuka fläckar som går runt kanterna.
function blotches(ctx, w, h, n, rMin, rMax, alpha, seed, tones = ['0,0,0', '255,255,255']) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rMin + r() * (rMax - rMin), tone = tones[(r() * tones.length) | 0], a = alpha * (0.4 + r() * 0.6);
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      if (x + ox + rad < 0 || x + ox - rad > w || y + oy + rad < 0 || y + oy - rad > h) continue;
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, `rgba(${tone},${a})`); g.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = g; ctx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
}
// Plattor i förband. cols × rows plattor, fog i bildpunkter, offset: förskjutning varannan rad.
function tiles(ctx, w, h, cols, rows, grout, groutCol, base, vary, seed, offset = 0) {
  const r = rng(seed), tw = w / cols, th = h / rows;
  ctx.fillStyle = groutCol; ctx.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
    const x = i * tw + (j % 2 ? offset * tw : 0), y = j * th, k = 1 + (r() - 0.5) * vary;
    ctx.fillStyle = rgb(base[0] * k, base[1] * k, base[2] * k);
    ctx.fillRect(x + grout / 2, y + grout / 2, tw - grout, th - grout);
  }
}

const GEN = {
  // Ekparkett: 16 brädor i bredd (18,5 cm), 4,4 m i längd.
  oak() {
    const [c, x] = mk(1024, 1024), r = rng(7), pw = 64;
    for (let p = 0; p < 16; p++) {
      const off = r() * 1024, cuts = [off, (off + 512 + (r() - 0.5) * 120) % 1024].sort((a, b) => a - b);
      const segs = [[cuts[0], cuts[1]], [cuts[1], cuts[0] + 1024]];
      for (const [a, b] of segs) {
        const k = 0.93 + r() * 0.13, warm = (r() - 0.5) * 8;
        const col = [208 * k + warm, 187 * k + warm * 0.4, 156 * k - warm];
        for (const o of [0, -1024]) {
          x.fillStyle = rgb(...col); x.fillRect(p * pw, a + o, pw, b - a);
          // ådring
          for (let i = 0; i < 26; i++) {
            const gx = p * pw + r() * pw, dark = r() < 0.6;
            x.strokeStyle = dark ? rgb(120, 95, 60, 0.05 + r() * 0.07) : rgb(255, 245, 225, 0.05 + r() * 0.06);
            x.lineWidth = 0.6 + r() * 1.4; x.beginPath();
            const wob = (r() - 0.5) * 6;
            x.moveTo(gx, a + o); x.bezierCurveTo(gx + wob, a + o + (b - a) * 0.33, gx - wob, a + o + (b - a) * 0.66, gx + wob * 0.5, b + o); x.stroke();
          }
          if (r() < 0.45) { const ky = a + o + r() * (b - a), kx = p * pw + 12 + r() * (pw - 24); x.fillStyle = rgb(110, 85, 55, 0.35); x.beginPath(); x.ellipse(kx, ky, 2 + r() * 3, 3 + r() * 5, 0, 0, 7); x.fill(); x.strokeStyle = rgb(120, 95, 60, 0.12); x.lineWidth = 1; x.beginPath(); x.ellipse(kx, ky, 6 + r() * 4, 12 + r() * 8, 0, 0, 7); x.stroke(); }
          x.fillStyle = rgb(90, 70, 45, 0.35); x.fillRect(p * pw, a + o, pw, 1.2);
        }
      }
      x.fillStyle = rgb(90, 70, 45, 0.3); x.fillRect(p * pw, 0, 1.2, 1024);
    }
    speckle(x, 1024, 1024, 7, 3);
    return { canvas: c, abs: true };
  },
  woodPlain() {
    const [c, x] = mk(256, 512), r = rng(11);
    x.fillStyle = rgb(236, 236, 236); x.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 90; i++) { const gx = r() * 256; x.strokeStyle = r() < 0.6 ? rgb(150, 150, 150, 0.08 + r() * 0.1) : rgb(255, 255, 255, 0.12); x.lineWidth = 0.6 + r() * 2; x.beginPath(); const wob = (r() - 0.5) * 10; x.moveTo(gx, 0); x.bezierCurveTo(gx + wob, 170, gx - wob, 340, gx, 512); x.stroke(); }
    speckle(x, 256, 512, 6, 5);
    return { canvas: c };
  },
  worktop() {
    const [c, x] = mk(512, 1024), r = rng(13), sw = 32;
    for (let s = 0; s < 16; s++) {
      let y = -r() * 300;
      while (y < 1024) { const len = 250 + r() * 350, k = 0.9 + r() * 0.16; x.fillStyle = rgb(212 * k, 192 * k, 160 * k); for (const o of [0, -1024]) x.fillRect(s * sw, y + o, sw, len); y += len; }
      x.fillStyle = rgb(120, 100, 70, 0.18); x.fillRect(s * sw, 0, 1, 1024);
    }
    for (let i = 0; i < 300; i++) { const gx = r() * 512; x.strokeStyle = rgb(130, 105, 70, 0.05 + r() * 0.05); x.lineWidth = 0.6 + r(); x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx + (r() - 0.5) * 4, 1024); x.stroke(); }
    blotches(x, 512, 1024, 30, 40, 140, 0.07, 14, ['255,255,255']);
    speckle(x, 512, 1024, 7, 15);
    return { canvas: c, abs: true };
  },
  ceiling() {
    const [c, x] = mk(512, 512);
    x.fillStyle = rgb(250, 250, 250); x.fillRect(0, 0, 512, 512);
    x.fillStyle = rgb(170, 170, 170, 0.55);
    // skivor 0,6 × 1,2 m i förband
    x.fillRect(0, 0, 512, 1.5); x.fillRect(0, 256, 512, 1.5); x.fillRect(0, 0, 1.5, 256); x.fillRect(256, 256, 1.5, 256);
    speckle(x, 512, 512, 3, 21);
    return { canvas: c };
  },
  bathTile() {
    const [c, x] = mk(1024, 512);
    tiles(x, 1024, 512, 2, 2, 3, rgb(196, 196, 192), [156, 154, 150], 0.05, 31);
    blotches(x, 1024, 512, 60, 30, 160, 0.06, 32); blotches(x, 1024, 512, 40, 8, 40, 0.05, 33);
    const r = rng(34);
    for (let i = 0; i < 26; i++) { x.strokeStyle = rgb(225, 225, 220, 0.1 + r() * 0.12); x.lineWidth = 1 + r() * 3; x.beginPath(); const y = r() * 512; x.moveTo(0, y); x.bezierCurveTo(340, y + (r() - 0.5) * 60, 680, y + (r() - 0.5) * 60, 1024, y); x.stroke(); }
    x.fillStyle = rgb(196, 196, 192); for (const gx of [0, 512]) x.fillRect(gx - 1.5, 0, 3, 512); for (const gy of [0, 256]) x.fillRect(0, gy - 1.5, 1024, 3);
    speckle(x, 1024, 512, 8, 35);
    return { canvas: c, abs: true };
  },
  bathFloor() {
    const [c, x] = mk(512, 512);
    tiles(x, 512, 512, 4, 4, 3, rgb(120, 120, 116), [146, 144, 139], 0.16, 41);
    blotches(x, 512, 512, 50, 10, 60, 0.07, 42);
    speckle(x, 512, 512, 12, 43);
    return { canvas: c, abs: true };
  },
  subway() {
    const [c, x] = mk(512, 512);
    tiles(x, 512, 512, 2, 4, 5, rgb(176, 176, 172), [240, 240, 236], 0.025, 51, 0.5);
    speckle(x, 512, 512, 3, 52);
    return { canvas: c, abs: true };
  },
  stone() {
    const [c, x] = mk(1024, 512);
    tiles(x, 1024, 512, 2, 2, 3, rgb(205, 205, 205), [238, 238, 236], 0.05, 61, 0.5);
    blotches(x, 1024, 512, 90, 20, 150, 0.08, 62);
    speckle(x, 1024, 512, 10, 63);
    return { canvas: c };
  },
  brick(base, mortar, seed, sooty) {
    const [c, x] = mk(512, 512), r = rng(seed), cols = 2, rows = 4, tw = 256, th = 128;
    x.fillStyle = mortar; x.fillRect(0, 0, 512, 512);
    for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
      const k = 0.82 + r() * 0.3, t = (r() - 0.5) * 16;
      x.fillStyle = rgb(base[0] * k + t, base[1] * k + t * 0.5, base[2] * k);
      x.fillRect(i * tw + (j % 2 ? 128 : 0) + 6, j * th + 6, tw - 12, th - 12);
    }
    blotches(x, 512, 512, 70, 6, 40, 0.1, seed + 1);
    if (sooty) { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, rgb(20, 18, 16, 0.75)); g.addColorStop(1, rgb(20, 18, 16, 0.45)); x.fillStyle = g; x.fillRect(0, 0, 512, 512); }
    speckle(x, 512, 512, 16, seed + 2);
    return { canvas: c, abs: true };
  },
  brickYellow() { return GEN.brick([214, 188, 136], rgb(196, 188, 170), 71); },
  brickSoot() { return GEN.brick([214, 188, 136], rgb(150, 140, 124), 71, true); },
  brickRed() {
    const [c, x] = mk(1024, 512), r = rng(81), cols = 4, rows = 8, tw = 256, th = 64;
    x.fillStyle = rgb(176, 166, 152); x.fillRect(0, 0, 1024, 512);
    for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
      const k = 0.78 + r() * 0.36, t = (r() - 0.5) * 22;
      x.fillStyle = rgb(158 * k + t, 84 * k + t * 0.3, 62 * k);
      x.fillRect(i * tw + (j % 2 ? 128 : 0) + 4, j * th + 4, tw - 8, th - 8);
    }
    blotches(x, 1024, 512, 120, 6, 50, 0.08, 82);
    speckle(x, 1024, 512, 14, 83);
    return { canvas: c, abs: true };
  },
  concrete() { const [c, x] = mk(512, 512); x.fillStyle = rgb(236, 236, 236); x.fillRect(0, 0, 512, 512); blotches(x, 512, 512, 120, 10, 120, 0.07, 91); speckle(x, 512, 512, 14, 92); return { canvas: c }; },
  grass() { const [c, x] = mk(512, 512); x.fillStyle = rgb(232, 232, 232); x.fillRect(0, 0, 512, 512); blotches(x, 512, 512, 200, 8, 80, 0.12, 101); speckle(x, 512, 512, 26, 102); return { canvas: c }; },
  fabric() {
    const [c, x] = mk(256, 256), r = rng(111);
    x.fillStyle = rgb(232, 232, 232); x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 2) { x.fillStyle = rgb(0, 0, 0, 0.03 + r() * 0.05); x.fillRect(0, i, 256, 1); x.fillStyle = rgb(255, 255, 255, 0.04 + r() * 0.05); x.fillRect(i, 0, 1, 256); }
    speckle(x, 256, 256, 18, 112);
    return { canvas: c };
  },
  rug() {
    const [c, x] = mk(512, 512), r = rng(121);
    x.fillStyle = rgb(240, 240, 240); x.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 8; j++) { const g = x.createLinearGradient(0, j * 64, 0, j * 64 + 64); g.addColorStop(0, rgb(0, 0, 0, 0.16)); g.addColorStop(0.25, rgb(0, 0, 0, 0)); g.addColorStop(1, rgb(255, 255, 255, 0.05)); x.fillStyle = g; x.fillRect(0, j * 64, 512, 64); }
    for (let i = 0; i < 5000; i++) { x.strokeStyle = r() < 0.5 ? rgb(0, 0, 0, 0.05) : rgb(255, 255, 255, 0.1); x.lineWidth = 1; const px = r() * 512, py = r() * 512; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 8, py + 3 + r() * 7); x.stroke(); }
    return { canvas: c };
  },
  rugStripe() {
    const [c, x] = mk(512, 512);
    x.fillStyle = rgb(138, 146, 168); x.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 4; j++) { x.fillStyle = rgb(176, 138, 78); x.fillRect(0, j * 128 + 18, 512, 16); x.fillStyle = rgb(232, 228, 216); for (let i = 0; i < 8; i++) x.fillRect(i * 64 + 20, j * 128 + 60, 24, 14); x.fillStyle = rgb(110, 116, 140); x.fillRect(0, j * 128 + 96, 512, 10); }
    speckle(x, 512, 512, 20, 131);
    return { canvas: c, abs: true };
  },
  corrugated() {
    const [c, x] = mk(256, 64);
    for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(i * 32, 0, i * 32 + 32, 0); g.addColorStop(0, rgb(150, 150, 150)); g.addColorStop(0.5, rgb(255, 255, 255)); g.addColorStop(1, rgb(150, 150, 150)); x.fillStyle = g; x.fillRect(i * 32, 0, 32, 64); }
    return { canvas: c };
  },
  roofTile() {
    const [c, x] = mk(512, 512), r = rng(141);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = 0.8 + r() * 0.35; x.fillStyle = rgb(240 * k, 240 * k, 240 * k); x.fillRect(i * 64, j * 64, 64, 64); const g = x.createLinearGradient(i * 64, 0, i * 64 + 64, 0); g.addColorStop(0, rgb(0, 0, 0, 0.3)); g.addColorStop(0.5, rgb(255, 255, 255, 0.1)); g.addColorStop(1, rgb(0, 0, 0, 0.3)); x.fillStyle = g; x.fillRect(i * 64, j * 64, 64, 64); x.fillStyle = rgb(0, 0, 0, 0.3); x.fillRect(i * 64, j * 64, 64, 4); }
    return { canvas: c };
  },
  books() {
    const [c, x] = mk(512, 256), r = rng(151);
    x.fillStyle = rgb(40, 34, 30); x.fillRect(0, 0, 512, 256);
    const pal = [[150, 60, 50], [40, 60, 90], [200, 180, 130], [60, 90, 70], [230, 225, 215], [30, 30, 34], [170, 120, 60], [110, 40, 60], [90, 110, 140], [210, 150, 60]];
    let px = 0;
    while (px < 512) { const w = 10 + r() * 22, hh = 180 + r() * 70, col = pal[(r() * pal.length) | 0]; x.fillStyle = rgb(...col); x.fillRect(px + 0.5, 256 - hh, Math.min(w, 512 - px) - 1, hh); x.fillStyle = rgb(255, 255, 255, 0.25); x.fillRect(px + 2, 256 - hh * (0.5 + r() * 0.3), w - 4, 3 + r() * 14); px += w; }
    return { canvas: c, abs: true };
  },
  facade(base, mortar, seed) {
    const [c, x] = mk(512, 512), r = rng(seed);
    x.fillStyle = rgb(...base); x.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 40; j++) for (let i = 0; i < 12; i++) { x.fillStyle = rgb(0, 0, 0, r() * 0.12); x.fillRect(i * 43 + (j % 2 ? 21 : 0), j * 12.8, 41, 11); }
    // ett fönster per ruta
    x.fillStyle = rgb(236, 234, 228); x.fillRect(150, 150, 212, 250);
    x.fillStyle = rgb(52, 62, 74); x.fillRect(162, 162, 88, 226); x.fillRect(262, 162, 88, 226);
    x.fillStyle = rgb(200, 210, 220, 0.25); x.fillRect(162, 162, 88, 60); x.fillRect(262, 162, 88, 60);
    speckle(x, 512, 512, 10, seed + 1);
    return { canvas: c, abs: true };
  },
  facadeRed() { return GEN.facade([146, 84, 66], 0, 161); },
  facadeYellow() { return GEN.facade([214, 190, 136], 0, 171); },
  // Blommig tapet i matrummet: stora blommor och blad i grått, grönt och terrakotta.
  wallpaper() {
    const S = 1024, [c, x] = mk(S, S), r = rng(181);
    x.fillStyle = rgb(206, 201, 189); x.fillRect(0, 0, S, S);
    const wrap = (f) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); f(); x.restore(); } };
    const leaf = (px, py, len, wid, ang, col) => wrap(() => { x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.5, -wid, len, 0); x.quadraticCurveTo(len * 0.5, wid, 0, 0); x.fill(); x.strokeStyle = rgb(70, 78, 70, 0.5); x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(len, 0); x.stroke(); x.restore(); });
    const flower = (px, py, rad, petals, col, mid) => wrap(() => { x.save(); x.translate(px, py); for (let i = 0; i < petals; i++) { x.rotate((Math.PI * 2) / petals); x.fillStyle = col; x.beginPath(); x.ellipse(rad * 0.55, 0, rad * 0.55, rad * 0.36, 0, 0, 7); x.fill(); x.strokeStyle = rgb(90, 70, 60, 0.35); x.lineWidth = 1.2; x.stroke(); } x.fillStyle = mid; x.beginPath(); x.arc(0, 0, rad * 0.24, 0, 7); x.fill(); x.restore(); });
    const greens = [rgb(126, 136, 120), rgb(152, 158, 142), rgb(104, 118, 104), rgb(172, 174, 160)];
    for (let i = 0; i < 70; i++) { const px = r() * S, py = r() * S, ang = r() * 7; x.strokeStyle = rgb(84, 94, 84, 0.7); x.lineWidth = 2.5; wrap(() => { x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(ang) * 90, py + Math.sin(ang) * 90 + 40, px + Math.cos(ang) * 170, py + Math.sin(ang) * 170); x.stroke(); }); for (let k = 0; k < 4; k++) leaf(px + Math.cos(ang) * k * 42, py + Math.sin(ang) * k * 42, 60 + r() * 70, 14 + r() * 16, ang + (k % 2 ? 1 : -1) * (0.6 + r() * 0.5), greens[(r() * 4) | 0]); }
    for (let i = 0; i < 16; i++) flower(r() * S, r() * S, 60 + r() * 34, 6 + ((r() * 3) | 0), r() < 0.6 ? rgb(198 + r() * 20, 128 + r() * 30, 92 + r() * 20) : rgb(222, 178, 142), rgb(74, 64, 58));
    for (let i = 0; i < 14; i++) flower(r() * S, r() * S, 44 + r() * 26, 7, rgb(236, 232, 222), rgb(150, 150, 130));
    for (let i = 0; i < 40; i++) flower(r() * S, r() * S, 12 + r() * 8, 5, rgb(180, 190, 196), rgb(110, 110, 110));
    speckle(x, S, S, 6, 182);
    return { canvas: c, abs: true };
  },
};

// MELA: tuftad bomullsmatta i rutmönster, 8 × 8 rutor om 12 cm. Luggen är lika hög överallt, så rutorna
// skiljs bara av färgen. Kanterna mellan rutorna är mjuka och ojämna (upp till en knapp centimeter, som i
// Jotex bild av mattan), och luggen ger en kornig yta.
// bump är en höjdkarta över luggens tovor, så att ytan ser luddig ut i solljus.
function mela(dark, light, seed) {
  const S = 1024, [c, x] = mk(S, S), [cb, xb] = mk(S, S), r = rng(seed), cell = S / 8;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const D = hex(dark), L = hex(light);
  // vågor som går jämnt upp på bildens bredd, så att mönstret kan upprepas
  const waves = (n) => Array.from({ length: n }, () => ({ k: 1 + Math.floor(r() * 9), a: 1.4 + r() * 3.2, p: r() * 6.283, q: 1 + Math.floor(r() * 5), s: r() * 6.283 }));
  // varje våg räknas ut en gång per rad och kolumn (a längs kanten, b tvärs över), inte per bildpunkt
  const table = (w) => w.map((f) => { const a = new Float32Array(S), b = new Float32Array(S); for (let i = 0; i < S; i++) { a[i] = f.a * Math.sin((i * f.k * 6.283185) / S + f.p); b[i] = 0.6 + 0.4 * Math.sin((i * f.q * 6.283185) / S + f.s); } return [a, b]; });
  const wx = table(waves(5)), wy = table(waves(5));
  const wob = (w, t, o) => { let v = 0; for (const [a, b] of w) v += a[t] * b[o]; return v; };
  // luggens tovor: ett grovt brus som jämnas ut (rutor om 6 mm)
  const G = 128, tuft = new Float32Array(G * G);
  for (let i = 0; i < G * G; i++) tuft[i] = r();
  const tuftAt = (px, py) => { const fx = (px / S) * G, fy = (py / S) * G, x0 = Math.floor(fx) % G, y0 = Math.floor(fy) % G, x1 = (x0 + 1) % G, y1 = (y0 + 1) % G, u = fx - Math.floor(fx), v = fy - Math.floor(fy); return (tuft[y0 * G + x0] * (1 - u) + tuft[y0 * G + x1] * u) * (1 - v) + (tuft[y1 * G + x0] * (1 - u) + tuft[y1 * G + x1] * u) * v; };
  const im = x.createImageData(S, S), d = im.data, ib = xb.createImageData(S, S), e = ib.data;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = px + wob(wx, py, px) + (r() - 0.5) * 3.2, v = py + wob(wy, px, py) + (r() - 0.5) * 3.2;
    const cu = ((u % S) + S) % S / cell, cv = ((v % S) + S) % S / cell;
    const isDark = (Math.floor(cu) + Math.floor(cv)) % 2 === 0;
    // garnerna blandas en aning just i kanten mellan två rutor
    const eu = Math.abs(cu - Math.round(cu)) * cell, ev = Math.abs(cv - Math.round(cv)) * cell, edge = Math.min(eu, ev);
    const base = isDark ? D : L, other = isDark ? L : D, m = edge < 1.5 ? 0.35 * (1 - edge / 1.5) : 0;
    const t = tuftAt(px, py), n = r() - 0.5, sh = 0.87 + t * 0.2 + n * 0.14;
    const o = (py * S + px) * 4;
    for (let k = 0; k < 3; k++) d[o + k] = Math.max(0, Math.min(255, (base[k] * (1 - m) + other[k] * m) * sh));
    d[o + 3] = 255;
    const hgt = Math.max(0, Math.min(255, (0.5 + (t - 0.5) * 0.9 + n * 0.3) * 255));
    e[o] = e[o + 1] = e[o + 2] = hgt; e[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); xb.putImageData(ib, 0, 0);
  // enstaka garnslingor
  for (let i = 0; i < 9000; i++) { const px = r() * S, py = r() * S, a = r() * 6.283, len = 3 + r() * 5; x.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke(); }
  return { canvas: c, abs: true, bump: cb };
}

// Soffans tyger: en gråskala kring vitt som färgas av materialet, och en höjdkarta. Alla går att upprepa.
// cord: manchester med 16 ränder över bilden. chenille: mjukt och melerat. boucle: knottrigt. weave: slät väv.
function cloth(kind, seed) {
  const S = 512, [c, x] = mk(S, S), [cb, xb] = mk(S, S), r = rng(seed);
  const im = x.createImageData(S, S), d = im.data, ib = xb.createImageData(S, S), e = ib.data;
  // mjukt brus som går runt kanterna: slumpvärden i ett rutnät, utjämnade mellan rutorna
  const field = (G) => { const a = new Float32Array(G * G); for (let i = 0; i < G * G; i++) a[i] = r(); return (px, py) => { const fx = (px / S) * G, fy = (py / S) * G, x0 = Math.floor(fx) % G, y0 = Math.floor(fy) % G, x1 = (x0 + 1) % G, y1 = (y0 + 1) % G, u = fx - Math.floor(fx), v = fy - Math.floor(fy), su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return (a[y0 * G + x0] * (1 - su) + a[y0 * G + x1] * su) * (1 - sv) + (a[y1 * G + x0] * (1 - su) + a[y1 * G + x1] * su) * sv; }; };
  const coarse = field(32), mid = field(128), fine = field(256);
  let sum = 0;
  const ribs = Array.from({ length: 16 }, () => r()), warp = Array.from({ length: 128 }, () => r()), weft = Array.from({ length: 128 }, () => r());
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const n = r() - 0.5;
    let g, h;
    if (kind === 'cord') {
      // ränderna går längs u. Mellan dem en smal, mörk fåra. Luggen är luddig och lite olika från rand till rand.
      const t = ((py + (coarse(px, py) - 0.5) * 3) / S) * 16, k = ((Math.floor(t) % 16) + 16) % 16, f = t - Math.floor(t);
      const prof = Math.pow(Math.sin(Math.PI * f), 0.55);
      g = 0.74 + 0.22 * prof + (ribs[k] - 0.5) * 0.04 + n * 0.07 + (fine(px * 3, py) - 0.5) * 0.06;
      h = prof * 0.9 + n * 0.08;
    } else if (kind === 'chenille') {
      const m = mid(px, py) - 0.5, f = fine(px, py) - 0.5;
      g = 0.9 + m * 0.13 + f * 0.1 + n * 0.09 + (coarse(px, py) - 0.5) * 0.03;
      h = 0.5 + m * 0.7 + f * 0.5 + n * 0.2;
    } else if (kind === 'boucle') {
      const m = mid(px, py), f = fine(px, py) - 0.5, knot = Math.pow(m, 1.6);
      g = 0.8 + knot * 0.22 + f * 0.06 + n * 0.05;
      h = knot + f * 0.25;
    } else {
      // slät väv: trådar om 4 bildpunkter som går över och under varandra, med lite olika ton
      const i = Math.floor(px / 4) % 128, j = Math.floor(py / 4) % 128, over = (i + j) % 2 === 0;
      const tone = over ? warp[i] : weft[j], edge = Math.min((over ? px : py) % 4, 3 - ((over ? px : py) % 4)) / 1.5;
      g = 0.86 + (tone - 0.5) * 0.14 + edge * 0.05 + n * 0.05;
      h = (over ? 0.65 : 0.35) + edge * 0.2 + n * 0.1;
    }
    const o = (py * S + px) * 4, v = Math.max(0, Math.min(255, g * 255)), hv = Math.max(0, Math.min(255, h * 255));
    d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255;
    e[o] = e[o + 1] = e[o + 2] = hv; e[o + 3] = 255;
    sum += Math.pow(Math.round(v) / 255, 2.2);
  }
  x.putImageData(im, 0, 0); xb.putImageData(ib, 0, 0);
  // gain: mönstret är i snitt mörkare än vitt. Materialets färg höjs lika mycket, så att tyget i snitt får sin färg.
  return { canvas: c, bump: cb, gain: (S * S) / sum };
}
// Fanér och massivt trä till möbler (gråskala som färgas av materialet): lameller om 9–14 cm med ådring
// längs v, fladder (katedralmönster) i en del av dem, märgstrålar och enstaka små kvistar. 0,4 × 1,2 m.
GEN.veneer = () => {
  const W = 512, H = 1024, [c, x] = mk(W, H), r = rng(41), staves = [];
  for (let u = 0; u < W;) { let sw = 115 + r() * 65; if (W - u - sw < 100) sw = W - u; staves.push([u, sw]); u += sw; }
  x.fillStyle = rgb(240, 240, 240); x.fillRect(0, 0, W, H);
  for (const [u0, sw] of staves) {
    const k = 0.93 + r() * 0.09;
    x.save(); x.beginPath(); x.rect(u0, 0, sw, H); x.clip();
    x.fillStyle = rgb(240 * k, 240 * k, 240 * k); x.fillRect(u0, 0, sw, H);
    // raka årsringar
    for (let i = 0; i < sw * 0.55; i++) {
      const gx = u0 + r() * sw, wob = (r() - 0.5) * 14, dark = r() < 0.7;
      x.strokeStyle = dark ? rgb(110, 110, 110, 0.05 + r() * 0.09) : rgb(255, 255, 255, 0.08);
      x.lineWidth = 0.5 + r() * 1.6; x.beginPath(); x.moveTo(gx, 0); x.bezierCurveTo(gx + wob, H / 3, gx - wob, (2 * H) / 3, gx, H); x.stroke();
    }
    // fladder: kapslade bågar kring en mittlinje, ritade tre gånger så att mönstret går runt i v
    if (r() < 0.6) {
      const cx = u0 + sw * (0.3 + r() * 0.4), ya = r() * H, sp = 5 + r() * 4;
      for (const oy of [-H, 0, H]) for (let j = 1; j <= 9; j++) {
        const dx = j * sp, top = ya + oy - j * sp * 5, len = 260 + j * 30;
        x.strokeStyle = rgb(100, 100, 100, 0.06 + r() * 0.06); x.lineWidth = 1 + r() * 1.4; x.beginPath();
        x.moveTo(cx - dx, top + len); x.bezierCurveTo(cx - dx, top + len * 0.35, cx - dx * 0.25, top, cx, top);
        x.bezierCurveTo(cx + dx * 0.25, top, cx + dx, top + len * 0.35, cx + dx, top + len); x.stroke();
      }
    }
    // märgstrålar: korta ljusa fläckar längs ådringen
    for (let i = 0; i < sw * 0.25; i++) {
      const fx = u0 + r() * sw, fy = r() * H;
      x.fillStyle = rgb(255, 255, 255, 0.05 + r() * 0.07);
      for (const oy of [-H, 0, H]) { x.beginPath(); x.ellipse(fx, fy + oy, 0.8 + r() * 1.5, 5 + r() * 14, 0, 0, 7); x.fill(); }
    }
    // enstaka små kvistar
    if (r() < 0.3) {
      const kx = u0 + 15 + r() * (sw - 30), ky = r() * H;
      for (const oy of [-H, 0, H]) {
        x.fillStyle = rgb(70, 70, 70, 0.4); x.beginPath(); x.ellipse(kx, ky + oy, 2 + r() * 2.5, 3 + r() * 3, 0, 0, 7); x.fill();
        x.strokeStyle = rgb(100, 100, 100, 0.12); x.lineWidth = 1; x.beginPath(); x.ellipse(kx, ky + oy, 7 + r() * 3, 16 + r() * 8, 0, 0, 7); x.stroke();
      }
    }
    x.restore();
    // limfogen mellan lamellerna
    x.fillStyle = rgb(120, 120, 120, 0.18); x.fillRect(u0, 0, 1, H);
  }
  speckle(x, W, H, 5, 43);
  // gain: materialets färg blir trädets medelfärg (samma som för tygerna)
  const d = x.getImageData(0, 0, W, H).data; let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += Math.pow(d[i] / 255, 2.2);
  return { canvas: c, gain: (W * H) / sum };
};
GEN.clothCord = () => cloth('cord', 301);
GEN.clothChenille = () => cloth('chenille', 302);
GEN.clothBoucle = () => cloth('boucle', 303);
GEN.clothWeave = () => cloth('weave', 304);

// Mönstrad matta (kit.js): 'rugpat|typ|färg,färg|n|bredd|djup'. Mönstret täcker mattan en gång.
// stripes: n ränder över bredden. checks: n rutor över bredden. border: bård n cm bred (andra färgen), tunn linje i den tredje.
function rugPattern(type, cols, n, w, d) {
  const s = 1024 / Math.max(w, d), W = Math.max(64, Math.round(w * s)), H = Math.max(64, Math.round(d * s)), [c, x] = mk(W, H);
  x.fillStyle = cols[0]; x.fillRect(0, 0, W, H);
  if (type === 'stripes') { const sw = W / n; for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(Math.round(i * sw), 0, Math.ceil(sw) + 1, H); } }
  else if (type === 'checks') { const cw = W / n, m = Math.max(1, Math.round(H / cw)), ch = H / m; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { x.fillStyle = cols[(i + j) % cols.length]; x.fillRect(Math.round(i * cw), Math.round(j * ch), Math.ceil(cw) + 1, Math.ceil(ch) + 1); } }
  else if (type === 'border') {
    const bw = (n / 100) * s;
    x.fillStyle = cols[1] ?? cols[0]; x.fillRect(0, 0, W, H);
    x.fillStyle = cols[0]; x.fillRect(bw, bw, W - 2 * bw, H - 2 * bw);
    if (cols[2]) { x.strokeStyle = cols[2]; x.lineWidth = Math.max(2, s * 0.015); x.strokeRect(bw * 1.4, bw * 1.4, W - 2.8 * bw, H - 2.8 * bw); }
  }
  // garnet: brus och korta fibrer
  const r = rng(91);
  for (let i = 0; i < W * H * 0.004; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)'; x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
  speckle(x, W, H, 14, 92);
  return { canvas: c, abs: true };
}

const cache = new Map();
export function makeTexture(name) {
  if (name.startsWith('rugpat|') && !cache.has(name)) { const [, type, cols, n, w, d] = name.split('|'); cache.set(name, rugPattern(type, cols.split(','), +n, +w, +d)); }
  if (!cache.has(name)) {
    const m = name.startsWith('mela_') ? MELA.find((q) => q.id === name.slice(5)) : null;
    cache.set(name, m ? mela(m.dark, m.light, 200 + Number(m.id)) : GEN[name] ? GEN[name]() : null);
  }
  return cache.get(name);
}
