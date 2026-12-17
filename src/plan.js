// plan.js — lägenhetens mått i meter.
// x går åt höger i planritningen (mot gaveln), z nedåt (mot balkongen), y uppåt.
// Origo är kökets inre hörn uppe till vänster. Måtten är uppmätta i ritningen
// (151 bildpunkter per meter) och redovisas i underlag/MODELL.md.

export const H = 2.5;          // takhöjd
export const H_BATH = 2.4;     // badrummets undertak
export const T_OUT = 0.37;     // ytterväggens tjocklek
export const DOOR_H = 2.07;    // dörrhål
export const WIN_Y0 = 0.84;    // fönstrens bröstning
export const WIN_Y1 = 2.26;    // fönstrens överkant
export const EYE = 1.5;        // ögonhöjd när man går (går att ändra i appen)

export const X = {
  w: 0, bathE0: 3.884, bathE1: 4.023, matE: 6.546, bed1W: 6.679, e: 10.685,
  hallW: 0.507, stair: 0.222, wardW: 1.858, stub: 4.712, livW: 4.831, bed2W0: 7.5, bed2W1: 7.672,
  pier: 10.18,
};
export const Z = {
  n: 0, bay: -0.464, divN: 2.04, divS: 2.172, pier: 3.265, bearN: 3.848, bearS: 4.113,
  stubN: 4.947, ward: 5.166, niche: 5.45, hallS: 5.768, bed2S0: 6.841, bed2S1: 7.0, s: 11.212,
};

// Burspråkets fyra inre hörn.
export const BAY = [[4.294, 0], [4.705, -0.464], [5.722, -0.464], [6.185, 0]];

// Öppningar. a och b är lägen längs väggen (x eller z), y0 och y1 höjder.
export const OPEN = {
  bathDoor: { a: 2.855, b: 3.595, y0: 0, y1: DOOR_H },
  matrum: { a: 4.679, b: 5.871, y0: 0, y1: 2.1 },
  bed1Door: { a: 6.705, b: 7.445, y0: 0, y1: DOOR_H },
  bed2Door: { a: 5.114, b: 5.854, y0: 0, y1: DOOR_H },
  entrance: { a: 4.23, b: 5.06, y0: 0, y1: 2.1 },
  kitchenWin: { a: 1.685, b: 3.358, y0: WIN_Y0, y1: WIN_Y1 },
  bed1Win: { a: 1.258, b: 2.642, y0: WIN_Y0, y1: WIN_Y1 },
  bed2Win: { a: 4.801, b: 6.04, y0: WIN_Y0, y1: WIN_Y1 },
  livEastWin: { a: 8.351, b: 9.576, y0: WIN_Y0, y1: WIN_Y1 },
  livSouthWin: { a: 5.586, b: 6.546, y0: WIN_Y0, y1: WIN_Y1 },
  balconyDoor: { a: 6.636, b: 7.6, y0: 0.06, y1: WIN_Y1 },
};

export const BALCONY = { x0: 5.321, x1: 9.116, z0: Z.s + T_OUT, z1: 13.12, floor: -0.05, rail: 1.08 };

// Öppna spisen.
export const FIRE = {
  col: { x: 7.36, z: 7.1, r: 0.35 },        // murstocken (rundad pelare)
  x0: 7.268, x1: 8.07,                      // eldstadens öppning
  cheek: 8.341,                             // östra vangens utsida
  back: 7.152, front: 7.6, rim: 7.781,      // bakvägg, vangens framkant, kupans framkant
  hearthY: 0.28, rimY: 0.98,                // härdens höjd, kupans underkant
  plate: { x0: 6.5, x1: 8.52, z0: 6.76, z1: 8.3 },  // stengolvet framför
};

