// controls.js — kameran: översikt (vrid och zooma) och gång i ögonhöjd, med övergång mellan dem.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EYE, H, X, Z, T_OUT, BALCONY, ROOMS, roomAt } from './plan.js';

const RADIUS = 0.23;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const WHOLE = { x0: -0.4, x1: X.e + 0.4, z0: -0.9, z1: BALCONY.z1 + 0.1, y1: H };
const PLAN_FOV = 5;

// Lådan som ska rymmas i bild när ett rum visas för sig.
export function roomBox(id) {
  const r = ROOMS.find((q) => q.id === id);
  if (!r) return WHOLE;
  const m = r.outside ? 0.1 : 0.4;
  return { x0: Math.min(...r.rects.map((q) => q[0])) - m, x1: Math.max(...r.rects.map((q) => q[2])) + m, z0: Math.min(...r.rects.map((q) => q[1])) - (r.id === 'matrum' ? 0.9 : m), z1: Math.max(...r.rects.map((q) => q[3])) + m, y1: r.outside ? 1.2 : H };
}

// Skjuter ut en cirkel ur hindren (vridna rektanglar). Returnerar den nya punkten.
export function resolve(x, z, colliders, r = RADIUS) {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const c of colliders) {
      const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
      const dx = x - c.cx, dz = z - c.cz;
      const lx = cs * dx - sn * dz, lz = sn * dx + cs * dz;
      const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
      let ex = lx - qx, ez = lz - qz;
      const d2 = ex * ex + ez * ez;
      if (d2 >= r * r) continue;
      let px, pz;
      if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (r - d) / d; px = ex * k; pz = ez * k; }
      else {
        // mittpunkten ligger inne i rektangeln: ut genom närmaste sida
        const ox = c.hx - Math.abs(lx), oz = c.hz - Math.abs(lz);
        if (ox < oz) { px = (lx < 0 ? -1 : 1) * (ox + r); pz = 0; } else { px = 0; pz = (lz < 0 ? -1 : 1) * (oz + r); }
      }
      x += cs * px + sn * pz; z += -sn * px + cs * pz;
      moved = true;
    }
    if (!moved) break;
  }
  return [x, z];
}

export class Controls {
  constructor(world, camera, dom, cb = {}) {
    this.world = world; this.camera = camera; this.dom = dom; this.cb = cb;
    this.mode = 'orbit';
    this.eye = EYE;
    this.pos = new THREE.Vector3(1.2, EYE, 4.62); this.yaw = -Math.PI / 2; this.pitch = 0;
    this.keys = new Set();
    this.look = { id: null, x: 0, y: 0 }; this.stick = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
    this.tween = null;
    this.reducedMotion = false;
    this.ray = new THREE.Raycaster();
    this.orbit = new OrbitControls(camera, dom);
    this.orbit.target.set(5.4, 0.6, 6.0);
    this.orbit.enableDamping = true; this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 4; this.orbit.maxDistance = 48; this.orbit.maxPolarAngle = Math.PI * 0.46;
    this.orbit.zoomToCursor = true;
    this.orbitFov = 36; this.walkFov = 66;
    this.plan = false;                       // ritning: rakt uppifrån, utan perspektiv
    this.box = WHOLE;                        // det som ska rymmas i bild
    this.margins = { x: 0.92, top: 0.8, bottom: 0.86 };
    camera.fov = this.orbitFov;
    camera.position.set(11.5, 17.5, 21.5);
    camera.lookAt(this.orbit.target);
    this.orbit.update();
    this._bind();
  }

