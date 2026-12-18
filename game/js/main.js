// Black Montana — Semt 1: Yüzey ve Giriş. Oyun çekirdeği.
import * as THREE from 'three';
import { TILE, START, SEARCH, INTERACT, ITEMS, KEYS, DOCS, ZONES, INFECTED, COLL_ITEMS, COLLECTIONS } from './data.js?v=7';
import { buildWorld, tileAt, moveCircle, rayWall, lineOfSight, findPath, hitsWorld, W, H } from './world.js?v=7';
import { makePlayer, makeInfected, animInfected, animPlayer } from './chars.js?v=7';
import { loadAssets } from './assets.js?v=7';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { input, initInput } from './input.js?v=7';
import { initAudio, sfx, setAmbience, setVolume } from './audio.js?v=7';
import { t, L, LINES, MUTTER, setLang, getLang } from './i18n.js?v=7';
import { initUI, ui } from './ui.js?v=7';

const $ = id => document.getElementById(id);
const SAVE_KEY = 'blackmontana_save_v1';
const SET_KEY = 'blackmontana_settings_v1';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* depolama yok */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* yok */ } }
};

export const settings = Object.assign({ lang: 'tr', vol: 80, quality: 'high', btn: 'normal' }, store.get(SET_KEY) || {});
if (!store.get(SET_KEY) && /Android|iPhone|iPad/i.test(navigator.userAgent) && (navigator.hardwareConcurrency || 4) < 6) settings.quality = 'low';
setLang(settings.lang);

const WEAPONS = {
  rifle: { magMax: 8, dmg: 40, rate: 0.42, range: 26, pellets: 1, spread: 0.0, reload: 1.6, snd: 'rifle' },
  shotgun: { magMax: 4, dmg: 22, rate: 0.95, range: 11, pellets: 7, spread: 0.16, reload: 2.2, snd: 'shotgun' }
};
const BAG_SIZE = 8;
const P_SPEED = 4.4, I_SPEED = 4.3, I_WALK = 1.1;

// ---------- Three.js
let renderer, composer, scene, camera, world, player, flashlight, muzzle, playerGlow, aimLine, bloodPts;
const clock = new THREE.Clock();
let G = null; // oyun durumu
export const game = { get G() { return G; } };
let mode = 'menu';

function makeRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: settings.quality === 'high', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.quality === 'high' ? 1.75 : 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = settings.quality === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  $('view').appendChild(renderer.domElement);
  camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.5, 120);
  window.addEventListener('resize', onResize);
}
function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer?.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

// Yüksek kalitede hafif parlama (lambalar, namlu alevi)
function makeComposer() {
  composer?.dispose?.();
  composer = null;
  if (settings.quality !== 'high') return;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2), 0.45, 0.5, 0.82));
  composer.addPass(new OutputPass());
}

// ---------- Yeni oyun durumu
function freshState() {
  return {
    p: { x: START.x * TILE, z: START.y * TILE, hp: 100, inf: 0, dir: [0, -1], weapon: 'rifle',
      w: { rifle: { mag: 8, res: 16, owned: true }, shotgun: { mag: 0, res: 0, owned: false } },
      bag: ['bandage', 'bandage', 'vaccine', null, null, null, null, null], quick: ['bandage', 'vaccine'],
      keys: [], docs: [], coll: [], credits: 0, battery: 100, light: true },
    depot: Array(16).fill(null),
    f: { power: false, open: {}, unlocked: {}, loot: {}, said: {}, kills: 0, dead: {}, corpseLoot: {}, restAt: -999, ended: false },
    time: 0
  };
}

