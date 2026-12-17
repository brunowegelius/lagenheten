// egna.js — våra egna möbler och möbler vi funderar på. De visas överst under Möbler, i gruppen Våra möbler.
// En ny möbel är en post här. Sorterna och deras fält står i kit.js:
//   cabinet  skåp, byrå, TV-bänk, skänk, hylla   sections, fronts, top, panel, legs, handle; mat: body, front, legs, handle
//   table    bord                               shape, top, apron, legs;                     mat: top, legs
//   sofa     soffa, fåtölj                      seat, back, armW, armH, arms, cushions, legs; mat: fabric, legs
//   bed      säng                               frame, mattress, headboard, made, legs;      mat: frame, mattress, linen, legs
//   rug      matta                              (h = tjocklek);                              mat: rug
//   box      enkel låda                                                                      mat: body
// Mått i meter: w bredd, d djup, h höjd. legs: { type: 'straight' | 'splay' | 'plinth' | 'none', h, top, foot, inset, angle, shape: 'round' }.
// Material: ett träslag eller en yta ur TONES i kit.js ('ek', 'ek ljus', 'ek mörk', 'valnöt', 'teak', 'björk', 'furu',
// 'vit', 'svart', 'svart metall', 'mässing', 'krom', 'glas'), en färg ('#d9d6cf', matt lack) eller { c: '#…', tyg: 'boucle' }.
// swap: möbeln ersätter en som står i vardagsrummet: en sort ('tvbank') eller en plats ('sofa', 'rug').
// note: varifrån måtten kommer.
export const EGNA = {
  tvbankEk: {
    name: 'TV-bänk ek 150', kind: 'cabinet', w: 1.5, d: 0.4, h: 0.44, swap: 'tvbank',
    top: 0.022, panel: 0.018, sections: ['door', 'open:1', 'door'], handle: 'none',
    legs: { type: 'splay', h: 0.12, top: 0.045, foot: 0.03, inset: [0.075, 0.045], angle: [12, 6] },
    mat: { body: 'ek', front: 'vit' },
    note: '2026-12-17, egen bild. Bredden 150 cm uppmätt, vita luckor; djup 40, höjd 44 och ben 12 cm uppskattade ur bilden.',
  },
};
