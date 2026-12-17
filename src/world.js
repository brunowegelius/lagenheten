// world.js — bygger scenen i three.js: material, nät, dörrar, möbler, sol, himmel och ljusberäkning.
import * as THREE from 'three';
import { MATS } from './matdefs.js';
import { makeTexture } from './textures.js';
import { buildArchitecture } from './architecture.js';
import { buildFixtures } from './fixtures.js';
import { buildSurroundings } from './exterior.js';
import { buildItem, itemSize, normalizeItem, ITEM_FIELDS, CATALOG } from './furniture.js';
import { collectBake, roomStats, splitByRoom, filterMesh } from './collect.js';
import { Baker } from './bake.js';
import { sunPosition, lighting } from './sun.js';
import { Builder, m4 } from './geo.js';
import { ROOMS, roomAt, inRect, X, Z, H, T_OUT, BALCONY } from './plan.js';

const PI = Math.PI;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export class World {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.bgColor = new THREE.Color(opts.background ?? '#f4f3f0');
    this.sets = {
      int: { exposure: { value: new THREE.Vector3(1, 1, 1) }, sunScale: { value: 1 }, fill: { value: new THREE.Vector3() } },
      ext: { exposure: { value: new THREE.Vector3(1, 1, 1) }, sunScale: { value: 1 }, fill: { value: new THREE.Vector3() } },
    };
    this.materials = new Map();
    this.chunks = [];          // allt som ingår i ljusberäkningen
    this.items = [];           // möbler
    this.doors = [];
    this.colliders = [];
    this.lampsOn = false;
    this.state = { day: 135, hours: 10, weather: 'sol' };
    this.neutral = false;      // true ger vitt ljus utan färgton (prövat 2026-12-16, blev för trist)
    this.mode = 'orbit';
    this.style = 'model';      // 'model' eller 'plan' (ritning)
    this.isolated = null;      // rummet som visas för sig i översikten
    this.all = [];             // alla nät som kan gömmas per rum eller ritas som ritning
    this.shadowDirty = true;
    this.lineMat = new THREE.LineBasicMaterial({ color: 0x121211, toneMapped: false });
    this.planMats = new Map();
    this.exposure = { int: 40, ext: 8, sun: 0.2, wb: [1, 1, 1], outside: 0 };
    // Skuggornas återgivning. Tonkurvan (ACES) trycker ihop det mörka mot svart: en yta med en tiondel av en
    // vit väggs ljushet ritas med en tjugondel. Med 1 rätas kurvans nedre del ut, så att mörka ytor (ett mörkt
    // tyg i skugga) behåller färg och form. 0 ger kurvan som den är. Av när ljuset mäts och när speglingar fångas.
    this.toe = { value: 1 };
    this.stats = null;
    this.onStatus = () => {};
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.useProbes = opts.probes ?? !this.mobile;
    this.probes = {};
    this._env();
    this._build();
    this._lights();
    this._sky();
    this.baker = new Baker(new URL('./bake-worker.js', import.meta.url), opts.workers);
    this.baker.onProgress = (p) => this.onStatus({ baking: true, progress: p });
  }

  // ---------- material ----------
  _env() {
    const pm = new THREE.PMREMGenerator(this.renderer);
    const s = new THREE.Scene();
    s.background = new THREE.Color(1, 1, 1);
    this.env = pm.fromScene(s, 0, 0.1, 100).texture;
    pm.dispose();
  }

  material(key, kind = 'int', room = '') {
    if (kind !== 'int' || !this.useProbes) room = '';
    const id = key + '|' + kind + '|' + room;
    let m = this.materials.get(id);
    if (m) return m;
    if (key === 'glass') {
      m = new THREE.MeshBasicMaterial({ color: 0x0a1218, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
    } else if (key === 'wallCut') {
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color('#cfccc4'), toneMapped: false });
    } else if (key === 'planWall' || key === 'planPaper') {
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(key === 'planWall' ? '#121211' : '#ffffff'), toneMapped: false });
    } else if (key === 'caster') {
      m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    } else {
      const d = MATS[key] ?? MATS.custom;
      const tex = d.tex ? makeTexture(d.tex) : null;
      m = new THREE.MeshStandardMaterial({ color: tex?.abs || d.img ? 0xffffff : new THREE.Color(d.c), roughness: d.r ?? 0.8, metalness: d.m ?? 0 });
      // bild ur en fil (tavlans motiv, en mattas mönster): ts är bildens storlek i meter, c bildens medelfärg för ljusberäkningen
      if (d.img) {
        const t = new THREE.TextureLoader().load(d.img);
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, this.maxAniso);
        t.wrapS = t.wrapT = d.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        t.repeat.set(1 / d.ts[0], 1 / d.ts[1]);
        m.map = t;
      }
      if (tex) {
        const t = new THREE.CanvasTexture(tex.canvas);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1 / d.ts[0], 1 / d.ts[1]);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = Math.min(8, this.maxAniso);
        m.map = t;
        if (tex.gain) m.color.multiplyScalar(tex.gain);
        if (tex.bump) {
          const tb = new THREE.CanvasTexture(tex.bump);
          tb.wrapS = tb.wrapT = THREE.RepeatWrapping; tb.repeat.copy(t.repeat); tb.anisotropy = t.anisotropy;
          m.bumpMap = tb; m.bumpScale = d.bump ?? 1;
        }
      }
      m.envMap = this.probes[room] ?? this.env;
      m.userData.probe = !!this.probes[room];
      m.userData.env = d.env ?? (d.m ? 1 : 0.12);
      m.userData.def = d;
      if (d.emit) { m.emissive = new THREE.Color(d.c); m.emissiveIntensity = 0; }
      const set = this.sets[kind];
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uExposure = set.exposure; sh.uniforms.uSunScale = set.sunScale; sh.uniforms.uFill = set.fill;
        sh.uniforms.uFuzz = { value: d.fuzz ?? 0 };      // tyg: ljusnar i släpljus (efter ytans egen lutning, inte höjdkartans, som annars ger moaré)
        sh.uniforms.uToe = this.toe;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 gi;\nvarying vec3 vGI;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGI = gi;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vGI;\nuniform vec3 uExposure;\nuniform vec3 uFill;\nuniform float uSunScale;\nuniform float uFuzz;\nuniform float uToe;')
          .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\n\tiblIrradiance = vec3( 0.0 );\n\tirradiance += ( vGI + uFill ) * ( 1.0 + uFuzz * pow( 1.0 - saturate( dot( normalize( vNormal ), geometryViewDir ) ), 3.0 ) );\n#endif')
          .replace('#include <lights_fragment_end>', 'reflectedLight.directDiffuse *= uSunScale;\nreflectedLight.directSpecular *= uSunScale;\n#include <lights_fragment_end>')
          .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb *= uExposure;\ngl_FragColor.rgb *= 1.0 + uToe * exp( - dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.05 );\n#include <tonemapping_fragment>');
      };
      m.customProgramCacheKey = () => 'gi5-' + kind;
    }
    m.userData.key = key; m.userData.kind = kind; m.userData.room = room;
    this.materials.set(id, m);
    return m;
  }

  _mesh(md, key, kind, opts = {}) {
    const g = new THREE.BufferGeometry();
    const n = md.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(md.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(md.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(md.uv, 2));
    const gi = new Float32Array(n * 3).fill(opts.gi ?? 0.01);
    g.setAttribute('gi', new THREE.BufferAttribute(gi, 3));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(md.idx, 1) : new THREE.Uint16BufferAttribute(md.idx, 1));
    const mesh = new THREE.Mesh(g, this.material(key, kind, opts.room));
    mesh.castShadow = opts.shadow !== false && key !== 'glass';
    mesh.receiveShadow = opts.shadow !== false && key !== 'glass';
    if (key === 'glass') mesh.renderOrder = 10;
    return mesh;
  }

  // Lägger ett helt bygge (Builder) i en grupp och registrerar det för ljusberäkningen.
  _addBuilder(b, group, kind, opts = {}) {
    const out = [];
    for (const [key, whole] of b.meshes) {
      if (!whole.idx.length) continue;
      // fast inredning delas per rum: varje rum får egna speglingar och kan visas för sig
      const parts = opts.split ? splitByRoom(whole) : new Map([[opts.room ?? '', whole]]);
      for (const [room, md] of parts) {
        const mesh = this._mesh(md, key, kind, { ...opts, room });
        group.add(mesh);
        const chunk = { md, mat: key, kind, mesh, owner: opts.owner ?? null, occlude: opts.occlude !== false };
        if (opts.bake !== false && key !== 'glass') { this.chunks.push(chunk); out.push(chunk); }
        if (!opts.noIso) {
          const info = { mesh, key, mat: mesh.material, rooms: opts.rooms ?? (room ? [room] : []), cap: opts.cap, edges: !!opts.edges, owner: opts.owner ?? null };
          mesh.userData.info = info;
          this.all.push(info);
          if (this.style === 'plan') this._styleMesh(info);
        }
      }
    }
    return out;
  }

  // ---------- scenen ----------
  _build() {
    const A = buildArchitecture(), F = buildFixtures(), S = buildSurroundings();
    this.portals = A.portals; this.lampDefs = F.lamps;
    this.staticColliders = [...A.colliders, ...F.colliders];
    const grp = (name) => { const g = new THREE.Group(); g.name = name; this.scene.add(g); return g; };
    this.gInt = grp('inne'); this.gCeil = grp('tak'); this.gCaps = grp('väggkrön'); this.gExt = grp('ute'); this.gBalc = grp('balkong');
    this.gGlass = grp('glas'); this.gShades = grp('lampor'); this.gDoors = grp('dörrar'); this.gItems = grp('möbler'); this.gCast = grp('skuggor');
    this.gPlan = grp('ritning');
    this._addBuilder(A.main, this.gInt, 'int', { split: true }); this._addBuilder(F.main, this.gInt, 'int', { split: true, edges: true });
    this._addBuilder(A.frames, this.gInt, 'int', { split: true, occlude: false, edges: true });
    this._addBuilder(A.ceil, this.gCeil, 'int', { shadow: false, split: true }); this._addBuilder(F.ceil, this.gCeil, 'int', { shadow: false, split: true });
    this._addCaps(A.caps, this.gCaps); this._addCaps(F.caps, this.gCaps); this._addCaps(A.plan, this.gPlan);
    this._addBuilder(A.ext, this.gExt, 'ext', { noIso: true }); this._addBuilder(S.main, this.gExt, 'ext', { shadow: false, noIso: true });
    this._addBuilder(A.balc, this.gBalc, 'ext', { rooms: ['balkong'], edges: true });
    this._addBuilder(A.glass, this.gGlass, 'int', { bake: false, split: true });
    this._addBuilder(F.shades, this.gShades, 'int', { bake: false, shadow: false, split: true });
    // osynliga skuggkroppar (se architecture.js)
    for (const ch of this._addBuilder(A.cast, this.gCast, 'ext', { noIso: true })) ch.mesh.receiveShadow = false;
    // dörrar: hör till rummen på båda sidor
    for (const d of A.doors) {
      const g = new THREE.Group(); g.matrixAutoUpdate = false; this.gDoors.add(g);
      const sides = d.kind === 'slide' ? [[0.4, 0, d.w / 2], [-0.4, 0, d.w / 2]] : [[d.dir * 0.35, 0, 0.5], [d.dir * 0.35, 0, -0.5]];
      const rooms = [...new Set(sides.map((q) => { const w = m4.point(d.base, q); return roomAt(w[0], w[2])?.id; }).filter(Boolean))];
      const inside = rooms.find((r) => r !== 'balkong') ?? 'vardagsrum';
      const door = { ...d, rooms, group: g, chunks: this._addBuilder(d.builder, g, 'int', { owner: d, room: inside, rooms, occlude: d.occlude, edges: true }) };
      this._addBuilder(d.glass, g, 'int', { bake: false, room: inside, rooms });
      for (const m of g.children) m.userData.door = door;
      this.doors.push(door);
      this._placeDoor(door);
    }
    // dörrarnas svängbågar i ritningen
    for (const a of A.arcs) {
      const door = this.doors.find((d) => d.name === a.door);
      const geo = new THREE.BufferGeometry().setFromPoints(a.pts.map((q) => new THREE.Vector3(q[0], 0.03, q[1])));
      const line = new THREE.Line(geo, this.lineMat);
      line.raycast = () => {};
      this.gPlan.add(line);
      this.all.push({ mesh: line, key: 'arc', mat: this.lineMat, rooms: door?.rooms ?? [], edges: false, line: null });
    }
    this._applyVisibility();
    this._colliders();
  }

  // Väggarnas ovansidor: en hel version, och en per rum för när rummet visas för sig.
  _addCaps(b, group) {
    for (const [key, md] of b.meshes) {
      if (!md.idx.length) continue;
      const add = (part, cap) => { const mesh = this._mesh(part, key, 'int', { shadow: false }); group.add(mesh); this.all.push({ mesh, key, mat: mesh.material, rooms: [], cap, edges: false }); };
      add(md, '*');
      for (const r of ROOMS) {
        if (r.outside) continue;
        const part = filterMesh(md, (x, z) => r.rects.some((q) => inRect([q[0] - 0.45, q[1] - 0.45, q[2] + 0.45, q[3] + 0.45], x, z)));
        if (part.idx.length) add(part, r.id);
      }
    }
  }

  doorMatrix(d) {
    return d.kind === 'slide' ? m4.mul(d.base, m4.translate(0, 0, d.slide * d.open)) : m4.mul(d.base, m4.rotY(d.openAngle * d.open));
  }
  _placeDoor(d) {
    const m = this.doorMatrix(d);
    d.group.matrix.fromArray(m); d.group.matrixWorldNeedsUpdate = true;
    for (const c of d.chunks) c.matrix = m;
    // hinder: bladets läge just nu
    const rot = Math.atan2(-m[2], m[0]);
    // Ett öppet blad hindrar bara närmast gångjärnet, annars spärrar badrumsdörren hela hallen.
    const part = d.kind === 'swing' && d.open > 0.5 ? 0.25 : 0.5;
    const lc = d.kind === 'slide' ? [0, 0, d.w / 2] : [d.dir * d.w * part, 0, d.thick > 0.05 ? 0 : -0.025];
    const wc = m4.point(m, lc);
    d.collider = d.kind === 'slide' ? { cx: wc[0], cz: wc[2], hx: 0.03, hz: d.w / 2, rot } : { cx: wc[0], cz: wc[2], hx: d.w * part, hz: 0.035, rot };
  }
  _colliders() {
    this.colliders = [...this.staticColliders, ...this.doors.map((d) => d.collider), ...this.items.filter((i) => i.collider).map((i) => i.collider)];
  }

  // Öppna eller stäng en dörr (pardörrar följs åt). Returnerar true om något ändrades.
  toggleDoor(door) {
    const group = door.pair ? this.doors.filter((d) => d.pair === door.pair) : [door];
    const target = door.target > 0.5 ? 0 : 1;
    for (const d of group) d.target = target;
    this._doorAnim = true;
    return true;
  }
  _animateDoors(dt) {
    if (!this._doorAnim) return;
    let moving = false;
    for (const d of this.doors) {
      if (d.open === d.target) continue;
      const step = dt / (this.reducedMotion ? 0.001 : 0.55);
      d.open = d.target > d.open ? Math.min(d.target, d.open + step) : Math.max(d.target, d.open - step);
      this._placeDoor(d);
      moving = moving || d.open !== d.target;
    }
    this._colliders();
    this.shadowDirty = true;
    if (!moving) { this._doorAnim = false; this.scheduleBake(50); }
  }

  // ---------- möbler ----------
  setItems(list) {
    for (const it of this.items) this._disposeItem(it);
    this.items = [];
    for (const src of list) this._createItem({ ...src });
    this._colliders();
    this.scheduleBake(30);
  }
  // Möbelns uppgifter utan det som hör till 3D-vyn (det som sparas).
  itemData(it) {
    const o = { type: it.type, x: +it.x.toFixed(3), z: +it.z.toFixed(3), rot: +it.rot.toFixed(4) };
    for (const k of ITEM_FIELDS) if (it[k] !== undefined) o[k] = Array.isArray(it[k]) ? [...it[k]] : it[k];
    return o;
  }
  exportItems() { return this.items.map((it) => this.itemData(it)); }
  _createItem(it) {
    normalizeItem(it);
    if (it.id == null) { this._itemId = (this._itemId || 0) + 1; it.id = this._itemId; }
    it.rot = it.rot ?? 0;
    const g = new THREE.Group(); g.matrixAutoUpdate = false; this.gItems.add(g);
    it.group = g;
    this._meshItem(it);
    this.items.push(it);
    return it;
  }
  _meshItem(it) {
    const g = it.group;
    if (it.chunks) { for (const c of it.chunks) { const i = this.chunks.indexOf(c); if (i >= 0) this.chunks.splice(i, 1); } }
    this._forget(g);
    const outside = it.z > Z.s + 0.2;
    it.room = outside ? '' : roomAt(it.x, it.z)?.id ?? '';
    it.chunks = this._addBuilder(buildItem(it), g, outside ? 'ext' : 'int', { owner: it, gi: this._ambientGuess(outside), room: it.room, rooms: [outside ? 'balkong' : it.room], edges: true });
    for (const m of g.children) m.userData.item = it;
    this._placeItem(it);
    this._applyVisibility();
  }
  _ambientGuess(outside) {
    if (!this.stats) return 0.02;
    if (outside) return (this.light?.outdoor ?? 0.1) * PI * 0.5;
    const s = this.stats.find((r) => r.id === 'vardagsrum');
    return s ? (s.lum / 0.5) * PI : 0.02;
  }
  // Tar bort en grupps nät ur registret och frigör dem.
  _forget(g) {
    for (const m of [...g.children]) {
      const info = m.userData.info;
      if (info) { const i = this.all.indexOf(info); if (i >= 0) this.all.splice(i, 1); info.line?.geometry.dispose(); }
      g.remove(m); m.geometry.dispose();
    }
  }
  _placeItem(it) {
    const s = itemSize(it);
    const m = m4.mul(m4.translate(it.x, s.y, it.z), m4.rotY(it.rot));
    it.group.matrix.fromArray(m); it.group.matrixWorldNeedsUpdate = true;
    for (const c of it.chunks) c.matrix = m;
    it.collider = null;      // möbler hindrar inte gång: man ska kunna gå igenom dem och se rummet från soffan
  }
  _disposeItem(it) {
    for (const c of it.chunks) { const i = this.chunks.indexOf(c); if (i >= 0) this.chunks.splice(i, 1); }
    this._forget(it.group);
    this.gItems.remove(it.group);
  }
  addItem(src) { const it = this._createItem({ ...src }); this._colliders(); this.scheduleBake(); return it; }
  removeItem(it) { this._disposeItem(it); this.items.splice(this.items.indexOf(it), 1); this._colliders(); this.scheduleBake(); }
  // Flytt och vridning (utan ombyggnad). live: under pågående dragning.
  moveItem(it, patch, live = false) {
    Object.assign(it, patch);
    const isOut = it.z > Z.s + 0.2, room = isOut ? '' : roomAt(it.x, it.z)?.id ?? '';
    if (room !== it.room && !live) this._meshItem(it); else this._placeItem(it);
    this.shadowDirty = true;
    if (!live) { this._colliders(); this.scheduleBake(); }
  }
  resizeItem(it, patch) { Object.assign(it, patch); this._meshItem(it); this._colliders(); this.shadowDirty = true; this.scheduleBake(); }

  // ---------- ljus ----------
  _lights() {
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(this.mobile ? 2048 : 4096, this.mobile ? 2048 : 4096);
    const cam = sun.shadow.camera;
    cam.left = -9.5; cam.right = 9.5; cam.top = 9.5; cam.bottom = -9.5; cam.near = 17; cam.far = 56;
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2.5;
    sun.shadow.autoUpdate = false;
    this.sun = sun;
    this.scene.add(sun, sun.target);
    sun.target.position.set(5.4, 1.0, 6.2);
  }

  _sky() {
    this.skyTex = new THREE.DataTexture(new Uint16Array(256 * 128 * 4), 256, 128, THREE.RGBAFormat, THREE.HalfFloatType);
    this.skyTex.wrapS = THREE.RepeatWrapping; this.skyTex.wrapT = THREE.ClampToEdgeWrapping;
    this.skyTex.magFilter = this.skyTex.minFilter = THREE.LinearFilter;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.skyTex }, uExposure: this.sets.ext.exposure, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.9999; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 uExposure; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vDir;
        #include <common>
        void main() {
          vec3 d = normalize( vDir );
          float a = atan( d.z, d.x ) / ( 2.0 * PI ); a = a < 0.0 ? a + 1.0 : a;
          vec3 col = texture2D( map, vec2( a, asin( clamp( d.y, -1.0, 1.0 ) ) / PI + 0.5 ) ).rgb;
          float c = dot( d, sunDir );
          col += sunCol * ( smoothstep( 0.99994, 0.99998, c ) * 60.0 + pow( max( c, 0.0 ), 900.0 ) * 1.5 );
          gl_FragColor = vec4( col * uExposure, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), this.skyMat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  _updateSky(L) {
    const w = 256, h = 128, data = this.skyTex.image.data, toHalf = THREE.DataUtils.toHalfFloat;
    const overcast = L.weather === 'mulet';
    // moln: mjukt brus
    const lat = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (lat(xi, yi) * (1 - u) + lat(xi + 1, yi) * u) * (1 - v) + (lat(xi, yi + 1) * (1 - u) + lat(xi + 1, yi + 1) * u) * v; };
    const fbm = (x, y) => vnoise(x, y) * 0.5 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.2;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const el = ((j + 0.5) / h) * PI - PI / 2, az = ((i + 0.5) / w) * 2 * PI;
      const d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
      let c = L.sky(d[0], d[1], d[2]);
      if (d[1] > 0) {
        // molnen ligger i ett plan ovanför; tätare mot horisonten
        const k = 1 / (d[1] + 0.12), n = fbm(d[0] * k * 1.3 + 3, d[2] * k * 1.3 + 7);
        const cover = overcast ? 0.75 + 0.5 * n : Math.max(0, n - 0.52) * 3.2;
        const white = lum(c) * (overcast ? 1 : 1.9) + L.sunE * 0.05;
        const m = Math.min(1, cover) * (overcast ? 0.35 : 0.8);
        c = overcast ? [c[0] * cover, c[1] * cover, c[2] * cover] : [c[0] + (white - c[0]) * m, c[1] + (white - c[1]) * m, c[2] + (white * 1.02 - c[2]) * m];
      }
      const o = (j * w + i) * 4;
      data[o] = toHalf(c[0]); data[o + 1] = toHalf(c[1]); data[o + 2] = toHalf(c[2]); data[o + 3] = toHalf(1);
    }
    this.skyTex.needsUpdate = true;
    this.skyMat.uniforms.sunDir.value.set(...L.sunDir);
    this.skyMat.uniforms.sunCol.value.set(...L.sunB);
  }

  setLighting(patch) {
    Object.assign(this.state, patch);
    const sp = sunPosition(2027, this.state.day, this.state.hours);
    this.light = lighting(sp.az, sp.el, this.state.weather);
    const L = this.light;
    this.sun.position.set(5.4 + L.sunDir[0] * 35, 1.0 + L.sunDir[1] * 35, 6.2 + L.sunDir[2] * 35);
    const on = L.sunE > 1e-4;
    this.sun.visible = on;
    const sb = this.neutral ? [lum(L.sunB), lum(L.sunB), lum(L.sunB)] : L.sunB;
    if (on) this.sun.color.setRGB(sb[0] * PI, sb[1] * PI, sb[2] * PI);
    this.shadowDirty = true;
    this._updateSky(L);
    this.scheduleRelight();
    return sp;
  }
  // on: alla lampor. Annars lyser bara badrummets (det saknar fönster), om inte bath är false.
  setLamps(on, bath = true) {
    this.lampsOn = on; this.bathLamps = on || bath;
    for (const m of this.materials.values()) {
      const d = m.userData.def;
      if (d?.emit) m.emissiveIntensity = (m.userData.key === 'spotBath' ? this.bathLamps : on) ? (d.glow ?? 1) * 0.02 : 0;
    }
    this.scheduleRelight();
  }
  activeLamps() { return this.lampDefs.filter((l) => this.lampsOn || (this.bathLamps && l.bath)); }

  // ---------- ljusberäkning ----------
  scheduleBake(delay = 250) {
    clearTimeout(this._bakeTimer);
    this._bakeTimer = setTimeout(() => this.rebake(), delay);
  }
  scheduleRelight() {
    if (this._relightBusy) { this._relightAgain = true; return; }
    if (!this.baker.ready) return;
    this.relight();
  }
  async rebake() {
    const version = (this._bakeVersion = (this._bakeVersion || 0) + 1);
    this.onStatus({ baking: true, progress: 0 });
    const g = collectBake(this.chunks, this.portals);
    await this.baker.setGeometry(g);
    if (version !== this._bakeVersion) return;
    this.g = g;
    await this.relight();
    this.onStatus({ baking: false, progress: 1 });
    const waiting = this._waiters ?? []; this._waiters = [];
    for (const f of waiting) f();
  }
  async relight() {
    if (!this.baker.ready || !this.light) return;
    this._relightBusy = true;
    const L = this.light, g = this.g, epoch = this.baker.epoch;
    const lampList = new Float32Array(this.activeLamps().flatMap((l) => [...l.p, ...l.j, l.type, l.range]));
    const [vis, lampB] = await Promise.all([L.sunE > 1e-4 ? this.baker.sunVisibility(L.sunDir) : null, this.baker.lampLight(lampList)]);
    if (epoch === this.baker.epoch && g === this.g) {
      const gi = this.baker.gather(L, g.N, vis, lampList.length ? lampB : null, 5, { neutral: this.neutral });
      if (gi) {
        for (const [c, [v0, count]] of g.offsets) {
          const a = c.mesh.geometry.attributes.gi, arr = a.array, o = v0 * 3;
          if (arr.length !== count * 3) continue;
          for (let i = 0; i < arr.length; i++) arr[i] = gi[o + i] * PI;
          a.needsUpdate = true;
        }
        this.stats = roomStats(g, gi);
        this.shadowDirty = true;
        this.scheduleProbes();
      }
    }
    this._relightBusy = false;
    if (this._relightAgain) { this._relightAgain = false; this.relight(); }
  }
  // ---------- speglingar: en avbildning av varje rum, tagen från rummets mitt ----------
  scheduleProbes(delay = 350) {
    if (!this.useProbes) return;
    clearTimeout(this._probeTimer);
    this._probeTimer = setTimeout(() => this.updateProbes(), delay);
  }
  updateProbes() {
    if (!this.useProbes || !this.stats) return;
    if (this.style !== 'model') { this._probesStale = true; return; }
    const iso = this.isolated;
    if (iso) { this.isolated = null; this._applyVisibility(); }
    const r = this.renderer;
    const pm = (this._pm ??= new THREE.PMREMGenerator(r));
    const rt = (this._cubeRT ??= new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }));
    const cam = (this._cubeCam ??= new THREE.CubeCamera(0.05, 3000, rt));
    const POS = { kok: [2.0, 1.35, 0.75], matrum: [5.28, 1.45, 2.7], bad: [2.0, 1.35, 3.05], sov1: [8.7, 1.5, 2.7], hall: [2.7, 1.4, 4.64], vardagsrum: [7.2, 1.45, 9.3], sov2: [9.1, 1.4, 5.5] };
    const vis = [this.gCeil.visible, this.gCaps.visible, this.gExt.visible, this.sky.visible], bg = this.scene.background;
    const si = this.sets.int.exposure.value.clone(), se = this.sets.ext.exposure.value.clone(), fill = this.sets.int.fill.value.clone(), toeWas = this.toe.value;
    this.toe.value = 0;
    const ratio = Math.min(1, this.exposure.ext / this.exposure.int);
    const hidden = [];
    this.scene.traverse((o) => { if (o.userData.noProbe && o.visible) { o.visible = false; hidden.push(o); } });
    this.gCeil.visible = true; this.gCaps.visible = false; this.gExt.visible = true; this.sky.visible = true; this.scene.background = null;
    this.sets.int.exposure.value.set(1, 1, 1); this.sets.ext.exposure.value.set(ratio, ratio, ratio); this.sets.int.fill.value.multiplyScalar(this.mode === 'walk' ? 1 : 0.08);
    const prev = r.getRenderTarget();
    try {
      for (const [id, p] of Object.entries(POS)) {
        cam.position.set(...p);
        cam.update(r, this.scene);
        const tex = pm.fromCubemap(rt.texture);
        this._probeRT?.[id]?.dispose();
        (this._probeRT ??= {})[id] = tex;
        this.probes[id] = tex.texture;
      }
      for (const m of this.materials.values()) {
        const t = this.probes[m.userData.room];
        if (m.isMeshStandardMaterial && t) { m.envMap = t; m.userData.probe = true; }
      }
    } catch (err) {
      console.warn('Speglingarna kunde inte räknas:', err);
      this.useProbes = false;
    }
    r.setRenderTarget(prev);
    for (const o of hidden) o.visible = true;
    [this.gCeil.visible, this.gCaps.visible, this.gExt.visible, this.sky.visible] = vis; this.scene.background = bg;
    this.sets.int.exposure.value.copy(si); this.sets.ext.exposure.value.copy(se); this.sets.int.fill.value.copy(fill); this.toe.value = toeWas;
    if (iso) { this.isolated = iso; this._applyVisibility(); }
    this.probeCount = (this.probeCount || 0) + 1;
  }

  whenBaked() { return new Promise((res) => { (this._waiters ??= []).push(res); }); }

  // ---------- läge och exponering ----------
  setMode(mode) {
    this.mode = mode;
    this._applyVisibility();
    this.shadowDirty = true;
  }

  // Ritning: platta ytor och konturer i stället för material och ljus.
  setStyle(style) {
    if (style === this.style) return;
    this.style = style;
    for (const info of this.all) this._styleMesh(info);
    this._applyVisibility();
    this.shadowDirty = true;
    if (style === 'model' && this._probesStale) { this._probesStale = false; this.scheduleProbes(50); }
  }
  planMat(key) {
    const c = key === 'planWall' ? '#121211' : key === 'rug' || key === 'rugGrey' || key === 'rugBlue' ? '#eceae5' : '#ffffff';
    let m = this.planMats.get(c);
    if (!m) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c), toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); this.planMats.set(c, m); }
    return m;
  }
  _styleMesh(info) {
    if (!info.mesh.isMesh) return;
    const plan = this.style === 'plan';
    info.mesh.material = plan ? this.planMat(info.key) : info.mat;
    if (info.edges && plan && !info.line) {
      info.line = new THREE.LineSegments(new THREE.EdgesGeometry(info.mesh.geometry, 25), this.lineMat);
      info.line.raycast = () => {};
      info.line.userData.noProbe = true;
      info.mesh.add(info.line);
    }
    if (info.line) info.line.visible = plan;
  }

  // Visa ett rum för sig (id) eller alla (null). Gäller bara i översikten.
  isolate(id) {
    this.isolated = id || null;
    this._metered = null;
    this._applyVisibility();
  }
  _applyVisibility() {
    const walk = this.mode === 'walk', plan = this.style === 'plan' && !walk, iso = walk ? null : this.isolated;
    this.gCeil.visible = walk; this.gExt.visible = walk; if (this.sky) this.sky.visible = walk;
    this.gCaps.visible = !walk && !plan; this.gPlan.visible = plan;
    this.gShades.visible = !plan; this.gGlass.visible = !plan;
    this.scene.background = walk ? null : this.bgColor;
    for (const info of this.all) {
      let v = info.cap ? (iso ? info.cap === iso : info.cap === '*') : !iso || info.rooms.includes(iso) || !!info.owner?.keep;
      if (plan && info.key === 'glass') v = false;
      info.mesh.visible = v;
    }
  }
  // Skuggkartan ska alltid ritas med hela lägenheten, även när bara ett rum visas.
  _shadowPass(camera) {
    const iso = this.isolated;
    this.isolated = null; this._applyVisibility();
    this.sun.shadow.needsUpdate = true;
    const r = this.renderer, prev = r.getRenderTarget();
    this._shadowRT ??= new THREE.WebGLRenderTarget(4, 4);
    r.setRenderTarget(this._shadowRT); r.render(this.scene, camera); r.setRenderTarget(prev);
    this.isolated = iso; this._applyVisibility();
  }

  // Mäter ljusheten i det kameran ser, i en liten bild. Ger exponeringen något att rätta sig efter.
  // which: 'int' mäter bara det som är inomhus (utsikten genom fönstren räknas inte), 'ext' bara utomhus.
  _meter(camera, which = 'int') {
    const r = this.renderer, w = 48, h = 30;
    if (!this.meterRT) { this.meterRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: true }); this.meterBuf = new Float32Array(w * h * 4); }
    const si = this.sets.int.exposure.value.clone(), se = this.sets.ext.exposure.value.clone(), bg = this.scene.background;
    const ki = which === 'int' ? 1 : 0, ke = 1 - ki, sunWas = this.sets.int.sunScale.value, toeWas = this.toe.value;
    this.toe.value = 0;
    this.sets.int.exposure.value.set(ki, ki, ki); this.sets.ext.exposure.value.set(ke, ke, ke);
    this.sets.int.sunScale.value = 0;      // solfläckarna inne mäts inte, de dämpas för sig
    this.scene.background = null;
    const capsOn = this.gCaps.visible; this.gCaps.visible = false;
    const prev = r.getRenderTarget(), cc = new THREE.Color(); r.getClearColor(cc); const ca = r.getClearAlpha();
    r.setRenderTarget(this.meterRT); r.setClearColor(0x000000, 1); r.clear();
    r.render(this.scene, camera);
    r.readRenderTargetPixels(this.meterRT, 0, 0, w, h, this.meterBuf);
    r.setRenderTarget(prev); r.setClearColor(cc, ca);
    this.scene.background = bg; this.gCaps.visible = capsOn;
    this.sets.int.exposure.value.copy(si); this.sets.ext.exposure.value.copy(se); this.sets.int.sunScale.value = sunWas; this.toe.value = toeWas;
    const v = [], b = this.meterBuf;
    for (let i = 0; i < w * h; i++) { const l = 0.2126 * b[i * 4] + 0.7152 * b[i * 4 + 1] + 0.0722 * b[i * 4 + 2]; if (l > 1e-9 && Number.isFinite(l)) v.push(l); }
    if (v.length < 40) return null;
    v.sort((p, q) => p - q);
    let s = 0, n = 0;
    for (let i = Math.floor(v.length * 0.3); i < Math.floor(v.length * 0.9); i++) { s += Math.log(v[i]); n++; }
    // mid: typisk ljushet. high: de ljusa partierna, som inte ska brännas ut.
    return { mid: Math.exp(s / n), high: v[Math.floor(v.length * 0.97)] };
  }

  // Kallas varje bildruta: anpassar exponeringen till det kameran ser.
  update(dt, camera) {
    this._animateDoors(dt);
    const L = this.light;
    if (!L) return;
    const walk = this.mode === 'walk', pos = camera.position;
    if (this.style === 'plan' && !walk) return;      // ritningen har varken ljus eller skuggor
    if (this.shadowDirty) {
      this.shadowDirty = false;
      if (this.isolated && !walk) this._shadowPass(camera); else this.sun.shadow.needsUpdate = true;
    }
    let room = null, mean = null;
    if (this.stats) {
      if (walk) { const r = roomAt(pos.x, pos.z); room = r && !r.outside ? this.stats.find((s) => s.id === r.id) : null; }
      const inner = this.stats.filter((s) => s.n > 0 && s.id !== 'balkong');
      const tot = inner.reduce((a, s) => a + s.n, 0) || 1;
      mean = { lum: inner.reduce((a, s) => a + s.lum * s.n, 0) / tot, light: [0, 1, 2].map((k) => inner.reduce((a, s) => a + s.light[k] * s.n, 0) / tot) };
    }
    const ref = room && room.lum > 0 ? { lum: room.lum * 0.6 + (mean?.lum ?? room.lum) * 0.4, light: room.light } : mean ?? { lum: 0.004, light: [0.01, 0.01, 0.01] };
    const e = this.exposure;
    const k = 1 - Math.exp(-dt / (this.reducedMotion ? 0.001 : 0.4));
    const outside = walk && pos.z > Z.s + T_OUT * 0.6 ? 1 : 0;
    e.outside += (outside - e.outside) * k;
    // lite grundljus så att inget blir helt svart; mer i översikten där alla rum ska synas
    const ml = mean?.light ?? [0.01, 0.01, 0.01], f = PI * (walk ? 0.04 : 0.5);
    this.sets.int.fill.value.set(ml[0] * f, ml[1] * f, ml[2] * f);
    this._tick = (this._tick || 0) + 1;
    const which = e.outside > 0.5 ? 'ext' : 'int';
    if (this._tick % (walk ? 5 : 8) === 1 && this.meterOk !== false) {
      try { const m = this._meter(camera, which); if (m) { m.which = which; this._metered = m; } } catch (err) { this.meterOk = false; console.warn('Ljusmätningen stängdes av:', err); }
    }
    const Lout = Math.max(0.25 * L.outdoor, 1e-7);
    const TARGET = 0.34, HIGH = 1.8;
    const mi = this._metered?.which === 'int' ? this._metered : null, me = this._metered?.which === 'ext' ? this._metered : null;
    const Lv = Math.max(mi?.mid ?? ref.lum * 1.3, 2e-5), Lhi = Math.max(mi?.high ?? Lv * 4, Lv);
    // inne: utsikten exponeras för sig, ljusare än rummet men inte utbränd. I översikten som en solfläck.
    const tIntIn = Math.min(TARGET / Lv, HIGH / Lhi), tExtIn = Math.min((walk ? 2.0 : 1.0) / Lout, tIntIn);
    const Le = Math.max(me?.mid ?? Lout, 1e-7), Leh = Math.max(me?.high ?? Le * 4, Le);
    const tExtOut = Math.min(TARGET / Le, HIGH / Leh), tIntOut = tExtOut * 4;
    const tInt = Math.exp(Math.log(tIntIn) * (1 - e.outside) + Math.log(tIntOut) * e.outside);
    const tExt = Math.exp(Math.log(tExtIn) * (1 - e.outside) + Math.log(tExtOut) * e.outside);
    const lim = (x) => Math.min(17000, Math.max(0.05, x));
    e.int = lim(e.int * Math.pow(lim(tInt) / e.int, k)); e.ext = lim(e.ext * Math.pow(lim(tExt) / e.ext, k));
    // vitbalans: delvis anpassad till ljusets färg
    const l = lum(ref.light) || 1, wb = this.neutral ? [1, 1, 1] : ref.light.map((c) => Math.pow(Math.max(c / l, 0.2), -0.55));
    const wl = lum(wb);
    for (let i = 0; i < 3; i++) e.wb[i] += (wb[i] / wl - e.wb[i]) * k;
    // solfläckarna dämpas så att de inte bränner ut
    const sunTarget = Math.min(1, Math.max(0.02, 1.5 / (e.int * 0.35 * L.sunE + 1e-9)));
    e.sun += (sunTarget - e.sun) * k;
    this.sets.int.exposure.value.set(e.int * e.wb[0], e.int * e.wb[1], e.int * e.wb[2]);
    this.sets.ext.exposure.value.set(e.ext * e.wb[0], e.ext * e.wb[1], e.ext * e.wb[2]);
    this.sets.int.sunScale.value = e.sun;
    this.sets.ext.sunScale.value = 1;
    const envInt = (TARGET / e.int) * 1.2, envExt = Lout * 2;
    for (const m of this.materials.values()) if (m.isMeshStandardMaterial) m.envMapIntensity = m.userData.env * (m.userData.probe ? 1 : m.userData.kind === 'ext' ? envExt : envInt);
  }
}