// ---------- Oyunu başlat (yeni ya da kayıttan)
function startGame(save) {
  G = save ? JSON.parse(JSON.stringify(save)) : freshState();
  // eski sahneyi temizle
  if (scene) scene.traverse(o => { o.geometry?.dispose?.(); });
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070a);
  scene.fog = new THREE.FogExp2(0x06080b, 0.026);
  world = buildWorld(scene, settings.quality);
  makeComposer();

  player = makePlayer(settings.quality);
  scene.add(player);
  flashlight = new THREE.SpotLight(0xfff1d6, 0, 24, 0.5, 0.5, 1.3);
  flashlight.position.set(0.15, 1.3, -0.3);
  flashlight.target.position.set(0, 0, -8);
  player.add(flashlight, flashlight.target);
  if (settings.quality === 'high') {
    flashlight.castShadow = true;
    flashlight.shadow.mapSize.set(1024, 1024);
    flashlight.shadow.camera.near = 0.3;
    flashlight.shadow.bias = -0.0008;
  }
  muzzle = new THREE.PointLight(0xffc070, 0, 10, 1.5);
  muzzle.position.set(0.1, 1.36, -1.25);
  player.add(muzzle);
  playerGlow = new THREE.PointLight(0x8aa0c0, 4, 7, 1.4);
  playerGlow.position.set(0, 2.2, 0);
  player.add(playerGlow);

  const ag = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
  aimLine = new THREE.Line(ag, new THREE.LineBasicMaterial({ color: 0xff4030, transparent: true, opacity: 0.55 }));
  aimLine.visible = false;
  scene.add(aimLine);

  // kan parçacıkları
  const N = 160;
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).fill(-999), 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  { const g = dot.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.6, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  bloodPts = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0x7a0a08, size: 0.1, map: new THREE.CanvasTexture(dot), transparent: true, alphaTest: 0.3, depthWrite: false }));
  bloodPts.userData.parts = [];
  bloodPts.frustumCulled = false;
  scene.add(bloodPts);

  // kapı / kilit / arama durumlarını uygula
  for (const [k, d] of world.doors) {
    if (G.f.unlocked[k]) { d.locked = false; colorUnlocked(d); }
    if (G.f.open[k]) openDoor(d, true);
  }
  for (const s of SEARCH) if (G.f.loot[s.id] && G.f.loot[s.id].length === 0) hideRing(s.id);
  if (G.f.power) powerOn(true);

  // enfekteler
  G.inf = [];
  for (const d of INFECTED) {
    const e = { ...d, x: d.x * TILE, z: d.y * TILE, hp: 100, state: 'idle', dead: !!G.f.dead[d.id], seed: Math.random() * 10,
      speedNow: 0, bite: 0, lunge: 0, path: null, pathT: 0, lostT: 0, wander: null, wanderT: 0, mutterT: 3 + Math.random() * 6, facing: Math.random() * 6.28, hesitated: false, hes: 0 };
    if (e.dead) { const dd = G.f.dead[d.id]; dd.z = Math.min(dd.z, INSIDE_Z); e.x = dd.x; e.z = dd.z; e.fall = 1; } // eski kayıtlarda dışarıda ölenler içeri alınır
    e.mesh = makeInfected(d.look, settings.quality);
    e.mesh.position.set(e.x, 0, e.z);
    e.mesh.rotation.y = e.facing;
    scene.add(e.mesh);
    if (e.dead) { animInfected(e, 1, 0); bloodPool(e.x, e.z, 1.1); }
    G.inf.push(e);
  }
  G.fx = { tracers: [], bubbles: [], toastsT: 0, fade: 0, seen: new Set(), lastCombat: 0, chasing: 0, saidAfterT: 0, dripT: 2, screamT: 30, hurtT: 0, lowT: -99, ammoMsgT: 0, alertCount: 0 };
  G.fx.seen = new Set(G.seen || []);
  delete G.seen;

  player.position.set(G.p.x, 0, G.p.z);
  mode = 'play';
  showGameUI(true);
  input.reset?.();
  if (!save) setTimeout(() => say(LINES.start), 900);
  clock.getDelta();
  saveHot();
}

function serialize() {
  const s = JSON.parse(JSON.stringify({ p: G.p, depot: G.depot, f: G.f, time: G.time }));
  s.seen = [...G.fx.seen];
  return s;
}
function saveGame() {
  if (!G) return;
  store.set(SAVE_KEY, serialize());
  ui.toast(t('saved'));
}
function saveHot() {
  window.claude?.hot?.snapshot?.(() => (G && mode !== 'menu') ? { save: serialize() } : {});
}

// ---------- Kapılar
function openDoor(d, silent) {
  d.open = true;
  G.f.open[`${d.x},${d.y}`] = true;
  d.mesh.visible = false;
  if (d.led) d.led.visible = false;
  if (!silent) sfx.door();
}
function colorUnlocked(d) {
  if (d.led) d.led.material.emissive.setHex(0x22ff55);
  d.mesh.material.color.setHex(0x4f5a5e);
}

// ---------- Elektrik
function powerOn(silent) {
  G.f.power = true;
  for (const r of world.lights.room) r.light.intensity = r.alarm ? 18 : 20;
  world.elevPanel.material.emissive.setHex(0x22ff55);
  world.elevPanel.material.emissiveIntensity = 1.5;
  world.lights.hemi.intensity = 0.5;
  if (!silent) { sfx.power(); say(LINES.power); }
}

function hideRing(id) {
  const m = world.searchMeshes.get(id);
  if (m) m.ring.visible = false;
}

// ---------- Konuşma balonları
export function say(line, dur = 4) {
  if (!line || !G) return;
  ui.bubble('player', L(line), dur);
}
function sayOnce(key, dur) {
  if (G.f.said[key]) return;
  G.f.said[key] = 1;
  say(LINES[key], dur);
}

// ---------- Hasar ve ölüm
function hurtPlayer(hp, inf, from) {
  G.p.hp = Math.max(0, G.p.hp - hp);
  G.p.inf = Math.min(100, G.p.inf + inf);
  G.fx.hurtT = G.time;
  sfx.bite();
  setTimeout(() => sfx.hurt(), 120);
  if (from) {
    const dx = G.p.x - from.x, dz = G.p.z - from.z, d = Math.hypot(dx, dz) || 1;
    [G.p.x, G.p.z] = moveCircle(world, G.p.x, G.p.z, dx / d * 0.5, dz / d * 0.5, 0.38);
  }
  bloodBurst(G.p.x, 1.1, G.p.z, 10);
  if (G.p.hp <= 0 || G.p.inf >= 100) die(G.p.inf >= 100);
}

function die(byInfection) {
  mode = 'dead';
  input.reset();
  showGameUI(false);
  ui.death(byInfection, !!store.get(SAVE_KEY));
}

