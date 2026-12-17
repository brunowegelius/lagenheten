// editor.js — möblering i översikten: markera, dra, vrid, ändra mått, ta bort.
import * as THREE from 'three';
import { itemSize, CATALOG } from './furniture.js';
import { roomAt } from './plan.js';

const SNAP = 0.05, STEP = Math.PI / 12;

export class Editor {
  constructor(world, controls, camera, dom, cb = {}) {
    this.world = world; this.controls = controls; this.camera = camera; this.dom = dom; this.cb = cb;
    this.enabled = false;
    this.selected = null;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.drag = null;
    // markeringsram
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24 * 3), 3));
    this.frame = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x121211, toneMapped: false, depthTest: false, transparent: true }));
    this.frame.userData.noProbe = true;
    this.frame.renderOrder = 20; this.frame.visible = false; this.frame.frustumCulled = false; this.frame.matrixAutoUpdate = false;
    world.scene.add(this.frame);
    this._bind();
  }

  _ndc(e) { const r = this.dom.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }; }
  _floorPoint(e) { this.ray.setFromCamera(this._ndc(e), this.camera); const p = new THREE.Vector3(); return this.ray.ray.intersectPlane(this.plane, p) ? p : null; }
  // Första synliga träffen under pekaren (gömda rum räknas inte).
  pick(e, ...groups) {
    this.ray.setFromCamera(this._ndc(e), this.camera); this.ray.far = Infinity;
    const seen = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    return this.ray.intersectObjects(groups.flatMap((g) => g.children), true).find((h) => seen(h.object)) ?? null;
  }

  _bind() {
    const d = this.dom;
    d.addEventListener('pointerdown', (e) => {
      if (this.controls.mode !== 'orbit' || this.controls.tween || e.button > 0) return;
      this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (!this.enabled) return;
      const hit = this.pick(e, this.world.gItems);
      const it = hit?.object.userData.item;
      if (!it) return;
      this.select(it);
      const p = this._floorPoint(e);
      if (!p) return;
      this.drag = { id: e.pointerId, ox: it.x - p.x, oz: it.z - p.z, moved: false };
      this.controls.orbit.enabled = false;
      try { d.setPointerCapture?.(e.pointerId); } catch { /* pekaren finns inte längre */ }
      e.stopImmediatePropagation();
    }, true);
    d.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const p = this._floorPoint(e); if (!p) return;
      const x = Math.round((p.x + this.drag.ox) / SNAP) * SNAP, z = Math.round((p.z + this.drag.oz) / SNAP) * SNAP;
      if (x === this.selected.x && z === this.selected.z) return;
      this.drag.moved = true;
      this.world.moveItem(this.selected, { x, z }, true);
      this._frame(); this.cb.onChange?.(this.selected, true);
    });
    const up = (e) => {
      if (this.drag && e.pointerId === this.drag.id) {
        if (this.drag.moved) { this.world.moveItem(this.selected, {}, false); this.cb.onChange?.(this.selected); }
        this.drag = null; this.controls.orbit.enabled = !this.controls.tween && this.controls.mode === 'orbit';
        return;
      }
      if (this.controls.mode !== 'orbit' || !this.down) return;
      const still = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 5 && performance.now() - this.down.t < 400;
      this.down = null;
      if (!still) return;
      // klick utan dragning: dörr, eller avmarkera
      const door = this.pick(e, this.world.gDoors);
      const dd = door?.object.userData.door ?? door?.object.parent?.userData.door;
      const item = this.pick(e, this.world.gItems);
      if (dd && !dd.fixed && (!item || item.distance > door.distance)) { this.world.toggleDoor(dd); return; }
      if (this.enabled && item) return;                      // möbeln markerades redan vid nedtrycket
      // vilket rum ligger under pekaren?
      const w = this.world, any = this.pick(e, w.gInt, w.gItems, w.gBalc, w.gDoors);
      const rooms = any?.object.userData.info?.rooms ?? [];
      let room = rooms.includes(w.isolated) ? w.isolated : rooms[0] ?? null;
      // utan träff: rummet vars golv ligger under pekaren. Visas ett rum för sig betyder ett klick utanför det "alla rum".
      if (!room && !w.isolated) { const p = this._floorPoint(e), r = p && roomAt(p.x, p.z); room = r?.id ?? null; }
      if (this.enabled && this.selected) { this.select(null); if (!room || room === w.isolated) return; }
      // vänta en kort stund: ett dubbelklick betyder "gå hit", inte "visa rummet"
      clearTimeout(this._clickTimer);
      this._clickTimer = setTimeout(() => this.cb.onRoom?.(room), 240);
    };
    d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
    d.addEventListener('dblclick', (e) => {
      clearTimeout(this._clickTimer);
      if (this.controls.mode !== 'orbit' || this.controls.tween) return;
      if (this.enabled && this.pick(e, this.world.gItems)) return;
      const p = this._floorPoint(e);
      if (!p || !roomAt(p.x, p.z)) return;
      const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
      this.cb.onWalkTo?.({ x: p.x, z: p.z }, Math.atan2(-dir.x, -dir.z));
    });
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || !this.selected || this.controls.mode !== 'orbit') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const it = this.selected;
      const nudge = (dx, dz) => { this.world.moveItem(it, { x: +(it.x + dx).toFixed(3), z: +(it.z + dz).toFixed(3) }); this._frame(); this.cb.onChange?.(it); e.preventDefault(); };
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A och D vrider den markerade möbeln (R och skift + R fungerar också)
      if (e.code === 'KeyA') { this.rotate(STEP); e.preventDefault(); }
      else if (e.code === 'KeyD') { this.rotate(-STEP); e.preventDefault(); }
      else if (e.code === 'KeyR') this.rotate(e.shiftKey ? -STEP : STEP);
      else if (e.code === 'Delete' || e.code === 'Backspace') { this.remove(); e.preventDefault(); }
      else if (e.code === 'ArrowLeft') nudge(-SNAP, 0); else if (e.code === 'ArrowRight') nudge(SNAP, 0);
      else if (e.code === 'ArrowUp') nudge(0, -SNAP); else if (e.code === 'ArrowDown') nudge(0, SNAP);
      else if (e.code === 'Escape') this.select(null);
    });
  }

  setEnabled(on) { this.enabled = on; if (!on) this.select(null); }
  select(it) {
    if (this.selected) this.selected.keep = false;
    this.selected = it;
    if (it) it.keep = true;       // den markerade möbeln syns även om den dras ut ur det visade rummet
    this.world._applyVisibility();
    this._frame(); this.cb.onSelect?.(it);
  }
  rotate(a) { const it = this.selected; if (!it) return; this.world.moveItem(it, { rot: +(it.rot + a).toFixed(4) }); this._frame(); this.cb.onChange?.(it); }
  remove() { const it = this.selected; if (!it) return; this.select(null); this.world.removeItem(it); this.cb.onChange?.(null); }
  duplicate() {
    const it = this.selected; if (!it) return;
    const n = this.world.addItem({ ...this.world.itemData(it), x: +(it.x + 0.4).toFixed(2), z: +(it.z + 0.4).toFixed(2) });
    this.select(n); this.cb.onChange?.(n);
  }
  resize(patch) { const it = this.selected; if (!it) return; this.world.resizeItem(it, patch); this._frame(); this.cb.onChange?.(it); }
  // Ny möbel mitt i bilden (på golvet där kameran tittar), eller på en angiven plats (src med x och z).
  add(type, src = null) {
    const t = this.controls.orbit.target;
    let x = Math.round(t.x / SNAP) * SNAP, z = Math.round(t.z / SNAP) * SNAP;
    if (!roomAt(x, z)) { x = 7.0; z = 8.6; }
    const it = this.world.addItem(src ? { ...src, type } : { type, x, z, rot: 0 });
    this.select(it); this.cb.onChange?.(it);
    return it;
  }
  // Byter ut en möbel mot en annan.
  replace(old, src) {
    this.select(null);
    this.world.removeItem(old);
    const it = this.world.addItem(src);
    this.select(it); this.cb.onChange?.(it);
    return it;
  }

  _frame() {
    const it = this.selected;
    this.frame.visible = !!it;
    if (!it) return;
    const s = itemSize(it), a = this.frame.geometry.attributes.position.array;
    const x = s.w / 2 + 0.03, z = s.d / 2 + 0.03, y0 = 0.01, y1 = Math.max(s.h, 0.02) + 0.03;
    const c = [[-x, y0, -z], [x, y0, -z], [x, y0, z], [-x, y0, z], [-x, y1, -z], [x, y1, -z], [x, y1, z], [-x, y1, z]];
    const e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    e.forEach(([p, q], i) => { a.set(c[p], i * 6); a.set(c[q], i * 6 + 3); });
    this.frame.geometry.attributes.position.needsUpdate = true;
    this.frame.matrix.copy(it.group.matrix); this.frame.matrixWorldNeedsUpdate = true;
  }
}
export { CATALOG };
