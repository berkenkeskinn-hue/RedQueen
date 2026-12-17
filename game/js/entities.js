// Nathan ve enfekte modelleri (basit şekiller) ve animasyonları.
import * as THREE from 'three';

const skin = new THREE.MeshStandardMaterial({ color: 0x9a9b86, roughness: 0.9 });
const eye = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 2.2 });
const LOOKS = {
  guard: { body: 0x243248, extra: 0x14181f },
  tech: { body: 0xa4561f, extra: 0x3b2a1c },
  sci: { body: 0xcfd0c8, extra: 0x8b8f86 },
  office: { body: 0x55616e, extra: 0x2b2e33 },
  cia: { body: 0x16191b, extra: 0x2d3a2c }
};

export function makePlayer(quality) {
  const g = new THREE.Group();
  const cs = quality === 'high';
  const olive = new THREE.MeshStandardMaterial({ color: 0x3d4a33, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2119, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.75, 4, 10), olive);
  body.position.y = 0.85; body.castShadow = cs;
  g.add(body);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.42), dark);
  vest.position.set(0, 1.05, 0); vest.castShadow = cs;
  g.add(vest);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xb08a6e, roughness: 0.8 }));
  head.position.y = 1.62; head.castShadow = cs;
  g.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.215, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark);
  cap.position.y = 1.64;
  g.add(cap);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.22), dark);
  pack.position.set(0, 1.0, 0.3);
  g.add(pack);
  // silah (ileri yön: -z)
  const gun = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.95), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.6, roughness: 0.4 }));
  barrel.position.z = -0.4;
  gun.add(barrel);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.3), new THREE.MeshStandardMaterial({ color: 0x3a2c1e }));
  stock.position.set(0, -0.03, 0.12);
  gun.add(stock);
  gun.position.set(0.17, 1.15, -0.15);
  g.add(gun);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.55), olive);
  armR.position.set(0.24, 1.15, -0.2);
  g.add(armR);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.6), olive);
  armL.position.set(0.02, 1.13, -0.35); armL.rotation.y = 0.35;
  g.add(armL);
  g.userData = { body, gun, head };
  return g;
}

export function makeInfected(look, quality) {
  const L = LOOKS[look] || LOOKS.office;
  const cs = quality === 'high';
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  const cloth = new THREE.MeshStandardMaterial({ color: L.body, roughness: 0.95 });
  const extra = new THREE.MeshStandardMaterial({ color: L.extra, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.7, 4, 8), cloth);
  body.position.y = 0.82; body.castShadow = cs;
  inner.add(body);
  if (look === 'guard' || look === 'cia') {
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.45, 0.4), extra);
    vest.position.y = 1.0; inner.add(vest);
  }
  if (look === 'sci') {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.38, 0.8, 8), cloth);
    coat.position.y = 0.55; inner.add(coat);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skin);
  head.position.set(0, 1.55, -0.05); head.castShadow = cs;
  inner.add(head);
  // kan lekeleri
  const stain = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.05), new THREE.MeshStandardMaterial({ color: 0x4a0606, roughness: 0.5 }));
  stain.position.set(0.05, 1.12, -0.27); inner.add(stain);
  for (const sx of [-0.07, 0.07]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), eye);
    e.position.set(sx, 1.58, -0.22); inner.add(e);
  }
  const arms = [];
  for (const sx of [-0.3, 0.3]) {
    const a = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.6), cloth);
    m.position.z = -0.28; a.add(m);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.12), skin);
    hand.position.z = -0.62; a.add(hand);
    a.position.set(sx, 1.2, 0);
    inner.add(a); arms.push(a);
  }
  const legs = [];
  for (const sx of [-0.12, 0.12]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), extra);
    l.position.set(sx, 0.25, 0); inner.add(l); legs.push(l);
  }
  g.userData = { inner, arms, legs, head };
  return g;
}

// enfekte animasyonu
export function animInfected(e, dt, time) {
  const u = e.mesh.userData;
  if (e.dead) {
    e.fall = Math.min(1, (e.fall || 0) + dt * 3);
    u.inner.rotation.x = -e.fall * Math.PI / 2;
    u.inner.position.y = 0.15 * e.fall;
    return;
  }
  const moving = e.speedNow > 0.3;
  const ph = time * (e.state === 'chase' ? 13 : 5) + e.seed;
  if (e.state === 'idle' && e.idle === 'huddle') {
    u.inner.scale.y = 0.62;
    u.inner.rotation.x = 0.35;
    u.inner.position.x = Math.sin(time * 40 + e.seed) * 0.015; // titreme
    u.arms.forEach(a => { a.rotation.x = 0.9; });
    return;
  }
  u.inner.scale.y = 1;
  u.inner.position.x = 0;
  const lean = e.state === 'chase' ? 0.35 : 0.08;
  u.inner.rotation.x = lean + (e.lunge > 0 ? 0.25 : 0);
  u.inner.position.y = moving ? Math.abs(Math.sin(ph)) * 0.07 : 0;
  u.arms[0].rotation.x = (e.state === 'chase' ? -0.25 : 0.9) + Math.sin(ph) * (moving ? 0.5 : 0.08);
  u.arms[1].rotation.x = (e.state === 'chase' ? -0.25 : 0.9) - Math.sin(ph) * (moving ? 0.5 : 0.08);
  u.legs[0].rotation.x = moving ? Math.sin(ph) * 0.7 : 0;
  u.legs[1].rotation.x = moving ? -Math.sin(ph) * 0.7 : 0;
  u.head.rotation.z = Math.sin(time * 2 + e.seed) * 0.25;
}