// ---------- Kan
const bloodMat = new THREE.MeshBasicMaterial({ color: 0x3d0505, transparent: true, opacity: 0.9, depthWrite: false });
function bloodPool(x, z, r) {
  if (z > 13 * TILE) return; // dışarıda kan yok
  const m = new THREE.Mesh(new THREE.CircleGeometry(r * (0.7 + Math.random() * 0.5), 14), bloodMat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x + (Math.random() - 0.5) * 0.3, 0.035 + Math.random() * 0.01, z + (Math.random() - 0.5) * 0.3);
  m.scale.x = 0.7 + Math.random() * 0.6;
  scene.add(m);
}
function bloodBurst(x, y, z, n) {
  if (z > 13 * TILE) return;
  const parts = bloodPts.userData.parts;
  for (let i = 0; i < n; i++) {
    if (parts.length > 150) parts.shift();
    parts.push({ x, y, z, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.5 + Math.random() * 0.4 });
  }
  if (Math.random() < 0.6) bloodPool(x, z, 0.25);
}
function updateBlood(dt) {
  const parts = bloodPts.userData.parts;
  const arr = bloodPts.geometry.attributes.position.array;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt; p.vy -= 9 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.05) { p.y = 0.05; p.vx *= 0.5; p.vz *= 0.5; p.vy = 0; }
    if (p.life <= 0) parts.splice(i, 1);
  }
  for (let i = 0; i < arr.length / 3; i++) {
    const p = parts[i];
    arr[i * 3] = p ? p.x : -999; arr[i * 3 + 1] = p ? p.y : -999; arr[i * 3 + 2] = p ? p.z : -999;
  }
  bloodPts.geometry.attributes.position.needsUpdate = true;
}

// ---------- Ateş etme
function currentAim() {
  // nişan yönü: ateş tuşunu sürükleyince o yön, değilse bakılan yön
  let dx, dz;
  if (input.aimActive) [dx, dz] = screenToWorld(input.aimX, input.aimY);
  else [dx, dz] = G.p.dir;
  // hafif nişan yardımı
  const cone = input.aimActive ? 0.17 : 0.3;
  let best = null, bestA = cone;
  for (const e of G.inf) {
    if (e.dead) continue;
    const ex = e.x - G.p.x, ez = e.z - G.p.z, d = Math.hypot(ex, ez);
    if (d > 20 || d < 0.1) continue;
    const a = Math.acos(Math.max(-1, Math.min(1, (ex * dx + ez * dz) / d)));
    if (a < bestA && lineOfSight(world, G.p.x, G.p.z, e.x, e.z)) { bestA = a; best = [ex / d, ez / d]; }
  }
  if (best) { dx = dx * 0.35 + best[0] * 0.65; dz = dz * 0.35 + best[1] * 0.65; const n = Math.hypot(dx, dz); dx /= n; dz /= n; }
  return [dx, dz];
}

function fire() {
  const w = G.p.w[G.p.weapon], W0 = WEAPONS[G.p.weapon];
  if (G.p.reloadT > 0 || G.p.fireCd > 0) return;
  if (w.mag <= 0) {
    if (G.time - G.fx.ammoMsgT > 1.2) { sfx.empty(); G.fx.ammoMsgT = G.time; if (w.res <= 0) ui.toast(t('noAmmo')); }
    if (w.res > 0) reload();
    return;
  }
  w.mag--;
  G.p.fireCd = W0.rate;
  const [ax, az] = currentAim();
  G.p.dir = [ax, az];
  sfx[W0.snd]();
  muzzle.intensity = 40;
  player.userData.kick = 1;
  G.fx.muzzleT = 0.06;
  const ox = G.p.x + ax * 0.9, oz = G.p.z + az * 0.9;
  for (let k = 0; k < W0.pellets; k++) {
    const sp = (Math.random() - 0.5) * 2 * W0.spread;
    const c = Math.cos(sp), s = Math.sin(sp);
    const dx = ax * c - az * s, dz = ax * s + az * c;
    const wallD = rayWall(world, G.p.x, G.p.z, dx, dz, W0.range);
    let hit = null, hitT = wallD;
    for (const e of G.inf) {
      if (e.dead) continue;
      const ex = e.x - G.p.x, ez = e.z - G.p.z;
      const tt = ex * dx + ez * dz;
      if (tt < 0 || tt > hitT) continue;
      const px = ex - dx * tt, pz = ez - dz * tt;
      if (px * px + pz * pz < 0.5 * 0.5) { hit = e; hitT = tt; }
    }
    addTracer(ox, oz, G.p.x + dx * hitT, G.p.z + dz * hitT);
    if (hit) {
      const fall = G.p.weapon === 'shotgun' ? Math.max(0.35, 1 - Math.max(0, hitT - 5) / 8) : 1;
      damageInfected(hit, W0.dmg * fall, dx, dz);
    }
  }
}

function reload() {
  const w = G.p.w[G.p.weapon], W0 = WEAPONS[G.p.weapon];
  if (G.p.reloadT > 0 || w.mag >= W0.magMax || w.res <= 0) return;
  G.p.reloadT = W0.reload;
  sfx.reload();
}
function finishReload() {
  const w = G.p.w[G.p.weapon], W0 = WEAPONS[G.p.weapon];
  const n = Math.min(W0.magMax - w.mag, w.res);
  w.mag += n; w.res -= n;
}
function swapWeapon() {
  const order = ['rifle', 'shotgun'].filter(k => G.p.w[k].owned);
  if (order.length < 2) return;
  G.p.weapon = order[(order.indexOf(G.p.weapon) + 1) % order.length];
  G.p.reloadT = 0;
  ui.toast(t(G.p.weapon));
  sfx.reload();
}

