// Arayüz: HUD, balonlar, mini harita, menüler, çanta, arşiv, tuş takımı, diyalog, depo.
import * as THREE from 'three';
import { ITEMS, KEYS, DOCS, COLLECTIONS, COLL_ITEMS, TILE } from './data.js?v=7';
import { tileAt, W, H } from './world.js?v=7';
import { t, L } from './i18n.js?v=7';
import { sfx } from './audio.js?v=7';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let api = null;
const bubbles = new Map(); // id -> {el, until}
const v3 = new THREE.Vector3();

export const ui = {};

export function initUI(a) {
  api = a;
  $('mContinue').onclick = () => api.continueGame();
  $('mNew').onclick = () => {
    if (api.getSave()) confirmBox(api.t('newGame') + '?', api.settings.lang === 'en' ? 'Your current save will be deleted.' : 'Mevcut kayıt silinecek.', () => api.newGame());
    else api.newGame();
  };
  $('mSettings').onclick = () => { ui.settings(() => ui.close()); };
  $('mArchive').onclick = () => { ui.archive(api.getSave(), () => ui.close()); };
  $('mCredits').onclick = () => { open(`<h2>${t('credits')}</h2><pre>${esc(t('creditsText'))}</pre><div class="row"><button class="dbtn primary" id="cBack">${t('back')}</button></div>`); $('cBack').onclick = () => ui.close(); };
  $('menuBtn').onclick = () => api.pause();
  $('reloadBtn').onclick = () => api.reload();
  $('swapBtn').onclick = () => api.swap();
  $('lightBtn').onclick = () => api.light();
  $('actBtn').onclick = () => api.act();
  $('quick0').onclick = () => api.isPlaying() && api.useQuick(0);
  $('quick1').onclick = () => api.isPlaying() && api.useQuick(1);
  for (const id of ['reloadBtn', 'swapBtn', 'lightBtn', 'actBtn', 'quick0', 'quick1', 'menuBtn']) $(id).addEventListener('pointerdown', e => e.stopPropagation());
}

ui.relabel = () => {
  $('mContinue').textContent = t('continue');
  $('mNew').textContent = t('newGame');
  $('mSettings').textContent = t('settings');
  $('mArchive').textContent = t('archive');
  $('mCredits').textContent = t('credits');
  $('hpLbl').textContent = t('hp');
  $('infLbl').textContent = t('inf');
  $('reloadBtn').textContent = t('reload');
  $('swapBtn').textContent = t('swap');
  $('lightBtn').textContent = t('light');
  $('fireLbl').textContent = api.settings.lang === 'en' ? 'FIRE' : 'ATEŞ';
};

function open(html) {
  $('modalBox').innerHTML = html;
  $('modal').classList.remove('hidden');
  $('modalBox').scrollTop = 0;
}
ui.close = () => { $('modal').classList.add('hidden'); $('modalBox').innerHTML = ''; };

