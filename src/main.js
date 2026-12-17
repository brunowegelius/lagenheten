// main.js — startar appen och kopplar gränssnittet till 3D-vyn.
import * as THREE from 'three';
import { World } from './world.js';
import { Controls, roomBox } from './controls.js';
import { Editor } from './editor.js';
import { CATALOG, CATALOG_GROUPS, PRESET_LISTING, itemSize, sofaParts, sofaText, sofaMirror } from './furniture.js';
import { MELA, JATTEBO_COVERS } from './matdefs.js';
import { ROOMS, roomArea, Z } from './plan.js';
import { dayToDate } from './sun.js';

const $ = (s) => document.querySelector(s);
const STORE = 'lagenheten.v1';
const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const coarse = window.matchMedia('(pointer: coarse)');
const params = new URLSearchParams(location.search);

function load() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }
// Möbleringen som visas (items) sparas också i den valda möbleringen bland versionerna (versions, current).
function save(patch) {
  try {
    const s = { ...load(), ...patch };
    if (patch.items && Array.isArray(s.versions)) { const v = s.versions.find((q) => q.id === s.current); if (v) { v.items = patch.items; v.updated = Date.now(); } }
    localStorage.setItem(STORE, JSON.stringify(s));
  } catch { /* går utan lagring */ }
}

const canvas = $('#view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (err) { $('#veil p').textContent = 'Webbläsaren kan inte visa 3D-modellen (WebGL saknas).'; throw err; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(36, 1, 0.06, 6000);

const saved = params.has('selftest') ? {} : load();
const world = new World(renderer, { workers: params.has('workers') ? +params.get('workers') : undefined, probes: params.has('enkel') ? false : undefined });
const controls = new Controls(world, camera, canvas, {
  onMode: (m) => setModeUI(m),
  onArrive: (m) => { canvas.classList.toggle('walking', m === 'walk'); showHint(m); },
  onRoom: (r) => { roomName = r ? r.name : ''; status(); },
  onDoor: (d) => { doorHint = d ? `${d.label}. ${coarse.matches ? 'Tryck' : 'E eller klick'} ${d.target > 0.5 ? 'stänger' : 'öppnar'}.` : ''; status(); },
  onLock: () => {},
});
const editor = new Editor(world, controls, camera, canvas, {
  onSelect: (it) => selectedUI(it),
  onChange: (it, live) => { if (it) selectedUI(it, true); if (!live) save({ items: world.exportItems() }); },
  onWalkTo: (p, yaw) => goWalk(p, yaw),
  onRoom: (id) => showRoom(id),
});
world.reducedMotion = controls.reducedMotion = reduced.matches;
reduced.addEventListener?.('change', () => { world.reducedMotion = controls.reducedMotion = reduced.matches; });

// ---------- status och tips ----------
let roomName = '', doorHint = '', baking = false;
function status() {
  const walk = controls.mode === 'walk';
  $('#status-text').textContent = baking ? 'Räknar ljus' : walk ? (doorHint || roomName) : '';
  $('#meter').hidden = !baking;
}
world.onStatus = (s) => { baking = s.baking; $('#meter-fill').style.transform = `scaleX(${s.progress ?? 0})`; status(); };
let hintTimer;
function showHint(mode) {
  const touch = coarse.matches;
  const text = mode === 'walk'
    ? (touch ? 'Dra på vänster halva för att gå och på höger halva för att se dig om. Tryck på en dörr för att öppna den.' : 'Klicka i bilden och gå med W A S D eller piltangenterna. Se dig om med musen. E öppnar och stänger dörrar, Esc släpper musen.')
    : (touch ? 'Dra för att vrida, nyp för att zooma. Tryck på ett rum för att visa det för sig.' : 'Dra för att vrida och skrolla för att zooma. Klicka på ett rum för att visa det för sig. Dubbelklicka på golvet för att gå dit.');
  const h = $('#hint');
  h.textContent = text; h.classList.remove('fade');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.add('fade'), 9000);
}

