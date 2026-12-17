// exterior.js — omgivningen: mark, grannhus, träd, vatten. Förenklat, efter utsikten i bilderna.
import { Builder } from './geo.js';

// Markens höjd: lägre mot sydost (balkongsidan), stiger svagt mot nordväst.
export function groundY(z) {
  if (z <= -6) return -2.3 + 0.03 * (-6 - z);
  if (z <= 16) return -2.3 - (4.3 * (z + 6)) / 22;
  return -6.6 - 0.06 * (z - 16);
}

export function buildSurroundings() {
  const b = new Builder({ cell: 30 });
  const zs = [-400, -150, -60, -6, 16, 60, 150, 300, 600];
  for (let i = 0; i + 1 < zs.length; i++) {
    const z0 = zs[i], z1 = zs[i + 1];
    for (const [x0, x1] of [[-500, -100], [-100, 0], [0, 100], [100, 500]]) {
      b.quad4('grass', [x0, groundY(z1), z1], [x1, groundY(z1), z1], [x1, groundY(z0), z0], [x0, groundY(z0), z0], { cell: 400 });
    }
  }
  const flat = (mat, x0, z0, x1, z1, lift = 0.03) => b.quad4(mat, [x0, groundY(z1) + lift, z1], [x1, groundY(z1) + lift, z1], [x1, groundY(z0) + lift, z0], [x0, groundY(z0) + lift, z0], { cell: 400 });
  flat('asphalt', -34, -31, 38, -4);          // parkeringen mot nordväst
  flat('asphalt', -200, 21, 200, 29);         // gatan nedanför
  flat('asphalt', 14, -4, 20, 21);
  // vattnet och landet bortom
  b.quad4('water', [-4000, -41, 5000], [4000, -41, 5000], [4000, -41, 560], [-4000, -41, 560], { cell: 9000 });
  b.box('farLand', [-4000, -42, 4200], [4000, 70, 4600], { skip: '-y', cell: 9000 });
  b.box('farLand', [1500, -42, 1400], [4200, 110, 4300], { skip: '-y', cell: 9000 });

  // Hus med sadeltak. Nocken går längs den längre sidan.
  const house = (x0, z0, x1, z1, eave, ridge, wall, roof = 'roofTile') => {
    const base = Math.min(groundY(z0), groundY(z1)) - 0.5;
    b.box(wall, [x0, base, z0], [x1, eave, z1], { skip: '-y+y', cell: 40 });
    const o = 0.5, alongX = x1 - x0 >= z1 - z0;
    if (alongX) {
      const zm = (z0 + z1) / 2;
      b.quad4(roof, [x0 - o, eave - 0.2, z1 + o], [x1 + o, eave - 0.2, z1 + o], [x1 + o, ridge, zm], [x0 - o, ridge, zm], { cell: 40 });
      b.quad4(roof, [x1 + o, eave - 0.2, z0 - o], [x0 - o, eave - 0.2, z0 - o], [x0 - o, ridge, zm], [x1 + o, ridge, zm], { cell: 40 });
      b.quad4(wall, [x1, eave, z1], [x1, eave, z0], [x1, ridge - 0.1, zm], [x1, ridge - 0.1, zm], { cell: 40 });
      b.quad4(wall, [x0, eave, z0], [x0, eave, z1], [x0, ridge - 0.1, zm], [x0, ridge - 0.1, zm], { cell: 40 });
    } else {
      const xm = (x0 + x1) / 2;
      b.quad4(roof, [x1 + o, eave - 0.2, z1 + o], [x1 + o, eave - 0.2, z0 - o], [xm, ridge, z0 - o], [xm, ridge, z1 + o], { cell: 40 });
      b.quad4(roof, [x0 - o, eave - 0.2, z0 - o], [x0 - o, eave - 0.2, z1 + o], [xm, ridge, z1 + o], [xm, ridge, z0 - o], { cell: 40 });
      b.quad4(wall, [x0, eave, z1], [x1, eave, z1], [xm, ridge - 0.1, z1], [xm, ridge - 0.1, z1], { cell: 40 });
      b.quad4(wall, [x1, eave, z0], [x0, eave, z0], [xm, ridge - 0.1, z0], [xm, ridge - 0.1, z0], { cell: 40 });
    }
  };
  house(-24, 41, 12, 52, 2.2, 5.8, 'facadeRed');           // tegelhuset mitt emot balkongen
  house(9, -47, 33, -36, 6.6, 9.6, 'facadeRed');           // över parkeringen
  house(-30, -63, 2, -51, 7.2, 10.2, 'facadeYellow');
  house(-62, -40, -40, -29, 6.8, 9.8, 'facadeYellow');
  house(38, 2, 48, 11, -0.6, 2.4, 'houseWhite');           // villor mot gaveln
  house(54, -16, 63, -6, 0.2, 3.2, 'houseWhite');
  house(44, 30, 55, 39, -3.5, -0.5, 'houseWhite', 'asphalt');
  house(26, 64, 44, 73, -7, -3.6, 'houseWhite', 'asphalt');
  house(-60, 60, -30, 72, -4, -0.5, 'facadeRed');

  const tree = (x, z, hgt, r, mat, trunk = 0.18, crown = 0.62) => {
    const y = groundY(z);
    b.cyl('trunk', [x, y, z], trunk, hgt * (1 - crown) + 0.5, 6, { top: false, cell: 99 });
    b.sphere(mat, [x, y + hgt * (1 - crown / 2), z], r, 10, { ry: (hgt * crown) / 2 });
  };
  for (let i = 0; i < 7; i++) tree(15 + i * 3.1, 58 - i * 1.2, 19 - (i % 3) * 0.8, 1.25, 'foliageLight', 0.25, 0.86);   // popplarna
  tree(27, 31, 12, 4.2, 'foliageDark', 0.3, 0.42);          // tallen
  tree(4, 27, 14, 3.2, 'foliageLight', 0.16, 0.6);          // björkar
  tree(-9, 31, 13, 3.0, 'foliageLight', 0.16, 0.6);
  tree(20, 24, 12, 3.4, 'foliage');
  tree(-22, 26, 11, 3.6, 'foliage');
  tree(-14, -22, 10, 3.2, 'foliage'); tree(37, -21, 12, 3.6, 'foliageLight'); tree(5, -33, 9, 2.8, 'foliage');
  tree(46, -30, 13, 3.8, 'foliageDark'); tree(30, 18, 9, 3, 'foliage'); tree(60, 12, 11, 3.4, 'foliageLight');
  tree(-40, -14, 12, 3.6, 'foliageLight'); tree(70, 45, 12, 4, 'foliage'); tree(-45, 45, 13, 4, 'foliageDark');
  return { main: b };
}