function confirmBox(title, text, yes) {
  open(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="dbtn primary" id="cy">${t('ok')}</button><button class="dbtn" id="cn">${t('back')}</button></div>`);
  $('cy').onclick = () => { ui.close(); yes(); };
  $('cn').onclick = () => ui.close();
}

ui.menu = hasSave => {
  $('menu').classList.remove('hidden');
  $('mContinue').disabled = !hasSave;
  $('mContinue').style.opacity = hasSave ? 1 : 0.4;
};

ui.rotateHint = () => {
  if (window.innerHeight <= window.innerWidth || ui._rotShown) return;
  ui._rotShown = true;
  const wasPlaying = api.isPlaying();
  if (wasPlaying) api.pause();
  open(`<h2>↻</h2><p>${t('rotate')}</p><div class="row"><button class="dbtn primary" id="rOk">${t('rotateOk')}</button></div>`);
  $('rOk').onclick = () => api.resume();
};

// ---- Brifing (CIA)
ui.briefing = onStart => {
  const lines = t('briefing');
  open(`<h2>${t('briefingTitle')}</h2><pre id="brief"></pre><div class="row"><button class="dbtn primary hidden" id="bGo">${t('startMission')}</button><button class="dbtn" id="bSkip">»</button></div>`);
  const el = $('brief');
  const full = lines.join('\n\n');
  let i = 0, done = false;
  const finish = () => { done = true; el.textContent = full; $('bGo').classList.remove('hidden'); $('bSkip').classList.add('hidden'); };
  const tick = () => {
    if (done || !$('brief')) return;
    i += 2; el.textContent = full.slice(0, i);
    if (i % 6 === 0) sfx.beep();
    if (i >= full.length) finish(); else setTimeout(tick, 28);
  };
  tick();
  $('bSkip').onclick = finish;
  $('bGo').onclick = onStart;
};

// ---- Ayarlar
ui.settings = onBack => {
  const s = api.settings;
  const opt = (name, val, label) => `<button class="dbtn ${s[name] === val ? 'primary' : ''}" data-k="${name}" data-v="${val}">${label}</button>`;
  open(`<h2>${t('settings')}</h2>
    <p>${t('language')}</p><div class="row">${opt('lang', 'tr', 'Türkçe')}${opt('lang', 'en', 'English')}</div>
    <p style="margin-top:14px">${t('volume')}: <span id="volV">${s.vol}</span></p>
    <input id="vol" type="range" min="0" max="100" value="${s.vol}" style="width:100%;accent-color:#7dff9a;height:32px">
    <p style="margin-top:10px">${t('quality')}</p><div class="row">${opt('quality', 'low', t('qLow'))}${opt('quality', 'high', t('qHigh'))}</div>
    <p style="margin-top:14px">${t('btnSize')}</p><div class="row">${opt('btn', 'small', t('small'))}${opt('btn', 'normal', t('normal'))}${opt('btn', 'large', t('large'))}</div>
    <div class="row" style="margin-top:16px"><button class="dbtn primary" id="sBack">${t('back')}</button></div>`);
  $('modalBox').querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    s[k] = b.dataset.v;
    api.saveSettings();
    if (k === 'quality') api.applyQuality();
    ui.settings(onBack);
  });
  $('vol').oninput = e => { s.vol = +e.target.value; $('volV').textContent = s.vol; api.saveSettings(); };
  $('sBack').onclick = onBack;
};

// ---- Duraklatma menüsü
ui.pause = () => {
  open(`<h2>NATHAN CROSS // ${t('bag').toUpperCase()}</h2>
    <div class="row">
      <button class="dbtn primary" id="pRes">${t('resume')}</button>
      <button class="dbtn" id="pBag">${t('bag')}</button>
      <button class="dbtn" id="pArc">${t('archive')}</button>
      <button class="dbtn" id="pSet">${t('settings')}</button>
      <button class="dbtn" id="pMenu">${t('mainMenu')}</button>
    </div>`);
  $('pRes').onclick = () => api.resume();
  $('pBag').onclick = () => ui.bag();
  $('pArc').onclick = () => ui.archive(api.getSave(), () => ui.pause());
  $('pSet').onclick = () => ui.settings(() => ui.pause());
  $('pMenu').onclick = () => api.toMenu();
};

// ---- Çanta
ui.bag = (sel = -1) => {
  const G = api.game.G, p = G.p;
  const cells = p.bag.map((id, i) => {
    const it = id && ITEMS[id];
    return `<div class="cell ${i === sel ? 'sel' : ''}" data-i="${i}" style="color:${it ? it.color : '#234'}">${it ? it.icon : ''}<small>${it ? esc(L(it.name)) : ''}</small></div>`;
  }).join('');
  const it = sel >= 0 && p.bag[sel] ? ITEMS[p.bag[sel]] : null;
  const wInfo = ['rifle', 'shotgun'].filter(k => p.w[k].owned).map(k => `${t(k)}: ${p.w[k].mag} / ${p.w[k].res}`).join('<br>');
  const keys = p.keys.length ? p.keys.map(k => `<li>${esc(L(KEYS[k].name))}</li>`).join('') : `<li>${t('empty')}</li>`;
  open(`<h2>${t('bag')}</h2>
    <div class="cols"><div><div class="grid">${cells}</div>
      ${it ? `<p style="margin-top:10px"><b>${esc(L(it.name))}</b><br>${esc(L(it.desc))}</p>
      <div class="row"><button class="dbtn primary" id="bUse">${t('use')}</button><button class="dbtn" id="bQ0">${t('toQuick')} 1</button><button class="dbtn" id="bQ1">${t('toQuick')} 2</button><button class="dbtn" id="bDrop">${t('drop')}</button></div>` : ''}
    </div><div><p>${wInfo}</p><p>${t('credit')}: ${p.credits}</p><p>${t('keys')}:</p><ul class="keys">${keys}</ul></div></div>
    <div class="row"><button class="dbtn" id="bBack">${t('back')}</button></div>`);
  $('modalBox').querySelectorAll('.cell').forEach(c => c.onclick = () => ui.bag(+c.dataset.i));
  if (it) {
    $('bUse').onclick = () => { api.useItem(sel); ui.bag(); };
    $('bQ0').onclick = () => { p.quick[0] = p.bag[sel]; ui.bag(sel); };
    $('bQ1').onclick = () => { p.quick[1] = p.bag[sel]; ui.bag(sel); };
    $('bDrop').onclick = () => { p.bag[sel] = null; ui.bag(); };
  }
  $('bBack').onclick = () => ui.pause();
};

// ---- Arşiv
ui.archive = (save, onBack, tab = 'doc', reading = null) => {
  const docs = save?.p?.docs || [], coll = save?.p?.coll || [];
  const tabs = [['doc', t('docs')], ['audio', t('audio')], ['coll', t('collect')]];
  let body = '';
  if (reading) {
    const d = DOCS[reading] || COLL_ITEMS[reading];
    body = `<h2>${esc(L(d.title || d.name))}</h2><pre>${esc(L(d.body))}</pre><div class="row"><button class="dbtn primary" id="aRB">${t('back')}</button></div>`;
  } else if (tab === 'coll') {
    body = Object.entries(COLLECTIONS).map(([k, c]) => {
      const have = coll.filter(id => COLL_ITEMS[id]?.set === k);
      return `<p><b>${esc(L(c.name))}</b> — ${have.length} / ${c.total}</p><div class="list">${have.map(id => `<button class="dbtn" data-r="${id}">${esc(L(COLL_ITEMS[id].name))}</button>`).join('')}</div>`;
    }).join('');
  } else {
    const list = docs.filter(id => DOCS[id]?.kind === tab);
    body = list.length ? `<div class="list">${list.map(id => `<button class="dbtn" data-r="${id}">${esc(L(DOCS[id].title))}</button>`).join('')}</div>` : `<p>${t('noDocs')}</p>`;
  }
  open(`${reading ? '' : `<h2>${t('archive')}</h2><div class="tabs">${tabs.map(([k, l]) => `<button class="dbtn ${k === tab ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div>`}${body}
    ${reading ? '' : `<div class="row"><button class="dbtn" id="aBack">${t('back')}</button></div>`}`);
  $('modalBox').querySelectorAll('[data-t]').forEach(b => b.onclick = () => ui.archive(save, onBack, b.dataset.t));
  $('modalBox').querySelectorAll('[data-r]').forEach(b => b.onclick = () => ui.archive(save, onBack, tab, b.dataset.r));
  if (reading) $('aRB').onclick = () => ui.archive(save, onBack, tab);
  else $('aBack').onclick = onBack;
};

// ---- Arama / ganimet
const lootName = x => {
  if (x.item) return `${ITEMS[x.item].icon} ${L(ITEMS[x.item].name)}`;
  if (x.ammo) return `▪ ${x.n} × ${t(x.ammo === 'rifle' ? 'rifleAmmo' : 'shells')}`;
  if (x.credits) return `¤ ${x.credits} ${t('credit')}`;
  if (x.doc) return `▤ ${L(DOCS[x.doc].title)}`;
  if (x.key) return `⚿ ${L(KEYS[x.key].name)}`;
  if (x.coll) return `★ ${L(COLL_ITEMS[x.coll].name)}`;
  if (x.weapon) return `⌐ ${t(x.weapon)}`;
  return '?';
};
ui.loot = (title, list, take, onClose) => {
  const render = () => {
    open(`<h2>${esc(title)}</h2>
      ${list.length ? `<div class="list">${list.map((x, i) => `<button class="dbtn" data-i="${i}">${esc(lootName(x))}</button>`).join('')}</div>` : `<p>${t('empty')}</p>`}
      <div class="row">${list.length ? `<button class="dbtn primary" id="lAll">${t('takeAll')}</button>` : ''}<button class="dbtn" id="lClose">${t('close')}</button></div>`);
    $('modalBox').querySelectorAll('[data-i]').forEach(b => b.onclick = () => takeOne(+b.dataset.i));
    if (list.length) $('lAll').onclick = () => {
      let docToShow = null;
      for (let i = 0; i < list.length;) {
        const x = list[i];
        if (take(x)) { list.splice(i, 1); if (x.doc) docToShow = x.doc; } else i++;
      }
      if (docToShow) showDoc(docToShow); else render();
    };
    $('lClose').onclick = onClose;
  };
  const showDoc = id => {
    const d = DOCS[id];
    open(`<h2>${esc(L(d.title))}</h2><pre>${esc(L(d.body))}</pre><div class="row"><button class="dbtn primary" id="dBack">${t('back')}</button></div>`);
    $('dBack').onclick = render;
  };
  const takeOne = i => {
    const x = list[i];
    if (!take(x)) return;
    list.splice(i, 1);
    if (x.doc) showDoc(x.doc); else render();
  };
  render();
};

// ---- Tuş takımı
ui.keypad = (onCode, onCancel) => {
  let code = '';
  const render = (msg = '') => {
    open(`<h2>${t('enterCode')}</h2><div class="codeout">${esc(code.padEnd(4, '·'))}</div><p style="text-align:center;color:#ff8a80;min-height:22px">${esc(msg)}</p>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="dbtn" data-n="${n}">${n}</button>`).join('')}
      <button class="dbtn" id="kDel">${t('del')}</button><button class="dbtn" data-n="0">0</button><button class="dbtn primary" id="kOk">${t('ok')}</button></div>
      <div class="row" style="justify-content:center"><button class="dbtn" id="kBack">${t('back')}</button></div>`);
    $('modalBox').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { if (code.length < 4) { code += b.dataset.n; sfx.beep(); render(); } });
    $('kDel').onclick = () => { code = code.slice(0, -1); render(); };
    $('kOk').onclick = () => { if (!onCode(code)) { code = ''; render(t('wrongCode')); } };
    $('kBack').onclick = onCancel;
  };
  render();
};