// Rum: namn, golvytor (x0, z0, x1, z1), golvmaterial och läggriktning.
export const ROOMS = [
  { id: 'kok', name: 'Kök', rects: [[0, 0, X.bathE1, Z.divN]], floor: 'oak', dir: 'ew', h: H },
  { id: 'matrum', name: 'Matrum', rects: [[X.bathE1, 0, X.matE, Z.bearN]], floor: 'oak', dir: 'ew', h: H },
  { id: 'bad', name: 'Badrum', rects: [[0, Z.divS, X.bathE0, Z.bearN]], floor: 'bathFloor', dir: 'ew', h: H_BATH },
  { id: 'sov1', name: 'Sovrum 1', rects: [[X.bed1W, 0, X.e, Z.pier], [X.bed1W, Z.pier, X.pier, Z.bearN]], floor: 'oak', dir: 'ew', h: H },
  { id: 'hall', name: 'Hall', rects: [[X.hallW, Z.bearS, X.livW, Z.ward], [X.hallW, Z.ward, X.wardW, Z.niche]], floor: 'oak', dir: 'ew', h: H },
  { id: 'vardagsrum', name: 'Vardagsrum', rects: [[X.livW, Z.bearS, X.bed2W0, Z.bed2S1], [X.livW, Z.bed2S1, X.e, Z.s]], floor: 'oak', dir: 'ns', h: H },
  { id: 'sov2', name: 'Sovrum 2', rects: [[X.bed2W1, Z.bearS, X.e, Z.bed2S0]], floor: 'oak', dir: 'ew', h: H },
  { id: 'balkong', name: 'Balkong', rects: [[BALCONY.x0, BALCONY.z0, BALCONY.x1, BALCONY.z1]], floor: 'balconyFloor', dir: 'ew', h: 2.8, outside: true },
];

// Golv i dörröppningarna (hör inte till något rum).
export const THRESHOLDS = [
  { rect: [OPEN.bathDoor.a, Z.bearN, OPEN.bathDoor.b, Z.bearS], floor: 'oakTrim' },
  { rect: [OPEN.matrum.a, Z.bearN, OPEN.matrum.b, Z.bearS], floor: 'oak', dir: 'ew' },
  { rect: [OPEN.bed1Door.a, Z.bearN, OPEN.bed1Door.b, Z.bearS], floor: 'oak', dir: 'ew' },
  { rect: [X.bed2W0, OPEN.bed2Door.a, X.bed2W1, OPEN.bed2Door.b], floor: 'oak', dir: 'ew' },
  { rect: [X.stair, OPEN.entrance.a, X.hallW, OPEN.entrance.b], floor: 'hallStone' },
];

// Stengolvet innanför ytterdörren.
export const ENTRY_STONE = [X.hallW, Z.bearS, X.wardW, Z.niche];

// Garderober (inbyggda): x0, z0, x1, z1, höjd.
export const WARDROBES = {
  hall: { x0: X.wardW, z0: Z.ward, x1: X.stub, z1: Z.hallS, n: 5 },
  bed1: { x0: 7.63, z0: 3.268, x1: X.pier, z1: Z.bearN, n: 4 },
};

export function inRect(r, x, z) { return x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]; }

// Vilket rum en punkt ligger i (id), eller null.
export function roomAt(x, z) {
  for (const r of ROOMS) for (const q of r.rects) if (inRect(q, x, z)) return r;
  // burspråket hör till matrummet
  if (z < 0 && z > Z.bay - 0.01 && x > BAY[0][0] && x < BAY[3][0]) return ROOMS[1];
  return null;
}

export function roomArea(r) { return r.rects.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0); }

// Väderstreck: ritningens uppåt (−z) pekar mot azimut 327°, höger (+x) mot 57°.
export const AZ_X = 57;
export const LAT = 62, LON = 17;          // ungefärligt läge i hela grader (räcker till solens gång)

// Riktning mot en punkt på himlen (azimut medurs från norr, höjd över horisonten), i modellens koordinater.
export function skyDir(azDeg, elDeg) {
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  const ch = Math.cos(el);
  return [ch * Math.cos(az - (AZ_X * Math.PI) / 180), Math.sin(el), -ch * Math.cos(az + ((90 - AZ_X) * Math.PI) / 180)];
}