// ---------- vy ----------
function setModeUI(mode) {
  $('.seg').dataset.mode = mode;
  for (const b of document.querySelectorAll('.seg button')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  if (mode === 'walk') { openPanel(null); editor.setEnabled(false); labels.classList.remove('on'); }
  else { roomName = ''; doorHint = ''; labels.classList.toggle('on', measuring); }
  const eye = $('#eye');
  document.body.classList.toggle('walking', mode === 'walk');
  if (mode === 'walk') { eye.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => eye.classList.add('on'))); }
  else { eye.classList.remove('on'); setTimeout(() => { if (!eye.classList.contains('on')) eye.hidden = true; }, reduced.matches ? 0 : 400); }
  $('#measure').disabled = mode === 'walk'; $('#plan').disabled = mode === 'walk';
  if (mode === 'walk') roomsUI();
  $('[data-panel="furn"]').disabled = mode === 'walk';
  status();
}
for (const b of document.querySelectorAll('.seg button')) b.addEventListener('click', () => (b.dataset.mode === 'walk' ? goWalk() : controls.exitWalk()));
// Gå runt: alltid hela lägenheten i modellvyn.
function goWalk(point, yaw) {
  if (drawing) setDrawing(false, false);
  if (world.isolated) { world.isolate(null); controls.box = roomBox(null); }
  controls.enterWalk(point, yaw);
}

// ---------- ett rum för sig ----------
const roomsEl = $('#rooms');
for (const r of [{ id: '', name: 'Alla rum' }, ...ROOMS]) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = r.name; b.dataset.room = r.id; b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => showRoom(r.id || null));
  roomsEl.append(b);
}
function roomsUI() {
  const id = controls.mode === 'orbit' ? world.isolated : null;
  document.body.classList.toggle('isolated', !!id);
  for (const b of roomsEl.children) b.setAttribute('aria-pressed', String(b.dataset.room === (id ?? '')));
  if (id) { roomsEl.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => roomsEl.classList.add('on'))); roomsEl.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  else { roomsEl.classList.remove('on'); setTimeout(() => { if (!roomsEl.classList.contains('on')) roomsEl.hidden = true; }, reduced.matches ? 0 : 400); }
}
// Visar ett rum för sig, så stort som möjligt. null visar alla.
function showRoom(id) {
  if (controls.mode !== 'orbit' || controls.tween?.kind !== undefined && controls.tween?.kind !== 'focus') return;
  id = id || null;
  if (id === world.isolated) return;
  world.isolate(id);
  roomsUI(); margins();
  controls.focus(roomBox(id));
}
window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && world.isolated && controls.mode === 'orbit' && !editor.selected && !openId) showRoom(null); });

// ---------- ritning ----------
let drawing = false;
function setDrawing(on, animate = true) {
  drawing = on;
  $('#plan').setAttribute('aria-pressed', String(on));
  world.setStyle(on ? 'plan' : 'model');
  controls.setPlan(on, animate);
  if (on && !measuring) toggleMeasure(true);
}
$('#plan').addEventListener('click', () => { if (controls.mode === 'orbit') setDrawing(!drawing); });

// ---------- ögonhöjd ----------
function setEye(h, persist = true) {
  const v = controls.setEye(Math.round(h * 20) / 20);
  $('#eye-out').textContent = `Ögonhöjd ${Math.round(v * 100)} cm`;
  $('#eye-down').disabled = v <= 1.0; $('#eye-up').disabled = v >= 1.9;
  if (persist) save({ eye: v });
}
$('#eye-down').addEventListener('click', () => setEye(controls.eye - 0.05));
$('#eye-up').addEventListener('click', () => setEye(controls.eye + 0.05));
setEye(typeof saved.eye === 'number' ? saved.eye : controls.eye, false);

// ---------- paneler ----------
let openId = null;
function openPanel(id) {
  for (const p of document.querySelectorAll('.panel')) {
    const on = p.id === 'panel-' + id;
    if (on) { p.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('open'))); }
    else if (!p.hidden) { p.classList.remove('open'); setTimeout(() => { if (!p.classList.contains('open')) p.hidden = true; }, reduced.matches ? 0 : 360); }
  }
  for (const b of document.querySelectorAll('[data-panel]')) b.setAttribute('aria-expanded', String(b.dataset.panel === id));
  openId = id;
  document.body.classList.toggle('panel-open', !!id);
  editor.setEnabled(id === 'furn' && controls.mode === 'orbit');
}
for (const b of document.querySelectorAll('[data-panel]')) b.addEventListener('click', () => openPanel(openId === b.dataset.panel ? null : b.dataset.panel));
window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && openId && controls.mode === 'orbit' && !editor.selected) openPanel(null); });