function addTracer(x0, z0, x1, z1) {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, 1.2, z0), new THREE.Vector3(x1, 1.1, z1)]);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.9 }));
  scene.add(l);
  G.fx.tracers.push({ l, t: 0.07 });
}

function damageInfected(e, dmg, dx, dz) {
  e.hp -= dmg;
  e.hitT = 0.18;
  sfx.hit();
  bloodBurst(e.x, 1.1, e.z, 8);
  if (e.state !== 'chase') alertInfected(e);
  if (e.hp <= 0) killInfected(e, dx, dz);
}

function killInfected(e) {
  e.dead = true; e.state = 'dead';
  G.f.kills++;
  G.f.dead[e.id] = { x: e.x, z: e.z };
  bloodPool(e.x, e.z, 1.1);
  bloodBurst(e.x, 0.9, e.z, 16);
  ui.mutterOff(e.id);
  // üzerinde eşya taşıyanlar bırakır
  const drops = { guard: [{ ammo: 'rifle', n: 4 }, { credits: 10 }], cia: [{ ammo: 'rifle', n: 6 }, { credits: 20 }], office: [{ credits: 15 }], tech: [{ item: 'scrap' }], sci: [] }[e.look] || [];
  if (drops.length) G.f.corpseLoot[e.id] = drops;
  if (!G.f.said.firstKill) { setTimeout(() => sayOnce('firstKill'), 900); }
  G.fx.lastKillT = G.time;
}

// ---------- Enfekte yapay zekâsı
function alertInfected(e) {
  if (e.state === 'chase') return;
  e.state = 'chase';
  e.lostT = 0;
  ui.mutterOff(e.id);
  const d = Math.hypot(e.x - G.p.x, e.z - G.p.z);
  sfx.growl(d);
  if (Math.random() < 0.5) sfx.shriek();
  // nadiren bir an duraksar, insan gibi bakar
  if (!e.hesitated && d > 5 && Math.random() < 0.25) { e.hesitated = true; e.hes = 1.1; ui.bubble(e.id, '...?', 1.2, true); }
}

const INSIDE_Z = 13 * TILE - 0.5; // ana giriş eşiği
function updateInfected(dt) {
  let chasing = 0;
  const lit = G.f.power;
  for (const e of G.inf) {
    if (e.dead) { animInfected(e, dt, G.time); continue; }
    const dx = G.p.x - e.x, dz = G.p.z - e.z, d = Math.hypot(dx, dz);
    // görüş
    const sightR = (lit ? 15 : 11) + (G.p.light && G.p.battery > 0 ? 3 : 0);
    let sees = false;
    // enfekteler tesisin dışına çıkmaz ve dışarıdaki oyuncuyu kovalamaz
    const pOut = G.p.z > INSIDE_Z + 0.6;
    if (d < sightR && !pOut) {
      const fa = [-Math.sin(e.facing), -Math.cos(e.facing)];
      const dot = (dx * fa[0] + dz * fa[1]) / (d || 1);
      const inFov = d < 3.5 || dot > -0.2 || e.state === 'chase';
      if (inFov && e.idle !== 'huddle' || d < 4) sees = lineOfSight(world, e.x, e.z, G.p.x, G.p.z);
    }
    if (sees && e.state !== 'chase') alertInfected(e);

    let mx = 0, mz = 0, sp = 0;
    if (e.state === 'chase') {
      chasing++;
      if (e.hes > 0) { e.hes -= dt; e.speedNow = 0; faceTo(e, dx, dz, dt); animInfected(e, dt, G.time); e.mesh.position.set(e.x, 0, e.z); continue; }
      if (sees) { e.lostT = 0; e.lastX = G.p.x; e.lastZ = G.p.z; e.path = null; mx = dx / d; mz = dz / d; }
      else {
        e.lostT += dt;
        e.pathT -= dt;
        if (!e.path || e.pathT <= 0) {
          e.path = findPath(world, Math.floor(e.x / TILE), Math.floor(e.z / TILE), Math.floor(G.p.x / TILE), Math.floor(G.p.z / TILE));
          e.pathT = 0.7;
          if (e.path) e.path.shift();
        }
        if (e.path && e.path.length) {
          const [tx, ty] = e.path[0];
          const door = world.doors.get(`${tx},${ty}`);
          if (door && !door.open && !door.locked) { openDoor(door); }
          const wx = tx * TILE + TILE / 2 - e.x, wz = ty * TILE + TILE / 2 - e.z, wd = Math.hypot(wx, wz);
          if (wd < 0.4) e.path.shift(); else { mx = wx / wd; mz = wz / wd; }
        }
        if (e.lostT > (pOut ? 3 : 8)) { e.state = 'idle'; e.idle = 'wander'; e.path = null; }
      }
      sp = I_SPEED;
      // atılma ve ısırma
      e.bite -= dt;
      if (d < 2.4 && sees) e.lunge = 0.3;
      if (e.lunge > 0) { e.lunge -= dt; sp *= 1.25; }
      if (d < 1.05 && e.bite <= 0) { e.bite = 1.3; hurtPlayer(14, 10, e); if (mode !== 'play') return; }
      if (d < 0.85) sp = 0;
    } else {
      // boşta: dolaş, mırıldan, kıvrıl
      if (e.idle === 'wander') {
        e.wanderT -= dt;
        if (!e.wander || e.wanderT <= 0) {
          const a = Math.random() * 6.28;
          e.wander = [e.x + Math.cos(a) * 3, e.z + Math.sin(a) * 3];
          e.wanderT = 3 + Math.random() * 4;
        }
        const wx = e.wander[0] - e.x, wz = e.wander[1] - e.z, wd = Math.hypot(wx, wz);
        if (wd > 0.3) { mx = wx / wd; mz = wz / wd; sp = I_WALK; }
      }
      if (d < 10) {
        e.mutterT -= dt;
        if (e.mutterT <= 0) { e.mutterT = 7 + Math.random() * 6; ui.bubble(e.id, L(MUTTER[Math.floor(Math.random() * MUTTER.length)]), 2.6, true); }
      }
    }
    // ayrışma
    for (const o of G.inf) {
      if (o === e || o.dead) continue;
      const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
      if (od < 0.8 && od > 0.001) { mx += ox / od * 0.6; mz += oz / od * 0.6; }
    }
    const ml = Math.hypot(mx, mz);
    if (ml > 0.01 && sp > 0) {
      const before = [e.x, e.z];
      [e.x, e.z] = moveCircle(world, e.x, e.z, mx / ml * sp * dt, mz / ml * sp * dt, 0.35);
      if (e.z > INSIDE_Z) { e.z = INSIDE_Z; if (e.state === 'idle') e.wanderT = 0; }
      e.speedNow = Math.hypot(e.x - before[0], e.z - before[1]) / dt;
      if (e.state === 'idle' && e.speedNow < 0.2) e.wanderT = 0;
      faceTo(e, e.state === 'chase' && sees ? dx : mx, e.state === 'chase' && sees ? dz : mz, dt);
    } else e.speedNow = 0;
    e.mesh.position.set(e.x, 0, e.z);
    e.mesh.rotation.y = e.facing;
    animInfected(e, dt, G.time);
  }
  // çatışma sonrası iç ses
  if (G.fx.chasing > 0 && chasing === 0 && G.fx.lastKillT && G.time - G.fx.lastKillT < 3) {
    if (G.f.said.firstKill && Math.random() < 0.6 && G.time - G.fx.saidAfterT > 20) {
      G.fx.saidAfterT = G.time;
      const ln = LINES.after[Math.floor(Math.random() * LINES.after.length)];
      setTimeout(() => say(ln), 1500);
    }
  }
  G.fx.chasing = chasing;
}
function faceTo(e, dx, dz, dt) {
  const target = Math.atan2(-dx, -dz);
  let diff = target - e.facing;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  e.facing += diff * Math.min(1, dt * 10);
}

