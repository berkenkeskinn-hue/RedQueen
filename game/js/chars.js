// Kendi yonttuğumuz karakterler: önceden pişirilmiş geometri + iskelet + prosedürel animasyon.
// Karakter yerelde +z'ye bakar; dışarıya verilen grup oyunun kuralına göre -z'ye bakar.
import * as THREE from 'three';
import { A } from './assets.js?v=7';

const JOINTS = {
  hips: [0, 0.98, 0], spine: [0, 1.14, 0], chest: [0, 1.32, 0], neck: [0, 1.52, 0.0], head: [0, 1.61, 0.01], top: [0, 1.83, 0.01],
  shL: [0.2, 1.43, -0.01], elL: [0.27, 1.15, -0.02], haL: [0.31, 0.9, 0.01], fiL: [0.32, 0.79, 0.02],
  shR: [-0.2, 1.43, -0.01], elR: [-0.27, 1.15, -0.02], haR: [-0.31, 0.9, 0.01], fiR: [-0.32, 0.79, 0.02],
  thL: [0.095, 0.95, 0], knL: [0.1, 0.52, 0.01], anL: [0.1, 0.09, -0.01], toL: [0.1, 0.03, 0.14],
  thR: [-0.095, 0.95, 0], knR: [-0.1, 0.52, 0.01], anR: [-0.1, 0.09, -0.01], toR: [-0.1, 0.03, 0.14]
};
const BONES = {
  hips: ['hips', null], spine: ['spine', 'hips'], chest: ['chest', 'spine'], neck: ['neck', 'chest'], head: ['head', 'neck'],
  uarmL: ['shL', 'chest'], farmL: ['elL', 'uarmL'], handL: ['haL', 'farmL'],
  uarmR: ['shR', 'chest'], farmR: ['elR', 'uarmR'], handR: ['haR', 'farmR'],
  thighL: ['thL', 'hips'], shinL: ['knL', 'thighL'], footL: ['anL', 'shinL'],
  thighR: ['thR', 'hips'], shinR: ['knR', 'thighR'], footR: ['anR', 'shinR']
};
const NAMES = Object.keys(BONES);
const BOX = { min: [-0.42, -0.02, -0.34], max: [0.42, 1.88, 0.34] };
const geoCache = {};

function decode(name) {
  if (geoCache[name]) return geoCache[name];
  const buf = A.chars[name];
  const h = new Uint32Array(buf, 0, 4);
  const nv = h[0], ni = h[1], i32 = h[2] === 1;
  let o = 16;
  const pq = new Int16Array(buf, o, nv * 3); o += nv * 6; o += (4 - (o % 4)) % 4;
  const nl = nv * 3 + ((4 - (nv * 3) % 4) % 4);
  const nor = new Int8Array(buf, o, nv * 3); o += nl;
  const col = new Uint8Array(buf, o, nv * 3); o += nl;
  const sk = new Uint8Array(buf, o, nv * 4); o += nv * 4;
  const ind = i32 ? new Uint32Array(buf, o, ni) : new Uint16Array(buf, o, ni);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) { const a = i % 3; pos[i] = BOX.min[a] + ((pq[i] + 32768) / 65535) * (BOX.max[a] - BOX.min[a]); }
  const si = new Uint8Array(nv * 4), sw = new Float32Array(nv * 4);
  for (let v = 0; v < nv; v++) { si[v * 4] = sk[v * 4]; si[v * 4 + 1] = sk[v * 4 + 1]; const w = sk[v * 4 + 2] / 255; sw[v * 4] = w; sw[v * 4 + 1] = 1 - w; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col), 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(new (i32 ? Uint32Array : Uint16Array)(ind), 1));
  g.computeBoundingSphere();
  return (geoCache[name] = g);
}

const mats = {};
function charMat(eyes) {
  const k = eyes ? 'e' : 'n';
  return mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }));
}