// ---------- ljus ----------
const fmtTime = (h) => { const hh = Math.floor(h) % 24, mm = Math.round((h - Math.floor(h)) * 60); return `kl. ${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`; };
const fmtDay = (d) => { const { month, day } = dayToDate(2027, d); return `${day} ${MONTHS[month]}`; };
let lampsManual = saved.lamps ?? null;
function applyLight(patch = {}, persist = true) {
  const sp = world.setLighting(patch);
  const s = world.state;
  $('#time').value = s.hours; $('#day').value = s.day;
  $('#time-out').textContent = fmtTime(s.hours); $('#day-out').textContent = fmtDay(s.day);
  for (const b of document.querySelectorAll('[data-weather]')) b.setAttribute('aria-pressed', String(b.dataset.weather === s.weather));
  // Auto: lamporna tänds när solen går ned. Badrummet saknar fönster och är alltid tänt.
  const on = lampsManual ?? sp.el < 2, bath = lampsManual !== false;
  if (on !== world.lampsOn || bath !== world.bathLamps) world.setLamps(on, bath);
  const mode = lampsManual === null ? 'auto' : lampsManual ? 'on' : 'off';
  for (const b of document.querySelectorAll('[data-lamps]')) b.setAttribute('aria-pressed', String(b.dataset.lamps === mode));
  $('#sun-note').textContent = sp.el > 0 ? `Solen står ${Math.round(sp.el)}° över horisonten i ${compass(sp.az)}.` : 'Solen är nere.';
  if (persist) save({ light3: { ...s }, lamps: lampsManual });
}
function compass(az) { return ['norr', 'nordost', 'öster', 'sydost', 'söder', 'sydväst', 'väster', 'nordväst'][Math.round(az / 45) % 8]; }
$('#time').addEventListener('input', (e) => applyLight({ hours: +e.target.value }));
$('#day').addEventListener('input', (e) => applyLight({ day: +e.target.value }));
for (const b of document.querySelectorAll('[data-weather]')) b.addEventListener('click', () => applyLight({ weather: b.dataset.weather }));
for (const b of document.querySelectorAll('[data-lamps]')) b.addEventListener('click', () => { lampsManual = b.dataset.lamps === 'auto' ? null : b.dataset.lamps === 'on'; applyLight(); });