// ---------- Ekran yönünden dünya yönüne (sabit izometrik kamera)
const CAM = new THREE.Vector3(7.6, 12.6, 7.6);
const camDbg = { k: 1 };
function screenToWorld(sx, sy) {
  // ekranda sağ = (1,0,-1)/√2, ekranda yukarı = (-1,0,-1)/√2
  const k = Math.SQRT1_2;
  const x = sx * k + (-sy) * (-k);
  const z = sx * (-k) + (-sy) * (-k);
  const n = Math.hypot(x, z) || 1;
  return [x / n, z / n];
}

// ---------- Etkileşimler
let nearAct = null;
function findInteraction() {
  const px = G.p.x, pz = G.p.z;
  let best = null, bd = 1e9;
  const consider = (d, obj) => { if (d < bd) { bd = d; best = obj; } };
  for (const [k, d] of world.doors) {
    if (d.open) continue;
    const dd = Math.hypot(d.x * TILE + 1 - px, d.y * TILE + 1 - pz);
    if (dd < 2.0) consider(dd, { type: 'door', door: d, key: k });
  }
  for (const s of SEARCH) {
    const rem = G.f.loot[s.id];
    if (rem && rem.length === 0) continue;
    const dd = Math.hypot(s.x * TILE - px, s.y * TILE - pz);
    if (dd < 2.0) consider(dd - 0.2, { type: 'search', s });
  }
  for (const e of G.inf) {
    if (!e.dead || !G.f.corpseLoot[e.id] || !G.f.corpseLoot[e.id].length) continue;
    const dd = Math.hypot(e.x - px, e.z - pz);
    if (dd < 1.8) consider(dd, { type: 'corpse', e });
  }
  for (const it of INTERACT) {
    const dd = Math.hypot(it.x * TILE - px, it.y * TILE - pz);
    if (dd < 2.3) consider(dd, { type: it.type, it });
  }
  return best;
}

function actLabel(a) {
  if (!a) return null;
  if (a.type === 'door') {
    if (!a.door.locked) return [t('act_open'), false];
    if (a.door.lock?.code) return [t('act_keypad'), true];
    if (G.p.keys.includes(a.door.lock.key)) return [t('act_open') + ' — ' + L(KEYS[a.door.lock.key].name), false];
    return [t('act_locked') + ' — ' + L(KEYS[a.door.lock.key].name), true];
  }
  if (a.type === 'search') return [t(a.s.kind === 'recorder' ? 'act_read' : 'act_search') + ': ' + L(a.s.name), false];
  if (a.type === 'corpse') return [t('act_search'), false];
  return [t('act_' + a.type), false];
}

