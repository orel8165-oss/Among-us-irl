// The mini game of every task, and of every sabotage repair. Each one draws in a 300×300 board and calls g.done() when it is finished.
// data-s marks parts that tests/games.mjs uses to play them.
import { t } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg', INK = '#0a1719', CY = '#8ef0c4', RED = '#ff6b57', GRN = '#54cf83', YEL = '#ffc94d', GRY = '#93aaa9', DK = '#1d3f45', MID = '#2f6069', WHT = '#f7f3e8', WOOD = '#b98d62';
const PAL = [RED, '#3d7bff', YEL, '#f06bc8', GRN, '#ff9b3d'];
const S = (tag, a = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v !== undefined && v !== false) n.setAttribute(k, v); n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return n; };
const rect = (x, y, w, h, fill, a = {}) => S('rect', { x, y, width: w, height: h, rx: 6, fill, stroke: INK, 'stroke-width': 3, ...a });
const circ = (cx, cy, r, fill, a = {}) => S('circle', { cx, cy, r, fill, stroke: INK, 'stroke-width': 3, ...a });
const text = (x, y, s, size = 18, fill = WHT, a = {}) => S('text', { x, y, 'font-size': size, fill, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-weight': 700, 'pointer-events': 'none', ...a }, String(s));
const set = (n, a) => { for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); };
const at = (n, x, y, more = '') => n.setAttribute('transform', `translate(${x} ${y}) ${more}`);
const R = (a, b) => a + Math.random() * (b - a), I = (a, b) => Math.floor(R(a, b + 1)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = I(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const near = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) < d;

/** Runs a mini game inside `root`. Returns a function that stops it. `fast` shortens the waiting, for tests. */
export function play(id, root, onDone, fast = false) {
  const svg = S('svg', { viewBox: '0 0 300 300', class: 'board', role: 'application', 'aria-label': t(`g_${id}`) }), msg = document.createElement('p'), stops = []; let over = false; msg.className = 'gmsg'; msg.setAttribute('aria-live', 'polite');
  const stop = () => { over = true; stops.splice(0).forEach((f) => f()); };
  const g = {
    svg, fast, say: (s) => { msg.textContent = s; },
    done: () => { if (over) return; stop(); svg.classList.add('won'); onDone(); }, live: () => !over,
    after: (ms, f) => { const x = setTimeout(() => !over && f(), ms); stops.push(() => clearTimeout(x)); }, every: (ms, f) => { const x = setInterval(() => !over && f(), ms); stops.push(() => clearInterval(x)); },
    frame: (f) => { let last = performance.now(), x; const go = (n) => { if (over) return; f(Math.min(.1, (n - last) / 1000)); last = n; x = requestAnimationFrame(go); }; x = requestAnimationFrame(go); stops.push(() => cancelAnimationFrame(x)); },
    pt: (e) => { const b = svg.getBoundingClientRect(), k = 300 / Math.min(b.width, b.height); return { x: (e.clientX - b.left - (b.width - 300 / k) / 2) * k, y: (e.clientY - b.top - (b.height - 300 / k) / 2) * k }; },
    drag: (el, move, end, start) => {
      el.style.cursor = 'grab'; el.addEventListener('pointerdown', (e) => {
        if (over) return; e.preventDefault(); const from = g.pt(e); if (start?.(from, e) === false) return; el.setPointerCapture?.(e.pointerId);
        const mv = (x) => { if (x.pointerId === e.pointerId && !over) move?.(g.pt(x), from); }, up = (x) => { if (x.pointerId !== e.pointerId) return; el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); if (!over) end?.(g.pt(x)); };
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      });
    },
    tap: (el, f) => { el.style.cursor = 'pointer'; el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!over) f(e); }); },
    /** Held down: f(true), and f(false) when let go. */
    hold: (el, f) => g.drag(el, null, () => f(false), () => f(true)),
  };
  svg.append(S('rect', { width: 300, height: 300, rx: 14, fill: DK })); root.replaceChildren(svg, msg); GAMES[id](svg, g); return stop;
}