// ---------- möbler ----------
const cm = (v) => Math.round(v * 100);
const slotOf = (it) => (CATALOG[it.type] ?? {}).slot;
// Flyttar en möbels mitt i möbelns egna riktningar (lx längs bredden, lz framåt).
const shifted = (it, lx, lz) => { const c = Math.cos(it.rot), s = Math.sin(it.rot); return { x: +(it.x + lx * c + lz * s).toFixed(3), z: +(it.z - lx * s + lz * c).toFixed(3) }; };
// Den storlek mattan säljs i som ligger närmast en yta, lagd åt samma håll som w × d.
function rugSize(sizes, w, d) {
  const [a, b] = sizes.reduce((p, q) => (Math.abs(q[0] * q[1] - w * d) < Math.abs(p[0] * p[1] - w * d) ? q : p));
  return w >= d ? { w: b, d: a } : { w: a, d: b };
}
// Soffor och mattor under Byt soffa och Byt matta ersätter den som står i vardagsrummet (eller den markerade).
// Övriga möbler läggs till mitt i bilden.
function place(key) {
  const def = CATALOG[key];
  if (def.swap) { swapIn(key, def); return; }
  if (!def.slot) { editor.add(key); return; }
  const sel = editor.selected;
  const old = (sel && slotOf(sel) === def.slot ? sel : null) ?? world.items.find((i) => slotOf(i) === def.slot && i.room === 'vardagsrum') ?? null;
  if (old?.type === key) { editor.select(old); return; }
  const src = { type: key, rot: old ? old.rot : def.slot === 'sofa' ? -Math.PI / 2 : 0 };
  if (def.slot === 'rug') {
    const o = old ? { ...itemSize(old), x: old.x, z: old.z } : { w: 3.0, d: 2.0, x: 7.9, z: 9.45 };
    src.x = o.x; src.z = o.z;
    if (def.colors) { src.color = def.colors[0].id; Object.assign(src, rugSize(def.colors[0].sizes, o.w, o.d)); }
    else if ((o.w >= o.d) !== (def.w >= def.d)) { src.w = def.d; src.d = def.w; }
  } else {
    // ryggen och schäslongens ände står kvar där den gamla soffan stod (annars mot gavelväggen, som i annonsen)
    const o = old ? { ...itemSize(old), x: old.x, z: old.z, rot: old.rot, sign: 1 } : { w: 2.9, d: 2.2, x: 9.53, z: 9.7, rot: src.rot, sign: 1 };
    const n = itemSize(src);
    Object.assign(src, shifted(o, (o.sign * (o.w - n.w)) / 2, (n.d - o.d) / 2));
  }
  if (old) editor.replace(old, src); else editor.add(key, src);
}
// Våra möbler med swap byter plats med en möbel (den markerade, annars den i vardagsrummet): samma vridning,
// mitten i samma läge längs väggen och ryggen där den gamla möbelns rygg stod. En matta läggs mitt på den gamlas plats.
function swapIn(key, def) {
  // swap är en sort ('tvbank') eller en plats ('sofa', 'rug'): då byts den soffa eller matta som står där
  const match = (i) => (CATALOG[i.type]?.swap ?? i.type) === def.swap || CATALOG[i.type]?.slot === def.swap, sel = editor.selected;
  const old = (sel && match(sel) ? sel : null) ?? world.items.find((i) => match(i) && i.room === 'vardagsrum') ?? world.items.find(match) ?? null;
  if (!old) { editor.add(key); return; }
  if (old.type === key) { editor.select(old); return; }
  const o = { ...itemSize(old), x: old.x, z: old.z, rot: old.rot }, n = itemSize({ type: key });
  editor.replace(old, { type: key, rot: old.rot, ...(def.flat ? { x: old.x, z: old.z } : shifted(o, 0, (n.d - o.d) / 2)) });
}
// Efter ett val i listan visas den valda möbelns inställningar överst i panelen.
function showSelected() { $('#panel-furn').scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }); }
const cat = $('#catalog');
for (const g of CATALOG_GROUPS) {
  const f = document.createElement('div'), l = document.createElement('span'), c = document.createElement('div');
  f.className = 'field'; l.className = 'lbl'; l.textContent = g.title; c.className = 'catalog';
  for (const key of g.keys) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = CATALOG[key].name; b.dataset.key = key;
    b.addEventListener('click', () => { place(key); showSelected(); });
    c.append(b);
  }
  f.append(l, c); cat.append(f);
}
// Mattans färger och storlekar
const rugColor = $('#rug-color'), rugSizes = $('#rug-sizes');
for (const m of MELA) { const o = document.createElement('option'); o.value = m.id; o.textContent = m.name; rugColor.append(o); }
function rugUI(it) {
  const m = MELA.find((q) => q.id === it.color) ?? MELA[0], s = itemSize(it), short = Math.min(s.w, s.d), long = Math.max(s.w, s.d);
  rugColor.value = m.id;
  rugSizes.replaceChildren(...m.sizes.map(([a, b]) => {
    const el = document.createElement('button');
    el.type = 'button'; el.textContent = `${cm(a)} × ${cm(b)} cm`;
    el.setAttribute('aria-pressed', String(Math.abs(a - short) < 0.005 && Math.abs(b - long) < 0.005));
    el.addEventListener('click', () => { const t = editor.selected; if (!t) return; const q = itemSize(t); editor.resize(q.w >= q.d ? { w: b, d: a } : { w: a, d: b }); });
    return el;
  }));
}
rugColor.addEventListener('change', () => {
  const it = editor.selected; if (!it || !CATALOG[it.type]?.colors) return;
  const m = MELA.find((q) => q.id === rugColor.value); if (!m) return;
  // säljs inte färgen i den valda storleken byts den till den närmaste som finns
  const s = itemSize(it), short = Math.min(s.w, s.d), long = Math.max(s.w, s.d);
  const sold = m.sizes.some(([a, b]) => Math.abs(a - short) < 0.005 && Math.abs(b - long) < 0.005);
  editor.resize({ color: m.id, ...(sold ? {} : rugSize(m.sizes, s.w, s.d)) });
});
// Modulsoffan: klädsel, moduler i raden, armstöd, delar som går ut från ändarna och spegling
const coverEl = $('#sofa-cover');
for (const k of JATTEBO_COVERS) { const o = document.createElement('option'); o.value = k.id; o.textContent = k.name; coverEl.append(o); }
const MOD_NAMES = [[1, '1-sits'], [1.5, '1,5-sits'], ['c', 'Schäslong']];
// En rad per modul: sort och en knapp som tar bort den.
function modList(el, mods, chaiseAt, onType, onRemove, minCount) {
  // listan byggs om vid varje ändring: tangentbordets fokus ska stå kvar på samma rad
  const act = document.activeElement, focus = el.contains(act) ? { i: [...el.children].indexOf(act.parentElement), tag: act.tagName } : null;
  el.replaceChildren(...mods.map((m, i) => {
    const row = document.createElement('div'), sel = document.createElement('select'), del = document.createElement('button');
    for (const [v, name] of MOD_NAMES) { if (v === 'c' && !chaiseAt(i)) continue; const o = document.createElement('option'); o.value = String(v); o.textContent = name; sel.append(o); }
    sel.value = String(m); sel.setAttribute('aria-label', `Modul ${i + 1}`);
    sel.addEventListener('change', () => onType(i, sel.value === 'c' ? 'c' : +sel.value));
    del.type = 'button'; del.textContent = '−'; del.setAttribute('aria-label', `Ta bort modul ${i + 1}`); del.disabled = mods.length <= minCount;
    del.addEventListener('click', () => onRemove(i));
    row.append(sel, del);
    return row;
  }));
  if (focus) { const row = el.children[Math.min(focus.i, el.children.length - 1)], t = row?.querySelector(focus.tag === 'SELECT' ? 'select' : 'button:not(:disabled)') ?? row?.querySelector('select'); (t ?? el.nextElementSibling?.querySelector('button'))?.focus(); }
}
function sofaUI(it) {
  const p = sofaParts(it), s = itemSize(it), n = p.mods.length;
  $('#sofa-note').textContent = `${sofaText(it)} ${cm(s.w)} × ${cm(s.d)} cm.`;
  coverEl.value = p.cover;
  modList($('#sofa-row'), p.mods, (i) => i === 0 || i === n - 1,
    (i, v) => sofaEdit((q) => ({ mods: q.mods.map((m, k) => (k === i ? v : m)) }), i < n / 2 ? 'right' : 'left'),
    (i) => sofaEdit((q) => ({ mods: q.mods.filter((m, k) => k !== i) }), i < n / 2 ? 'right' : 'left'), 1);
  $('#row-add-l').disabled = $('#row-add-r').disabled = n >= 8;
  $('#arm-l').setAttribute('aria-pressed', String(p.armL)); $('#arm-r').setAttribute('aria-pressed', String(p.armR));
  for (const [side, key, armKey, end] of [['l', 'wingL', 'wingArmL', p.mods[0]], ['r', 'wingR', 'wingArmR', p.mods[n - 1]]]) {
    modList($('#wing-' + side), p[key], () => false,
      (i, v) => sofaEdit((q) => ({ [key]: q[key].map((m, k) => (k === i ? v : m)) })),
      (i) => sofaEdit((q) => ({ [key]: q[key].filter((m, k) => k !== i) })), 0);
    // en schäslong i änden går redan ut i rummet, så där går det inte att bygga ut
    $(`#wing-${side}-add`).disabled = end === 'c' || p[key].length >= 4;
    const arm = $(`#wing-${side}-arm`); arm.disabled = !p[key].length; arm.setAttribute('aria-pressed', String(p[armKey]));
  }
}
// Ändrar soffan. Ryggen står kvar. keep: vilken ände av raden som står kvar ('left' eller 'right'), annars mitten.
function sofaEdit(change, keep) {
  const it = editor.selected; if (!it || !CATALOG[it.type]?.modular) return;
  const p = sofaParts(it), patch = change(p); if (!patch) return;
  const q = sofaParts({ ...p, ...patch }), o = itemSize(it), n = itemSize({ type: it.type, ...q });
  const lx = keep === 'left' ? (n.w - o.w) / 2 : keep === 'right' ? (o.w - n.w) / 2 : 0;
  editor.resize({ ...q, ...shifted(it, lx, (n.d - o.d) / 2) });
}
coverEl.addEventListener('change', () => sofaEdit(() => ({ cover: coverEl.value })));
// En ny modul hamnar innanför schäslongen om det står en i den änden.
$('#row-add-l').addEventListener('click', () => sofaEdit((p) => ({ mods: p.mods[0] === 'c' ? ['c', 1.5, ...p.mods.slice(1)] : [1.5, ...p.mods] }), 'right'));
$('#row-add-r').addEventListener('click', () => sofaEdit((p) => ({ mods: p.mods[p.mods.length - 1] === 'c' && p.mods.length > 1 ? [...p.mods.slice(0, -1), 1.5, 'c'] : p.mods[0] === 'c' && p.mods.length === 1 ? [1.5, 'c'] : [...p.mods, 1.5] }), 'left'));
$('#arm-l').addEventListener('click', () => sofaEdit((p) => ({ armL: !p.armL }), 'right'));
$('#arm-r').addEventListener('click', () => sofaEdit((p) => ({ armR: !p.armR }), 'left'));
$('#wing-l-add').addEventListener('click', () => sofaEdit((p) => ({ wingL: [...p.wingL, 1.5] }), 'left'));
$('#wing-r-add').addEventListener('click', () => sofaEdit((p) => ({ wingR: [...p.wingR, 1.5] }), 'right'));
$('#wing-l-arm').addEventListener('click', () => sofaEdit((p) => ({ wingArmL: !p.wingArmL }), 'left'));
$('#wing-r-arm').addEventListener('click', () => sofaEdit((p) => ({ wingArmR: !p.wingArmR }), 'right'));
$('#sofa-mirror').addEventListener('click', () => sofaEdit((p) => sofaMirror(p)));