// ---- CIA terminali (seçmeli diyalog)
ui.terminal = (onClose, onAsk) => {
  const said = [];
  const render = (answer) => {
    open(`<div class="speaker"><div class="portrait">◉</div><div><b>${t('controlName')}</b><br><span id="cLine">${esc(answer || t('cia_hello'))}</span></div></div>
      <button class="dbtn choice" data-q="1">» ${t('cia_q1')}</button>
      <button class="dbtn choice" data-q="2">» ${t('cia_q2')}</button>
      <button class="dbtn choice" data-q="3">» ${t('cia_q3')}</button>
      <button class="dbtn choice primary" id="cBye">» ${t('cia_bye')}</button>`);
    $('modalBox').querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
      const q = b.dataset.q;
      said.push(q);
      if (q === '1') onAsk();
      sfx.beep();
      render(t('cia_a' + q));
    });
    $('cBye').onclick = onClose;
  };
  render();
};

// ---- Depo
ui.depot = (G, onClose) => {
  const p = G.p;
  const cell = (id, i, side) => { const it = id && ITEMS[id]; return `<div class="cell" data-s="${side}" data-i="${i}" style="color:${it ? it.color : '#234'}">${it ? it.icon : ''}<small>${it ? esc(L(it.name)) : ''}</small></div>`; };
  open(`<h2>${t('depot')}</h2><p>${t('depotHint')}</p>
    <div class="cols"><div><p>${t('bag')}</p><div class="grid">${p.bag.map((id, i) => cell(id, i, 'b')).join('')}</div></div>
    <div><p>${t('depot')}</p><div class="grid">${G.depot.map((id, i) => cell(id, i, 'd')).join('')}</div></div></div>
    <div class="row"><button class="dbtn primary" id="dpClose">${t('close')}</button></div>`);
  $('modalBox').querySelectorAll('.cell').forEach(c => c.onclick = () => {
    const i = +c.dataset.i, from = c.dataset.s === 'b' ? p.bag : G.depot, to = c.dataset.s === 'b' ? G.depot : p.bag;
    if (!from[i]) return;
    const j = to.indexOf(null);
    if (j < 0) { ui.toast(t('bagFull')); return; }
    to[j] = from[i]; from[i] = null;
    sfx.pick();
    ui.depot(G, onClose);
  });
  $('dpClose').onclick = onClose;
};