function doAction() {
  const a = nearAct;
  if (!a || mode !== 'play') return;
  if (a.type === 'door') {
    const d = a.door;
    if (!d.locked) { openDoor(d); return; }
    if (d.lock?.code) { openModal(); ui.keypad(code => {
      if (code === d.lock.code) { unlock(d); closeModal(); return true; }
      sfx.locked(); return false;
    }, closeModal); return; }
    if (d.lock?.key && G.p.keys.includes(d.lock.key)) { unlock(d); return; }
    sfx.locked(); ui.toast(t('needRed'));
    return;
  }
  if (a.type === 'search') { openLoot(a.s.id, L(a.s.name), a.s.loot, a.s.line); return; }
  if (a.type === 'corpse') { openLoot('corpse:' + a.e.id, t('act_search'), null); return; }
  if (a.type === 'generator') {
    if (G.f.power) return;
    if (G.p.keys.includes('fuse')) { G.p.keys = G.p.keys.filter(k => k !== 'fuse'); ui.toast(t('fuseIn')); powerOn(); saveGame(); }
    else { sfx.locked(); ui.toast(t('needFuse')); }
    return;
  }
  if (a.type === 'elevator') {
    if (!G.f.power) { sfx.locked(); ui.toast(t('needPower')); return; }
    G.f.ended = true;
    saveGame();
    say(LINES.elevator, 3);
    sfx.elevator();
    mode = 'end';
    input.reset();
    setTimeout(() => { showGameUI(false); ui.end({ kills: G.f.kills, docs: G.p.docs.length, totalDocs: Object.keys(DOCS).length, coll: G.p.coll.length }); }, 2600);
    return;
  }
  if (a.type === 'terminal') { openModal(); ui.terminal(() => { closeModal(); if (G.f.askedSurvivors) setTimeout(() => sayOnce('lied'), 600); }, () => { G.f.askedSurvivors = true; }); return; }
  if (a.type === 'depot') { openModal(); ui.depot(G, closeModal); return; }
  if (a.type === 'bed') {
    if (G.time - G.f.restAt < 60) { ui.toast(t('rested')); return; }
    G.f.restAt = G.time;
    G.p.hp = Math.min(100, G.p.hp + 30);
    ui.toast(t('rested'));
    saveGame();
  }
}

function unlock(d) {
  d.locked = false;
  G.f.unlocked[`${d.x},${d.y}`] = true;
  colorUnlocked(d);
  sfx.beep();
  ui.toast(t('unlocked'));
  openDoor(d);
}

function openLoot(id, title, base, line) {
  if (!G.f.loot[id]) G.f.loot[id] = id.startsWith('corpse:') ? (G.f.corpseLoot[id.slice(7)] || []) : base.map(x => ({ ...x }));
  if (line) sayOnce(line);
  openModal();
  ui.loot(title, G.f.loot[id], entry => takeLoot(entry), () => {
    // aranan obje boşaldıysa halka söner
    if (G.f.loot[id].length === 0) {
      if (id.startsWith('corpse:')) G.f.corpseLoot[id.slice(7)] = [];
      else hideRing(id);
    }
    closeModal();
  });
}

// tek bir ganimeti al: başarılıysa true
function takeLoot(x) {
  const p = G.p;
  if (x.item) {
    const i = p.bag.indexOf(null);
    if (i < 0) { ui.toast(t('bagFull')); return false; }
    p.bag[i] = x.item;
    ui.toast(`${t('picked')}: ${L(ITEMS[x.item].name)}`);
  } else if (x.ammo) {
    p.w[x.ammo].res += x.n;
    ui.toast(`+${x.n} ${t(x.ammo === 'rifle' ? 'rifleAmmo' : 'shells')}`);
  } else if (x.credits) {
    p.credits += x.credits;
    ui.toast(`+${x.credits} ${t('credit')}`);
  } else if (x.doc) {
    if (!p.docs.includes(x.doc)) p.docs.push(x.doc);
    ui.toast(L(DOCS[x.doc].title));
  } else if (x.key) {
    if (!p.keys.includes(x.key)) p.keys.push(x.key);
    ui.toast(L(KEYS[x.key].name));
    if (x.key === 'redcard') { setTimeout(() => sayOnce('card'), 400); setTimeout(saveGame, 100); }
  } else if (x.coll) {
    if (!p.coll.includes(x.coll)) p.coll.push(x.coll);
    const c = COLL_ITEMS[x.coll];
    ui.toast(`${L(COLLECTIONS[c.set].name)}: ${L(c.name)}`);
  } else if (x.weapon) {
    p.w[x.weapon].owned = true;
    ui.toast(t('weaponFound'));
  }
  sfx.pick();
  return true;
}

// ---------- Eşya kullanımı
export function useItem(slot) {
  const p = G.p, id = p.bag[slot];
  if (!id) return false;
  if (id === 'bandage' || id === 'firstaid') {
    if (p.hp >= 100) { ui.toast(t('cantUse')); return false; }
    p.hp = Math.min(100, p.hp + (id === 'bandage' ? 35 : 80));
    ui.toast(t('healed'));
  } else if (id === 'vaccine') {
    if (p.inf <= 0) { ui.toast(t('cantUse')); return false; }
    p.inf = Math.max(0, p.inf - 40);
    ui.toast(t('vaccinated'));
  } else if (id === 'battery') {
    if (p.battery >= 99) { ui.toast(t('cantUse')); return false; }
    p.battery = 100;
    ui.toast(t('batteryIn'));
  } else if (id === 'scrap') { ui.toast(t('scrapInfo')); return false; }
  else if (id === 'watch') { ui.toast(t('treasureInfo')); return false; }
  p.bag[slot] = null;
  sfx.pick();
  return true;
}
function useQuick(i) {
  const type = G.p.quick[i];
  const slot = G.p.bag.indexOf(type);
  if (slot < 0) { ui.toast(t('empty')); return; }
  useItem(slot);
}

