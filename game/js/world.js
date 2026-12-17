// Haritadan 3D sahneyi kurar: zemin, duvarlar, kapılar, eşyalar, ışıklar, kar.
import * as THREE from 'three';
import { MAP, TILE, PROPS, SEARCH, INTERACT, LOCKS } from './data.js';

export const W = MAP[0].length, H = MAP.length;
export const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 'R' : MAP[y][x];
const SOLID = new Set(['#', 'R', 'F']);

export function buildWorld(scene, quality) {
  const world = { doors: new Map(), walls: [], lights: {}, props: [], snow: null, searchMeshes: new Map() };

  // --- Malzemeler
  const mat = {
    snow: new THREE.MeshStandardMaterial({ color: 0xdfe7ee, roughness: 0.95 }),
    road: new THREE.MeshStandardMaterial({ color: 0x5b6168, roughness: 0.9 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x3a3c3c, roughness: 0.85 }),
    safe: new THREE.MeshStandardMaterial({ color: 0x343d36, roughness: 0.85 }),
    elev: new THREE.MeshStandardMaterial({ color: 0x4a4436, roughness: 0.6, metalness: 0.5 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x6d6f6a, roughness: 0.9 }),
    wallFade: new THREE.MeshStandardMaterial({ color: 0x6d6f6a, roughness: 0.9, transparent: true, opacity: 0.18, depthWrite: false }),
    rock: new THREE.MeshStandardMaterial({ color: 0x3c3f44, roughness: 1 }),
    snowBank: new THREE.MeshStandardMaterial({ color: 0xb9c4ce, roughness: 1 }),
    fence: new THREE.MeshStandardMaterial({ color: 0x777b80, roughness: 0.6, metalness: 0.6 }),
    door: new THREE.MeshStandardMaterial({ color: 0x4f5a5e, roughness: 0.6, metalness: 0.4 }),
    lockedDoor: new THREE.MeshStandardMaterial({ color: 0x6a2b2b, roughness: 0.5, metalness: 0.5 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x55595c, roughness: 0.5, metalness: 0.6 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.9, metalness: 0.3 }),
    truck: new THREE.MeshStandardMaterial({ color: 0x2f3a33, roughness: 0.7, metalness: 0.3 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x7a7f73, roughness: 1 }),
    blood: new THREE.MeshStandardMaterial({ color: 0x3a0404, roughness: 0.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0x000000 }),
    green: new THREE.MeshStandardMaterial({ color: 0x113311, emissive: 0x22ff55, emissiveIntensity: 1.5 }),
    redLamp: new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0x000000 })
  };
  world.mat = mat;

  // --- Zemin: büyük kar düzlemi + iç zemin karoları
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W * TILE + 40, H * TILE + 40), mat.snow);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W * TILE / 2, 0, H * TILE / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(4 * TILE, 20 * TILE), mat.road);
  road.rotation.x = -Math.PI / 2;
  road.position.set(15 * TILE, 0.01, 24 * TILE);
  road.receiveShadow = true;
  scene.add(road);

  const tileGeo = new THREE.PlaneGeometry(TILE, TILE);
  tileGeo.rotateX(-Math.PI / 2);
  const floorKinds = { '.': mat.floor, 'S': mat.safe, 'E': mat.elev, 'D': mat.floor, 'K': mat.floor };
  const counts = {};
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    if (floorKinds[c]) counts[c] = (counts[c] || 0) + 1;
  }
  const inst = {}, idx = {};
  for (const k in counts) {
    inst[k] = new THREE.InstancedMesh(tileGeo, floorKinds[k], counts[k]);
    inst[k].receiveShadow = true;
    idx[k] = 0;
    scene.add(inst[k]);
  }
  const m4 = new THREE.Matrix4();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    if (!inst[c]) continue;
    m4.makeTranslation(x * TILE + TILE / 2, 0.02, y * TILE + TILE / 2);
    inst[c].setMatrixAt(idx[c]++, m4);
  }

  // --- Duvarlar (tek tek, yarı saydam yapılabilsin diye)
  const wallGeo = new THREE.BoxGeometry(TILE, 2.8, TILE);
  const rockGeo = new THREE.BoxGeometry(TILE, 4.5, TILE);
  const fenceGeo = new THREE.BoxGeometry(TILE, 1.8, 0.25);
  const postGeo = new THREE.BoxGeometry(0.15, 2.1, 0.15);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    const cx = x * TILE + TILE / 2, cz = y * TILE + TILE / 2;
    if (c === '#') {
      const m = new THREE.Mesh(wallGeo, mat.wall);
      m.position.set(cx, 1.4, cz);
      m.castShadow = quality === 'high';
      m.receiveShadow = true;
      m.userData.fadeable = true;
      scene.add(m);
      world.walls.push(m);
    } else if (c === 'R') {
      const m = new THREE.Mesh(rockGeo, mat.rock);
      // kameraya yakın kenarlar (alt ve sağ) alçak kar yığını, uzak kenarlar yüksek kaya
      const near = y >= H - 1 || x === W - 1;
      const s = near ? 0.18 : 0.55 + ((x * 7 + y * 13) % 5) * 0.08;
      m.scale.set(1, s, 1);
      m.position.set(cx, 2.25 * s, cz);
      if (near) m.material = mat.snowBank;
      scene.add(m);
    } else if (c === 'F') {
      const m = new THREE.Mesh(fenceGeo, mat.fence);
      m.position.set(cx, 0.9, cz);
      m.userData.fadeable = true;
      scene.add(m);
      world.walls.push(m);
      const p = new THREE.Mesh(postGeo, mat.metal);
      p.position.set(x * TILE, 1.05, cz);
      scene.add(p);
    }
  }

  // --- Kapılar
  const doorGeo = new THREE.BoxGeometry(TILE, 2.5, 0.25);
  const doorGeoV = new THREE.BoxGeometry(0.25, 2.5, TILE);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    if (c !== 'D' && c !== 'K') continue;
    // duvar yönü: üst-alt komşular kapalıysa kapı dikey
    const vertical = SOLID.has(tileAt(x, y - 1)) && SOLID.has(tileAt(x, y + 1));
    const m = new THREE.Mesh(vertical ? doorGeoV : doorGeo, c === 'K' ? mat.lockedDoor.clone() : mat.door);
    m.position.set(x * TILE + TILE / 2, 1.25, y * TILE + TILE / 2);
    m.castShadow = quality === 'high';
    scene.add(m);
    const lock = LOCKS[`${x},${y}`] || null;
    // kilit ışığı
    let led = null;
    if (c === 'K') {
      led = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2222, emissiveIntensity: 2 }));
      led.position.set(m.position.x + (vertical ? 0.2 : 0.7), 1.6, m.position.z + (vertical ? 0.7 : 0.2));
      scene.add(led);
    }
    world.doors.set(`${x},${y}`, { x, y, mesh: m, open: false, locked: c === 'K', lock, vertical, t: 0, led });
  }

  // --- Eşyalar / engeller
  for (const p of PROPS) {
    const g = new THREE.Group();
    const px = p.x * TILE, pz = p.y * TILE, w = p.w * TILE, d = p.h * TILE;
    const box = (gw, gh, gd, material, ox = 0, oy = 0, oz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), material);
      m.position.set(ox, oy + gh / 2, oz);
      m.castShadow = quality === 'high';
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    if (p.type === 'truck') {
      box(w, 1.9, d * 0.68, mat.truck, 0, 0.5, d * 0.14);
      box(w, 1.4, d * 0.28, mat.truck, 0, 0.5, -d * 0.36);
      box(w * 0.9, 0.5, d * 0.22, new THREE.MeshStandardMaterial({ color: 0x8fa3b0, roughness: 0.2, metalness: 0.4 }), 0, 1.3, -d * 0.37);
      box(w + 0.1, 0.12, d, mat.snow, 0, 2.4, 0);
    } else if (p.type === 'car') {
      box(w, 0.8, d, mat.rust, 0, 0.3, 0);
      box(w * 0.55, 0.6, d * 0.9, mat.rust, -w * 0.05, 1.1, 0);
      box(w * 0.6, 0.1, d * 0.95, mat.snow, -w * 0.05, 1.7, 0);
      g.rotation.y = 0.25;
    } else if (p.type === 'desk') {
      box(w, 0.08, d, mat.wood, 0, 0.75, 0);
      box(w * 0.95, 0.75, d * 0.1, mat.wood, 0, 0, d * 0.4);
      box(0.5, 0.35, 0.35, new THREE.MeshStandardMaterial({ color: 0x1b2322, emissive: 0x0a1a12, roughness: 0.3 }), w * 0.2, 0.83, -0.05);
      box(0.4, 0.02, 0.3, new THREE.MeshStandardMaterial({ color: 0xd8d2c0 }), -w * 0.25, 0.84, 0);
    } else if (p.type === 'generator') {
      box(w, 1.5, d, mat.metal, 0, 0, 0);
      box(w * 0.3, 0.6, d * 0.6, mat.rust, -w * 0.25, 1.5, 0);
      for (let i = 0; i < 4; i++) box(0.08, 0.6, d * 1.02, mat.lamp, w * (0.05 + i * 0.1), 0.4, 0);
    } else if (p.type === 'bed') {
      box(w, 0.45, d, mat.metal, 0, 0, 0);
      box(w * 0.95, 0.18, d * 0.95, new THREE.MeshStandardMaterial({ color: 0x5c6b58, roughness: 1 }), 0, 0.45, 0);
    } else if (p.type === 'crate') {
      box(w, w * 0.8, d, mat.wood, 0, 0, 0);
    } else if (p.type === 'barrel') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 12), mat.rust);
      m.position.y = 0.65;
      m.castShadow = quality === 'high';
      g.add(m);
    }
    g.position.set(px, 0, pz);
    scene.add(g);
    world.props.push({ x0: px - w / 2, z0: pz - d / 2, x1: px + w / 2, z1: pz + d / 2, mesh: g });
  }

  // --- Aranabilir objelerin görselleri
  for (const s of SEARCH) {
    const g = new THREE.Group();
    if (s.kind === 'corpse') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 1.7), new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 1 }));
      body.position.y = 0.15;
      g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0x8d8a80 }));
      head.position.set(0, 0.2, -0.95);
      g.add(head);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(1.2, 16), mat.blood);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.03;
      g.add(pool);
      g.rotation.y = 0.6;
    } else if (s.kind === 'cabinet') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2, 0.6), mat.metal);
      m.position.y = 1;
      m.castShadow = quality === 'high';
      g.add(m);
    } else if (s.kind === 'crate') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x8a2f22, roughness: 0.6 }));
      m.position.y = 0.25;
      g.add(m);
    } else if (s.kind === 'recorder') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.35), new THREE.MeshStandardMaterial({ color: 0x222222 }));
      m.position.y = 0.05;
      g.add(m);
    }
    // parıltı halkası (aranmamışsa)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.55, 20), new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.55 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);
    g.position.set(s.x * TILE, 0, s.y * TILE);
    scene.add(g);
    world.searchMeshes.set(s.id, { group: g, ring });
  }

  // Güvenli oda yeşil acil lambası ve kapı işareti
  const greenLamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.25), mat.green);
  greenLamp.position.set(3 * TILE + 1.7, 2.4, 10 * TILE + 1.2);
  scene.add(greenLamp);
  const mark = new THREE.Mesh(new THREE.CircleGeometry(0.4, 3), new THREE.MeshBasicMaterial({ color: 0x3bd16f }));
  mark.position.set(3 * TILE + 0.4, 1.8, 10 * TILE + 2.14);
  scene.add(mark);
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.5), new THREE.MeshStandardMaterial({ color: 0x1a1e1f, emissive: 0x0b3b1a, emissiveIntensity: 1 }));
  terminal.position.set(1.6 * TILE, 0.65, 11.2 * TILE);
  scene.add(terminal);
  const depot = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2, 0.7), mat.metal);
  depot.position.set(6.4 * TILE, 1, 11.4 * TILE);
  scene.add(depot);
  // Asansör kafesi
  const cage = new THREE.Mesh(new THREE.BoxGeometry(4 * TILE - 0.4, 0.15, 2 * TILE - 0.4), mat.elev);
  cage.position.set(24 * TILE, 0.08, 3 * TILE);
  scene.add(cage);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.2), mat.redLamp);
  panel.position.set(24 * TILE, 1.5, 1 * TILE + 0.2);
  scene.add(panel);
  world.elevPanel = panel;

  // --- Işıklar
  const hemi = new THREE.HemisphereLight(0x6a7a95, 0x0a0a0c, 0.5);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa9bde0, 1.25);
  moon.position.set(W * TILE / 2 - 20, 40, H * TILE + 10);
  moon.target.position.set(W * TILE / 2, 0, H * TILE / 2 + 10);
  scene.add(moon, moon.target);
  world.lights.hemi = hemi;
  world.lights.moon = moon;

  // elektrik gelince yanacak ışıklar (önceden yaratılır, şiddet 0)
  const roomLights = [
    { x: 11, y: 8.5, c: 0xdde8ff, flicker: true },
    { x: 18, y: 10.5, c: 0xdde8ff, flicker: false },
    { x: 3.5, y: 8, c: 0xd8e0ff, flicker: false },
    { x: 15, y: 2.5, c: 0xd8e0ff, flicker: true },
    { x: 25.5, y: 9.5, c: 0xffe2b0, flicker: false },
    { x: 24, y: 2.5, c: 0xff2020, flicker: false, alarm: true }
  ];
  world.lights.room = roomLights.map(r => {
    const l = new THREE.PointLight(r.c, 0, 14, 1.6);
    l.position.set(r.x * TILE, 2.6, r.y * TILE);
    scene.add(l);
    return { light: l, ...r };
  });
  // güvenli oda her zaman yeşil-sıcak
  const safeL = new THREE.PointLight(0x9fffb8, 9, 9, 1.6);
  safeL.position.set(3.5 * TILE, 2.5, 11.6 * TILE);
  scene.add(safeL);
  // kulübede titrek bir lamba (pille)
  const boothL = new THREE.PointLight(0xffd59a, 6, 7, 1.8);
  boothL.position.set(5 * TILE, 2.2, 17.8 * TILE);
  scene.add(boothL);
  world.lights.booth = boothL;

  // --- Kar yağışı (dış alan)
  const N = quality === 'high' ? 900 : 450;
  const sg = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = Math.random() * 40 - 20;
    pos[i * 3 + 1] = Math.random() * 14;
    pos[i * 3 + 2] = Math.random() * 40 - 20;
  }
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.85, depthWrite: false }));
  scene.add(snow);
  world.snow = snow;

  return world;
}