// ---- Ölüm ve son
ui.death = (byInf, hasSave) => {
  open(`<h2 style="color:#d8312b;font-size:44px;text-align:center">${t('youDied')}</h2><p style="text-align:center">${byInf ? t('infectedDeath') : ''}</p>
    <div class="row" style="justify-content:center">${hasSave ? `<button class="dbtn primary" id="dSave">${t('fromSave')}</button>` : ''}<button class="dbtn" id="dMenu">${t('mainMenu')}</button></div>`);
  if (hasSave) $('dSave').onclick = () => api.fromSave();
  $('dMenu').onclick = () => api.toMenu();
};
ui.end = s => {
  open(`<h2>${t('endTitle')}</h2><p><b>${t('endSub')}</b></p><p>${t('endText')}</p>
    <p>${t('kills')}: ${s.kills}<br>${t('docsFound')}: ${s.docs} / ${s.totalDocs}<br>${t('collFound')}: ${s.coll}</p>
    <p style="color:#a6ffbb">${t('endNext')}</p>
    <div class="row"><button class="dbtn primary" id="eMenu">${t('mainMenu')}</button></div>`);
  $('eMenu').onclick = () => api.toMenu();
};

// ---- HUD
let lastHud = '';
ui.hud = (G, WEAPONS) => {
  const p = G.p, w = p.w[p.weapon];
  const key = [Math.round(p.hp), Math.round(p.inf), p.credits, Math.round(p.battery), w.mag, w.res, p.reloadT > 0, p.light, p.weapon, p.bag.join(), p.quick.join()].join('|');
  if (key === lastHud) return;
  lastHud = key;
  $('hpBar').firstElementChild.style.transform = `scaleX(${p.hp / 100})`;
  $('infBar').firstElementChild.style.transform = `scaleX(${p.inf / 100})`;
  $('hpNum').textContent = Math.round(p.hp);
  $('infNum').textContent = Math.round(p.inf);
  $('credits').textContent = `${t('credit')} ${p.credits}`;
  $('battery').textContent = `${t('battery')} ${Math.round(p.battery)}%${p.light ? '' : ' ✕'}`;
  $('ammo').textContent = p.reloadT > 0 ? '…' : `${w.mag}/${w.res}`;
  $('swapBtn').style.opacity = p.w.shotgun.owned ? 1 : 0.35;
  $('lightBtn').style.opacity = p.light ? 1 : 0.5;
  for (const i of [0, 1]) {
    const type = p.quick[i], it = ITEMS[type], n = p.bag.filter(x => x === type).length;
    $('quick' + i).innerHTML = it ? `<span style="color:${it.color};opacity:${n ? 1 : 0.35}">${it.icon}</span><small>${n}</small>` : '';
  }
};