// ---------- Modallar ve duraklatma
function openModal() { mode = 'modal'; input.reset(); }
function closeModal() { ui.close(); if (G && !G.f.ended && G.p.hp > 0) mode = 'play'; clock.getDelta(); }

function showGameUI(on) {
  $('hud').classList.toggle('hidden', !on);
  $('controls').classList.toggle('hidden', !on);
}

// ---------- Döngü
let fadeT = 0, mapT = 0, actT = 0;
function update(dt) {
  G.time += dt;
  const p = G.p;
  // hareket
  let mx = input.mx, my = input.my;
  const ml = Math.hypot(mx, my);
  if (ml > 0.05) {
    const [wx, wz] = screenToWorld(mx / ml, my / ml);
    const sp = P_SPEED * Math.min(1, ml) * (input.firing ? 0.6 : 1);
    [p.x, p.z] = moveCircle(world, p.x, p.z, wx * sp * dt, wz * sp * dt, 0.38);
    if (!input.firing) p.dir = [wx, wz];
  }
  // nişan ve ateş
  p.fireCd = Math.max(0, (p.fireCd || 0) - dt);
  if (p.reloadT > 0) { p.reloadT -= dt; if (p.reloadT <= 0) { p.reloadT = 0; finishReload(); } }
  if (input.firing) {
    const [ax, az] = currentAim();
    p.dir = [ax, az];
    fire();
    const dist = rayWall(world, p.x, p.z, ax, az, WEAPONS[p.weapon].range);
    const pos = aimLine.geometry.attributes.position;
    pos.setXYZ(0, p.x + ax * 0.6, 1.15, p.z + az * 0.6);
    pos.setXYZ(1, p.x + ax * dist, 1.0, p.z + az * dist);
    pos.needsUpdate = true;
    aimLine.visible = true;
  } else aimLine.visible = false;

  player.position.set(p.x, 0, p.z);
  player.rotation.y = Math.atan2(-p.dir[0], -p.dir[1]);
  const moving = ml > 0.05;
  animPlayer(player, dt, G.time, moving ? Math.min(1, ml) : 0, input.firing);
  // ay ışığı gölgesi oyuncuyu izler
  const mo = world.lights.moon;
  mo.position.set(p.x + world.lights.moonOff.x, world.lights.moonOff.y, p.z + world.lights.moonOff.z);
  mo.target.position.set(p.x, 0, p.z);
  mo.target.updateMatrixWorld();

  // fener
  if (p.light && p.battery > 0) { p.battery = Math.max(0, p.battery - dt * 100 / 260); flashlight.intensity = p.battery < 12 ? 40 * (0.6 + Math.random() * 0.4) : 55; }
  else flashlight.intensity = 0;
  // namlu ışığı
  if (G.fx.muzzleT > 0) { G.fx.muzzleT -= dt; if (G.fx.muzzleT <= 0) muzzle.intensity = 0; }
  // izler
  for (let i = G.fx.tracers.length - 1; i >= 0; i--) {
    const tr = G.fx.tracers[i];
    tr.t -= dt;
    tr.l.material.opacity = Math.max(0, tr.t / 0.07);
    if (tr.t <= 0) { scene.remove(tr.l); tr.l.geometry.dispose(); G.fx.tracers.splice(i, 1); }
  }
  updateBlood(dt);
  updateInfected(dt);
  if (mode !== 'play') return;

  // kendiliğinden az can yenilenmesi (30'a kadar)
  if (G.time - G.fx.hurtT > 6 && p.hp < 30) p.hp = Math.min(30, p.hp + dt * 2);
  if (p.hp < 30 && G.time - G.fx.lowT > 60) { G.fx.lowT = G.time; say(LINES.lowHp); }
  if (p.inf >= 50) sayOnce('infHigh');

  // bölgeler
  const tx = Math.floor(p.x / TILE), ty = Math.floor(p.z / TILE);
  for (const z of ZONES) {
    if (tx >= z.x0 && tx <= z.x1 && ty >= z.y0 && ty <= z.y1) {
      if (z.id === 'gen' && G.f.power) continue;
      if (z.line) sayOnce(z.line);
      if (z.safe && !G.fx.inSafe) { G.fx.inSafe = true; saveGame(); }
      if (z.id === 'building' && !G.f.said.cp1) { G.f.said.cp1 = 1; saveGame(); }
    } else if (z.safe) G.fx.inSafe = false;
  }

  // ortam
  const outdoor = tileAt(tx, ty) === ',' || ty >= 14;
  setAmbience(outdoor, G.f.power);
  world.snow.visible = ty >= 13;
  const sp = world.snow.geometry.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    let y = sp.getY(i) - dt * 1.6;
    if (y < 0) y += 14;
    sp.setY(i, y);
  }
  sp.needsUpdate = true;
  world.snow.position.set(p.x, 0, p.z);
  if (!outdoor) {
    G.fx.dripT -= dt;
    if (G.fx.dripT <= 0) { G.fx.dripT = 2 + Math.random() * 5; sfx.drip(); }
  }
  G.fx.screamT -= dt;
  if (G.fx.screamT <= 0) { G.fx.screamT = 40 + Math.random() * 40; sfx.distantScream(); }

  // ışıklar
  if (G.f.power) {
    for (const r of world.lights.room) {
      if (r.flicker) r.light.intensity = Math.random() < 0.06 ? 2 : 20;
      if (r.alarm) r.light.intensity = 10 + Math.sin(G.time * 6) * 9;
    }
  }
  world.lights.booth.intensity = Math.random() < 0.04 ? 0.5 : 6;

  // duvar saydamlaştırma
  fadeT -= dt;
  if (fadeT <= 0) {
    fadeT = 0.12;
    for (const w of world.walls) {
      const dx = w.position.x - p.x, dz = w.position.z - p.z;
      const s = dx + dz, dd = Math.abs(dx - dz);
      const fade = s > 0.6 && s < 10 && dd < 3.4;
      w.material = fade ? w.userData.fadeMat : w.userData.mat;
    }
  }

  // etkileşim tuşu
  actT -= dt;
  if (actT <= 0) {
    actT = 0.15;
    nearAct = findInteraction();
    ui.setAct(actLabel(nearAct));
  }
  // mini harita
  mapT -= dt;
  if (mapT <= 0) {
    mapT = 0.25;
    for (let y = ty - 4; y <= ty + 4; y++) for (let x = tx - 4; x <= tx + 4; x++) if (x >= 0 && y >= 0 && x < W && y < H) G.fx.seen.add(y * W + x);
    ui.minimap(G, tx, ty);
  }
  ui.hud(G, WEAPONS);
}

