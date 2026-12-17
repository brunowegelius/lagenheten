// selftest.js — kontroll utan skärmbilder: ritar några vyer och redovisar ljushet som text.
// Laddas bara med ?selftest i adressen och körs av tests/browser.mjs.
export function install(app) {
  const { world, controls, camera, renderer, THREE } = app;
  const gl = renderer.getContext();
  const RAMP = ' .:-=+*#%@';

  function shot(name, v) {
    if (v.mode === 'walk') {
      world.setMode('walk'); camera.fov = v.fov ?? 66;
      camera.position.set(...v.pos); camera.rotation.set(v.pitch ?? 0, v.yaw, 0, 'YXZ');
    } else {
      world.setMode('orbit'); camera.fov = v.fov ?? 36;
      camera.position.set(...v.pos); camera.up.set(...(v.up ?? [0, 1, 0])); camera.lookAt(new THREE.Vector3(...(v.target ?? [5.4, 0.6, 6])));
    }
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); camera.up.set(0, 1, 0);
    world._metered = null;
    for (let i = 0; i < 80; i++) world.update(0.1, camera);
    world.sun.shadow.needsUpdate = true;
    renderer.render(world.scene, camera);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cols = v.cols ?? 78, rows = v.rows ?? 26, cw = w / cols, ch = h / rows;
    let sum = 0, clip = 0, dark = 0, n = 0, r = 0, g = 0, b = 0;
    const lines = [];
    for (let j = 0; j < rows; j++) {
      let line = '';
      for (let i = 0; i < cols; i++) {
        let s = 0, m = 0;
        const st = cols > 100 ? 2 : 3;
        for (let y = Math.floor(j * ch); y < Math.floor((j + 1) * ch); y += st) for (let x = Math.floor(i * cw); x < Math.floor((i + 1) * cw); x += st) {
          const o = ((h - 1 - y) * w + x) * 4, l = (0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]) / 255;
          s += l; m++; sum += l; n++; r += px[o]; g += px[o + 1]; b += px[o + 2];
          if (l > 0.97) clip++; if (l < 0.03) dark++;
        }
        line += RAMP[Math.min(RAMP.length - 1, Math.floor((s / m) * RAMP.length))];
      }
      lines.push(line);
    }
    // finkornigt brus i bilden: medelavvikelsen mellan en bildpunkt och dess fyra grannar
    let hf = 0, hn = 0;
    const L = (x, y) => { const o = (y * w + x) * 4; return 0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]; };
    const D = v.hfd ?? 2;
    for (let y = D; y < h - D; y += 2) for (let x = D; x < w - D; x += 2) { const c = L(x, y); if (c < 20 || c > 245) continue; hf += Math.abs(c - (L(x - D, y) + L(x + D, y) + L(x, y - D) + L(x, y + D)) / 4) / c; hn++; }
    const e = world.exposure;
    return { name, hf: +((hf / (hn || 1)) * 100).toFixed(3), mean: +(sum / n).toFixed(3), clipped: +(clip / n).toFixed(3), dark: +(dark / n).toFixed(3), rgb: [r, g, b].map((c) => Math.round(c / n)), exposure: { int: +e.int.toFixed(1), ext: +e.ext.toFixed(2), sun: +e.sun.toFixed(3), wb: e.wb.map((c) => +c.toFixed(2)) }, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ascii: lines };
  }

  const VIEWS = {
    oversikt: { mode: 'orbit', pos: [11.5, 17.5, 21.5] },
    plan: { mode: 'orbit', pos: [5.2, 30, 6.3], target: [5.2, 0, 6.3], up: [0, 0, -1], fov: 27, cols: 150, rows: 56 },   // rakt uppifrån
    vardagsrum: { mode: 'walk', pos: [6.0, 1.5, 7.6], yaw: -2.2 },        // mot soffan och balkongdörren
    vardagsrumNorr: { mode: 'walk', pos: [7.6, 1.5, 10.6], yaw: 0.25 },   // mot öppna spisen
    kok: { mode: 'walk', pos: [3.75, 1.5, 1.05], yaw: Math.PI / 2 },      // västerut längs köket
    matrum: { mode: 'walk', pos: [5.28, 1.5, 3.9], yaw: 0 },              // mot burspråket
    hall: { mode: 'walk', pos: [1.1, 1.5, 4.62], yaw: -Math.PI / 2 },     // österut från entrén
    sov1: { mode: 'walk', pos: [7.2, 1.5, 3.3], yaw: -0.9 },
    sov2: { mode: 'walk', pos: [8.0, 1.5, 5.5], yaw: -Math.PI / 2 },
    bad: { mode: 'walk', pos: [3.2, 1.5, 3.3], yaw: Math.PI / 2 + 0.3 },
    balkong: { mode: 'walk', pos: [7.1, 1.45, 12.2], yaw: Math.PI },
  };

  window.__selftest = async (opts = {}) => {
    app.paused = true;
    const t0 = performance.now();
    if (!world.baker.ready || !world.stats) await world.whenBaked();
    const bakeMs = Math.round(performance.now() - t0);
    const tp = performance.now(); world.updateProbes();
    const out = { bakeMs, probeMs: Math.round(performance.now() - tp), probes: Object.keys(world.probes).length, vertices: world.g.V, triangles: world.g.T, workers: world.baker.n, materials: world.materials.size, items: world.items.length, glError: 0, views: [] };
    const run = (names) => { for (const n of names) out.views.push(shot(n, VIEWS[n])); };
    const settle = async () => { await world.relight(); };
    if (opts.light) { app.applyLight(opts.light, false); await settle(); world.updateProbes(); }
    out.light = { ...world.state, lamps: world.lampsOn, sunEl: +world.light.el.toFixed(1), sunAz: +world.light.az.toFixed(0) };
    out.rooms = world.stats.map((s) => ({ id: s.id, lum: +(s.lum * 1000).toFixed(3) }));
    run(opts.views ?? Object.keys(VIEWS));
    out.glError = gl.getError();
    app.paused = false;
    return out;
  };
  window.__views = VIEWS;
  window.__shot = (n, v) => shot(n, v ?? VIEWS[n]);
}