ui.setAct = a => {
  const b = $('actBtn');
  if (!a) { b.classList.add('hidden'); return; }
  b.classList.remove('hidden');
  b.textContent = a[0];
  b.classList.toggle('locked', !!a[1]);
};

// ---- Mini harita
ui.minimap = (G, tx, ty) => {
  const c = $('minimap'), g = c.getContext('2d');
  const R = 11, s = c.width / (R * 2 + 1);
  g.clearRect(0, 0, c.width, c.height);
  for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H || !G.fx.seen.has(y * W + x)) continue;
    const ch = tileAt(x, y);
    const col = { '#': '#6b7a70', 'R': '#2a302c', 'F': '#56605a', '.': '#1c2a21', ',': '#26302b', 'S': '#1f6b3a', 'E': '#7a6a2a', 'D': '#3d8a5a', 'K': '#a23a32' }[ch];
    if (!col) continue;
    g.fillStyle = col;
    g.fillRect((x - tx + R) * s, (y - ty + R) * s, s + 0.5, s + 0.5);
  }
  // oyuncu oku
  const cx = (G.p.x / TILE - tx + R) * s, cy = (G.p.z / TILE - ty + R) * s;
  const a = Math.atan2(G.p.dir[1], G.p.dir[0]);
  g.save(); g.translate(cx, cy); g.rotate(a);
  g.fillStyle = '#7dff9a';
  g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -6); g.lineTo(-3, 0); g.lineTo(-6, 6); g.closePath(); g.fill();
  g.restore();
};

// ---- Bildirimler ve balonlar
ui.toast = msg => {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 2700);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
};

ui.bubble = (id, text, dur, mutter = false) => {
  let b = bubbles.get(id);
  if (!b) {
    const el = document.createElement('div');
    el.className = 'bubble' + (mutter ? ' mutter' : '');
    $('bubbles').appendChild(el);
    b = { el };
    bubbles.set(id, b);
  }
  b.el.textContent = text;
  b.el.style.opacity = 1;
  b.until = performance.now() + dur * 1000;
};
ui.mutterOff = id => { const b = bubbles.get(id); if (b) { b.el.remove(); bubbles.delete(id); } };

ui.updateBubbles = (G, camera, player) => {
  const now = performance.now();
  for (const [id, b] of bubbles) {
    if (now > b.until) { b.el.remove(); bubbles.delete(id); continue; }
    let x, z, h;
    if (id === 'player') { x = player.position.x; z = player.position.z; h = 2.2; }
    else { const e = G.inf.find(i => i.id === id); if (!e || e.dead) { b.el.remove(); bubbles.delete(id); continue; } x = e.x; z = e.z; h = 2.1; }
    v3.set(x, h, z).project(camera);
    if (v3.z > 1) { b.el.style.opacity = 0; continue; }
    b.el.style.left = ((v3.x + 1) / 2 * window.innerWidth) + 'px';
    b.el.style.top = ((1 - v3.y) / 2 * window.innerHeight) + 'px';
    if (b.until - now < 400) b.el.style.opacity = 0;
  }
};