// Çarpışma: karo katı mı? (kapalı kapılar da katı)
export function solidTile(world, x, y) {
  const c = tileAt(x, y);
  if (SOLID.has(c)) return true;
  if (c === 'D' || c === 'K') {
    const d = world.doors.get(`${x},${y}`);
    return !d || !d.open;
  }
  return false;
}

// Daire ile dünya çarpışması (x,z metre). Yeni konumu döndürür.
export function moveCircle(world, x, z, dx, dz, r) {
  const tryAxis = (nx, nz) => !hitsWorld(world, nx, nz, r);
  let nx = x + dx, nz = z;
  if (!tryAxis(nx, nz)) nx = x;
  let nz2 = nz + dz;
  if (!tryAxis(nx, nz2)) nz2 = nz;
  return [nx, nz2];
}

export function hitsWorld(world, x, z, r) {
  const tx0 = Math.floor((x - r) / TILE), tx1 = Math.floor((x + r) / TILE);
  const ty0 = Math.floor((z - r) / TILE), ty1 = Math.floor((z + r) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (!solidTile(world, tx, ty)) continue;
    const cx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
    const cz = Math.max(ty * TILE, Math.min(z, ty * TILE + TILE));
    if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
  }
  for (const p of world.props) {
    const cx = Math.max(p.x0, Math.min(x, p.x1));
    const cz = Math.max(p.z0, Math.min(z, p.z1));
    if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
  }
  return false;
}

