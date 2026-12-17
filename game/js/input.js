// Dokunmatik kontroller: sol joystick (hareket), sürüklenebilir ateş tuşu (nişan + ateş).
// Fare ile de aynı ekran tuşları kullanılır (pointer olayları).
export const input = { mx: 0, my: 0, firing: false, aimX: 0, aimY: 0, aimActive: false };

export function initInput(el) {
  const zone = el.querySelector('#joyZone');
  const base = el.querySelector('#joyBase');
  const knob = el.querySelector('#joyKnob');
  const fire = el.querySelector('#fireBtn');
  const R = 52;
  let joyId = null, ox = 0, oy = 0;

  const homeJoy = () => { base.style.left = ''; base.style.top = ''; base.classList.remove('active'); knob.style.transform = 'translate(-50%,-50%)'; };

  zone.addEventListener('pointerdown', e => {
    if (joyId !== null) return;
    joyId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    const r = zone.getBoundingClientRect();
    ox = e.clientX; oy = e.clientY;
    base.style.left = (ox - r.left) + 'px';
    base.style.top = (oy - r.top) + 'px';
    base.classList.add('active');
    e.preventDefault();
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const m = Math.min(1, d / R);
    const n = d > 4 ? 1 / Math.max(d, 1e-6) : 0;
    input.mx = (e.clientX - ox) * n * m;
    input.my = (e.clientY - oy) * n * m;
  });
  const joyEnd = e => {
    if (e.pointerId !== joyId) return;
    joyId = null; input.mx = 0; input.my = 0; homeJoy();
  };
  zone.addEventListener('pointerup', joyEnd);
  zone.addEventListener('pointercancel', joyEnd);

  // Ateş tuşu: basılı tut = ateş, sürükle = nişan yönü
  let fireId = null, fx = 0, fy = 0;
  fire.addEventListener('pointerdown', e => {
    if (fireId !== null) return;
    fireId = e.pointerId;
    fire.setPointerCapture(e.pointerId);
    const r = fire.getBoundingClientRect();
    fx = r.left + r.width / 2; fy = r.top + r.height / 2;
    input.firing = true; input.aimActive = false;
    fire.classList.add('active');
    e.preventDefault();
  });
  fire.addEventListener('pointermove', e => {
    if (e.pointerId !== fireId) return;
    const dx = e.clientX - fx, dy = e.clientY - fy, d = Math.hypot(dx, dy);
    if (d > 14) { input.aimX = dx / d; input.aimY = dy / d; input.aimActive = true; }
  });
  const fireEnd = e => {
    if (e.pointerId !== fireId) return;
    fireId = null; input.firing = false; input.aimActive = false;
    fire.classList.remove('active');
  };
  fire.addEventListener('pointerup', fireEnd);
  fire.addEventListener('pointercancel', fireEnd);

  input.reset = () => { input.mx = input.my = 0; input.firing = false; input.aimActive = false; joyId = null; fireId = null; homeJoy(); fire.classList.remove('active'); };
}
