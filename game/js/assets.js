// Dış dosyaları (modeller, dokular, karakterler) oyundan önce yükler.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const MODELS = ['Barrel_01', 'bolt_action_rifle_7_62', 'cardboard_box_01', 'concrete_road_barrier', 'covered_car', 'dead_tree_trunk',
  'exterior_aircon_unit', 'grass_medium_01', 'metal_jerrycan', 'metal_office_desk', 'metal_trash_can', 'old_military_crate',
  'old_tyre', 'portable_generator', 'power_box_01', 'propane_tank', 'rock_07', 'security_light',
  'street_lamp_01', 'utility_box_01', 'wooden_crate_01', 'wooden_military_crate'];
export const TEXSETS = ['snow_02', 'snow_03', 'asphalt_snow', 'concrete_wall_008', 'concrete_floor_worn_001', 'concrete_wall_006'];
export const CHARS = ['nathan', 'office', 'tech', 'guard', 'sci', 'cia'];

export const A = { glb: {}, tex: {}, chars: {}, ready: false };

export function loadAssets(onProgress) {
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const jobs = [];
  let done = 0, total = 0;
  const add = p => { total++; jobs.push(p.then(r => { done++; onProgress?.(done / total); return r; })); };
  for (const n of MODELS) add(gl.loadAsync(`assets/m/${n}.json`).then(g => { A.glb[n] = g.scene; }));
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
