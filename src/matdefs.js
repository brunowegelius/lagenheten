// matdefs.js — materialen som ren data. c: färg (sRGB), r: råhet, m: metall,
// tex: mönster ur textures.js, ts: mönstrets storlek i meter, ext: används utomhus.
export const MATS = {
  // väggar och tak
  wallWhite: { c: '#ebe7df', r: 0.93 },
  wallKitchen: { c: '#cfd0cc', r: 0.93 },
  wallBeige: { c: '#cdbfa6', r: 0.93 },
  wallGreen: { c: '#b6baa7', r: 0.93 },
  wallpaper: { c: '#b4ada0', r: 0.9, tex: 'wallpaper', ts: [1.06, 1.06] },
  ceiling: { c: '#f1f0ec', r: 0.95, tex: 'ceiling', ts: [1.2, 1.2] },
  ceilingBath: { c: '#f1f1ee', r: 0.9 },
  wallCut: { c: '#d9d6cf', r: 0.95 },
  planWall: { c: '#121211', r: 1 },
  planPaper: { c: '#ffffff', r: 1 },
  // golv
  oak: { c: '#cbb695', r: 0.5, tex: 'oak', ts: [2.96, 4.4], env: 0.5 },
  oakTrim: { c: '#b58d58', r: 0.45, tex: 'woodPlain', ts: [0.4, 1.2] },
  hallStone: { c: '#a8a49b', r: 0.55, tex: 'stone', ts: [1.2, 0.6], env: 0.4 },
  bathFloor: { c: '#8e8c88', r: 0.45, tex: 'bathFloor', ts: [0.6, 0.6], env: 0.5 },
  bathTile: { c: '#9a9894', r: 0.3, tex: 'bathTile', ts: [1.2, 0.6], env: 0.6 },
  subway: { c: '#e8e8e4', r: 0.22, tex: 'subway', ts: [0.4, 0.4], env: 0.6 },
  // snickerier
  paint: { c: '#f0efea', r: 0.45, env: 0.3 },
  cabinetGrey: { c: '#c6c7c3', r: 0.4, env: 0.35 },
  cabinetWhite: { c: '#e9e6df', r: 0.45, env: 0.3 },
  worktop: { c: '#ccb99b', r: 0.45, tex: 'worktop', ts: [0.64, 1.2], env: 0.4 },
  doorWood: { c: '#b08a62', r: 0.45, tex: 'woodPlain', ts: [0.9, 2.1], env: 0.3 },
  // kök och bad
  steel: { c: '#b5b6b7', r: 0.32, m: 1, env: 1 },
  blackGlass: { c: '#0c0c0d', r: 0.06, env: 1 },
  fridge: { c: '#38393b', r: 0.36, m: 0.85, env: 0.9 },
  handle: { c: '#1a1a1a', r: 0.5 },
  ceramic: { c: '#f3f3f0', r: 0.12, env: 0.8 },
  chrome: { c: '#d8d9da', r: 0.12, m: 1, env: 1 },
  mirror: { c: '#dfe3e5', r: 0.02, m: 1, env: 1 },
  rubber: { c: '#2a2a2b', r: 0.8 },
  // öppen spis
  brickYellow: { c: '#c6ad7d', r: 0.92, tex: 'brickYellow', ts: [0.52, 0.3] },
  soot: { c: '#3a342f', r: 0.95, tex: 'brickSoot', ts: [0.52, 0.3] },
  plaster: { c: '#eeebe5', r: 0.92 },
  iron: { c: '#161616', r: 0.6, m: 0.6 },
  hearthStone: { c: '#b1ada4', r: 0.6, tex: 'stone', ts: [1.2, 0.6] },
  radiator: { c: '#edece8', r: 0.38, env: 0.3 },
  // lampor
  lampGlass: { c: '#fff6e6', r: 0.4, emit: true },
  lampWood: { c: '#d8b888', r: 0.6, emit: true, glow: 0.35 },
  spot: { c: '#fff3dc', r: 0.4, emit: true },
  spotBath: { c: '#fff3dc', r: 0.4, emit: true },
  cord: { c: '#e8e8e6', r: 0.6 },
  // möbler
  fabricGrey: { c: '#a59f96', r: 0.97, tex: 'fabric', ts: [0.3, 0.3] },
  fabricLight: { c: '#d6d0c4', r: 0.97, tex: 'fabric', ts: [0.3, 0.3] },
  fabricGreen: { c: '#4f5a44', r: 0.97, tex: 'fabric', ts: [0.3, 0.3] },
  rug: { c: '#e3dfd6', r: 1, tex: 'rug', ts: [0.6, 0.6] },
  rugGrey: { c: '#a9a59c', r: 1, tex: 'fabric', ts: [0.25, 0.25] },
  rugBlue: { c: '#8088a0', r: 1, tex: 'rugStripe', ts: [0.8, 0.8] },
  woodLight: { c: '#d8c6a6', r: 0.5, tex: 'woodPlain', ts: [0.5, 1.4], env: 0.3 },
  woodOak: { c: '#b78c59', r: 0.5, tex: 'woodPlain', ts: [0.5, 1.4], env: 0.3 },
  woodDark: { c: '#4a3628', r: 0.5, tex: 'woodPlain', ts: [0.5, 1.4], env: 0.3 },
  lacquer: { c: '#ecebe7', r: 0.3, env: 0.4 },
  black: { c: '#151516', r: 0.4, env: 0.5 },
  screen: { c: '#08090a', r: 0.08, env: 1 },
  linen: { c: '#e1d5c4', r: 0.97, tex: 'fabric', ts: [0.4, 0.4] },
  mattress: { c: '#efede7', r: 0.97 },
  leather: { c: '#b78954', r: 0.6 },
  plant: { c: '#44663a', r: 0.8 },
  pot: { c: '#e7e5df', r: 0.6 },
  books: { c: '#7d6a5a', r: 0.8, tex: 'books', ts: [0.6, 0.26] },
  tableGlass: { c: '#cfd8d8', r: 0.05, env: 1 },
  glass: { c: '#0a1218', r: 0.05 },        // ritas genomskinligt i world.js
  custom: { c: '#bdb8ae', r: 0.7 },
  // utomhus
  brickRed: { c: '#8c4a37', r: 0.92, tex: 'brickRed', ts: [1.04, 0.6], ext: true },
  concrete: { c: '#a5a29a', r: 0.92, tex: 'concrete', ts: [1.5, 1.5], ext: true },
  corrugated: { c: '#b4b6b8', r: 0.55, tex: 'corrugated', ts: [0.24, 0.24], ext: true },
  balconyFloor: { c: '#7b7974', r: 0.92, tex: 'concrete', ts: [1.5, 1.5], ext: true },
  railWhite: { c: '#e6e6e3', r: 0.5, ext: true },
  roofTile: { c: '#86452f', r: 0.9, tex: 'roofTile', ts: [1.2, 1.2], ext: true },
  grass: { c: '#5d7340', r: 1, tex: 'grass', ts: [6, 6], ext: true },
  asphalt: { c: '#55565a', r: 0.95, tex: 'concrete', ts: [4, 4], ext: true },
  facadeRed: { c: '#84503f', r: 0.9, tex: 'facadeRed', ts: [3, 2.9], ext: true },
  facadeYellow: { c: '#d2bb86', r: 0.9, tex: 'facadeYellow', ts: [3, 2.9], ext: true },
  houseWhite: { c: '#dedbd2', r: 0.9, ext: true },
  foliage: { c: '#4d6a39', r: 1, ext: true },
  foliageLight: { c: '#73873c', r: 1, ext: true },
  foliageDark: { c: '#34503a', r: 1, ext: true },
  trunk: { c: '#5b4a3a', r: 1, ext: true },
  water: { c: '#6f8698', r: 0.2, ext: true },
  farLand: { c: '#556752', r: 1, ext: true },
};