const GAMES = {
  card(s, g) {
    let t0 = 0, x = 40; const teeth = S('path', { stroke: YEL, 'stroke-width': 9, 'stroke-dasharray': '5 5' }), lamp = circ(272, 40, 9, GRY), tab = S('g', { 'data-s': 'card' }, S('rect', { x: -34, y: -40, width: 68, height: 90, fill: 'transparent' }), rect(-15, -17, 30, 34, GRY), rect(-7, 12, 14, 34, YEL)); s.append(S('path', { d: 'M20 40H260V150H20Z', fill: '#c45a48', stroke: INK, 'stroke-width': 3 }), S('path', { d: 'M20 150H260V270H20Z', fill: '#a94838', stroke: INK, 'stroke-width': 3 }), S('path', { d: 'M20 150H260', stroke: INK, 'stroke-width': 14 }), teeth, lamp, tab);
    const draw = () => { at(tab, x, 150); set(teeth, { d: `M20 150H${x}` }); }; draw();
    g.drag(tab, (p) => { const nx = clamp(p.x, 40, 250); if (!t0 && nx > 50) t0 = performance.now(); x = nx; draw(); }, () => { const ms = performance.now() - t0; if (!t0 || x < 235) g.say(t('g_card_again')); else if (ms < 300) g.say(t('g_card_fast')); else if (ms > 1800) g.say(t('g_card_slow')); else { set(lamp, { fill: GRN }); g.done(); return; } set(lamp, { fill: RED }); t0 = 0; x = 40; draw(); }, () => { t0 = 0; });
  },
  wires(s, g) {
    const L = mix([0, 1, 2, 3]), Q = mix([0, 1, 2, 3]), y = (i) => 44 + i * 70, SYM = ['▲', '●', '■', '✚']; let ok = 0; const sock = (x, cy, c, dir) => S('g', { transform: `translate(${x} ${cy}) scale(${dir} 1)` }, S('path', { d: 'M-14 -26H10V4L24 14Q28 26 14 26H2Q-14 24 -14 8Z', fill: PAL[c], stroke: INK, 'stroke-width': 3 }), rect(-16, -30, 28, 10, WHT));
    L.forEach((c, i) => {
      const a = { x: 62, y: y(i) }, j = Q.indexOf(c), b = { x: 238, y: y(j) }, line = S('path', { stroke: PAL[c], 'stroke-width': 5, 'stroke-dasharray': '10 7', fill: 'none', 'pointer-events': 'none' }), end = S('g', { 'data-s': `l${c}` }, S('rect', { x: 0, y: a.y - 33, width: 84, height: 66, fill: 'transparent' }), sock(38, a.y, c, 1), text(35, a.y - 6, SYM[c], 14, INK)); s.append(S('g', { 'data-s': `r${c}` }, sock(262, b.y, c, -1), text(264, b.y - 6, SYM[c], 14, INK)), end, line); let fixed = false; const draw = (p) => set(line, { d: `M${a.x} ${a.y}L${p.x} ${p.y}` });
      g.drag(end, (p) => { if (!fixed) draw(p); }, (p) => { if (fixed) return; if (p.x > 205 && Math.abs(p.y - b.y) < 34) { draw(b); fixed = true; if (++ok === 4) g.done(); } else line.removeAttribute('d'); });
    });
  },
  steer(s, g) {
    const c = { x: R(45, 90), y: R(45, 90) }; s.append(rect(20, 20, 260, 260, WOOD, { rx: 26 }), circ(150, 150, 96, '#b6dd6a'), circ(150, 150, 36, 'none', { 'stroke-width': 4 })); const x = S('g', { 'data-s': 'cross' }, circ(0, 0, 44, 'transparent', { stroke: 'none' }), circ(0, 0, 25, '#f3ffd9'), S('path', { d: 'M-12 -8Q-6 -17 5 -16', stroke: '#fff', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' })); s.append(x); at(x, c.x, c.y); let inside = 0;
    g.drag(x, (p) => { c.x = clamp(p.x, 30, 270); c.y = clamp(p.y, 30, 270); at(x, c.x, c.y); }); g.frame((dt) => { inside = near(c, { x: 150, y: 150 }, 10) ? inside + dt : 0; if (inside > .7) g.done(); });
  },
  shields(s, g) {
    let on = Array.from({ length: 16 }, () => Math.random() > .5); if (on.filter((x) => !x).length < 5) on = on.map((_, i) => i > 6);
    on.forEach((_, i) => { const x = 22 + (i % 4) * 65, y = 22 + Math.floor(i / 4) * 65, face = S('path', { d: `M${x + 30} ${y + 8}L${x + 52} ${y + 30}L${x + 30} ${y + 52}L${x + 8} ${y + 30}Z`, 'pointer-events': 'none' }), h = rect(x, y, 60, 60, GRN, { rx: 5 }), draw = () => { set(h, { fill: on[i] ? GRN : WOOD, 'data-s': on[i] ? 'on' : 'off' }); set(face, { fill: on[i] ? WHT : INK }); }; draw(); s.append(h, face); g.tap(h, () => { on[i] = !on[i]; draw(); if (on.every(Boolean)) g.done(); }); });
  },
  manifolds(s, g) {
    let next = 1; const list = [], spots = mix(Array.from({ length: 12 }, (_, i) => [42 + (i % 4) * 72 + R(-9, 9), 50 + Math.floor(i / 4) * 92 + R(-10, 10)])); for (let n = 1; n <= 10; n++) { const [x, y] = spots[n], k = S('g', { 'data-s': `n${n}` }, S('path', { d: `M${x} ${y + 30}q6 12 0 26`, stroke: WHT, 'stroke-width': 2, fill: 'none' }), S('ellipse', { cx: x, cy: y, rx: 27, ry: 31, fill: PAL[n % 6], stroke: INK, 'stroke-width': 3 }), text(x, y, n, 23, INK)); s.append(k); list.push(k); g.tap(k, () => { if (n === next) { k.style.visibility = 'hidden'; if (next++ === 10) g.done(); } else { next = 1; g.say(t('g_again')); list.forEach((b) => { b.style.visibility = ''; }); } }); }
  },
  filter(s, g) {
    let left = 6; s.append(rect(0, 0, 300, 215, '#3a6b48', { stroke: 'none' })); const tops = S('path', { d: 'M85 225H215L200 290H100Z', fill: WOOD, stroke: INK, 'stroke-width': 4 }); s.append(tops, S('path', { d: 'M92 245H208M96 266H204', stroke: INK, 'stroke-width': 3 }));
    for (let i = 0; i < 6; i++) { const p = { x: 38 + i * 45, y: R(35, 175) }, a = R(-60, 60), l = S('g', { 'data-s': 'leaf' }, circ(0, 0, 26, 'transparent', { stroke: 'none' }), S('path', { d: 'M0 -22C16 -14 18 8 0 20C-18 8 -16 -14 0 -22ZM0 -12V28', fill: ['#d98a2b', '#c9532e', '#e3b93a'][i % 3], stroke: INK, 'stroke-width': 3 })); s.append(l); at(l, p.x, p.y, `rotate(${a})`); g.drag(l, (q) => { at(l, q.x, q.y, `rotate(${a})`); if (q.y > 225 && q.x > 85 && q.x < 215 && l.isConnected) { l.remove(); if (!--left) g.done(); } }); }
  },
  course(s, g) {
    const pts = [0, 1, 2, 3, 4].map((i) => ({ x: i % 2 ? R(200, 260) : R(40, 100), y: 34 + i * 58 })); s.append(rect(0, 0, 300, 300, '#3a6b48', { stroke: 'none' }), S('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''), stroke: YEL, 'stroke-width': 3, 'stroke-dasharray': '3 9', 'stroke-linecap': 'round', fill: 'none' })); const dots = pts.map((p, i) => { const f = S('g', { 'data-s': `p${i}`, opacity: i ? .55 : 1 }, circ(p.x, p.y, 19, 'transparent', { stroke: 'none' }), text(p.x, p.y, '🌸', 32)); s.append(f); return f; });
    const bee = S('g', { 'data-s': 'ship' }, circ(0, 0, 28, 'transparent', { stroke: 'none' }), text(0, 0, '🐝', 34)); s.append(bee); at(bee, pts[0].x, pts[0].y); let n = 1;
    g.drag(bee, (p) => { at(bee, clamp(p.x, 10, 290), clamp(p.y, 10, 290)); if (n < 5 && near(p, pts[n], 18)) { set(dots[n], { opacity: 1 }); if (++n === 5) g.done(); } }, () => at(bee, pts[n - 1].x, pts[n - 1].y));
  },
  calib(s, g) {
    let n = 0, a = R(60, 300), v = 125; const zone = S('path', { fill: GRN }), hand = S('path', { d: 'M150 120V52', stroke: WHT, 'stroke-width': 8, 'stroke-linecap': 'round' }), dots = [0, 1, 2].map((i) => circ(126 + i * 24, 212, 8, GRY)), b = S('g', { 'data-s': 'stop' }, rect(75, 232, 150, 56, YEL), text(150, 261, '✋', 28)); let mid = 0; const put = () => { mid = R(0, 360); const p = (d) => `${150 + 88 * Math.sin(d * Math.PI / 180)} ${120 - 88 * Math.cos(d * Math.PI / 180)}`; set(zone, { d: `M150 120L${p(mid - 27)}A88 88 0 0 1 ${p(mid + 27)}Z` }); }; put();
    s.append(circ(150, 120, 98, WOOD), circ(150, 120, 88, INK), zone, hand, circ(150, 120, 9, YEL), ...dots, b); g.frame((dt) => { a = (a + v * dt) % 360; set(hand, { transform: `rotate(${a} 150 120)` }); s.dataset.a = ((a - mid + 540) % 360) - 180; }); g.tap(b, () => { if (Math.abs(((a - mid + 540) % 360) - 180) < 29) { set(dots[n], { fill: GRN }); if (++n === 3) { g.done(); return; } v = -v * 1.25; put(); } else { n = 0; v = 125; dots.forEach((d) => set(d, { fill: GRY })); g.say(t('g_again')); } });
  },
  power(s, g) {
    const k = I(0, 2), COL = ['#7fb5c9', '#c98f7f', '#9fb77f']; let up = false; s.append(rect(10, 10, 280, 190, '#ffe9a8')); for (let i = 0; i < 3; i++) { const x = 18 + i * 90, on = i === k, slats = S('path', { stroke: INK, 'stroke-width': 2 }), cloth = rect(x, 14, 84, 180, on ? YEL : COL[i]), h = S('g', on ? { 'data-s': 'slider' } : {}, S('rect', { x: -42, y: -26, width: 84, height: 52, fill: 'transparent' }), rect(-26, -7, 52, 14, WHT)); let y = 186; const draw = () => { set(cloth, { height: y - 8 }); let d = ''; for (let q = 34; q < y - 6; q += 18) d += `M${x} ${q}h84`; set(slats, { d: d || 'M0 0' }); at(h, x + 42, y); }; draw(); s.append(cloth, slats, h); if (on) g.drag(h, (p) => { if (up) return; y = clamp(p.y, 36, 186); draw(); }, () => { if (y < 56 && !up) { up = true; set(sun, { fill: YEL }); g.say(t('g_power2')); } }); }
    const sun = circ(150, 248, 38, MID, { 'data-s': 'switch' }); s.append(sun, text(150, 248, '☀️', 36)); g.tap(sun, () => { if (up) g.done(); });
  },
  code(s, g) {
    const want = Array.from({ length: 5 }, () => I(0, 9)).join(''); let got = ''; s.append(rect(16, 14, 124, 76, '#ffe27a', { rx: 1, transform: 'rotate(-4 78 52)' }), text(78, 52, want, 26, INK, { 'data-s': 'want', 'data-v': want }), rect(156, 14, 128, 76, INK)); const out = text(220, 52, '', 24, GRN); s.append(out);
    '123456789✕0✔'.split('').forEach((c, i) => { const x = 48 + (i % 3) * 70, y = 102 + Math.floor(i / 3) * 48, k = S('g', { 'data-s': `k${c}` }, rect(x, y, 64, 42, c === '✔' ? GRN : c === '✕' ? RED : MID), text(x + 32, y + 22, c, 22)); s.append(k); g.tap(k, () => { if (c === '✕') got = ''; else if (c === '✔') { if (got === want) { g.done(); return; } got = ''; g.say(t('g_again')); } else if (got.length < 5) got += c; out.textContent = got; }); });
  },
  asteroids(s, g) {
    let left = 15; const list = new Set(), cnt = text(270, 24, left, 24, YEL); s.append(rect(0, 0, 300, 300, '#d8c7a4', { stroke: 'none' }), S('path', { d: 'M0 236H300', stroke: WOOD, 'stroke-width': 10 }), rect(236, 6, 60, 36, INK), cnt);
    const add = () => { if (list.size > 4) return; const n = S('g', { 'data-s': 'rock' }, circ(0, 0, 31, 'transparent', { stroke: 'none' }), text(0, 0, '🦟', 34)), a = { n, x: R(40, 260), y: R(50, 260), d: R(0, 6.3), s: R(35, 75) }; list.add(a); s.append(n); at(n, a.x, a.y); g.tap(n, () => { list.delete(a); n.replaceChildren(text(0, 0, '💥', 34)); n.removeAttribute('data-s'); g.after(200, () => n.remove()); cnt.textContent = --left; if (!left) g.done(); }); };
    g.every(420, add); add(); add(); g.frame((dt) => { for (const a of list) { a.d += R(-4, 4) * dt; a.x += Math.cos(a.d) * a.s * dt; a.y += Math.sin(a.d) * a.s * dt; if (a.x < 30 || a.x > 270) { a.d = Math.PI - a.d; a.x = clamp(a.x, 30, 270); } if (a.y < 50 || a.y > 270) { a.d = -a.d; a.y = clamp(a.y, 50, 270); } at(a.n, a.x, a.y); } });
  },
  engine(s, g) {
    const ok = [false, false]; s.append(rect(0, 0, 300, 300, '#8fb3a5', { stroke: 'none' })); [0, 1].forEach((i) => { const x = 78 + i * 144; let v = R(16, 32) * (Math.random() > .5 ? 1 : -1); const pic = S('g', {}, rect(-54, -66, 108, 132, WOOD), rect(-42, -54, 84, 108, ['#ffe9a8', '#bfe0ee'][i], { rx: 2 }), text(0, 0, ['🌻', '⛵'][i], 54)), h = S('g', { 'data-s': `h${i}` }, S('rect', { x: -26, y: -26, width: 52, height: 52, fill: 'transparent' }), circ(0, 0, 17, RED)); s.append(circ(x, 26, 5, INK), pic, rect(x - 62, 246, 124, 10, INK), h);
      const draw = () => { at(pic, x, 110, `rotate(${v})`); at(h, x + v * 1.5, 251); set(h.lastChild, { fill: Math.abs(v) < 2.5 ? GRN : RED }); }; draw(); g.drag(h, (p) => { v = clamp((p.x - x) / 1.5, -36, 36); if (Math.abs(v) < 1.5) v = 0; draw(); }, () => { ok[i] = Math.abs(v) < 2.5; if (ok.every(Boolean)) g.done(); }); });
  },
  garbage(s, g) {
    const bits = [], lid = rect(30, 176, 240, 12, RED); s.append(S('path', { d: 'M30 20V182H270V20', stroke: WHT, 'stroke-width': 5, fill: '#235a63' })); for (let i = 0; i < 18; i++) { const b = { n: text(0, 0, ['📦', '🥫', '📰', '🍾', '🧴'][i % 5], 32), x: 55 + (i % 6) * 38 + R(-5, 5), y: 155 - Math.floor(i / 6) * 42 + R(-5, 5), v: 0 }; bits.push(b); s.append(b.n); at(b.n, b.x, b.y); } const face = rect(85, 226, 130, 40, YEL), pedal = S('g', { 'data-s': 'lever' }, S('rect', { x: 60, y: 205, width: 180, height: 90, fill: 'transparent' }), rect(75, 262, 150, 16, INK), face); s.append(lid, pedal); let down = false;
    g.hold(pedal, (on) => { down = on; set(face, { y: on ? 240 : 226 }); lid.style.opacity = on ? .15 : 1; }); g.frame((dt) => { if (!down) return; for (const b of bits) { b.v += 75 * dt; b.y += b.v * dt; at(b.n, b.x, b.y); } if (bits.every((b) => b.y > 320)) g.done(); });
  },
  download(s, g) {
    const sheet = S('g'), lines = [0, 1, 2, 3, 4].map((i) => S('path', { d: `M100 ${-88 + i * 18}h${i === 4 ? 50 : 100}`, stroke: GRY, 'stroke-width': 5 })); sheet.append(rect(85, -110, 130, 110, WHT, { rx: 2 }), ...lines); s.append(S('clipPath', { id: 'slot' }, S('rect', { x: 0, y: 96, width: 300, height: 204 })), S('g', { 'clip-path': 'url(#slot)' }, sheet), rect(50, 30, 200, 70, GRY, { rx: 12 }), rect(75, 88, 150, 9, INK), circ(225, 52, 7, GRN)); const pc = text(110, 56, '', 20, INK), b = S('g', { 'data-s': 'go' }, rect(80, 236, 140, 52, CY), text(150, 263, t('g_download_go'), 19, INK)); s.append(pc, b); at(sheet, 0, 96); let p = -1;
    g.tap(b, () => { if (p < 0) { p = 0; b.remove(); } }); g.frame((dt) => { if (p < 0) return; p = Math.min(1, p + dt / (g.fast ? 1 : 9)); at(sheet, 0, 96 + Math.floor(p * 14) / 14 * 118); pc.textContent = `${Math.floor(p * 100)}%`; if (p === 1) g.done(); });
  },
  fuel(s, g) {
    const lv = [0, 0]; let on = false, n = 0; const f = [0, 1].map((i) => { const x = 40 + i * 78, d = `M${x + 20} 70h24v26q18 10 18 34v118h-60v-118q0 -24 18 -34Z`, r = S('rect', { x, y: 250, width: 66, height: 0, fill: '#58b6e0' }); s.append(S('clipPath', { id: `bt${i}` }, S('path', { d })), S('path', { d, fill: INK }), S('g', { 'clip-path': `url(#bt${i})` }, r), S('path', { d, fill: 'none', stroke: WHT, 'stroke-width': 4 }), S('path', { d: `M${x - 6} 112h76`, stroke: RED, 'stroke-width': 3, 'stroke-dasharray': '6 5' })); return r; }), b = S('g', { 'data-s': 'pump' }, rect(205, 120, 84, 84, MID, { rx: 20 }), text(247, 162, '🚰', 46)); s.append(b);
    g.hold(b, (v) => { on = v; if (!v && lv[n] >= .82) { if (++n === 2) g.done(); } }); g.frame((dt) => { if (!on || n > 1) return; lv[n] = Math.min(1, lv[n] + dt / (g.fast ? .8 : 3.6)); set(f[n], { height: 180 * lv[n], y: 250 - 180 * lv[n], fill: lv[n] >= .82 ? GRN : '#58b6e0' }); });
  },
  drink(s, g) {
    const D = mix(['🍿', '🍫', '🥨', '🍪', '🍩', '🧃', '🍬', '🥜', '🍭']), k = I(0, 8), name = (i) => 'ABC'[Math.floor(i / 3)] + (i % 3 + 1); let got = '', bought = 0, want = k; s.append(rect(12, 12, 160, 200, INK)); D.forEach((d, i) => { const x = 40 + (i % 3) * 52, y = 38 + Math.floor(i / 3) * 64; s.append(text(x, y, d, 28), text(x, y + 26, name(i), 13, YEL, { direction: 'ltr' })); });
    const bub = text(236, 45, D[want], 44, WHT, { 'data-s': 'want', 'data-v': name(want) }), out = text(236, 100, '', 24, GRN); s.append(rect(196, 12, 80, 66, WHT), bub, rect(196, 84, 80, 32, INK), out);
    'ABC123'.split('').forEach((c, i) => { const x = 190 + (i % 3) * 32, y = 124 + Math.floor(i / 3) * 44, b = S('g', { 'data-s': `k${c}` }, rect(x, y, 30, 40, MID), text(x + 15, y + 20, c, 18)); s.append(b); g.tap(b, () => { got = i < 3 ? c : got.slice(0, 1) + c; out.textContent = got; if (got.length < 2 || i < 3) return; if (got === name(want)) { if (++bought === 3) { g.done(); return; } want = (want + I(1, 8)) % 9; bub.textContent = D[want]; bub.dataset.v = name(want); } else g.say(t('g_again')); got = ''; }); });
    s.append(rect(12, 222, 276, 64, MID)); g.every(200, () => { while (s.querySelectorAll('.can').length < bought) { const n = s.querySelectorAll('.can').length; s.append(text(60 + n * 90, 254, '✅', 34, WHT, { class: 'can' })); } });
  },
  artifact(s, g) {
    const P = ['M0 -70L-46 -18L0 -18Z', 'M0 -70L46 -18L0 -18Z', 'M-46 -18H0V74Z', 'M46 -18H0V74Z'], C = [RED, YEL, YEL, RED], mid = [[-16, -34], [16, -34], [-16, 10], [16, 10]]; let ok = 0; P.forEach((d) => s.append(S('path', { d, transform: 'translate(150 110) scale(1.2)', fill: INK, stroke: GRY, 'stroke-width': 2, 'stroke-dasharray': '4 4' }))); s.append(S('path', { d: 'M150 110', 'data-s': 'home' }));
    const spots = mix([45, 115, 185, 255]); P.forEach((d, i) => { const n = S('path', { d, fill: C[i], stroke: INK, 'stroke-width': 3, 'data-s': `g${i}` }), [mx, my] = mid[i].map((v) => v * 1.2), rot = I(1, 3) * 90; let set_ = false, turned = rot; const home = () => at(n, spots[i] - mx * .0, 245, `rotate(${turned}) scale(.62) translate(${-mid[i][0]} ${-mid[i][1]})`); s.append(n); home();
      g.drag(n, (p) => { if (set_) return; turned = 0; at(n, p.x - mx, p.y - my, 'scale(1.2)'); }, (p) => { if (set_) return; if (near({ x: p.x - mx, y: p.y - my }, { x: 150, y: 110 }, 26)) { set_ = true; at(n, 150, 110, 'scale(1.2)'); if (++ok === 4) g.done(); } else { turned = rot; home(); } }); });
  },
  telescope(s, g) {
    const items = mix(['🪐', '🌍', '🌑', '🛰️', '☄️', '👽']), pos = mix([[-200, -160], [190, -180], [-20, -230], [-230, 120], [30, 200], [230, 140]]); let want = 0, v = { x: 0, y: 0 }; const sky = S('g'), from = { x: 0, y: 0 }; for (let i = 0; i < 90; i++) sky.append(S('circle', { cx: R(-380, 380), cy: R(-380, 380), r: R(1, 3), fill: WHT })); items.forEach((e, i) => sky.append(text(...pos[i], e, 46)));
    const clip = S('clipPath', { id: 'tele' }, S('circle', { cx: 150, cy: 160, r: 126 })), box = S('g', { 'clip-path': 'url(#tele)' }, S('rect', { width: 300, height: 300, fill: '#05070f' }), sky), icon = text(34, 34, items[0], 34), pad = S('circle', { cx: 150, cy: 160, r: 126, fill: 'transparent', stroke: GRY, 'stroke-width': 8, 'data-s': 'sky' }); s.append(clip, box, S('path', { d: 'M150 130V190M120 160H180', stroke: GRN, 'stroke-width': 2 }), rect(6, 6, 56, 56, MID), icon, pad); let held = 0;
    const draw = () => { at(sky, 150 + v.x, 160 + v.y); s.dataset.dx = -pos[want][0] - v.x; s.dataset.dy = -pos[want][1] - v.y; }; draw(); g.drag(pad, (p, a) => { v = { x: clamp(from.x + (p.x - a.x) * 1.5, -300, 300), y: clamp(from.y + (p.y - a.y) * 1.5, -300, 300) }; draw(); }, null, () => { Object.assign(from, v); });
    g.frame((dt) => { held = Math.hypot(+s.dataset.dx, +s.dataset.dy) < 24 ? held + dt : 0; if (held > .5) { held = 0; if (++want === 3) { want = 2; g.done(); return; } icon.textContent = items[want]; draw(); } });
  },
  scan(s, g) {
    const L = ['scan_1', 'scan_2', 'scan_3', 'scan_4'].map((k) => t(`g_${k}`)), rows = L.map((_, i) => text(205, 50 + i * 34, '', 15, WHT)), bot = S('g', {}, rect(-34, -46, 68, 50, YEL, { rx: 10 }), rect(-24, -37, 48, 30, INK), circ(-10, -23, 4, CY, { stroke: 'none' }), circ(10, -23, 4, CY, { stroke: 'none' }), S('path', { d: 'M-26 10h52l8 46h-68Z', fill: YEL, stroke: INK, 'stroke-width': 3 })), fill = S('rect', { x: 128, y: 204, width: 0, height: 32, fill: GRN }), b = S('g', { 'data-s': 'go' }, rect(120, 196, 160, 58, CY), text(200, 226, t('g_scan_go'), 18, INK)); at(bot, 62, 140); s.append(rect(18, 206, 88, 40, MID), S('path', { d: 'M106 226H122', stroke: YEL, 'stroke-width': 6 }), bot, rect(122, 198, 150, 44, INK), rect(272, 210, 10, 20, GRY), fill, ...rows, b); let p = -1;
    g.tap(b, () => { if (p < 0) { p = 0; b.remove(); } }); g.frame((dt) => { if (p < 0) return; p += dt / (g.fast ? 1 : 12); set(fill, { width: 138 * Math.min(1, p) }); at(bot, 62, 140 + Math.sin(p * 60) * 2); rows.forEach((r, i) => { r.textContent = L[i].slice(0, Math.max(0, Math.floor((p * 4.4 - i) * L[i].length))); }); if (p >= 1) g.done(); });
  },
  sample(s, g) {
    const wait = g.fast ? 1 : 25, RAW = '#f1dcae', OK = '#d59a4e', spots = [[80, 95], [150, 80], [220, 95], [110, 165], [190, 165]]; let odd = I(0, 4), left = -1, ready = false; const heat = rect(20, 40, 260, 170, '#51302a', { rx: 16 }); s.append(heat, S('path', { d: 'M30 125H270M30 195H270', stroke: GRY, 'stroke-width': 3 })); const list = spots.map(([x, y], i) => { const c = circ(x, y, 27, RAW), k = S('g', { 'data-s': `t${i}` }, c, ...[[-9, -6], [8, -9], [2, 9]].map(([a, d]) => circ(x + a, y + d, 4, '#5a3420', { stroke: 'none' }))); s.append(k); return { k, c }; }), info = text(150, 20, t('g_sample_1'), 16), b = S('g', { 'data-s': 'go' }, rect(85, 228, 130, 52, YEL), text(150, 255, t('g_sample_go'), 18, INK)); s.append(info, b);
    const start = () => { left = wait; ready = false; b.remove(); set(heat, { fill: '#8a3a22' }); list.forEach((x) => set(x.c, { fill: RAW })); }; g.tap(b, start);
    g.every(200, () => { if (left < 0 || ready) return; left -= .2; info.textContent = `${t('g_sample_2')} ${Math.max(0, Math.ceil(left))}`; if (left <= 0) { ready = true; s.dataset.odd = odd; info.textContent = t('g_sample_3'); set(heat, { fill: '#51302a' }); list.forEach((x, i) => set(x.c, { fill: i === odd ? '#3b2a24' : OK })); } });
    list.forEach((x, i) => g.tap(x.k, () => { if (!ready) return; if (i === odd) g.done(); else { odd = I(0, 4); g.say(t('g_again')); start(); } }));
  },
  simon(s, g) {
    const seq = Array.from({ length: g.fast ? 3 : 5 }, () => I(0, 3)), POS = [[85, 95], [215, 95], [85, 220], [215, 220]]; let round = 1, pos = 0, open = false; const lamps = seq.map((_, i) => { const c = circ(110 + i * 20, 16, 7, GRY); s.append(c); return c; }), K = POS.map(([x, y], i) => { const skin = circ(x, y, 46, WHT), k = S('g', { 'data-s': `c${i}` }, circ(x, y, 60, [RED, '#3d7bff', GRN, YEL][i]), skin); s.append(k); return { k, skin }; }), flash = (i, c, ms = 330) => { set(K[i].skin, { fill: c, r: 40 }); g.after(ms, () => set(K[i].skin, { fill: WHT, r: 46 })); };
    const show = () => { open = false; s.dataset.open = ''; pos = 0; seq.slice(0, round).forEach((k, i) => g.after(500 + i * 520, () => flash(k, INK))); g.after(500 + round * 520, () => { open = true; s.dataset.open = seq.slice(0, round).join(''); }); }; show();
    K.forEach(({ k }, i) => g.tap(k, () => { if (!open) return; if (i !== seq[pos]) { flash(i, RED); g.say(t('g_again')); round = 1; lamps.forEach((l) => set(l, { fill: GRY })); g.after(400, show); open = false; return; } flash(i, GRN, 180); if (++pos === round) { set(lamps[round - 1], { fill: GRN }); if (round++ === seq.length) { g.done(); return; } g.after(350, show); open = false; } }));
  },
  sort(s, g) {
    const kinds = [['🦴', '🐚', '🪲'], ['🌿', '🌵', '🍄'], ['💎', '🪨', '🔮']], names = ['🐾', '🌱', '⛏️'], bins = names.map((n, i) => { const x = 12 + i * 94; s.append(rect(x, 212, 88, 76, [MID, '#28563b', '#553a6b'][i]), text(x + 44, 272, n, 24)); return x + 44; }); let left = 9; mix(kinds.flatMap((l, k) => l.map((e) => [e, k]))).forEach(([e, k], i) => { const n = S('g', { 'data-s': `i${k}` }, circ(0, 0, 26, 'transparent', { stroke: 'none' }), text(0, 0, e, 36)), x = 60 + (i % 3) * 90, y = 38 + Math.floor(i / 3) * 62; let ok = false; s.append(n); at(n, x, y); g.drag(n, (p) => { if (!ok) at(n, p.x, p.y); }, (p) => { if (ok) return; if (p.y > 200 && Math.abs(p.x - bins[k]) < 46) { ok = true; at(n, bins[k] - 26 + (i % 3) * 26, 234, 'scale(.6)'); if (!--left) g.done(); } else at(n, x, y); }); });
  },
  temp(s, g) {
    let n = 0; const round = () => { let v = I(-10, 60); const want = clamp(v + I(6, 14) * (Math.random() > .5 ? 1 : -1), -30, 80); s.querySelector('.r')?.remove(); const box = S('g', { class: 'r' }), out = text(90, 150, `${v}°`, 38, WHT, { direction: 'ltr' }); box.append(text(230, 24, `${n + 1} / 3`, 16, YEL), rect(20, 110, 140, 80, INK), text(90, 80, t('g_temp_log'), 15), out, rect(180, 110, 100, 80, INK), text(230, 80, t('g_temp_real'), 15), text(230, 150, `${want}°`, 30, CY, { direction: 'ltr' })); s.append(box); s.dataset.d = want - v;
      [['▲', 1, 40], ['▼', -1, 210]].forEach(([c, d, y]) => { const b = S('g', { 'data-s': d > 0 ? 'up' : 'down' }, rect(50, y, 80, 54, MID), text(90, y + 28, c, 26)); if (y < 100) at(b, 0, -26); box.append(b); let on = 0; const step = () => { v += d; out.textContent = `${v}°`; s.dataset.d = want - v; }; const check = () => { if (v === want) { if (++n === 3) g.done(); else round(); } }; g.hold(b, (h) => { clearInterval(on); if (h) { step(); on = setInterval(() => g.live() && step(), 190); } else check(); }); }); }; round();
  },
  maze(s, g) {
    const N = 7, W = 38, O = 17, open = Array.from({ length: N * N }, () => new Set()), seen = new Set([0]), st = [0]; while (st.length) { const c = st.at(-1), x = c % N, y = Math.floor(c / N), nx = mix([[1, 0], [-1, 0], [0, 1], [0, -1]]).map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen.has(b * N + a))[0]; if (!nx) { st.pop(); continue; } const d = nx[1] * N + nx[0]; open[c].add(d); open[d].add(c); seen.add(d); st.push(d); }
    let walls = ''; for (let c = 0; c < N * N; c++) { const x = O + (c % N) * W, y = O + Math.floor(c / N) * W; if (c % N < N - 1 && !open[c].has(c + 1)) walls += `M${x + W} ${y}v${W}`; if (c + N < N * N && !open[c].has(c + N)) walls += `M${x} ${y + W}h${W}`; }
    const mid = (c) => [O + (c % N + .5) * W, O + (Math.floor(c / N) + .5) * W], trail = S('path', { stroke: CY, 'stroke-width': 9, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), dot = text(0, 0, '🐭', 28), path = [0]; s.dataset.maze = JSON.stringify(open.map((x) => [...x])); const end = mid(N * N - 1); s.append(rect(O, O, N * W, N * W, INK), text(...end, '🧀', 26), trail, S('path', { d: walls, stroke: GRY, 'stroke-width': 4, 'stroke-linecap': 'round' }), dot); const pad = S('rect', { width: 300, height: 300, fill: 'transparent', 'data-s': 'pad' }); s.append(pad);
    const draw = () => { set(trail, { d: path.map((c, i) => `${i ? 'L' : 'M'}${mid(c).join(' ')}`).join('') }); at(dot, ...mid(path.at(-1))); }; draw();
    const go = (p) => { const x = Math.floor((p.x - O) / W), y = Math.floor((p.y - O) / W); if (x < 0 || y < 0 || x >= N || y >= N) return; const c = y * N + x, i = path.indexOf(c); if (i >= 0) path.length = i + 1; else if (open[path.at(-1)].has(c)) path.push(c); else return; draw(); if (c === N * N - 1) g.done(); }; g.drag(pad, go, null, (p) => { go(p); });
  },
  plants(s, g) {
    const v = [0, 0, 0, 0]; [0, 1, 2, 3].forEach((i) => { const x = 40 + i * 73, leaf = S('g'), b = S('g', { 'data-s': `p${i}` }, S('rect', { x: x - 34, y: 30, width: 68, height: 262, fill: 'transparent' }), S('path', { d: `M${x - 24} 215h48l-7 50h-34Z`, fill: '#c26a3d', stroke: INK, 'stroke-width': 3 }), leaf, rect(x - 24, 274, 48, 10, INK)), bar = S('rect', { x: x - 22, y: 276, width: 0, height: 6, fill: CY }); b.append(bar); s.append(b); let on = false; const drop = text(x, 60, '💧', 26); drop.style.visibility = 'hidden'; s.append(drop);
      const draw = () => { const h = 20 + 105 * v[i]; leaf.replaceChildren(S('path', { d: `M${x} 215V${215 - h}`, stroke: '#4d9a4a', 'stroke-width': 6 }), ...[.35, .6, .85].filter((k) => v[i] > k - .25).map((k, n) => S('ellipse', { cx: x + (n % 2 ? -14 : 14), cy: 215 - h * k, rx: 15, ry: 8, fill: GRN, stroke: INK, 'stroke-width': 2 })), v[i] >= 1 ? text(x, 215 - h, '🌼', 28) : ''); set(bar, { width: 44 * v[i] }); }; draw();
      g.hold(b, (h) => { on = h && v[i] < 1; drop.style.visibility = on ? 'visible' : 'hidden'; }); g.frame((dt) => { if (!on) return; v[i] = Math.min(1, v[i] + dt / (g.fast ? .4 : 2.6)); draw(); if (v[i] >= 1) { on = false; drop.style.visibility = 'hidden'; if (v.every((x2) => x2 >= 1)) g.done(); } }); });
  },
  burger(s, g) {
    const F = { bun: ['#e0a04b', 18], meat: ['#7a4326', 14], cheese: ['#ffc933', 8], salad: ['#6ccf4a', 9], tomato: ['#e8483f', 10], onion: ['#d9b3ff', 8] }, keys = Object.keys(F), want = ['bun', ...Array.from({ length: 6 }, () => keys[I(1, 5)]), 'bun'], got = []; const tower = (list, x, y, ghost) => { const b = S('g'); list.forEach((k) => { y -= F[k][1] + 2; b.append(rect(x - 48, y, 96, F[k][1], F[k][0], { rx: k === 'bun' ? 9 : 4, 'stroke-width': 2, opacity: ghost ? .95 : 1 })); }); return b; };
    s.append(text(80, 20, t('g_burger_want'), 15, YEL), tower(want, 80, 172, true), rect(20, 172, 120, 8, GRY)); const plate = S('g'); s.append(plate, rect(160, 172, 120, 8, GRY)); s.dataset.want = want.join();
    keys.forEach((k, i) => { const x = 10 + (i % 3) * 96, y = 194 + Math.floor(i / 3) * 52, b = S('g', { 'data-s': k }, rect(x, y, 88, 46, MID), rect(x + 14, y + 16, 60, F[k][1], F[k][0], { 'stroke-width': 2 })); s.append(b); g.tap(b, () => { if (want[got.length] !== k) { got.length = 0; g.say(t('g_again')); } else got.push(k); plate.replaceChildren(tower(got, 220, 172)); if (got.length === want.length) g.done(); }); });
  },

  // ---------------------------------------------------------------- sabotage repairs
  lights(s, g) {
    let on = Array.from({ length: 9 }, () => Math.random() > .6); if (on.filter((x) => !x).length < 4) on = on.map((_, i) => i > 5); on.forEach((_, i) => { const x = 60 + (i % 3) * 90, y = 55 + Math.floor(i / 3) * 92, glow = circ(x, y, 36, YEL, { stroke: 'none' }), bulb = circ(x, y - 4, 23, YEL), b = S('g', { 'data-s': `s${i}` }, glow, bulb, rect(x - 10, y + 17, 20, 15, GRY)); s.append(b); const draw = () => { set(glow, { opacity: on[i] ? .3 : 0 }); set(bulb, { fill: on[i] ? YEL : INK }); b.dataset.on = on[i] ? '1' : ''; }; draw(); g.tap(b, () => { on[i] = !on[i]; draw(); if (on.every(Boolean)) g.done(); }); });
  },
  comms(s, g) {
    const want = R(70, 230); let x = want > 150 ? 30 : 270, held = 0; const show = text(150, 105, '🐸', 90), snow = S('g'), h = S('g', { 'data-s': 'dial' }, S('rect', { x: -30, y: -34, width: 60, height: 68, fill: 'transparent' }), circ(0, 0, 21, YEL)), ant = S('path', { stroke: GRY, 'stroke-width': 6, 'stroke-linecap': 'round' }); s.append(ant, rect(40, 40, 220, 145, INK, { rx: 18 }), show, snow, rect(20, 247, 260, 10, INK), h); const bits = Array.from({ length: 90 }, () => { const b = S('rect', { width: 18, height: 7, fill: WHT }); snow.append(b); return b; });
    const draw = () => { at(h, x, 252); set(ant, { d: `M150 40L${x} 8` }); s.dataset.want = want; s.dataset.a = x; }; draw(); g.drag(h, (p) => { x = clamp(p.x, 20, 280); draw(); }); g.frame((dt) => { const n = clamp(Math.abs(x - want) / 45, 0, 1); bits.forEach((b, i) => { const on = i / 90 < n; b.style.display = on ? '' : 'none'; if (on) set(b, { x: R(46, 236), y: R(46, 172), opacity: R(.3, 1) }); }); set(show, { opacity: 1 - n * .7 }); held = Math.abs(x - want) < 8 ? held + dt : 0; if (held > .8) g.done(); });
  },
};
