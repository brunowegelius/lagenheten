// sun.js — solens läge och himlens ljus. Ren matematik, inget three.js.
// Ljus räknas i enheten B: ljusheten hos en vit matt yta. B = 1 motsvarar ungefär 100 000 lux.
import { skyDir, LAT, LON } from './plan.js';

const RAD = Math.PI / 180;

// Sommartid i Sverige: sista söndagen i mars 01.00 UTC till sista söndagen i oktober 01.00 UTC.
function lastSunday(year, month) {
  const d = new Date(Date.UTC(year, month + 1, 0, 1));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.getTime();
}
export function utcOffsetHours(year, month, day, hour) {
  const t = Date.UTC(year, month, day, hour) - 3600e3;
  return t >= lastSunday(year, 2) && t < lastSunday(year, 9) ? 2 : 1;
}

// Dag på året (1–365) → månad (0–11) och dag.
export function dayToDate(year, dayOfYear) {
  const d = new Date(Date.UTC(year, 0, dayOfYear));
  return { month: d.getUTCMonth(), day: d.getUTCDate() };
}

// Solens azimut (medurs från norr) och höjd i grader, för svensk klocktid.
export function sunPosition(year, dayOfYear, hours, lat = LAT, lon = LON) {
  const { month, day } = dayToDate(year, dayOfYear);
  const off = utcOffsetHours(year, month, day, Math.floor(hours));
  const ms = Date.UTC(year, month, day) + (hours - off) * 3600e3;
  const d = (ms - Date.UTC(2000, 0, 1, 12)) / 86400e3;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = 18.697374558 + 24.06570982441908 * d;
  const ha = ((gmst * 15 + lon) * RAD) - ra;
  const la = lat * RAD;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  return { az: ((az / RAD) % 360 + 360) % 360, el: el / RAD };
}

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const SKY_NA = 64, SKY_NE = 32;   // himlens tabell: azimut × höjd (−90° … 90°)

export function skyCell(dx, dy, dz) {
  const el = Math.asin(Math.max(-1, Math.min(1, dy)));
  let a = Math.atan2(dz, dx); if (a < 0) a += 2 * Math.PI;
  const i = Math.min(SKY_NA - 1, Math.floor((a / (2 * Math.PI)) * SKY_NA));
  const j = Math.min(SKY_NE - 1, Math.floor(((el + Math.PI / 2) / Math.PI) * SKY_NE));
  return j * SKY_NA + i;
}

// Ljuset för en given tid. weather: 'sol' eller 'mulet'.
export function lighting(az, el, weather = 'sol') {
  const sunDir = skyDir(az, el);
  const s = Math.sin(Math.max(el, 0.4) * RAD);
  const clear = weather !== 'mulet';
  // Solens ljus vinkelrätt mot strålarna.
  let sunE = el > -0.3 ? Math.exp(-0.21 / s) * sstep(-0.3, 1.5, el) : 0;
  let sunCol = [Math.exp(-0.1 / s), Math.exp(-0.14 / s), Math.exp(-0.22 / s)];
  const l0 = lum(sunCol) || 1;
  sunCol = sunCol.map((c) => c / l0);
  // Himlens ljus på en vågrät yta.
  let skyE = el >= 0 ? 0.006 + 0.14 * Math.pow(Math.sin(el * RAD), 0.7) : Math.max(3e-9, 0.006 * Math.pow(10, el / 2.2));
  if (!clear) {
    skyE = el >= 0 ? 0.3 * (sunE * Math.sin(el * RAD) + skyE) + 0.003 : skyE * 0.5;
    sunE = 0;
  }
  const night = sstep(-9, -2, el);         // 0 natt, 1 dag
  const low = 1 - sstep(0, 14, el);        // 1 när solen står lågt
  const zen = clear ? mix([0.1, 0.13, 0.3], [0.5, 0.68, 1.0], night) : [0.82, 0.88, 1.0];
  const hor = clear ? mix([0.18, 0.2, 0.34], [0.86, 0.92, 1.0], night) : [0.95, 0.97, 1.0];
  const glow = [1.0, 0.62, 0.32];
  const shape = (dx, dy, dz) => {
    const up = Math.max(0, dy);
    if (!clear) { const k = (1 + 2 * up) / 3; return [hor[0] * k, hor[1] * k, hor[2] * k]; }
    const h = Math.pow(1 - up, 3);
    let c = mix(zen, hor, h);
    const k = 0.8 + 0.7 * h;
    c = [c[0] * k, c[1] * k, c[2] * k];
    const cg = Math.max(-1, Math.min(1, dx * sunDir[0] + dy * sunDir[1] + dz * sunDir[2]));
    const gam = Math.acos(cg);
    const circ = Math.exp(-gam / 0.3) * (el > -6 ? 1 : 0);
    const warm = low * night * Math.exp(-gam / 0.9) * h;
    return [c[0] + circ * 1.2 + glow[0] * warm * 2.2, c[1] + circ * 1.1 + glow[1] * warm * 2.2, c[2] + circ * 0.9 + glow[2] * warm * 2.2];
  };
  // Skala formen så att ljuset på en vågrät yta blir skyE.
  let sum = 0, wsum = 0;
  for (let j = 0; j < 24; j++) for (let i = 0; i < 48; i++) {
    const e2 = ((j + 0.5) / 24) * (Math.PI / 2), a2 = ((i + 0.5) / 48) * 2 * Math.PI;
    const w = Math.cos(e2) * Math.sin(e2);
    sum += lum(shape(Math.cos(e2) * Math.cos(a2), Math.sin(e2), Math.cos(e2) * Math.sin(a2))) * w; wsum += w;
  }
  const scale = skyE / (sum / wsum || 1);
  const ground = [0.3, 0.32, 0.28];
  const sky = (dx, dy, dz) => {
    if (dy < 0) { const c = shape(dx, 0, dz); const k = scale * 0.35; return [c[0] * k * ground[0] * 2.5, c[1] * k * ground[1] * 2.5, c[2] * k * ground[2] * 2.5]; }
    const c = shape(dx, dy, dz); return [c[0] * scale, c[1] * scale, c[2] * scale];
  };
  const table = new Float32Array(SKY_NA * SKY_NE * 3);
  for (let j = 0; j < SKY_NE; j++) for (let i = 0; i < SKY_NA; i++) {
    const e2 = ((j + 0.5) / SKY_NE) * Math.PI - Math.PI / 2, a2 = ((i + 0.5) / SKY_NA) * 2 * Math.PI;
    const c = sky(Math.cos(e2) * Math.cos(a2), Math.sin(e2), Math.cos(e2) * Math.sin(a2));
    table.set(c, (j * SKY_NA + i) * 3);
  }
  return {
    az, el, weather, sunDir,
    sunB: [sunCol[0] * sunE, sunCol[1] * sunE, sunCol[2] * sunE],
    sunE, skyE, sky, table,
    // ljusheten hos en vit vågrät yta utomhus
    outdoor: skyE + sunE * Math.sin(Math.max(el, 0) * RAD),
  };
}
