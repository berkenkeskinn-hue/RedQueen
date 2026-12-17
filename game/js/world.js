// Haritadan 3D sahneyi kurar: dokulu zemin, beton duvarlar, kapılar, gerçek eşyalar, ışıklar, kar.
import * as THREE from 'three';
import { MAP, TILE, PROPS, SEARCH, LOCKS } from './data.js';
import { A, tex } from './assets.js';
import { makeCorpse } from './chars.js';

export const W = MAP[0].length, H = MAP.length;
export const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 'R' : MAP[y][x];
const SOLID = new Set(['#', 'R', 'F']);

// tekrarlanabilir rastgele
let seed = 1234567;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Yolun merkez çizgisi (dış alan, x metre)
const roadX = z => 30 + Math.sin(z * 0.11) * 1.2;

export function buildWorld(scene, quality) {
  seed = 1234567;
  const hi = quality === 'high';
  const world = { doors: new Map(), walls: [], lights: {}, props: [], snow: null, searchMeshes: new Map() };

  // --- Malzemeler
  const fadeOf = m => { const f = m.clone(); f.transparent = true; f.opacity = 0.16; f.depthWrite = false; return f; };
  const wallSide = new THREE.MeshStandardMaterial({ map: tex('concrete_wall_008_Diffuse'), normalMap: tex('concrete_wall_008_nor_gl'), roughnessMap: tex('concrete_wall_008_Rough'), color: 0x8a9096 });
  const wallTop = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.9 });
  const snowTop = new THREE.MeshStandardMaterial({ color: 0xd7dde4, roughness: 0.95 });
  const wallArr = [wallSide, wallSide, wallTop, wallTop, wallSide, wallSide];
  const wallArrSnow = [wallSide, wallSide, snowTop, wallTop, wallSide, wallSide];
  const wallFade = wallArr.map(fadeOf), wallFadeSnow = wallArrSnow.map(fadeOf);
  const mat = {
    wall: wallArr, wallFade,
    metal: new THREE.MeshStandardMaterial({ color: 0x4c5256, roughness: 0.45, metalness: 0.7, roughnessMap: tex('concrete_wall_006_Rough') }),
    door: new THREE.MeshStandardMaterial({ color: 0x4f5a5e, roughness: 0.5, metalness: 0.6, roughnessMap: tex('concrete_wall_008_Rough') }),
    lockedDoor: new THREE.MeshStandardMaterial({ color: 0x6a2b2b, roughness: 0.5, metalness: 0.5 }),
    elev: new THREE.MeshStandardMaterial({ color: 0x4a4436, roughness: 0.55, metalness: 0.6 }),
    snowCap: new THREE.MeshStandardMaterial({ color: 0xc4ccd6, roughness: 0.95 }),
    green: new THREE.MeshStandardMaterial({ color: 0x113311, emissive: 0x22ff55, emissiveIntensity: 1.5 }),
    redLamp: new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0x000000 })
  };
  world.mat = mat;

  // --- Model yardımcıları
  const shadow = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = hi; m.receiveShadow = true; } }); return o; };
  // modeli zemine oturtup verilen taban ölçüsüne sığdırır
  function fit(name, cx, cz, w, d, opt = {}) {
    const src = A.glb[name];
    const o = src.clone(true);
    const holder = new THREE.Group();
    holder.add(o);
    const b = new THREE.Box3().setFromObject(o);
    const sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    o.position.set(-c.x, -b.min.y, -c.z);
    const sx = w / sz.x, sz2 = d / sz.z;
    if (opt.uniform !== false && !opt.stretch) { const s = Math.min(sx, sz2); holder.scale.setScalar(s); }
    else holder.scale.set(sx, opt.h ? opt.h / sz.y : (sx + sz2) / 2, sz2);
    holder.position.set(cx, opt.y || 0, cz);
    holder.rotation.y = opt.ry || 0;
    scene.add(shadow(holder));
    if (opt.snow) snowCap(holder, opt.snow);
    return holder;
  }
  function place(name, x, z, ry = 0, s = 1, y = 0) {
    const o = shadow(A.glb[name].clone(true));
    o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s);
    scene.add(o);
    return o;
  }
  function snowCap(o, k = 0.8) {
    o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
    const cap = new THREE.Mesh(new THREE.BoxGeometry(sz.x * k, 0.04, sz.z * k), mat.snowCap);
    cap.position.set((b.min.x + b.max.x) / 2, b.max.y + 0.01, (b.min.z + b.max.z) / 2);
    cap.receiveShadow = true;
    scene.add(cap);
  }
  // aynı modeli çok kez çizmek için örnekleme (kayalar, otlar)
  function instanced(name, mats4, opt = {}) {
    const src = A.glb[name];
    src.updateMatrixWorld(true);
    src.traverse(m => {
      if (!m.isMesh) return;
      if (opt.filter && !opt.filter(m)) return;
      const material = opt.material ? opt.material(m.material) : m.material;
      const im = new THREE.InstancedMesh(m.geometry, material, mats4.length);
      const tmp = new THREE.Matrix4();
      const local = m.matrixWorld.clone();
      if (opt.noOffset) local.setPosition(0, 0, 0);
      mats4.forEach((M, i) => { tmp.multiplyMatrices(M, local); im.setMatrixAt(i, tmp); });
      im.castShadow = hi && opt.cast !== false;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      scene.add(im);
    });
  }
  const M4 = (x, y, z, ry, sx, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

  // --- Zemin: kar / karla karışık toprak / karlı asfalt yol (maske ile karışım)
  const GX0 = -40, GZ0 = -30, GS = 140;
  const mask = document.createElement('canvas');
  mask.width = mask.height = 512;
  {
    const g = mask.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
    const w2p = (x, z) => [(x - GX0) / GS * 512, (z - GZ0) / GS * 512];
    g.globalCompositeOperation = 'lighter';
    const blob = (x, z, r, col, a) => {
      const [px, py] = w2p(x, z), pr = r / GS * 512;
      const gr = g.createRadialGradient(px, py, 0, px, py, pr);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
    };
    // çiğnenmiş toprak lekeleri (kırmızı kanal)
    for (let i = 0; i < 120; i++) { const z = 28 + rnd() * 60; blob(roadX(z) + (rnd() < 0.5 ? -4 : 4) + (rnd() - 0.5) * 3, z, 1 + rnd() * 3, '255,0,0', 0.35); }
    for (let i = 0; i < 70; i++) blob(rnd() * 70 - 5, 28 + rnd() * 50, 1 + rnd() * 3.5, '255,0,0', 0.25);
    blob(30, 31, 7, '255,0,0', 0.85);   // giriş önü
    blob(10, 36, 6, '255,0,0', 0.7);    // kulübe
    blob(42, 55, 5, '255,0,0', 0.6);    // kamyon
    blob(35, 53, 3, '255,0,0', 0.6);    // ceset
    // yol (yeşil kanal)
    for (let i = 0; i < 500; i++) { const z = 27 + (i / 500) * 75; blob(roadX(z) + (rnd() - 0.5) * 0.8, z, 3.2 + rnd() * 0.8, '0,255,0', 0.18); }
    // teker izleri (mavi kanal)
    g.strokeStyle = 'rgba(0,0,255,0.35)'; g.lineWidth = 1.6;
    for (const off of [-1.1, 1.1, -0.85, 0.85]) {
      g.beginPath();
      for (let i = 0; i <= 80; i++) { const z = 30 + (i / 80) * 72; const [px, py] = w2p(roadX(z) + off, z); i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }
  const maskTex = new THREE.CanvasTexture(mask);
  const REP = 34;
  const groundMat = new THREE.MeshStandardMaterial({ map: tex('snow_02_Diffuse', REP), normalMap: tex('snow_02_nor_gl', REP), roughness: 1 });
  groundMat.normalScale.set(1.3, 1.3);
  const tB = tex('snow_03_Diffuse', REP), tC = tex('asphalt_snow_Diffuse', REP), nB = tex('snow_03_nor_gl', REP), nC = tex('asphalt_snow_nor_gl', REP);
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tB: { value: tB }, tC: { value: tC }, nB: { value: nB }, nC: { value: nC }, uMask: { value: maskTex }, uRep: { value: REP } });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D tB,tC,nB,nC,uMask;uniform float uRep;vec3 MK;')
      .replace('#include <map_fragment>', `MK=texture2D(uMask,vMapUv/uRep).rgb;
        vec4 cA=texture2D(map,vMapUv),cB=texture2D(tB,vMapUv*1.7),cC=texture2D(tC,vMapUv*1.3);
        vec4 col=mix(cA,cB,smoothstep(0.15,0.7,MK.r));col=mix(col,cC,smoothstep(0.2,0.75,MK.g));col.rgb*=1.0-MK.b*0.55;
        diffuseColor*=col;`)
      .replace('#include <normal_fragment_maps>', `vec3 nA0=texture2D(normalMap,vMapUv).xyz,nB0=texture2D(nB,vMapUv*1.7).xyz,nC0=texture2D(nC,vMapUv*1.3).xyz;
        vec3 mapN=mix(nA0,nB0,smoothstep(0.15,0.7,MK.r));mapN=mix(mapN,nC0,smoothstep(0.2,0.75,MK.g))*2.0-1.0;mapN.xy*=normalScale;
        normal=normalize(tbn*mapN);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.93,0.62,smoothstep(0.2,0.75,MK.g));');
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GS, GS), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(GX0 + GS / 2, 0, GZ0 + GS / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  // --- İç zemin karoları (aşınmış beton)
  const tileGeo = new THREE.PlaneGeometry(TILE, TILE);
  tileGeo.rotateX(-Math.PI / 2);
  const floorBase = { map: tex('concrete_floor_worn_001_Diffuse', 0.5), normalMap: tex('concrete_floor_worn_001_nor_gl', 0.5), roughnessMap: tex('concrete_floor_worn_001_Rough', 0.5) };
  const floorKinds = {
    '.': new THREE.MeshStandardMaterial({ ...floorBase, color: 0x8d8f8c }),
    'D': null, 'K': null,
    'S': new THREE.MeshStandardMaterial({ ...floorBase, color: 0x7f9a84 }),
    'E': new THREE.MeshStandardMaterial({ color: 0x3e3a30, roughness: 0.5, metalness: 0.7, roughnessMap: tex('concrete_wall_006_Rough') })
  };
  floorKinds.D = floorKinds.K = floorKinds['.'];
  // dokuyu dünya koordinatına göre kaydır (karolar arası dikiş olmasın)
  for (const k of ['.', 'S']) floorKinds[k].onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_INSTANCING
      vec2 wuv=(instanceMatrix*vec4(position,1.0)).xz*0.25; vMapUv=wuv; vNormalMapUv=wuv; vRoughnessMapUv=wuv;
      #endif`);
  };
  const counts = {};
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = tileAt(x, y); if (floorKinds[c]) counts[c] = (counts[c] || 0) + 1; }
  const inst = {}, idx = {};
  for (const k in counts) { inst[k] = new THREE.InstancedMesh(tileGeo, floorKinds[k], counts[k]); inst[k].receiveShadow = true; idx[k] = 0; scene.add(inst[k]); }
  const m4 = new THREE.Matrix4();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    if (!inst[c]) continue;
    m4.makeTranslation(x * TILE + TILE / 2, 0.02, y * TILE + TILE / 2);
    inst[c].setMatrixAt(idx[c]++, m4);
  }

  // --- Duvarlar, kayalar, çit
  const wallGeo = new THREE.BoxGeometry(TILE, 2.8, TILE);
  // çit: canvas ile tel örgü dokusu
  const chain = document.createElement('canvas');
  chain.width = chain.height = 128;
  {
    const g = chain.getContext('2d');
    g.strokeStyle = '#c9ced3'; g.lineWidth = 3.2;
    for (let i = -128; i < 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
  }
  const chainTex = new THREE.CanvasTexture(chain);
  chainTex.wrapS = chainTex.wrapT = THREE.RepeatWrapping;
  chainTex.repeat.set(4, 3.6);
  chainTex.colorSpace = THREE.SRGBColorSpace;
  mat.fence = new THREE.MeshStandardMaterial({ map: chainTex, transparent: true, alphaTest: 0.04, depthWrite: false, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5, color: 0x8a9096, opacity: 0.75 });
  mat.fenceFade = Object.assign(mat.fence.clone(), { transparent: true, opacity: 0.25, depthWrite: false });
  const fenceGeo = new THREE.PlaneGeometry(TILE, 1.9);
  const postGeo = new THREE.CylinderGeometry(0.045, 0.045, 2.1, 6);
  const railGeo = new THREE.CylinderGeometry(0.03, 0.03, TILE, 5);
  railGeo.rotateZ(Math.PI / 2);
  const rockMats = [], rockLow = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    const cx = x * TILE + TILE / 2, cz = y * TILE + TILE / 2;
    if (c === '#') {
      const outer = y >= 13 || y === 0 || x === 0 || x === W - 1;
      const m = new THREE.Mesh(wallGeo, outer ? wallArrSnow : wallArr);
      m.position.set(cx, 1.4, cz);
      m.castShadow = hi;
      m.receiveShadow = true;
      m.userData.mat = m.material;
      m.userData.fadeMat = outer ? wallFadeSnow : wallFade;
      scene.add(m);
      world.walls.push(m);
    } else if (c === 'R') {
      // kameraya yakın kenarlar (alt ve sağ) alçak, uzak kenarlar yüksek kaya
      const near = y >= H - 1 || x === W - 1;
      if (near) rockLow.push(M4(cx + (rnd() - 0.5), -0.15, cz + (rnd() - 0.5), rnd() * 6, 7 + rnd() * 4, 3 + rnd() * 2));
      else for (let k = 0; k < 2; k++) rockMats.push(M4(cx + (rnd() - 0.5) * 1.6, -0.3, cz + (rnd() - 0.5) * 1.6, rnd() * 6, 10 + rnd() * 7, 12 + rnd() * 14));
    } else if (c === 'F') {
      const m = new THREE.Mesh(fenceGeo, mat.fence);
      m.position.set(cx, 1.0, cz);
      m.userData.mat = mat.fence;
      m.userData.fadeMat = mat.fenceFade;
      scene.add(m);
      world.walls.push(m);
      const p = new THREE.Mesh(postGeo, mat.metal);
      p.position.set(x * TILE, 1.05, cz); p.castShadow = hi;
      scene.add(p);
      const r = new THREE.Mesh(railGeo, mat.metal);
      r.position.set(cx, 1.98, cz);
      scene.add(r);
    }
  }
  // haritanın dışındaki dağlık arazi
  for (let i = 0; i < 70; i++) {
    const side = rnd();
    let x, z;
    if (side < 0.45) { x = -2 - rnd() * 30; z = 26 + rnd() * 50; }            // sol (uzak)
    else if (side < 0.75) { x = rnd() * 80 - 10; z = 26 - rnd() * 4 - (x > 0 && x < 60 ? 30 : 0); } // binanın arkası
    else { x = 62 + rnd() * 25; z = 26 + rnd() * 50; }                         // sağ
    const near = x > 60;
    (near ? rockLow : rockMats).push(M4(x, -0.3, z, rnd() * 6, near ? 6 + rnd() * 5 : 12 + rnd() * 10, near ? 3 + rnd() * 3 : 12 + rnd() * 18));
  }
  for (let i = 0; i < 40; i++) rockLow.push(M4(rnd() * 70 - 5, -0.2, 69 + rnd() * 18, rnd() * 6, 6 + rnd() * 6, 2 + rnd() * 3));
  const rockMat = src => { const m = src.clone(); m.color = new THREE.Color(0.85, 0.88, 0.95); return m; };
  instanced('rock_07', rockMats, { material: rockMat });
  { // yakın kenarlar: yumuşak kar yığınları
    const mg = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const mm = new THREE.MeshStandardMaterial({ map: tex('snow_02_Diffuse', 2), normalMap: tex('snow_02_nor_gl', 2), color: 0xdfe6ee, roughness: 0.95 });
    const im = new THREE.InstancedMesh(mg, mm, rockLow.length);
    rockLow.forEach((M, i) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); M.decompose(p, q, sc); im.setMatrixAt(i, M4(p.x, -0.05, p.z, rnd() * 6, 1.1 + rnd() * 0.8, 0.22 + rnd() * 0.22, 1.0 + rnd() * 0.8)); });
    im.receiveShadow = true;
    scene.add(im);
  }
  // dış alanda dağınık küçük taşlar
  const pebbles = [];
  for (let i = 0; i < 45; i++) { const z = 30 + rnd() * 36, x = 3 + rnd() * 54; if (Math.abs(x - roadX(z)) < 4 || (z > 45 && z < 49)) continue; pebbles.push(M4(x, -0.04, z, rnd() * 6, 2 + rnd() * 2.5, 1.5 + rnd() * 2.5)); }
  instanced('rock_07', pebbles, { material: rockMat });

  // --- Kapılar
  const doorGeo = new THREE.BoxGeometry(TILE, 2.5, 0.2);
  const doorGeoV = new THREE.BoxGeometry(0.2, 2.5, TILE);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    if (c !== 'D' && c !== 'K') continue;
    const vertical = SOLID.has(tileAt(x, y - 1)) && SOLID.has(tileAt(x, y + 1));
    const m = new THREE.Mesh(vertical ? doorGeoV : doorGeo, c === 'K' ? mat.lockedDoor.clone() : mat.door);
    m.position.set(x * TILE + TILE / 2, 1.25, y * TILE + TILE / 2);
    m.castShadow = hi;
    scene.add(m);
    // kapı kasası
    const fr = new THREE.Mesh(vertical ? new THREE.BoxGeometry(0.3, 0.3, TILE) : new THREE.BoxGeometry(TILE, 0.3, 0.3), mat.metal);
    fr.position.set(m.position.x, 2.65, m.position.z);
    scene.add(fr);
    const lock = LOCKS[`${x},${y}`] || null;
    let led = null;
    if (c === 'K') {
      led = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2222, emissiveIntensity: 2 }));
      led.position.set(m.position.x + (vertical ? 0.2 : 0.7), 1.6, m.position.z + (vertical ? 0.7 : 0.2));
      scene.add(led);
    }
    world.doors.set(`${x},${y}`, { x, y, mesh: m, open: false, locked: c === 'K', lock, vertical, t: 0, led });
  }

  // --- Eşyalar / engeller (çarpışma kutuları veriden)
  for (const p of PROPS) {
    const px = p.x * TILE, pz = p.y * TILE, w = p.w * TILE, d = p.h * TILE;
    const outdoor = p.y >= 14;
    let g;
    if (p.type === 'truck') g = fit('covered_car', px, pz, w, d, { stretch: true, h: 2.3, snow: 0.75 });
    else if (p.type === 'car') g = fit('covered_car', px, pz, d * 0.95, w * 0.95, { stretch: true, h: 1.5, ry: Math.PI / 2 + 0.25, snow: 0.7 });
    else if (p.type === 'desk') g = fit('metal_office_desk', px, pz, w, d, { stretch: true, h: 0.8 });
    else if (p.type === 'generator') {
      g = fit('power_box_01', px - w * 0.18, pz, w * 0.6, d * 0.9, { stretch: true, h: 1.8 });
      fit('portable_generator', px + w * 0.32, pz, w * 0.3, d * 0.7, {});
    } else if (p.type === 'bed') {
      g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), mat.metal); frame.position.y = 0.2;
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.16, d * 0.92), new THREE.MeshStandardMaterial({ color: 0x5c6b58, roughness: 1 })); mattress.position.y = 0.48;
      g.add(frame, mattress); g.position.set(px, 0, pz); scene.add(shadow(g));
    } else if (p.type === 'crate') g = fit(rnd() < 0.5 ? 'wooden_military_crate' : 'old_military_crate', px, pz, w, d, { stretch: true, h: 0.9 });
    else if (p.type === 'barrel') {
      g = fit('Barrel_01', px - 0.25, pz - 0.2, 0.9, 0.9, { snow: outdoor ? 0.7 : 0 });
      fit('Barrel_01', px + 0.45, pz + 0.35, 0.85, 0.85, { ry: 1, snow: outdoor ? 0.7 : 0 });
    }
    world.props.push({ x0: px - w / 2, z0: pz - d / 2, x1: px + w / 2, z1: pz + d / 2, mesh: g });
  }

  // --- Aranabilir objelerin görselleri
  const lockerTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#5d666b'; g.fillRect(0, 0, 64, 128);
    g.strokeStyle = '#2b3033'; g.lineWidth = 2; g.strokeRect(3, 3, 58, 122); g.beginPath(); g.moveTo(32, 3); g.lineTo(32, 125); g.stroke();
    g.fillStyle = '#2b3033'; for (const x of [8, 38]) for (let i = 0; i < 4; i++) g.fillRect(x, 10 + i * 5, 18, 2);
    g.fillStyle = '#c9c9c0'; g.fillRect(26, 60, 3, 12); g.fillRect(35, 60, 3, 12);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const lockerMat = new THREE.MeshStandardMaterial({ map: lockerTex, roughness: 0.5, metalness: 0.5 });
  for (const s of SEARCH) {
    const g = new THREE.Group();
    if (s.kind === 'corpse') {
      const body = makeCorpse('nathan', quality, 1);
      body.rotation.y = 2.4;
      g.add(body);
      g.add(bloodDecal(0, 0.3, 2.6, 0.4, 17, false));
      g.add(bloodDecal(-1.4, 1.6, 1.6, 2.2, 41, true));
    } else if (s.kind === 'cabinet') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2, 0.6), [mat.metal, mat.metal, mat.metal, mat.metal, lockerMat, lockerMat]);
      m.position.y = 1;
      m.castShadow = hi; m.receiveShadow = true;
      g.add(m);
    } else if (s.kind === 'crate') {
      const m = A.glb.wooden_crate_01.clone(true);
      m.scale.setScalar(1.3);
      g.add(shadow(m));
    } else if (s.kind === 'recorder') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.35), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 }));
      m.position.y = 0.05;
      g.add(m);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.04), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
      led.position.set(0.07, 0.11, 0.1);
      g.add(led);
    }
    // parıltı halkası (aranmamışsa)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.55, 24), new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.55, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    g.position.set(s.x * TILE, 0, s.y * TILE);
    scene.add(g);
    world.searchMeshes.set(s.id, { group: g, ring });
  }

  // --- Kan izleri
  function bloodDecal(x, z, size, rot, sd, trail) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    let s = sd;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const dr = (x, y, rr, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(90,4,4,${a})`); gr.addColorStop(0.75, `rgba(70,2,2,${a * 0.9})`); gr.addColorStop(1, 'rgba(50,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); };
    if (trail) { for (let i = 0; i < 50; i++) { const t = i / 50; dr(8 + t * 112 + r() * 4, 64 + Math.sin(t * 4) * 8 + r() * 5, 4 + r() * 5 * (1 - t * 0.5), 0.6); } }
    else { dr(64, 64, 32, 0.95); for (let i = 0; i < 24; i++) { const a = r() * 7, d = 20 + r() * 40; dr(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + r() * 5, 0.9); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size * (trail ? 2.6 : 1), size * (trail ? 1.6 : 1)), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot;
    m.position.set(x, 0.03, z);
    m.receiveShadow = true;
    return m;
  }
  for (const [x, z, sz, r, sd, tr] of [[29, 33, 2.2, 0.3, 7, 0], [31.5, 35, 1.6, 0.9, 99, 1], [22, 18, 2, 0.2, 5, 0], [18, 14, 1.6, 1.4, 61, 1], [6, 15, 1.4, 0.5, 23, 0], [48, 40, 1.5, 2.0, 81, 1]]) scene.add(bloodDecal(x, z, sz, r, sd, tr));

  // --- Dış alan süslemeleri (çarpışmasız ya da küçük kutulu)
  const solidProp = (o, pad = 0) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); world.props.push({ x0: b.min.x - pad, z0: b.min.z - pad, x1: b.max.x + pad, z1: b.max.z + pad, mesh: o }); };
  // giriş: güvenlik lambaları, klima, elektrik kutuları
  place('security_light', 26.2, 28.15, 0, 1.2, 2.3);
  place('security_light', 33.8, 28.15, 0, 1.2, 2.3);
  place('exterior_aircon_unit', 12, 28.45, 0, 1, 0.35);
  place('exterior_aircon_unit', 46, 28.45, 0, 1, 0.35);
  place('utility_box_01', 38.6, 28.35, 0); place('utility_box_01', 39.3, 28.35, 0);
  // tabela
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#1d2329'; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#c9ccd0'; g.font = 'bold 44px Arial'; g.fillText('IRONWOOD', 16, 52);
    g.font = '17px Arial'; g.fillStyle = '#8a9096'; g.fillText('NORTHLINE PHARMACEUTICALS  ·  RESTRICTED AREA', 17, 82);
    g.globalAlpha = 0.35; for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < 0.5 ? '#000' : '#4a3a2a'; g.fillRect(rnd() * 512, rnd() * 96, 2 + rnd() * 4, 1 + rnd() * 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
    sgn.position.set(20, 2.1, 28.03);
    scene.add(sgn);
  }
  // yol kenarı beton bariyerler (çit kapısının iki yanı)
  solidProp(place('concrete_road_barrier', 24.2, 49.6, 0.15, 1.2));
  solidProp(place('concrete_road_barrier', 36.2, 49.4, -0.2, 1.2));
  solidProp(place('concrete_road_barrier', 22, 44.6, 0.05, 1.2));
  // sokak lambası
  const lamp = place('street_lamp_01', 36.5, 31.5, Math.PI, 1.05);
  solidProp(lamp, -0.15);
  // kulübe çevresi: lastik, bidon, tüp, sandık
  place('old_tyre', 16.6, 38.5, 0, 1.3, 0.08).rotation.x = Math.PI / 2;
  place('old_tyre', 16.9, 38.7, 0.5, 1.3, 0.25).rotation.x = Math.PI / 2;
  place('old_tyre', 3.8, 31.2, 1.1, 1.3, 0.38);
  place('metal_jerrycan', 45.6, 57.6, 0.2); place('metal_jerrycan', 46.1, 57.1, 1.4);
  place('propane_tank', 45.9, 51.8, 0); place('propane_tank', 46.3, 52.2, 0);
  solidProp(fit('wooden_military_crate', 17.4, 33.4, 1.3, 0.6, { ry: 0.3, snow: 0.8 }));
  solidProp(fit('old_military_crate', 50.5, 38.5, 1.6, 0.7, { ry: 1.2, snow: 0.8 }));
  // devrik kütükler (kenarlarda)
  place('dead_tree_trunk', 8, 62, 0.6, 1.5); place('dead_tree_trunk', 53, 44, 2.2, 1.3); place('dead_tree_trunk', 55, 63, 1.2, 1.4); place('dead_tree_trunk', 4.5, 44, 1.9, 1.2);
  // kuru otlar karın içinden
  {
    const grass = [];
    for (let i = 0; i < 160; i++) {
      const x = 2 + rnd() * 56, z = 29 + rnd() * 38;
      if (Math.abs(x - roadX(z)) < 3.5) continue;
      if (x > 5 && x < 16 && z > 31 && z < 40) continue;
      grass.push(M4(x, 0, z, rnd() * 6.3, 1.4 + rnd() * 1.8));
    }
    instanced('grass_medium_01', grass, { noOffset: true, filter: m => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.max.y > 0.12; }, material: m => { const c = m.clone(); c.color = new THREE.Color(2.0, 1.7, 1.05); return c; }, cast: false });
  }
  // iç mekân dağınıklığı (çarpışmasız, duvar dibinde)
  place('cardboard_box_01', 27.6, 22.6, 0.3, 1.6); place('cardboard_box_01', 28.1, 22.9, 1.1, 1.6); place('cardboard_box_01', 27.8, 22.7, 0.6, 1.4, 0.55);
  place('metal_trash_can', 9.4, 12.6, 0, 0.9);
  place('cardboard_box_01', 2.6, 8.6, 0.4, 1.6); place('cardboard_box_01', 11.2, 8.6, 1.2, 1.5);
  place('cardboard_box_01', 37.2, 2.6, 0.2, 1.6); place('cardboard_box_01', 37.4, 3.3, 0.9, 1.6);
  place('metal_jerrycan', 56.5, 17.0, 0.4); place('metal_jerrycan', 56.2, 17.6, 1.2);

  // Güvenli oda yeşil acil lambası ve kapı işareti
  const greenLamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.25), mat.green);
  greenLamp.position.set(3 * TILE + 1.7, 2.4, 10 * TILE + 1.2);
  scene.add(greenLamp);
  const mark = new THREE.Mesh(new THREE.CircleGeometry(0.4, 3), new THREE.MeshBasicMaterial({ color: 0x3bd16f }));
  mark.position.set(3 * TILE + 0.4, 1.8, 10 * TILE + 2.14);
  scene.add(mark);
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.5), new THREE.MeshStandardMaterial({ color: 0x1a1e1f, emissive: 0x0b3b1a, emissiveIntensity: 1 }));
  terminal.position.set(1.6 * TILE, 0.65, 11.2 * TILE);
  terminal.castShadow = hi;
  scene.add(terminal);
  const depot = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2, 0.7), [mat.metal, mat.metal, mat.metal, mat.metal, lockerMat, lockerMat]);
  depot.position.set(6.4 * TILE, 1, 11.4 * TILE);
  depot.castShadow = hi;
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
  const hemi = new THREE.HemisphereLight(0x7a90b8, 0x22242a, 1.0);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x9ab4e0, 1.8);
  moon.position.set(16, 22, 50);
  moon.target.position.set(30, 0, 40);
  if (hi) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.04;
  }
  scene.add(moon, moon.target);
  world.lights.hemi = hemi;
  world.lights.moon = moon;
  world.lights.moonOff = new THREE.Vector3(-14, 22, 10);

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
  // giriş kapısı üstünde sıcak lamba + sokak lambası
  const doorL = new THREE.PointLight(0xffa850, 16, 13, 1.6);
  doorL.position.set(30, 3.4, 29.6);
  scene.add(doorL);
  const lampL = new THREE.PointLight(0xffc880, 18, 12, 1.6);
  lampL.position.set(36.5, 3.8, 30.6);
  scene.add(lampL);

  // --- Kar yağışı (dış alan)
  const N = hi ? 1400 : 600;
  const sg = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = Math.random() * 40 - 20;
    pos[i * 3 + 1] = Math.random() * 14;
    pos[i * 3 + 2] = Math.random() * 40 - 20;
  }
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flake = document.createElement('canvas'); flake.width = flake.height = 32;
  { const g = flake.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: new THREE.CanvasTexture(flake), transparent: true, opacity: 0.85, depthWrite: false }));
  snow.frustumCulled = false;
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