  _bind() {
    const d = this.dom;
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (this.mode === 'walk') {
        this.keys.add(e.code);
        if (e.code === 'KeyE' || e.code === 'Enter') { this.interact(); e.preventDefault(); }
        if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === d; this.cb.onLock?.(this.locked); });
    d.addEventListener('mousemove', (e) => {
      if (this.mode !== 'walk' || !this.locked) return;
      this.yaw -= e.movementX * 0.0022; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - e.movementY * 0.0022));
    });
    d.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'walk' || this.tween) return;
      if (e.pointerType === 'mouse') {
        if (!this.locked) { d.requestPointerLock?.()?.catch?.(() => {}); this._drag = { x: e.clientX, y: e.clientY }; }
        else this.interact();
        return;
      }
      // pekskärm: vänster halva går, höger halva tittar
      if (e.clientX < window.innerWidth * 0.45 && this.stick.id === null) this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
      else if (this.look.id === null) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      try { d.setPointerCapture?.(e.pointerId); } catch { /* pekaren finns inte längre */ }
    });
    d.addEventListener('pointermove', (e) => {
      if (this.mode !== 'walk') return;
      if (e.pointerType === 'mouse') {
        if (this.locked || !this._drag || !(e.buttons & 1)) return;
        this.yaw -= (e.clientX - this._drag.x) * 0.004; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - (e.clientY - this._drag.y) * 0.004));
        this._drag = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.pointerId === this.stick.id) { this.stick.dx = e.clientX - this.stick.x0; this.stick.dy = e.clientY - this.stick.y0; }
      if (e.pointerId === this.look.id) {
        const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y;
        this.look.moved += Math.abs(dx) + Math.abs(dy);
        this.yaw -= dx * 0.005; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.005));
        this.look.x = e.clientX; this.look.y = e.clientY;
      }
    });
    const up = (e) => {
      if (e.pointerId === this.stick.id) this.stick = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
      if (e.pointerId === this.look.id) {
        if (this.look.moved < 8 && performance.now() - this.look.t < 350) this.interact();
        this.look = { id: null, x: 0, y: 0 };
      }
      this._drag = null;
    };
    d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
  }

  // Kamerans läge för att lådan ska fylla bilden. dir: riktning från målet mot kameran.
  fit(box, dir, fov) {
    const cam = this.camera, m = this.margins;
    const tanV = Math.tan((fov * Math.PI) / 360), tanH = tanV * cam.aspect;
    const d = dir.clone().normalize();
    const ref = Math.abs(d.y) > 0.999 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(ref, d).normalize();
    const up = new THREE.Vector3().crossVectors(d, right).normalize();
    const c = new THREE.Vector3((box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2);
    const corners = [];
    for (const x of [box.x0, box.x1]) for (const y of [0, box.y1]) for (const z of [box.z0, box.z1]) corners.push(new THREE.Vector3(x, y, z));
    // avståndet som behövs för att alla hörn ska rymmas mellan marginalerna
    const need = (target) => {
      let dist = 0.1;
      for (const p of corners) {
        const v = p.clone().sub(target), x = v.dot(right), y = v.dot(up), z = v.dot(d);
        dist = Math.max(dist, z + Math.abs(x) / (m.x * tanH), z + y / (m.top * tanV), z - y / (m.bottom * tanV));
      }
      return dist;
    };
    // hur nära över- och underkanten lådan når (1 = precis vid marginalen)
    const reach = (target, dist) => {
      let top = -Infinity, bottom = -Infinity;
      for (const p of corners) {
        const v = p.clone().sub(target), y = v.dot(up), z = dist - v.dot(d);
        top = Math.max(top, y / (z * tanV * m.top)); bottom = Math.max(bottom, -y / (z * tanV * m.bottom));
      }
      return top - bottom;
    };
    // flytta målet uppåt eller nedåt i bilden tills lådan ligger lika nära båda kanterna, så att den blir så stor som möjligt
    const target = c.clone();
    let dist = need(target);
    for (let it = 0; it < 40; it++) {
      const e = reach(target, dist);
      if (Math.abs(e) < 0.002) break;
      target.addScaledVector(up, (e * dist * tanV) / (1 / m.top + 1 / m.bottom));
      dist = need(target);
    }
    return { target, position: target.clone().addScaledVector(d, dist) };
  }
  // Riktningen från målet mot kameran: rakt uppifrån i ritningen, annars som nu men lagom brant.
  viewDir() {
    if (this.plan) return new THREE.Vector3(0, 1, 0.0004).normalize();
    const v = this.camera.position.clone().sub(this.orbit.target);
    const sph = new THREE.Spherical().setFromVector3(v);
    sph.phi = Math.min(0.85, Math.max(0.42, sph.phi)); sph.radius = 1;
    return new THREE.Vector3().setFromSpherical(sph);
  }
  // Flyttar kameran så att lådan (ett rum eller hela lägenheten) fyller bilden.
  focus(box = this.box, dir) {
    if (this.mode !== 'orbit') return;
    this.box = box;
    const fov = this.plan ? PLAN_FOV : this.orbitFov;
    const f = this.fit(box, dir ?? this.viewDir(), fov);
    this.orbit.enabled = false;
    const cam = this.camera;
    this.tween = { kind: 'focus', p0: cam.position.clone(), p1: f.position, t0: this.orbit.target.clone(), t1: f.target, f0: cam.fov, f1: fov, t: 0, dur: this.reducedMotion ? 0.001 : 0.9, to: 'orbit' };
  }
  // Ritning av eller på: rakt uppifrån utan perspektiv, panorera och zooma.
  setPlan(on, animate = true) {
    if (this.plan === on) return;
    this.plan = on;
    const o = this.orbit, cam = this.camera;
    if (on) {
      o.minDistance = 20; o.maxDistance = 1500;
    } else {
      o.enableRotate = true; o.minPolarAngle = 0; o.maxPolarAngle = Math.PI * 0.46; o.minAzimuthAngle = -Infinity; o.maxAzimuthAngle = Infinity;
      o.mouseButtons.LEFT = THREE.MOUSE.ROTATE; o.touches.ONE = THREE.TOUCH.ROTATE;
      o.minDistance = 4; o.maxDistance = 48;
      cam.near = 0.06; cam.far = 6000;
    }
    if (animate) this.focus(this.box, on ? undefined : new THREE.Vector3(6.1, 16.9, 15.5));
  }
  // Ställer kameran direkt så att hela lägenheten syns (vid start).
  frame() {
    const f = this.fit(this.box, new THREE.Vector3(6.1, 16.9, 15.5), this.orbitFov);
    this.camera.position.copy(f.position); this.orbit.target.copy(f.target); this.camera.lookAt(f.target); this.orbit.update();
  }
  _lockPlan() {
    const o = this.orbit, cam = this.camera;
    o.enableRotate = false; o.minPolarAngle = o.maxPolarAngle = 0.0004; o.minAzimuthAngle = o.maxAzimuthAngle = 0;
    o.mouseButtons.LEFT = THREE.MOUSE.PAN; o.touches.ONE = THREE.TOUCH.PAN;
    cam.near = 5; cam.far = 4000; cam.updateProjectionMatrix();
  }

  // Ögonhöjden i meter. Kameran glider till den nya höjden.
  setEye(h) {
    this.eye = Math.min(1.9, Math.max(1.0, h));
    if (this.mode !== 'walk') this.pos.y = this.eye;
    return this.eye;
  }

  // Dörren man tittar på, inom räckhåll.
  aimedDoor() {
    this.ray.setFromCamera({ x: 0, y: 0 }, this.camera);
    this.ray.far = 2.4;
    const hit = this.ray.intersectObjects(this.world.gDoors.children, true)[0];
    const door = hit?.object.userData.door ?? hit?.object.parent?.userData.door;
    return door && !door.fixed ? door : null;
  }
  interact() { const d = this.aimedDoor(); if (d) this.world.toggleDoor(d); }

  walkPose() {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    return { p: this.pos.clone(), q };
  }

  // Byt till gång. point: var man ställer sig (x, z), annars hallen.
  enterWalk(point, yaw) {
    if (this.mode === 'walk' && !this.tween) return;
    if (point) { const [x, z] = resolve(point.x, point.z, this.world.colliders); this.pos.set(x, this.eye, z); }
    if (yaw !== undefined) this.yaw = yaw;
    this.pos.y = this.eye;
    this.pitch = 0;
    this.mode = 'walk';
    this.orbit.enabled = false;
    const { p, q } = this.walkPose();
    this._startTween(p, q, this.walkFov, 'walk');
    this.cb.onMode?.('walk');
  }
  exitWalk() {
    if (this.mode === 'orbit') return;
    document.exitPointerLock?.();
    this.mode = 'orbit';
    this.box = WHOLE;
    const f = this.fit(WHOLE, new THREE.Vector3(6.1, 16.9, 15.5), this.orbitFov);
    this.orbit.target.copy(f.target);
    const m = new THREE.Matrix4().lookAt(f.position, f.target, new THREE.Vector3(0, 1, 0));
    this._startTween(f.position, new THREE.Quaternion().setFromRotationMatrix(m), this.orbitFov, 'orbit');
    this.cb.onMode?.('orbit');
  }
  _startTween(p, q, fov, to) {
    const cam = this.camera;
    this.tween = { p0: cam.position.clone(), q0: cam.quaternion.clone(), f0: cam.fov, p1: p, q1: q, f1: fov, t: 0, dur: this.reducedMotion ? 0.001 : 1.5, to };
  }

  update(dt) {
    const cam = this.camera, w = this.world;
    if (this.tween?.kind === 'focus') {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = ease(tw.t);
      cam.position.lerpVectors(tw.p0, tw.p1, k);
      this.orbit.target.lerpVectors(tw.t0, tw.t1, k);
      cam.fov = tw.f0 + (tw.f1 - tw.f0) * k;
      if (this.plan) { cam.near = Math.max(0.06, cam.position.distanceTo(this.orbit.target) * 0.2); cam.far = 6000; }
      cam.updateProjectionMatrix();
      cam.up.set(0, 1, 0); cam.lookAt(this.orbit.target);
      if (tw.t >= 1) {
        this.tween = null;
        if (this.plan) this._lockPlan();
        this.orbit.enabled = true; this.orbit.update();
        this.cb.onArrive?.('orbit');
      }
      return;
    }
    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = ease(tw.t);
      cam.position.lerpVectors(tw.p0, tw.p1, k);
      cam.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
      cam.fov = tw.f0 + (tw.f1 - tw.f0) * k; cam.updateProjectionMatrix();
      // innertaket visas först när kameran är under det
      const below = cam.position.y < H - 0.15;
      if ((w.mode === 'walk') !== below) w.setMode(below ? 'walk' : 'orbit');
      if (tw.t >= 1) {
        this.tween = null;
        if (tw.to === 'orbit') { this.orbit.enabled = true; this.orbit.update(); w.setMode('orbit'); } else w.setMode('walk');
        this.cb.onArrive?.(tw.to);
      }
      return;
    }
    if (this.mode === 'orbit') { this.orbit.update(); return; }
    // gång
    let fx = 0, fz = 0;
    const K = this.keys;
    if (K.has('KeyW') || K.has('ArrowUp')) fz += 1;
    if (K.has('KeyS') || K.has('ArrowDown')) fz -= 1;
    if (K.has('KeyD')) fx += 1;
    if (K.has('KeyA')) fx -= 1;
    if (K.has('ArrowLeft')) this.yaw += dt * 1.9;
    if (K.has('ArrowRight')) this.yaw -= dt * 1.9;
    if (this.stick.id !== null) { fx += Math.max(-1, Math.min(1, this.stick.dx / 60)); fz += Math.max(-1, Math.min(1, -this.stick.dy / 60)); }
    const len = Math.hypot(fx, fz);
    if (len > 1e-3) {
      const speed = (K.has('ShiftLeft') || K.has('ShiftRight') ? 3.0 : 1.5) * Math.min(1, len);
      fx /= len; fz /= len;
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      const dx = (-s * fz + c * fx) * speed * dt, dz = (-c * fz - s * fx) * speed * dt;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
      let x = this.pos.x, z = this.pos.z;
      for (let i = 0; i < steps; i++) [x, z] = resolve(x + dx / steps, z + dz / steps, w.colliders);
      this.pos.x = x; this.pos.z = z;
    }
    const out = this.pos.z > Z.s + T_OUT * 0.5;
    const ty = this.eye + (out ? BALCONY.floor : 0);
    this.pos.y += (ty - this.pos.y) * Math.min(1, dt * 10);
    cam.position.copy(this.pos);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const r = roomAt(this.pos.x, this.pos.z);
    if (r?.id !== this._room) { this._room = r?.id; this.cb.onRoom?.(r); }
    const door = this.aimedDoor();
    if (door !== this._door) { this._door = door; this.cb.onDoor?.(door); }
  }
}