function rig() {
  const bones = {};
  for (const n of NAMES) { const b = new THREE.Bone(); b.name = n; bones[n] = b; }
  for (const n of NAMES) {
    const [j, par] = BONES[n];
    const p = JOINTS[j];
    if (par) { const q = JOINTS[BONES[par][0]]; bones[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); bones[par].add(bones[n]); }
    else bones[n].position.set(p[0], p[1], p[2]);
  }
  return { bones, skeleton: new THREE.Skeleton(NAMES.map(n => bones[n])) };
}

// Karakter: dış grup (-z'ye bakar) > iç grup (π döndürülmüş) > SkinnedMesh
export function makeChar(name, quality) {
  const mesh = new THREE.SkinnedMesh(decode(name), charMat());
  const { bones, skeleton } = rig();
  mesh.add(bones.hips);
  mesh.bind(skeleton);
  mesh.castShadow = quality === 'high';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.y = Math.PI;
  inner.add(mesh);
  g.add(inner);
  // hedef açı tamponu (yumuşak geçiş için)
  const tgt = {};
  for (const n of NAMES) tgt[n] = new THREE.Vector3();
  g.userData = { inner, mesh, bones, tgt, hipY: JOINTS.hips[1], hipYT: JOINTS.hips[1], hipXT: 0 };
  return g;
}

function clear(u) { for (const n of NAMES) u.tgt[n].set(0, 0, 0); u.hipYT = JOINTS.hips[1]; u.hipXT = 0; }
function apply(u, dt, speed = 12) {
  const k = Math.min(1, dt * speed);
  for (const n of NAMES) {
    const r = u.bones[n].rotation, t = u.tgt[n];
    r.x += (t.x - r.x) * k; r.y += (t.y - r.y) * k; r.z += (t.z - r.z) * k;
  }
  const h = u.bones.hips.position;
  h.y += (u.hipYT - h.y) * k;
  h.z += (u.hipXT - h.z) * k;
}

// bacaklar: yürüme / koşma döngüsü
function legs(T, ph, amp, lift) {
  const s = Math.sin(ph);
  T.thighL.x = -amp * s; T.thighR.x = amp * s;
  T.shinL.x = lift * Math.max(0, s) + 0.1; T.shinR.x = lift * Math.max(0, -s) + 0.1;
  T.footL.x = -0.2 * s; T.footR.x = 0.2 * s;
}

