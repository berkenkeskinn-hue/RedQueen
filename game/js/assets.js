// Dış dosyaları (modeller, dokular, karakterler) oyundan önce yükler.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODELS = ['Barrel_01', 'bolt_action_rifle_7_62', 'cardboard_box_01', 'concrete_road_barrier', 'covered_car', 'dead_tree_trunk',
  'exterior_aircon_unit', 'grass_medium_01', 'metal_jerrycan', 'metal_office_desk', 'metal_trash_can', 'old_military_crate',
  'old_tyre', 'portable_generator', 'power_box_01', 'propane_tank', 'rock_07', 'security_light',
  'street_lamp_01', 'utility_box_01', 'wooden_crate_01', 'wooden_military_crate'];
export const TEXSETS = ['snow_02', 'snow_03', 'asphalt_snow', 'concrete_wall_008', 'concrete_floor_worn_001', 'concrete_wall_006'];
export const CHARS = ['nathan', 'office', 'tech', 'guard', 'sci', 'cia'];

export const A = { glb: {}, tex: {}, chars: {}, ready: false };

export function loadAssets(onProgress) {
  const gl = new GLTFLoader();
  // sayfa güvenlik kuralı fetch ile data:/blob: okumaya izin vermiyor: resimler <img> ile yüklensin
  gl.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'bm_img' }; });
  const tl = new THREE.TextureLoader();
  const jobs = [];
  let done = 0, total = 0;
  const add = p => { total++; jobs.push(p.then(r => { done++; onProgress?.(done / total); return r; })); };
  for (const n of MODELS) add(fetch(`assets/m/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); }).then(j => gl.parseAsync(toGLB(j), '')).then(g => { A.glb[n] = g.scene; }));
  for (const s of TEXSETS) for (const k of ['Diffuse', 'nor_gl', 'Rough']) {
    add(tl.loadAsync(`assets/t/${s}_${k}.webp`).then(t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      if (k === 'Diffuse') t.colorSpace = THREE.SRGBColorSpace;
      A.tex[`${s}_${k}`] = t;
    }));
  }
  // karakter geometrileri tek JSON içinde base64
  add(fetch('assets/c/chars.json').then(r => { if (!r.ok) throw new Error('chars'); return r.json(); }).then(d => {
    for (const c of CHARS) { const bin = atob(d[c]); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); A.chars[c] = u8.buffer; }
  }));
  return Promise.all(jobs).then(() => { A.ready = true; });
}

// Doku kopyası (farklı tekrar sayısı için)
export function tex(name, rx = 1, ry = rx) {
  const t = A.tex[name].clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

// glTF JSON'daki gömülü (base64) tamponları tek bir GLB ikili dosyasına çevirir
function toGLB(json) {
  const parts = [], offs = [];
  let total = 0;
  (json.buffers || []).forEach((b, i) => {
    if (!b.uri || !b.uri.startsWith('data:')) { offs[i] = -1; return; }
    const bin = atob(b.uri.slice(b.uri.indexOf(',') + 1));
    const u8 = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
    offs[i] = total;
    parts.push(u8);
    total += u8.length + ((4 - (u8.length % 4)) % 4);
  });
  for (const v of json.bufferViews || []) { if (offs[v.buffer] >= 0) { v.byteOffset = (v.byteOffset || 0) + offs[v.buffer]; v.buffer = 0; } }
  json.buffers = [{ byteLength: total }];
  const body = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { body.set(p, o); o += p.length + ((4 - (p.length % 4)) % 4); }
  let js = new TextEncoder().encode(JSON.stringify(json));
  const jpad = (4 - (js.length % 4)) % 4;
  const len = 12 + 8 + js.length + jpad + 8 + total;
  const out = new ArrayBuffer(len), dv = new DataView(out), u = new Uint8Array(out);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, len, true);
  dv.setUint32(12, js.length + jpad, true); dv.setUint32(16, 0x4E4F534A, true);
  u.set(js, 20); u.fill(0x20, 20 + js.length, 20 + js.length + jpad);
  const bo = 20 + js.length + jpad;
  dv.setUint32(bo, total, true); dv.setUint32(bo + 4, 0x004E4942, true);
  u.set(body, bo + 8);
  return out;
}
