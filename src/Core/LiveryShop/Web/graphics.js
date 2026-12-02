const GFX = (() => {
  function rng(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function n(v) { return Math.round(v * 100) / 100; }
  function C(cx, cy, r) { return 'M' + n(cx - r) + ' ' + n(cy) + 'a' + r + ' ' + r + ' 0 1 0 ' + n(2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + n(-2 * r) + ' 0Z'; }
  function R(x, y, w, h, r) { if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'Z'; return 'M' + (x + r) + ' ' + y + 'h' + (w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (h - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + r + 'h' + (-(w - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + (-r) + 'v' + (-(h - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + (-r) + 'Z'; }
  function P(pts) { return 'M' + pts.map(function (p) { return n(p[0]) + ' ' + n(p[1]); }).join('L') + 'Z'; }
  function L(pts) { return 'M' + pts.map(function (p) { return n(p[0]) + ' ' + n(p[1]); }).join('L'); }
  function poly(cx, cy, r, k, rot) { var a = []; for (var i = 0; i < k; i++) { var t = (rot || 0) + i * 2 * Math.PI / k; a.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } return P(a); }
  function star(cx, cy, ro, ri, k) { var a = []; for (var i = 0; i < k * 2; i++) { var t = -Math.PI / 2 + i * Math.PI / k, r = i % 2 ? ri : ro; a.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } return P(a); }
  function p(d, f, o) { o = o || {}; return { k: 'p', d: d, f: f, s: o.s || 0, sw: o.sw || 0, tr: o.tr || '', o: o.o || 1, fr: o.fr || 'nonzero' }; }
  function s(d, slot, w, o) { o = o || {}; return { k: 'p', d: d, f: o.f || 0, s: slot, sw: w, tr: o.tr || '', o: 1, fr: 'nonzero' }; }
  function t(txt, x, y, font, size, f, o) { o = o || {}; return { k: 't', txt: txt, x: x, y: y, font: font, size: size, f: f, w: o.w || 400, i: !!o.i, ls: o.ls || 0, a: o.a || 'start', s: o.s || 0, sw: o.sw || 0, tr: o.tr || '', po: o.po || 'normal' }; }
  function pol(cx, cy, a, r) { return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }
  function SM(pts) { var k = pts.length, d = 'M' + n(pts[0][0]) + ' ' + n(pts[0][1]); for (var i = 0; i < k; i++) { var p0 = pts[(i - 1 + k) % k], p1 = pts[i], p2 = pts[(i + 1) % k], p3 = pts[(i + 2) % k]; d += 'C' + n(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + n(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + n(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + n(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + n(p2[0]) + ' ' + n(p2[1]); } return d + 'Z'; }
  function tear(len, w) { return 'M' + n(len) + ' 0C' + n(len * 0.5) + ' ' + n(w * 0.9) + ' ' + n(-w) + ' ' + n(w) + ' ' + n(-w) + ' 0C' + n(-w) + ' ' + n(-w) + ' ' + n(len * 0.5) + ' ' + n(-w * 0.9) + ' ' + n(len) + ' 0Z'; }
  function frac(a, b, depth, amp, r) { var out = [a]; function rec(p0, p1, dd, am) { if (dd === 0) { out.push(p1); return; } var m = [(p0[0] + p1[0]) / 2 + (r() - 0.5) * am * 0.3, (p0[1] + p1[1]) / 2 + (r() - 0.5) * am]; rec(p0, m, dd - 1, am * 0.55); rec(m, p1, dd - 1, am * 0.55); } rec(a, b, depth, amp); return out; }

  function buildGraphics() {
    var G = [];
    function add(id, name, cat, vb, els, tags) { G.push({ id: id, name: name, cat: cat, vb: vb, els: els, tags: tags || '' }); }
    var N = '0 0 120 120';
    add('num-roundel', 'Round number', 'numbers', N, [p(C(60, 60, 48), 3, { s: 2, sw: 8 }), t('27', 60, 81, 'Anton', 56, 2, { a: 'middle' })], 'circle meatball');
    add('num-box', 'Number box', 'numbers', N, [p(R(14, 14, 92, 92, 16), 3, { s: 1, sw: 6 }), t('8', 60, 90, 'Racing Sans One', 72, 2, { a: 'middle' })], 'square');
    add('num-slant', 'Slanted plate', 'numbers', N, [p(P([[30, 20], [112, 20], [90, 100], [8, 100]]), 1), t('44', 60, 81, 'Russo One', 50, 3, { a: 'middle', i: true })], 'italic');
    add('num-shield', 'Shield plate', 'numbers', N, [p('M14 12 H106 V62 Q106 98 60 112 Q14 98 14 62 Z', 2), t('3', 60, 88, 'Anton', 70, 3, { a: 'middle' })], 'shield');
    add('num-split', 'Two-tone box', 'numbers', N, [p(R(14, 14, 92, 46), 1), p(R(14, 60, 92, 46), 2), t('91', 60, 86, 'Bebas Neue', 72, 3, { a: 'middle' })], 'split');

    var W = '0 0 300 100';
    add('twin', 'Twin stripes', 'stripes', W, [p(R(0, 24, 300, 18), 1), p(R(0, 58, 300, 18), 1), p(R(0, 47, 300, 6), 2)], 'racing');
    add('rally', 'Rally bands', 'stripes', W, [p(R(0, 20, 300, 5), 2), p(R(0, 31, 300, 38), 1), p(R(0, 75, 300, 5), 2)], 'bands');
    add('swoosh', 'Swoosh', 'stripes', W, [p('M6 78 C80 74 170 50 294 12 C210 54 120 82 6 88 Z', 1)], 'curve');
    add('swoosh2', 'Double swoosh', 'stripes', W, [p('M6 70 C80 66 170 42 294 8 C210 46 120 74 6 80 Z', 1), p('M30 88 C120 84 210 62 294 30 C220 72 130 92 30 96 Z', 2)], 'curve');
    add('spear', 'Spear', 'stripes', W, [p('M4 34 L296 50 L4 66 L44 50 Z', 1), p('M54 46 L240 50 L54 54 Z', 3)], 'arrow taper');
    add('hockey', 'Hockey stick', 'stripes', W, [p('M8 66 H206 Q246 66 266 28 H290 Q264 88 206 88 H8 Z', 1)], 'kick');
    (function () { var a = []; for (var i = 0; i < 8; i++) { var x = i * 37, w = 30 - i * 3.4; a.push(p(P([[x + 16, 16], [x + 16 + w, 16], [x + w, 84], [x, 84]]), 1)); } add('fadebars', 'Fading bars', 'stripes', W, a, 'speed'); })();

    var T = '0 0 160 120';
    add('pat-diag', 'Diagonal stripes', 'patterns', T, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (i) { var x = -60 + i * 24; return p(P([[x + 60, 0], [x + 72, 0], [x + 12, 120], [x, 120]]), 1); }), 'repeat');
    (function () { var a = []; for (var y = 8; y < 130; y += 16) { var pts = []; for (var x = -10; x <= 170; x += 20) pts.push([x, y + ((x + 10) / 20 % 2 ? -8 : 0)]); a.push(s(L(pts), 1, 5)); } add('pat-zig', 'Zigzag', 'patterns', T, a, 'repeat herringbone'); })();
    (function () { var a = []; for (var r0 = 0; r0 < 6; r0++) for (var c0 = 0; c0 < 9; c0++) { var x = c0 * 20 - (r0 % 2) * 10, y = r0 * 20; a.push(p(P([[x, y + 20], [x + 10, y], [x + 20, y + 20]]), (r0 + c0) % 3 ? 1 : 2)); } add('pat-tri', 'Triangle grid', 'patterns', T, a, 'repeat'); })();
    (function () { var a = []; for (var y = 10; y < 130; y += 16) { var pts = []; for (var x = 0; x <= 160; x += 4) pts.push([x, y + 5 * Math.sin(x / 12)]); a.push(s(L(pts), 1, 4)); } add('pat-wave', 'Waves', 'patterns', T, a, 'repeat'); })();
    (function () { var a = []; for (var r0 = 0; r0 < 8; r0++) for (var c0 = 0; c0 < 9; c0++) { var x = c0 * 20 + (r0 % 2) * 10, y = r0 * 16; a.push(s('M' + (x - 10) + ' ' + y + ' a10 10 0 0 0 20 0', 1, 2.5)); } add('pat-scales', 'Scales', 'patterns', T, a, 'repeat'); })();
    (function () { var a = []; for (var r0 = 0; r0 < 6; r0++) for (var c0 = 0; c0 < 8; c0++) { var x = 10 + c0 * 20 + (r0 % 2) * 10, y = 10 + r0 * 20; a.push(p('M' + (x - 2) + ' ' + (y - 7) + 'h4v5h5v4h-5v5h-4v-5h-5v-4h5z', r0 % 2 ? 2 : 1)); } add('pat-plus', 'Plus grid', 'patterns', T, a, 'repeat cross'); })();
    function E(cx, cy, rx, ry) { return 'M' + (cx - rx) + ' ' + cy + 'a' + rx + ' ' + ry + ' 0 1 0 ' + 2 * rx + ' 0a' + rx + ' ' + ry + ' 0 1 0 ' + -2 * rx + ' 0Z'; }
    var NW = '0 0 160 120';
    add('num-oval', 'Oval', 'numbers', NW, [p(E(80, 60, 70, 48), 3, { s: 1, sw: 6 }), s(E(80, 60, 61, 39), 2, 2), t('12', 80, 82, 'Anton', 60, 2, { a: 'middle' })], 'ellipse');
    add('num-hex', 'Hexagon', 'numbers', N, [p(poly(60, 60, 54, 6, Math.PI / 6), 2), p(poly(60, 60, 45, 6, Math.PI / 6), 3), t('5', 60, 83, 'Russo One', 62, 2, { a: 'middle' })], 'hex');
    add('num-diamond', 'Diamond', 'numbers', N, [p(P([[60, 4], [116, 60], [60, 116], [4, 60]]), 1), s(P([[60, 15], [105, 60], [60, 105], [15, 60]]), 3, 3), t('9', 60, 78, 'Archivo Black', 46, 3, { a: 'middle' })], 'rhombus');
    add('num-tab', 'Cut corner', 'numbers', N, [p(P([[10, 12], [88, 12], [110, 34], [110, 108], [10, 108]]), 3, { s: 2, sw: 4 }), p(P([[88, 12], [110, 34], [88, 34]]), 1), p(R(10, 94, 100, 14), 1), t('33', 60, 86, 'Bebas Neue', 74, 2, { a: 'middle' })], 'tab corner');
    add('num-speed', 'Speed plate', 'numbers', NW, [
      p(P([[10, 34], [40, 34], [37, 44], [7, 44]]), 1), p(P([[6, 54], [36, 54], [33, 64], [3, 64]]), 1), p(P([[10, 74], [32, 74], [29, 84], [7, 84]]), 1),
      p(P([[52, 18], [154, 18], [138, 102], [36, 102]]), 3, { s: 2, sw: 4 }), t('71', 95, 82, 'Racing Sans One', 56, 2, { a: 'middle' })], 'motion slanted');
    add('num-diag', 'Diagonal split', 'numbers', N, [p(P([[12, 12], [108, 12], [12, 108]]), 1), p(P([[108, 12], [108, 108], [12, 108]]), 2), t('6', 60, 90, 'Anton', 72, 3, { a: 'middle', s: 2, sw: 6, po: 'stroke' })], 'two-tone');
    (function () { var a = [p(C(60, 60, 55), 2)]; for (var i = 0; i < 24; i++) a.push(p(R(58.5, 9, 3, i % 6 ? 7 : 12, 1), i < 6 ? 1 : 3, { tr: 'rotate(' + (i * 15 - 90) + ' 60 60)' })); a.push(p(C(60, 60, 34), 3), t('88', 60, 72, 'Orbitron', 30, 2, { w: 900, a: 'middle' })); add('num-gauge', 'Gauge', 'numbers', N, a, 'dial ticks'); })();
    add('num-rivet', 'Riveted plate', 'numbers', N, [p(R(10, 14, 100, 92, 10), 3, { s: 2, sw: 5 }), p(C(22, 26, 3.5), 2), p(C(98, 26, 3.5), 2), p(C(22, 94, 3.5), 2), p(C(98, 94, 3.5), 2), t('14', 60, 90, 'Teko', 78, 2, { w: 600, a: 'middle' })], 'metal');
    add('num-shadow', 'Drop shadow', 'numbers', N, [p(R(10, 10, 100, 100, 18), 1), t('23', 63, 88, 'Kanit', 64, 2, { w: 800, i: true, a: 'middle' }), t('23', 59, 84, 'Kanit', 64, 3, { w: 800, i: true, a: 'middle' })], 'italic shadow');

    add('pin3', 'Triple pinstripe', 'stripes', W, [p(R(0, 40, 300, 3), 1), p(R(0, 48.5, 300, 3), 2), p(R(0, 57, 300, 3), 1)], 'thin lines');
    add('wedge', 'Wedge', 'stripes', W, [p(P([[0, 28], [300, 47], [300, 53], [0, 72]]), 1), p(P([[0, 47], [300, 49.6], [300, 50.4], [0, 53]]), 3)], 'taper');
    add('offset', 'Offset bands', 'stripes', W, [p(R(0, 28, 236, 20), 1), p(R(64, 52, 236, 20), 2)], 'stagger');
    (function () { var a = [p(R(0, 36, 150, 28), 1)], x = 157; [24, 18, 13, 9, 6, 4, 2.5].forEach(function (w) { a.push(p(R(n(x), 36, w, 28), 1)); x += w + 7; }); add('breakup', 'Break-up', 'stripes', W, a, 'fade blocks'); })();
    add('arrow', 'Arrow stripe', 'stripes', W, [p(P([[0, 30], [246, 30], [286, 50], [246, 70], [0, 70]]), 1), p(R(0, 76, 236, 3), 2), p(R(0, 21, 236, 3), 2)], 'pointer');
    (function () { var top = [], bot = [], l1 = []; for (var x = 0; x <= 300; x += 5) { var y = 44 + 12 * Math.sin(x / 38); top.push([x, y - 10]); bot.push([x, y + 10]); l1.push([x, y + 17]); } add('wave', 'Wave', 'stripes', W, [p(P(top.concat(bot.reverse())), 1), s(L(l1), 2, 3)], 'sine curve'); })();
    (function () { var a = [], y = 18; [14, 9, 6, 4, 2.5, 1.5].forEach(function (h) { a.push(p(R(0, n(y), 300, h), 1)); y += h + 5; }); add('stack', 'Line stack', 'stripes', W, a, 'fade lines'); })();
    add('sash', 'Sash', 'stripes', W, [p(P([[104, 0], [184, 0], [124, 100], [44, 100]]), 1), p(P([[192, 0], [200, 0], [140, 100], [132, 100]]), 2), p(P([[88, 0], [96, 0], [36, 100], [28, 100]]), 2)], 'diagonal band');
    (function () { var a = []; for (var x = 4; x < 300; x += 36) a.push(p(R(x, 46, 26, 8, 4), 1)); add('dashes', 'Dashes', 'stripes', W, a, 'broken'); })();
    add('dotend', 'Line and dot', 'stripes', W, [p(R(0, 48, 262, 4), 1), p(C(276, 50, 11), 1), p(C(276, 50, 4.5), 3)], 'pin');
    (function () { var c = [], top = [], bot = [], t2 = [], b2 = []; for (var i = 0; i <= 40; i++) { var u = i / 40, x = 300 * u, y = 72 - 46 * (3 * u * u - 2 * u * u * u); c.push([x, y]); } c.forEach(function (q, i) { var a = c[Math.max(0, i - 1)], b = c[Math.min(40, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; top.push([q[0] + nx * 9, q[1] + ny * 9]); bot.push([q[0] - nx * 9, q[1] - ny * 9]); t2.push([q[0] + nx * 15, q[1] + ny * 15]); b2.push([q[0] + nx * 19, q[1] + ny * 19]); }); add('scurve', 'S-curve', 'stripes', W, [p(P(top.concat(bot.reverse())), 1), p(P(t2.concat(b2.reverse())), 2)], 'sweep'); })();
    add('tricolor', 'Tricolor', 'stripes', W, [p(R(0, 29, 300, 14), 1), p(R(0, 43, 300, 14), 3), p(R(0, 57, 300, 14), 2)], 'three bands');

    (function () { var a = '', h = 12; for (var row = -1; row < 8; row++) for (var col = -1; col < 9; col++) { var x = col * h * 1.732 + ((row % 2 + 2) % 2 ? h * 0.866 : 0), y = row * h * 1.5; a += poly(x, y, h, 6, Math.PI / 6); } add('pat-hex', 'Hex grid', 'patterns', T, [s(a, 1, 2.4)], 'repeat honeycomb'); })();
    (function () { var a = [], l = ''; for (var r0 = -1; r0 < 9; r0++) for (var c0 = -1; c0 < 8; c0++) { var odd = ((r0 % 2) + 2) % 2, x = c0 * 24 + (odd ? 12 : 0), y = r0 * 18; a.push(p(P([[x, y - 18], [x + 12, y], [x, y + 18], [x - 12, y]]), odd ? 2 : 1)); } for (var k = -6; k < 12; k++) l += 'M' + (k * 24) + ' -18 L' + (k * 24 + 92) + ' 120 M' + (k * 24) + ' -18 L' + (k * 24 - 92) + ' 120 '; a.push(s(l, 3, 1.2)); add('pat-argyle', 'Argyle', 'patterns', T, a, 'repeat diamonds'); })();
    (function () { var a = ''; for (var r0 = 0; r0 < 8; r0++) for (var c0 = -1; c0 < 10; c0++) a += C(c0 * 20 + (r0 % 2 ? 10 : 0), r0 * 17 + 4, 5); add('pat-polka', 'Polka dots', 'patterns', T, [p(a, 1)], 'repeat spots'); })();
    (function () { var a = ''; for (var r0 = 0; r0 < 9; r0++) for (var c0 = -1; c0 < 6; c0++) a += R(c0 * 33 + (r0 % 2 ? 16.5 : 0), r0 * 15, 30, 12, 1.5); add('pat-brick', 'Brick', 'patterns', T, [p(a, 1)], 'repeat wall'); })();
    (function () { var l = ''; for (var k = -14; k < 30; k++) l += 'M' + (k * 10) + ' 0 L' + (k * 10 + 120) + ' 120 M' + (k * 10) + ' 0 L' + (k * 10 - 120) + ' 120 '; add('pat-hatch', 'Crosshatch', 'patterns', T, [s(l, 1, 1.6)], 'repeat lines'); })();
    (function () { var a = ''; for (var r0 = 0; r0 < 6; r0++) for (var c0 = -1; c0 < 8; c0++) a += star(c0 * 24 + (r0 % 2 ? 12 : 0) + 6, r0 * 22 + 10, 7, 3, 5); add('pat-stars', 'Stars', 'patterns', T, [p(a, 1)], 'repeat'); })();
    (function () { var a = []; for (var r0 = 0; r0 < 16; r0++) for (var c0 = -1; c0 < 6; c0++) { var x = c0 * 36 + (r0 % 2 ? 18 : 0), y = r0 * 9; [[18, 1], [14, 3], [10, 1], [6, 3]].forEach(function (q) { a.push(p(C(x, y, q[0]), q[1])); }); } add('pat-waves', 'Wave scales', 'patterns', T, a, 'repeat seigaiha'); })();
    (function () { var a = []; for (var r0 = 0; r0 < 7; r0++) for (var c0 = 0; c0 < 9; c0++) { var x = c0 * 19 + 6, y = r0 * 19 + 6; a.push(p(R(-8, -2.5, 16, 5, 2.5), 1, { tr: 'translate(' + x + ' ' + y + ') rotate(' + ((r0 + c0) % 2 ? 45 : -45) + ')' })); } add('pat-plate', 'Tread plate', 'patterns', T, a, 'repeat diamond plate metal'); })();
    (function () { var r = rng(53), l = ''; [[30, 30], [120, 90], [140, 10]].forEach(function (cc, ci) { for (var k = 1; k < 9; k++) { var pts = []; for (var i = 0; i < 24; i++) { var a = i / 24 * Math.PI * 2; pts.push(pol(cc[0], cc[1], a, k * 9 * (1 + 0.12 * Math.sin(a * 3 + ci + k * 0.4)) + r() * 1.5)); } l += SM(pts); } }); add('pat-topo', 'Contour lines', 'patterns', T, [s(l, 1, 1.5)], 'repeat topographic map'); })();
    (function () { var a = []; for (var y = -10; y < 130; y += 20) { var top = [], bot = []; for (var x = -10; x <= 170; x += 15) { var yy = y + (((x + 10) / 15) % 2 ? -7 : 0); top.push([x, yy]); bot.push([x, yy + 9]); } a.push(p(P(top.concat(bot.reverse())), 1)); } add('pat-chevron', 'Chevron bands', 'patterns', T, a, 'repeat zigzag'); })();
    (function () { var a = ''; for (var r0 = 0; r0 < 8; r0++) for (var c0 = 0; c0 < 11; c0++) { var x = c0 * 15 + 7.5, y = r0 * 15 + 7.5, sz = 12 * (1 - c0 / 11) + 0.8; a += R(n(x - sz / 2), n(y - sz / 2), n(sz), n(sz)); } add('pat-pixel', 'Pixel fade', 'patterns', T, [p(a, 1)], 'repeat squares halftone'); })();
    (function () { var u = 4, d = ''; for (var y = 0; y < 30; y++) for (var x = 0; x < 40; x++) { var warp = ((x + y) % 4) < 2, dark = warp ? (x % 8) < 4 : (y % 8) < 4; if (dark) d += R(x * u, y * u, u, u); } add('pat-hound', 'Houndstooth', 'patterns', T, [p(d, 2)], 'repeat check'); })();
    (function () { var a = []; [[0, 22, 1], [30, 6, 2], [44, 10, 1], [62, 22, 1], [92, 6, 2], [106, 10, 1]].forEach(function (b) { for (var k = 0; k < 2; k++) { a.push(p(R(0, b[0] + k * 124, 160, b[1]), b[2], { o: 0.5 })); a.push(p(R(b[0] + k * 124, 0, b[1], 120), b[2], { o: 0.5 })); } }); a.push(s('M0 41 H160 M0 103 H160 M41 0 V120 M103 0 V120', 3, 1.2)); add('pat-plaid', 'Plaid', 'patterns', T, a, 'repeat tartan check'); })();
    (function () { var d = ''; for (var i = 0; i < 15; i++) { var x0 = i * 12; for (var y = -24; y < 140; y += 9) d += i % 2 ? P([[x0, y - 12], [x0 + 12, y], [x0 + 12, y + 6.5], [x0, y - 5.5]]) : P([[x0, y], [x0 + 12, y - 12], [x0 + 12, y - 5.5], [x0, y + 6.5]]); } add('pat-herring', 'Herringbone', 'patterns', T, [p(d, 1)], 'repeat zigzag bricks'); })();
    (function () { var d = ''; for (var j = 0; j < 6; j++) for (var i = 0; i < 8; i++) { var x = i * 20, y = j * 20; if ((i + j) % 2) { d += R(x + 1, y + 1, 18, 8, 1.5) + R(x + 1, y + 11, 18, 8, 1.5); } else { d += R(x + 1, y + 1, 8, 18, 1.5) + R(x + 11, y + 1, 8, 18, 1.5); } } add('pat-basket', 'Basket weave', 'patterns', T, [p(d, 1)], 'repeat woven'); })();
    (function () { var d = ''; for (var j = -1; j < 10; j++) for (var i = -1; i < 13; i++) d += C(i * 14, j * 14, 10); add('pat-rings2', 'Circle lattice', 'patterns', T, [s(d, 1, 1.6)], 'repeat overlapping circles'); })();
    (function () { var a = [], z = 12, w = z * 0.866; for (var j = -1; j < 8; j++) for (var i = -1; i < 9; i++) { var x = i * 2 * w + (((j % 2) + 2) % 2 ? w : 0), y = j * 1.5 * z; a.push(p(P([[x, y - z], [x + w, y - z / 2], [x, y], [x - w, y - z / 2]]), 3), p(P([[x - w, y - z / 2], [x, y], [x, y + z], [x - w, y + z / 2]]), 1), p(P([[x + w, y - z / 2], [x, y], [x, y + z], [x + w, y + z / 2]]), 2)); } add('pat-cubes', 'Cubes', 'patterns', T, a, 'repeat isometric 3d blocks'); })();
    (function () { var d = ''; for (var j = 0; j < 5; j++) for (var i = 0; i < 6; i++) { var x = i * 30 + 15, y = j * 30 + 15; [26, 18, 10].forEach(function (z) { d += R(x - z / 2, y - z / 2, z, z); }); d += R(x - 1.5, y - 1.5, 3, 3); } add('pat-squares', 'Nested squares', 'patterns', T, [s(d, 1, 1.8)], 'repeat concentric'); })();
    (function () { var r = rng(61), a = []; for (var j = 0; j < 6; j++) for (var i = 0; i < 8; i++) { var x = i * 20, y = j * 20, k = Math.floor(r() * 4); a.push(p('M' + x + ' ' + y + 'h20a20 20 0 0 1-20 20z', r() < 0.6 ? 1 : 2, { tr: 'rotate(' + k * 90 + ' ' + (x + 10) + ' ' + (y + 10) + ')' })); } add('pat-quarter', 'Quarter circles', 'patterns', T, a, 'repeat geometric modern'); })();
    (function () { var d = ''; for (var j = -1; j < 7; j++) for (var i = -1; i < 9; i++) if ((i + j) % 2 === 0) { var x = i * 20 + 10, y = j * 20 + 10; d += P([[x, y - 14.1], [x + 14.1, y], [x, y + 14.1], [x - 14.1, y]]); } add('pat-dcheck', 'Diamond checks', 'patterns', T, [p(d, 1)], 'repeat harlequin'); })();
    (function () { var a = []; for (var k = 0; k < 8; k++) { a.push(p(R(0, k * 20, 160, 10), 1, { o: 0.45 })); a.push(p(R(k * 20, 0, 10, 120), 1, { o: 0.45 })); } add('pat-gingham', 'Gingham', 'patterns', T, a, 'repeat check picnic'); })();
    (function () { var d = ''; for (var j = 0; j < 10; j++) for (var i = -1; i < 8; i++) d += R(i * 24 + (j % 2 ? 12 : 0), j * 12 + 4, 16, 4, 2); add('pat-dashrows', 'Dash rows', 'patterns', T, [p(d, 1)], 'repeat lines'); })();
    (function () { var r = rng(71), l = '', pads = '', holes = ''; for (var k = 0; k < 34; k++) { var x = Math.floor(r() * 18) * 10 - 20, y = Math.floor(r() * 12) * 10 + 5, pts = [[x, y]], dir = r() < 0.5 ? 1 : -1; x += (2 + Math.floor(r() * 4)) * 10; pts.push([x, y]); var dd = (1 + Math.floor(r() * 2)) * 10; x += dd; y += dir * dd; pts.push([x, y]); x += (1 + Math.floor(r() * 4)) * 10; pts.push([x, y]); l += L(pts); [pts[0], pts[3]].forEach(function (q) { pads += C(q[0], q[1], 3.4); holes += C(q[0], q[1], 1.3); }); } add('pat-circuit', 'Circuit board', 'patterns', T, [s(l, 1, 1.8), p(pads, 1), p(holes, 3)], 'repeat tech traces'); })();
    (function () { var r = rng(79), d = '', d2 = ''; for (var k = 0; k < 46; k++) { var y = r() * 120, len = 14 + Math.pow(r(), 1.5) * 90, x = r() * 160 - 20, h = 1 + r() * 2.2, q = R(n(x), n(y), n(len), n(h), n(h / 2)); if (r() < 0.25) d2 += q; else d += q; } add('pat-streaks', 'Streaks', 'patterns', T, [p(d, 1), p(d2, 2)], 'repeat speed rain motion'); })();
    (function () { var r = rng(83), a = []; [[3, 46, 10], [1, 40, 9], [2, 32, 7.5]].forEach(function (lay) { var d = ''; for (var k = 0; k < lay[1]; k++) { var cx = r() * 190 - 15, cy = r() * 150 - 15, rad = lay[2] * (0.7 + r() * 0.6), st = 1.3 + r() * 0.6, ang = r() * 3, pts = []; for (var i = 0; i < 9; i++) { var a2 = i / 9 * Math.PI * 2, q = pol(0, 0, a2, rad * (0.75 + r() * 0.5)); pts.push([cx + (q[0] * st * Math.cos(ang) - q[1] * Math.sin(ang)), cy + (q[0] * st * Math.sin(ang) + q[1] * Math.cos(ang))]); } d += SM(pts); } a.push(p(d, lay[0])); }); add('pat-camo', 'Camo', 'patterns', T, a, 'repeat military woodland'); })();
    (function () { var r = rng(89), out = { 1: '', 2: '', 3: '' }; for (var j = 0; j < 40; j++) for (var i = 0; i < 54; i++) { var v = Math.sin(i * 0.7 + 1) * Math.cos(j * 0.6) + Math.sin(j * 0.9 + i * 0.35) * 0.8 + Math.sin((i - j) * 0.5) * 0.6 + (r() - 0.5) * 1.1, c = v > 0.75 ? 2 : v > 0 ? 1 : v > -0.7 ? 3 : 0; if (c) out[c] += R(i * 3, j * 3, 3, 3); } add('pat-digicamo', 'Digital camo', 'patterns', T, [p(out[3], 3), p(out[1], 1), p(out[2], 2)], 'repeat pixel military'); })();
    (function () { var r = rng(97), g = [], a = []; for (var j = 0; j <= 6; j++) { g.push([]); for (var i = 0; i <= 8; i++) g[j].push([i * 20 + (i && i < 8 ? (r() - 0.5) * 12 : 0), j * 20 + (j && j < 6 ? (r() - 0.5) * 12 : 0)]); } for (var j2 = 0; j2 < 6; j2++) for (var i2 = 0; i2 < 8; i2++) { var A = g[j2][i2], B = g[j2][i2 + 1], Cc = g[j2 + 1][i2], D = g[j2 + 1][i2 + 1]; [[A, B, D], [A, D, Cc]].forEach(function (tri) { var q = r(); a.push(p(P(tri), q < 0.5 ? 1 : q < 0.8 ? 2 : 3, { o: n(0.55 + r() * 0.45) })); }); } add('pat-lowpoly', 'Low poly', 'patterns', T, a, 'repeat mosaic triangles facets'); })();
    (function () { var d = ''; for (var j = 0; j < 6; j++) for (var i = -1; i < 8; i++) { var x = i * 26 + (j % 2 ? 13 : 0), y = j * 22 + 6; [4, 8, 12].forEach(function (z) { d += C(x, y, z); }); } add('pat-target', 'Ring grid', 'patterns', T, [s(d, 1, 1.6)], 'repeat circles concentric'); })();
    (function () { var d = '', cx = -10, cy = 140; for (var k = 0; k < 40; k += 2) { var a0 = -Math.PI / 2 + k * Math.PI / 80, a1 = a0 + Math.PI / 80; d += P([[cx, cy], pol(cx, cy, a0, 320), pol(cx, cy, a1, 320)]); } add('pat-sunburst', 'Sunburst', 'patterns', T, [p(d, 1)], 'repeat rays'); })();
    (function () { var d = ''; for (var j = 0; j < 6; j++) for (var i = 0; i < 8; i++) if ((i + j) % 2 === 0) d += R(i * 20, j * 20, 20, 20); add('pat-checker', 'Checkers', 'patterns', T, [p(R(-10, -10, 180, 140), 3), p(d, 2)], 'repeat checkered flag finish'); })();
    (function () { var d = ''; for (var r0 = 0; r0 < 15; r0++) for (var c0 = -1; c0 < 18; c0++) { var x = c0 * 10 + (r0 % 2 ? 5 : 0), y = r0 * 9, rad = 4.8 * (1 - Math.max(0, x) / 170); if (rad > 0.4) d += C(x, y, n(rad)); } add('pat-halftone', 'Halftone', 'patterns', T, [p(d, 1)], 'repeat dots fade halftone'); })();
    var FULL = R(-10, -10, 180, 140);
    function carbon(cell, twill) {
      var vt = '', ht = '', ve = '', he = '', vm = '', hm = '';
      for (var j = 0; j * cell < 124; j++) for (var i = 0; i * cell < 164; i++) {
        var x = i * cell, y = j * cell, c = cell, vert = twill ? ((i + j) % 4) < 2 : (i + j) % 2 === 0;
        if (vert) { vt += R(n(x + 0.45), n(y), n(c - 0.9), n(c)); ve += R(n(x + 0.45), n(y), n(c * 0.2), n(c)) + R(n(x + c * 0.8 - 0.45), n(y), n(c * 0.2), n(c)); vm += R(n(x + c * 0.38), n(y), n(c * 0.24), n(c)); }
        else { ht += R(n(x), n(y + 0.45), n(c), n(c - 0.9)); he += R(n(x), n(y + 0.45), n(c), n(c * 0.2)) + R(n(x), n(y + c * 0.8 - 0.45), n(c), n(c * 0.2)); hm += R(n(x), n(y + c * 0.38), n(c), n(c * 0.24)); }
      }
      return [p(FULL, 2), p(FULL, 'k', { o: 0.6 }), p(vt + ht, 2), p(vt, 'k', { o: 0.28 }), p(ve + he, 'k', { o: 0.3 }), p(vm, 'w', { o: 0.07 }), p(hm, 'w', { o: 0.2 })];
    }
    function forged() {
      var r = rng(101), b = ['', '', '', '', '', ''];
      for (var q = 0; q < 240; q++) { var cx = r() * 180 - 10, cy = r() * 140 - 10, rad = 2.5 + Math.pow(r(), 2) * 10, st = 1 + r() * 1.6, ang = r() * Math.PI, pts = []; for (var i = 0; i < 6; i++) { var v = pol(0, 0, i / 6 * Math.PI * 2 + r() * 0.5, rad * (0.6 + r() * 0.5)); pts.push([cx + v[0] * st * Math.cos(ang) - v[1] * Math.sin(ang), cy + v[0] * st * Math.sin(ang) + v[1] * Math.cos(ang)]); } b[Math.floor(r() * 6)] += P(pts); }
      return [p(FULL, 2), p(FULL, 'k', { o: 0.25 }), p(b[0], 'k', { o: 0.2 }), p(b[1], 'k', { o: 0.35 }), p(b[2], 'k', { o: 0.5 }), p(b[3], 'w', { o: 0.08 }), p(b[4], 'w', { o: 0.15 }), p(b[5], 'w', { o: 0.24 })];
    }
    function brushed() {
      var r = rng(103), b = ['', '', '', '', ''];
      for (var q = 0; q < 460; q++) b[Math.floor(r() * 5)] += R(n(r() * 200 - 30), n(r() * 124 - 2), n(20 + r() * 90), n(0.3 + r() * 0.6));
      return [p(FULL, 2), p(b[0], 'w', { o: 0.08 }), p(b[1], 'w', { o: 0.14 }), p(b[2], 'k', { o: 0.1 }), p(b[3], 'k', { o: 0.18 }), p(b[4], 'w', { o: 0.22 }), p(R(-10, 30, 180, 26), 'w', { o: 0.16 }), p(R(-10, 36, 180, 12), 'w', { o: 0.12 }), p(R(-10, 78, 180, 34), 'k', { o: 0.14 })];
    }
    function mesh() {
      var lit = '', rim = '', hole = '', z = 7;
      for (var j = -1; j < 14; j++) for (var i = -1; i < 14; i++) { var x = i * z * 1.732 + (((j % 2) + 2) % 2 ? z * 0.866 : 0), y = j * z * 1.5; rim += poly(x, y, z - 0.9, 6, Math.PI / 6); lit += poly(x, y + 0.7, z - 1.9, 6, Math.PI / 6); hole += poly(x, y + 1, z - 2.5, 6, Math.PI / 6); }
      return [p(FULL, 2), p(FULL, 'k', { o: 0.55 }), p(rim, 2), p(lit, 'w', { o: 0.34 }), p(hole, 'k', { o: 0.82 })];
    }
    function bevelHoles(holes, dark, light) {
      return [p(FULL + holes, 2, { fr: 'evenodd' }), p(dark, 'k', { o: 0.4, fr: 'evenodd' }), p(light, 'w', { o: 0.3, fr: 'evenodd' })];
    }
    function perf() { var h = '', dk = '', lt = ''; for (var j = 0; j < 16; j++) for (var i = -1; i < 22; i++) { var x = i * 8 + (j % 2 ? 4 : 0), y = j * 7 + 3; h += C(x, y, 2.4); dk += C(x, y - 0.5, 3.1) + C(x, y, 2.4); lt += C(x, y + 0.5, 3.1) + C(x, y, 2.4); } return bevelHoles(h, dk, lt); }
    function slots() { var h = '', dk = '', lt = ''; for (var j = 0; j < 12; j++) for (var i = -1; i < 9; i++) { var x = i * 20 + (j % 2 ? 10 : 0) + 3, y = j * 10 + 3; h += R(x, y, 14, 4, 2); dk += R(x - 0.7, y - 1.2, 15.4, 5.4, 2.7) + R(x, y, 14, 4, 2); lt += R(x - 0.7, y - 0.2, 15.4, 5.4, 2.7) + R(x, y, 14, 4, 2); } return bevelHoles(h, dk, lt); }
    [
      ['mat-carbon', 'Carbon fiber', carbon(6, true), 'carbon twill weave 2x2'],
      ['mat-carbon-plain', 'Carbon plain weave', carbon(6, false), 'carbon 1x1 check'],
      ['mat-carbon-12k', 'Large-weave carbon', carbon(12, true), 'carbon 12k big'],
      ['mat-forged', 'Forged carbon', forged(), 'carbon marble chopped'],
      ['mat-brushed', 'Brushed metal', brushed(), 'aluminium steel silver anodized'],
      ['mat-mesh', 'Hex mesh', mesh(), 'grille honeycomb vent'],
      ['mat-perf', 'Perforated metal', perf(), 'holes see-through plate'],
      ['mat-slots', 'Slotted grille', slots(), 'vent slots see-through']
    ].forEach(function (m) { add(m[0], m[1], 'materials', T, m[2], m[3]); });
    return G;
  }
  const TW = { 'num-oval': 104, 'num-speed': 86, 'num-hex': 70, 'num-diamond': 60, 'num-gauge': 56, 'num-roundel': 76, 'num-box': 78, 'num-tab': 84, 'num-split': 80, 'num-rivet': 84, 'num-shadow': 84, 'num-slant': 80, 'num-shield': 78 };
  const list = buildGraphics(), byId = {};
  for (const g of list) {
    g.box = g.vb.split(' ').map(Number);
    g.cover = g.cat === 'patterns' || g.cat === 'materials';
    for (const e of g.els) if (e.k === 't') { if (e.font === 'Kanit') e.w = 900; if (e.font === 'Teko') e.w = 700; }
    g.texts = g.els.filter(e => e.k === 't');
    g.tw = TW[g.id] || g.box[2] * 0.72;
    g.slots = [1, 2, 3].filter(k => g.els.some(e => e.f === k || e.s === k));
    byId[g.id] = g;
  }
  return { list, byId };
})();