// Görüş / mermi hattı: duvara kadar olan mesafe (metre)
export function rayWall(world, x, z, dx, dz, maxD) {
  const step = 0.2;
  for (let d = 0; d <= maxD; d += step) {
    const px = x + dx * d, pz = z + dz * d;
    if (solidTile(world, Math.floor(px / TILE), Math.floor(pz / TILE))) {
      const c = tileAt(Math.floor(px / TILE), Math.floor(pz / TILE));
      if (c !== 'F') return d;
    }
  }
  return maxD;
}

export function lineOfSight(world, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz);
  if (d < 0.01) return true;
  return rayWall(world, x0, z0, dx / d, dz / d, d) >= d - 0.05;
}

// A* yol bulma (karolar üzerinde). Normal kapılar enfekteler için geçilebilir.
export function findPath(world, sx, sy, gx, gy) {
  const key = (x, y) => y * W + x;
  const pass = (x, y) => {
    const c = tileAt(x, y);
    if (SOLID.has(c)) return false;
    if (c === 'K') { const d = world.doors.get(`${x},${y}`); return d && d.open; }
    return true;
  };
  if (!pass(gx, gy)) return null;
  const open = [[sx, sy]], came = new Map(), g = new Map([[key(sx, sy), 0]]);
  const f = new Map([[key(sx, sy), Math.abs(gx - sx) + Math.abs(gy - sy)]]);
  const closed = new Set();
  let guard = 0;
  while (open.length && guard++ < 2000) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f.get(key(...open[i])) < f.get(key(...open[bi]))) bi = i;
    const [cx, cy] = open.splice(bi, 1)[0];
    if (cx === gx && cy === gy) {
      const path = [[cx, cy]];
      let k = key(cx, cy);
      while (came.has(k)) { const p = came.get(k); path.unshift(p); k = key(...p); }
      return path;
    }
    closed.add(key(cx, cy));
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + ox, ny = cy + oy;
      if (!pass(nx, ny) || closed.has(key(nx, ny))) continue;
      const ng = g.get(key(cx, cy)) + 1;
      if (ng < (g.get(key(nx, ny)) ?? 1e9)) {
        came.set(key(nx, ny), [cx, cy]);
        g.set(key(nx, ny), ng);
        f.set(key(nx, ny), ng + Math.abs(gx - nx) + Math.abs(gy - ny));
        if (!open.some(o => o[0] === nx && o[1] === ny)) open.push([nx, ny]);
      }
    }
  }
  return null;
}