// ---------- Nathan
export function makePlayer(quality) {
  const g = makeChar('nathan', quality);
  const u = g.userData;
  // tüfeği iki elin arasına yerleştir, sağ ele bağla
  aimUpper(u.tgt);
  for (const n of NAMES) u.bones[n].rotation.setFromVector3(u.tgt[n]);
  u.mesh.updateMatrixWorld(true);
  g.updateMatrixWorld(true);
  const src = A.glb.bolt_action_rifle_7_62;
  if (src) {
    const gun = src.clone(true);
    gun.traverse(m => { if (m.isMesh) m.castShadow = quality === 'high'; });
    const box = new THREE.Box3().setFromObject(gun);
    gun.position.sub(box.getCenter(new THREE.Vector3()));
    const holder = new THREE.Group();
    holder.add(gun);
    // tüfeğin uzun ekseni yerel x: karakterin ileri yönüne (+z) çevir
    holder.position.copy(RIFLE.center);
    holder.rotation.y = -Math.PI / 2;
    u.inner.add(holder);
    holder.updateMatrixWorld(true);
    u.bones.handR.attach(holder);
    u.gun = holder;
  }
  u.kick = 0;
  return g;
}
// Tüfek tutuşu: eller hedef noktalara iki kemikli IK ile yerleştirilir (bir kez hesaplanır)
const RIFLE = { center: new THREE.Vector3(-0.1, 1.36, 0.56), gripR: [-0.1, 1.27, 0.22], gripL: [-0.05, 1.3, 0.42] };
function solveArm(side, target, pole) {
  const v = a => new THREE.Vector3(...a);
  const S = v(JOINTS['sh' + side]), Er = v(JOINTS['el' + side]), Hr = v(JOINTS['ha' + side]), T = v(target);
  const L1 = S.distanceTo(Er), L2 = Er.distanceTo(Hr);
  const dv = T.clone().sub(S);
  const d = Math.min(dv.length(), L1 + L2 - 1e-3);
  const dir = dv.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pv = v(pole); pv.sub(dir.clone().multiplyScalar(pv.dot(dir))).normalize();
  const E = S.clone().addScaledVector(dir, a).addScaledVector(pv, h);
  const Tc = S.clone().addScaledVector(dir, d);
  const q1 = new THREE.Quaternion().setFromUnitVectors(Er.clone().sub(S).normalize(), E.clone().sub(S).normalize());
  const u2 = Tc.clone().sub(E).normalize().applyQuaternion(q1.clone().invert());
  const q2 = new THREE.Quaternion().setFromUnitVectors(Hr.clone().sub(Er).normalize(), u2);
  const e1 = new THREE.Euler().setFromQuaternion(q1), e2 = new THREE.Euler().setFromQuaternion(q2);
  return [new THREE.Vector3(e1.x, e1.y, e1.z), new THREE.Vector3(e2.x, e2.y, e2.z)];
}
const AIM_R = solveArm('R', RIFLE.gripR, [-0.6, -1, -0.2]);
const AIM_L = solveArm('L', RIFLE.gripL, [0.5, -1, 0]);
function aimUpper(T) {
  T.uarmR.copy(AIM_R[0]); T.farmR.copy(AIM_R[1]);
  T.uarmL.copy(AIM_L[0]); T.farmL.copy(AIM_L[1]);
  T.neck.x = 0.12; T.head.y = -0.12;
}
// moving: 0..1, firing: bool
export function animPlayer(pl, dt, time, moving, firing) {
  const u = pl.userData, T = u.tgt;
  clear(u);
  aimUpper(T);
  if (moving > 0.05) {
    const ph = time * 10.5;
    legs(T, ph, 0.7 * moving, 0.9 * moving);
    u.hipYT = JOINTS.hips[1] - 0.03 - Math.abs(Math.sin(ph)) * 0.035;
    T.spine.x = 0.05; T.hips.y = Math.sin(ph) * 0.06;
  } else {
    // nişan duruşu: hafif çömelme, ayaklar açık
    u.hipYT = JOINTS.hips[1] - 0.04 + Math.sin(time * 1.6) * 0.006;
    T.thighL.x = -0.25; T.shinL.x = 0.35; T.thighR.x = 0.15; T.shinR.x = 0.25; T.thighR.z = -0.06; T.thighL.z = 0.06;
  }
  if (u.kick > 0) { u.kick = Math.max(0, u.kick - dt * 7); T.chest.x -= 0.12 * u.kick; T.uarmR.x += 0.15 * u.kick; T.uarmL.x += 0.15 * u.kick; }
  apply(u, dt, 14);
}

// ---------- Enfekteler
export function makeInfected(look, quality) {
  const g = makeChar(A.chars[look] ? look : 'office', quality);
  return g;
}

function deadPose(u, T, side) {
  u.hipYT = 0.13;
  T.hips.x = -Math.PI / 2;
  T.head.y = 0.7 * side; T.uarmL.set(0, 0, 1.1); T.uarmR.set(0.3, 0, -1.4); T.farmR.z = -0.6;
  T.thighL.set(0, 0, 0.2); T.thighR.set(0.15, 0, -0.1); T.shinR.x = 0.5;
}