function updateCamera() {
  const portrait = window.innerHeight > window.innerWidth;
  const k = (portrait ? 1.55 : 1) * camDbg.k;
  camera.position.set(G.p.x + CAM.x * k, CAM.y * k, G.p.z + CAM.z * k);
  camera.lookAt(G.p.x, 0.8, G.p.z);
}

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());
  if (!G || mode === 'menu') return;
  if (mode === 'play') update(dt);
  else if (mode === 'end') { G.time += dt; updateBlood(dt); }
  updateCamera();
  ui.updateBubbles(G, camera, player);
  if (composer) composer.render(); else renderer.render(scene, camera);
}

// ---------- Ana menü akışı
function toMenu() {
  mode = 'menu';
  showGameUI(false);
  ui.close();
  ui.menu(!!store.get(SAVE_KEY));
  saveHot();
}

function requestFS() {
  try {
    const el = document.documentElement;
    const r = el.requestFullscreen?.({ navigationUI: 'hide' });
    r?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
  } catch { /* izin yok */ }
}

const api = {
  t, L, settings, game,
  newGame() {
    initAudio(); requestFS();
    const go = () => ui.briefing(() => { ui.close(); store.del(SAVE_KEY); startGame(null); $('menu').classList.add('hidden'); ui.rotateHint(); });
    go();
  },
  continueGame() {
    initAudio(); requestFS();
    const s = store.get(SAVE_KEY);
    if (!s) return;
    $('menu').classList.add('hidden');
    startGame(s);
    ui.rotateHint();
  },
  fromSave() { ui.close(); const s = store.get(SAVE_KEY); if (s) { startGame(s); } else toMenu(); },
  toMenu,
  saveSettings() {
    store.set(SET_KEY, settings);
    setLang(settings.lang);
    setVolume(settings.vol / 100);
    document.documentElement.style.setProperty('--btn', { small: '54px', normal: '64px', large: '76px' }[settings.btn]);
    document.documentElement.lang = settings.lang;
    ui.relabel();
  },
  applyQuality() {
    const hi = settings.quality === 'high';
    renderer.shadowMap.enabled = hi;
    if (flashlight) flashlight.castShadow = hi;
    if (world) world.lights.moon.castShadow = hi;
    if (scene) makeComposer();
    scene?.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  },
  pause() { if (mode !== 'play') return; openModal(); ui.pause(); },
  resume: closeModal,
  useItem, useQuick,
  reload: () => mode === 'play' && reload(),
  swap: () => mode === 'play' && swapWeapon(),
  light: () => { if (mode !== 'play') return; G.p.light = !G.p.light; sfx.beep(); },
  act: doAction,
  getSave: () => G ? serialize() : store.get(SAVE_KEY),
  isPlaying: () => mode === 'play'
};

// ---------- Açılış
function boot(hotData) {
  if (hotData && hotData.save) store.set(SAVE_KEY, hotData.save);
  makeRenderer();
  initInput(document.body);
  initUI(api);
  api.saveSettings();
  setVolume(settings.vol / 100);
  const pct = $('loadPct');
  loadAssets(f => { if (pct) pct.textContent = `yükleniyor… %${Math.round(f * 100)}`; }).then(() => {
    $('loading').remove();
    toMenu();
    loop();
  }).catch(err => { if (pct) pct.textContent = 'Yükleme hatası: ' + err.message; console.error(err); });
  // test ve hata ayıklama için
  window.__bm = { camDbg, get player() { return player; }, api, get G() { return G; }, get mode() { return mode; }, startGame, world: () => world };
}

if (window.claude?.hot?.ready) window.claude.hot.ready(boot);
else boot(window.claude?.hot?.data ?? {});
