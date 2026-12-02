(() => {
  const css = '.cpk{position:fixed;z-index:1000;width:232px;padding:12px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;box-shadow:0 12px 36px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:10px;user-select:none;touch-action:none}'
    + '.cpk.hidden{display:none}'
    + '.cpkSv{position:relative;height:150px;border-radius:6px;cursor:crosshair;background-image:linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent)}'
    + '.cpkHue{position:relative;height:14px;border-radius:7px;cursor:pointer;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)}'
    + '.cpkDot{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.6);pointer-events:none}'
    + '.cpkHue .cpkDot{top:50%}'
    + '.cpkRow{display:flex;gap:8px;align-items:center}'
    + '.cpkSwatch{width:28px;height:28px;border-radius:6px;border:1px solid var(--line);flex:none}'
    + '.cpkHex{flex:1;min-width:0;height:28px;box-sizing:border-box;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);padding:0 8px;font:inherit;text-transform:uppercase}';

  let box, sv, svDot, hue, hueDot, swatch, hex, target = null, start = '', h = 0, s = 0, v = 0, drag = null;

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const toHex = n => Math.round(clamp(n, 0, 1) * 255).toString(16).padStart(2, '0');
  function hsvToHex(H, S, V) {
    const f = k => { const q = (k + H / 60) % 6; return V - V * S * Math.max(0, Math.min(q, 4 - q, 1)); };
    return '#' + toHex(f(5)) + toHex(f(3)) + toHex(f(1));
  }
  function hexToHsv(x) {
    const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(x).trim());
    if (!m) return null;
    const six = m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1]; // #f80 shorthand, as in CSS
    const n = parseInt(six, 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    let H = 0;
    if (d) H = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [H * 60, mx ? d / mx : 0, mx];
  }

  function build() {
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    box = document.createElement('div');
    box.className = 'cpk hidden';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Pick a color');
    box.innerHTML = '<div class="cpkSv"><i class="cpkDot"></i></div><div class="cpkHue"><i class="cpkDot"></i></div><div class="cpkRow"><span class="cpkSwatch"></span><input class="cpkHex" maxlength="7" spellcheck="false" aria-label="Hex color"></div>';
    document.body.appendChild(box);
    sv = box.querySelector('.cpkSv'); svDot = sv.querySelector('.cpkDot');
    hue = box.querySelector('.cpkHue'); hueDot = hue.querySelector('.cpkDot');
    swatch = box.querySelector('.cpkSwatch'); hex = box.querySelector('.cpkHex');
    for (const [el, kind] of [[sv, 'sv'], [hue, 'hue']]) {
      el.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        drag = kind;
        dragTo(e);
      });
      el.addEventListener('pointermove', e => {
        if (drag !== kind) return;
        if (!e.buttons) { drag = null; return; }
        dragTo(e);
      });
      const stop = () => { if (drag === kind) drag = null; };
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointercancel', stop);
      el.addEventListener('lostpointercapture', stop);
    }
    hex.addEventListener('input', () => {
      const t = hexToHsv(hex.value);
      if (!t) return;
      [h, s, v] = t;
      apply(false);
    });
    hex.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') close(true);
      else if (e.key === 'Escape') close(false);
    });
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(false); } });
  }

  function dragTo(e) {
    if (drag === 'sv') {
      const r = sv.getBoundingClientRect();
      s = clamp((e.clientX - r.left) / r.width, 0, 1);
      v = 1 - clamp((e.clientY - r.top) / r.height, 0, 1);
    } else {
      const r = hue.getBoundingClientRect();
      h = clamp((e.clientX - r.left) / r.width, 0, 1) * 360;
      if (h >= 360) h = 359.99;
    }
    apply(true);
  }

  function show() {
    const c = hsvToHex(h, s, v);
    sv.style.backgroundColor = hsvToHex(h, 1, 1);
    svDot.style.left = s * 100 + '%';
    svDot.style.top = (1 - v) * 100 + '%';
    hueDot.style.left = h / 360 * 100 + '%';
    swatch.style.background = c;
    return c;
  }

  function apply(writeHex) {
    const c = show();
    if (writeHex) hex.value = c.toUpperCase();
    if (!target || target.value === c) return;
    target.value = c;
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function place(input) {
    const r = input.getBoundingClientRect(), w = box.offsetWidth, ht = box.offsetHeight, gap = 6;
    let left = r.right + gap;
    if (left + w > innerWidth - 8) left = r.left - gap - w;
    box.style.left = clamp(left, 8, innerWidth - w - 8) + 'px';
    box.style.top = clamp(r.top + r.height / 2 - ht / 2, 8, Math.max(8, innerHeight - ht - 8)) + 'px';
  }

  function open(input) {
    if (!box) build();
    if (target) close(true);
    target = input;
    start = input.value;
    [h, s, v] = hexToHsv(start) || [0, 0, 0];
    hex.value = start.toUpperCase();
    show();
    box.classList.remove('hidden');
    place(input);
    hex.focus();
    hex.select();
  }

  function close(keep) {
    if (!target) return;
    const t = target;
    target = null;
    drag = null;
    box.classList.add('hidden');
    if (!keep) {
      if (t.value !== start) { t.value = start; t.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    if (t.value !== start) t.dispatchEvent(new Event('change', { bubbles: true }));
  }

  document.addEventListener('click', e => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || el.type !== 'color' || el.disabled) return;
    e.preventDefault();
    if (target === el) close(true); else open(el);
  }, true);
  document.addEventListener('pointerdown', e => {
    if (!target || box.contains(e.target) || e.target === target || (e.target.closest && e.target.closest('label') === target.closest('label') && target.closest('label'))) return;
    close(true);
  }, true);
  addEventListener('resize', () => close(true));
  addEventListener('blur', () => { if (!drag) close(true); });
  document.addEventListener('scroll', e => { if (target && !box.contains(e.target)) close(true); }, true);
})();