// Klädslar till IKEA JÄTTEBO (alla som såldes 2026-12-16). Färgerna är avlästa ur IKEA:s produktbilder.
// Samsala är manchester med breda ränder, Johanneshov ett mjukt melerat tyg, Axvall bouclé och Tonerud en slät väv.
// fuzz: hur mycket tyget ljusnar i släpljus (fibrerna fångar ljuset), bump: höjdkartans styrka.
export const CLOTH = {
  cord: { tex: 'clothCord', ts: [0.176, 0.176], bump: 2.2, fuzz: 0.9 },        // 16 ränder om 1,1 cm
  chenille: { tex: 'clothChenille', ts: [0.2, 0.2], bump: 0.9, fuzz: 1.3 },
  boucle: { tex: 'clothBoucle', ts: [0.24, 0.24], bump: 1.8, fuzz: 0.6 },
  weave: { tex: 'clothWeave', ts: [0.16, 0.16], bump: 0.7, fuzz: 0.35 },
};
export const JATTEBO_COVERS = [
  { id: 'johanneshov-morkgron', name: 'Johanneshov mörkgrön', c: '#46553e', cloth: 'chenille' },
  { id: 'johanneshov-brun-beige', name: 'Johanneshov brun-beige', c: '#b3aa96', cloth: 'chenille' },
  { id: 'samsala-morkbrun', name: 'Samsala mörkbrun (manchester)', c: '#594332', cloth: 'cord' },
  { id: 'samsala-brunrod', name: 'Samsala brunröd (manchester)', c: '#89483e', cloth: 'cord' },
  { id: 'samsala-gulbrun', name: 'Samsala gulbrun (manchester)', c: '#a97824', cloth: 'cord' },
  { id: 'samsala-grabeige', name: 'Samsala gråbeige (manchester)', c: '#bbaea1', cloth: 'cord' },
  { id: 'samsala-mork-gul-gron', name: 'Samsala mörk gul-grön (manchester)', c: '#6a6e53', cloth: 'cord' },
  { id: 'samsala-morkbla', name: 'Samsala mörkblå (manchester)', c: '#3f586d', cloth: 'cord' },
  { id: 'axvall-off-white', name: 'Axvall off-white (bouclé)', c: '#dcdcd1', cloth: 'boucle' },
  { id: 'axvall-mork-grabla', name: 'Axvall mörk gråblå (bouclé)', c: '#61808e', cloth: 'boucle' },
  { id: 'tonerud-gra', name: 'Tonerud grå', c: '#949293', cloth: 'weave' },
];
for (const k of JATTEBO_COVERS) MATS['jb_' + k.id] = { c: k.c, r: 0.96, ...CLOTH[k.cloth] };