function selectedUI(it, keepFocus = false) {
  $('#selected').hidden = !it;
  if (!it) return;
  const def = CATALOG[it.type] ?? CATALOG.egen, s = itemSize(it);
  $('#sel-name').textContent = def.name;
  $('#opt-sofa').hidden = !def.modular; $('#opt-rug').hidden = !def.colors; $('#dims').hidden = !!def.modular;
  if (def.modular) sofaUI(it);
  if (def.colors) rugUI(it);
  for (const [id, v] of [['#dim-w', s.w], ['#dim-d', s.d], ['#dim-h', s.h]]) { const el = $(id); if (!(keepFocus && document.activeElement === el)) el.value = Math.round(v * 100); }
}
for (const [id, key] of [['#dim-w', 'w'], ['#dim-d', 'd'], ['#dim-h', 'h']]) {
  $(id).addEventListener('change', (e) => { const v = Math.max(1, Math.min(600, +e.target.value || 0)) / 100; if (editor.selected && v > 0) editor.resize({ [key]: v }); });
}
$('#rot-l').addEventListener('click', () => editor.rotate(Math.PI / 12));
$('#rot-r').addEventListener('click', () => editor.rotate(-Math.PI / 12));
$('#dup').addEventListener('click', () => editor.duplicate());
$('#del').addEventListener('click', () => editor.remove());
function setItems(list) { editor.select(null); world.setItems(list); save({ items: world.exportItems() }); }
// ---------- möbleringar ----------
// Flera möbleringar sparas i webbläsaren. Den valda visas, och varje ändring sparas i den.
const verSel = $('#version'), verName = $('#version-name');
const versionList = () => { const s = load(); return { list: Array.isArray(s.versions) ? s.versions : [], current: s.current }; };
function versionUI() {
  const { list, current } = versionList();
  verSel.replaceChildren(...list.map((v) => { const o = document.createElement('option'); o.value = v.id; o.textContent = v.name; return o; }));
  verSel.value = current ?? '';
  if (document.activeElement !== verName) verName.value = list.find((v) => v.id === current)?.name ?? '';
  $('#version-del').disabled = list.length < 2;
}
// Ett namn som inte redan finns: "Namn", annars "Namn 2", "Namn 3" …
function freeName(name, list) { let n = name, i = 2; while (list.some((v) => v.name === n)) n = `${name} ${i++}`; return n; }
function switchVersion(id) {
  const { list } = versionList(), v = list.find((q) => q.id === id);
  if (!v) return;
  save({ current: id });
  setItems(v.items ?? []);
  versionUI();
}
function newVersion(name, items) {
  const { list } = versionList(), id = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  save({ versions: [...list, { id, name: freeName(name, list), items, updated: Date.now() }], current: id });
  setItems(items);
  versionUI();
}
verSel.addEventListener('change', () => switchVersion(verSel.value));
verName.addEventListener('change', () => {
  const { list, current } = versionList(), v = list.find((q) => q.id === current), name = verName.value.trim().slice(0, 40);
  if (!v || !name) { versionUI(); return; }
  if (name !== v.name) { v.name = freeName(name, list.filter((q) => q !== v)); save({ versions: list }); }
  versionUI();
});
verName.addEventListener('keydown', (e) => { if (e.key === 'Enter') verName.blur(); e.stopPropagation(); });
$('#version-copy').addEventListener('click', () => { const { list, current } = versionList(); newVersion(list.find((v) => v.id === current)?.name ?? 'Möblering', world.exportItems()); });
$('#preset-listing').addEventListener('click', () => newVersion('Som i annonsen', PRESET_LISTING));
$('#preset-empty').addEventListener('click', () => newVersion('Tom', []));
$('#version-del').addEventListener('click', () => {
  const { list, current } = versionList(), i = list.findIndex((v) => v.id === current);
  if (list.length < 2 || i < 0 || !confirm(`Ta bort möbleringen ${list[i].name}?`)) return;
  const rest = list.filter((v) => v.id !== current);
  save({ versions: rest });
  switchVersion(rest[Math.max(0, i - 1)].id);
});
$('#save').addEventListener('click', () => {
  const { list, current } = versionList(), name = list.find((v) => v.id === current)?.name ?? 'Möblering';
  const blob = new Blob([JSON.stringify({ name, items: world.exportItems() }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name.replace(/[\\/:*?"<>|]/g, '')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('#load').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text()), items = (Array.isArray(d) ? d : d.items).filter((i) => i && typeof i.x === 'number' && typeof i.z === 'number' && typeof i.type === 'string');
    newVersion((typeof d.name === 'string' && d.name.trim()) || f.name.replace(/\.json$/i, ''), items);
  } catch { $('#status-text').textContent = 'Filen gick inte att läsa'; }
  e.target.value = '';
});

// ---------- mått ----------
const labels = $('#labels');
let measuring = false;
const sv = (x, n = 1) => x.toFixed(n).replace('.', ',');
const labelEls = ROOMS.map((r) => {
  const el = document.createElement('div');
  const q = r.rects.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a));
  // yta och rummets största del, bredd × djup
  el.innerHTML = `${r.name}<small>${sv(roomArea(r))} m²</small><small>${sv(q[2] - q[0], 2)} × ${sv(q[3] - q[1], 2)} m</small>`;
  labels.append(el);
  return { el, id: r.id, p: new THREE.Vector3((q[0] + q[2]) / 2, 0.05, (q[1] + q[3]) / 2) };
});
function toggleMeasure(on = !measuring) { measuring = on; $('#measure').setAttribute('aria-pressed', String(measuring)); labels.classList.toggle('on', measuring && controls.mode === 'orbit'); }
$('#measure').addEventListener('click', () => toggleMeasure());
const tmp = new THREE.Vector3();
function placeLabels() {
  if (!measuring || controls.mode !== 'orbit') return;
  const w = window.innerWidth, h = window.innerHeight;
  for (const l of labelEls) {
    tmp.copy(l.p).project(camera);
    l.el.style.transform = `translate(-50%, -50%) translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px)`;
    l.el.style.visibility = tmp.z < 1 && (!world.isolated || world.isolated === l.id) ? 'visible' : 'hidden';
  }
}

// ---------- storlek och bildrutor ----------
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  controls.walkFov = w < h ? 82 : 66; controls.orbitFov = w < h ? 50 : 36;
  if (!controls.tween) camera.fov = controls.mode === 'walk' ? controls.walkFov : controls.orbitFov;
  camera.updateProjectionMatrix();
}
// Hur stor del av bilden som är fri mellan menyraden upptill och raden med rum nedtill.
function margins() {
  const h = window.innerHeight, top = $('.bar').getBoundingClientRect().bottom + 14, bottom = world.isolated ? 84 : 28;
  controls.margins = { x: 0.94, top: Math.max(0.4, 1 - top / (h / 2)), bottom: Math.max(0.4, 1 - bottom / (h / 2)) };
}
window.addEventListener('resize', () => { resize(); margins(); });
resize(); margins();
controls.frame();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (window.__app?.paused) { requestAnimationFrame(frame); return; }
  controls.update(dt);
  world.update(dt, camera);
  placeLabels();
  renderer.render(world.scene, camera);
  requestAnimationFrame(frame);
}