export function animInfected(e, dt, time) {
  const u = e.mesh.userData, T = u.tgt;
  clear(u);
  if (e.dead) {
    deadPose(u, T, (e.seed % 2) > 1 ? 1 : -1);
    if (u.settled) return;
    if ((e.fall || 0) >= 1) { apply(u, 1, 1000); u.settled = true; return; }
    e.fall = Math.min(1, (e.fall || 0) + dt * 1.6);
    apply(u, dt, 9); // e.fall 1 olunca bir sonraki karede tam oturur
    return;
  }
  u.settled = false;
  const moving = e.speedNow > 0.3;
  if (e.state === 'idle' && e.idle === 'huddle') {
    // köşede çömelmiş, sallanıyor
    const r = Math.sin(time * 2.2 + e.seed) * 0.08;
    u.hipYT = 0.5;
    T.thighL.set(-1.7, 0, 0.25); T.thighR.set(-1.7, 0, -0.25); T.shinL.x = 2.1; T.shinR.x = 2.1; T.footL.x = -0.4; T.footR.x = -0.4;
    T.spine.x = 0.7 + r; T.chest.x = 0.35; T.neck.x = 0.3; T.head.z = Math.sin(time * 37 + e.seed) * 0.04;
    T.uarmL.set(-1.1, 0, -0.35); T.farmL.set(-1.2, 0, 0.6); T.uarmR.set(-1.1, 0, 0.35); T.farmR.set(-1.2, 0, -0.6);
    apply(u, dt, 8);
    return;
  }
  if (e.state === 'chase' || (moving && e.speedNow > 2)) {
    const ph = time * 13 + e.seed;
    const s = Math.sin(ph);
    u.hipYT = JOINTS.hips[1] - 0.04 - Math.abs(s) * 0.05;
    T.spine.x = 0.38 + (e.lunge > 0 ? 0.2 : 0); T.chest.x = 0.2; T.neck.x = -0.35; T.head.x = -0.15;
    T.chest.y = 0.15 * s;
    if (moving) legs(T, ph, 0.95, 1.2); else { T.thighL.x = -0.3; T.shinL.x = 0.4; T.thighR.x = 0.2; T.shinR.x = 0.3; }
    const reach = e.lunge > 0 ? -1.55 : -1.2;
    T.uarmL.set(reach + 0.35 * s, 0, 0.25); T.farmL.x = -0.5; T.uarmR.set(reach - 0.1 - 0.35 * s, 0, -0.25); T.farmR.x = -0.4;
    // ısırık: başı ileri at
    if (e.bite > 1.0) { T.spine.x += 0.35; T.neck.x = 0.2; T.head.x = 0.3; T.uarmL.x = -1.7; T.uarmR.x = -1.7; T.farmL.x = -0.9; T.farmR.x = -0.9; }
    apply(u, dt, 16);
  } else if (moving) {
    // aylak yürüyüş, kollar sarkık
    const ph = time * 5 + e.seed;
    const s = Math.sin(ph);
    legs(T, ph, 0.42, 0.55);
    u.hipYT = JOINTS.hips[1] - Math.abs(s) * 0.025;
    T.spine.x = 0.15; T.neck.x = 0.25; T.head.z = 0.3 + Math.sin(time * 0.7 + e.seed) * 0.1;
    T.uarmL.set(-0.25 + 0.2 * s, 0, 0.12); T.uarmR.set(-0.25 - 0.2 * s, 0, -0.12); T.farmL.x = -0.5; T.farmR.x = -0.35;
    apply(u, dt, 10);
  } else {
    // ayakta mırıldanma: sallanma ve ani kafa seğirmesi
    const tw = Math.sin(time * 1.3 + e.seed);
    const jerk = Math.sin(time * 23 + e.seed * 3) > 0.96 ? 0.35 : 0;
    u.hipYT = JOINTS.hips[1] - 0.02;
    T.spine.x = 0.12 + tw * 0.04; T.spine.z = tw * 0.05; T.neck.x = 0.35; T.head.z = 0.25 * Math.sin(time * 0.9 + e.seed) + jerk;
    T.uarmL.set(-0.15, 0, 0.1); T.uarmR.set(-0.2, 0, -0.1); T.farmL.x = -0.35; T.farmR.x = -0.5;
    T.thighL.z = 0.04; T.thighR.z = -0.04; T.shinL.x = 0.12; T.shinR.x = 0.12;
    apply(u, dt, 6);
  }
  // vurulunca sarsılma
  if (e.hitT > 0) { e.hitT -= dt; u.bones.chest.rotation.x -= 0.25 * e.hitT / 0.18; u.bones.head.rotation.x -= 0.3 * e.hitT / 0.18; }
}

// Yerde yatan ceset (sabit poz)
export function makeCorpse(name, quality, side = 1) {
  const g = makeChar(name, quality);
  const u = g.userData;
  clear(u);
  deadPose(u, u.tgt, side);
  apply(u, 1, 1000);
  return g;
}