// MELA bomullsmatta (Jotex, artikel 1946715): tuftat rutmönster i två garner, 1,1 cm tjock.
// Färgerna är avlästa ur Jotex produktbilder (matta fotograferad platt). sizes: storlekarna som
// säljs i färgen, kortsida × långsida i meter. Jotex har två som heter Grön/naturvit (05 och 10).
const A = [[0.8, 3.0], [1.7, 2.4], [2.0, 3.0]], B = [[1.3, 1.9], [1.7, 2.4], [2.0, 3.0]], C = [[1.3, 1.9]];
export const MELA = [
  { id: '02', name: 'Brun/naturvit', dark: '#553b2c', light: '#dbd2bf', sizes: A },
  { id: '01', name: 'Blå/naturvit', dark: '#7490b3', light: '#d7d3ca', sizes: A },
  { id: '03', name: 'Brun/svart', dark: '#111011', light: '#473022', sizes: A },
  { id: '04', name: 'Rostrosa/naturvit', dark: '#c78779', light: '#e8d9c6', sizes: A },
  { id: '05', name: 'Grön/naturvit, ljusare', dark: '#8f8e6c', light: '#dad2bb', sizes: A },
  { id: '06', name: 'Beige/naturvit', dark: '#ccb8a3', light: '#dcceb9', sizes: A },
  { id: '07', name: 'Rosa/ljusrosa', dark: '#c32352', light: '#db7e99', sizes: A },
  { id: '08', name: 'Orange/naturvit', dark: '#e8915d', light: '#e8dbd0', sizes: B },
  { id: '09', name: 'Lila/naturvit', dark: '#b19bc4', light: '#e8e1d9', sizes: B },
  { id: '10', name: 'Grön/naturvit, mörkare', dark: '#479357', light: '#d8d8d1', sizes: B },
  { id: '11', name: 'Senapsgul/naturvit', dark: '#a77820', light: '#ebe0c5', sizes: B },
  { id: '12', name: 'Svart/vit', dark: '#131112', light: '#e2dacb', sizes: B },
  { id: '13', name: 'Rosa/brun', dark: '#502521', light: '#df8fa3', sizes: B },
  { id: '14', name: 'Rosa/vit', dark: '#d89e92', light: '#e8d7c1', sizes: C },
  { id: '15', name: 'Blå/rost', dark: '#b55445', light: '#9abeba', sizes: C },
  { id: '16', name: 'Lime/vit', dark: '#cab26d', light: '#dfd1b6', sizes: C },
];
const mixHex = (a, b) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');
// Mönstret är 8 × 8 rutor om 12 cm. Kanten (mattans tjocklek) är enfärgad.
for (const m of MELA) {
  MATS['mela_' + m.id] = { c: mixHex(m.dark, m.light), r: 1, tex: 'mela_' + m.id, ts: [0.96, 0.96], bump: 1.5 };
  MATS['melaEdge_' + m.id] = { c: mixHex(m.dark, m.light), r: 1 };
}

export function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export function hexToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255)];
}
// Ytans färg i ljusberäkningen.
export function albedo(key) {
  const d = MATS[key];
  if (!d) return [0.5, 0.5, 0.5];
  const c = hexToLinear(d.c);
  const k = d.m ? 0.5 : 1;
  return [c[0] * k, c[1] * k, c[2] * k];
}