// ---------- start ----------
world.setMode('orbit');
setModeUI('orbit');
const light = saved.light3 ?? {};
applyLight({ day: light.day ?? 135, hours: light.hours ?? 10, weather: light.weather ?? 'sol' }, false);
// En sparad möblering från en tidigare version rättas en gång:
// 77-tums-teven sätts på vardagsrummets vägg, och vardagsrummets matta flyttas från stengolvet framför spisen.
let startItems = Array.isArray(saved.items) ? saved.items : PRESET_LISTING;
if (Array.isArray(saved.items) && !saved.tv77) {
  const tv = PRESET_LISTING.find((i) => i.type === 'tv77');
  startItems = [...startItems.filter((i) => !(i.type === 'tv' && i.x < 5.3 && i.z > 8.5)).filter((i) => i.type !== 'tv77'), tv];
}
if (Array.isArray(saved.items) && (saved.rev ?? 1) < 2) {
  const rug = PRESET_LISTING.find((i) => i.type === 'matta');
  startItems = startItems.map((i) => (i.type === 'matta' && i.w === undefined && i.d === undefined && Math.abs(i.x - 8.25) < 0.01 && Math.abs(i.z - 9.55) < 0.01 ? { ...i, x: rug.x, z: rug.z } : i));
}
if (startItems !== saved.items && startItems !== PRESET_LISTING) save({ items: startItems });
save({ tv77: true, rev: 2 });
// första gången med möbleringar: det som redan står blir den första
if (!Array.isArray(load().versions) || !load().versions.length) save({ versions: [{ id: 'v1', name: Array.isArray(saved.items) ? 'Min möblering' : 'Som i annonsen', items: startItems, updated: Date.now() }], current: 'v1' });
else if (!load().versions.some((v) => v.id === load().current)) save({ current: load().versions[0].id });
{ const s = load(), v = s.versions.find((q) => q.id === s.current); if (v && Array.isArray(saved.items)) startItems = v.items ?? startItems; }
world.setItems(startItems);
versionUI();
requestAnimationFrame(frame);
world.whenBaked().then(() => { document.documentElement.classList.add('ready'); showHint('orbit'); });
// om ljusberäkningen skulle dröja visas modellen ändå
setTimeout(() => document.documentElement.classList.add('ready'), 12000);

window.__app = { world, controls, editor, camera, renderer, THREE, applyLight, roomBox };
if (params.has('selftest')) import('./selftest.js').then((m) => m.install(window.__app));
