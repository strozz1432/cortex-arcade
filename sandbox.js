/* Pixel sandbox: interactive diagrams drawn on a low-resolution canvas and scaled up by a whole number,
   so every diagram is real pixel art. Sandbox.mount(element, spec) starts one; it stops itself when removed.
   A spec is plain data ({kind:'fbd', mass:5, ...}), so the AI can describe a diagram without writing code. */
(() => {
'use strict';
const C = { bg: '#141127', grid: '#211b3f', line: '#3a3266', panel: '#322a5c', ink: '#f6ecd2', dim: '#9d93c4', coral: '#ff6b5e', gold: '#ffc94a', teal: '#3ed6b5', sky: '#59b7ff', pink: '#ff8ad0', violet: '#a77bff', dark: '#0d0a1c' };
const GROUP = [C.sky, C.gold, C.teal, C.pink, C.coral, C.violet];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d, a, b) => clamp(typeof v === 'number' && isFinite(v) ? v : d, a, b);
const f1 = v => { const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2) };
const R = Math.round;

/* ---------- pixel font: glyphs cut from Press Start 2P at its native 8px ---------- */
let glyphs = {}, gctx = null, gver = 0;
if (document.fonts && document.fonts.load) document.fonts.load('8px "Press Start 2P"').then(() => { glyphs = {}; gver++ }).catch(() => {});
function glyph(ch) {
  if (glyphs[ch]) return glyphs[ch];
  if (!gctx) { const c = document.createElement('canvas'); c.width = 8; c.height = 10; gctx = c.getContext('2d', { willReadFrequently: true }) }
  gctx.clearRect(0, 0, 8, 10); gctx.font = '8px "Press Start 2P",Menlo,monospace'; gctx.textBaseline = 'alphabetic'; gctx.fillStyle = '#fff'; gctx.fillText(ch, 0, 8);
  const d = gctx.getImageData(0, 0, 8, 10).data, pts = [];
  for (let i = 0; i < 80; i++) if (d[i * 4 + 3] > 110) pts.push(i % 8, (i / 8) | 0);
  return glyphs[ch] = pts;
}

/* ---------- drawing kit (all coordinates are whole art pixels) ---------- */
function PX(ctx, W, H) {
  const p = {
    W, H,
    rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(R(x), R(y), R(w), R(h)) },
    clear(c = C.bg) { ctx.fillStyle = c; ctx.fillRect(0, 0, W, H) },
    grid(step = 16) { for (let x = step; x < W; x += step) p.rect(x, 0, 1, H, C.grid); for (let y = step; y < H; y += step) p.rect(0, y, W, 1, C.grid) },
    line(x0, y0, x1, y1, c, t = 1, dash = 0) {
      x0 = R(x0); y0 = R(y0); x1 = R(x1); y1 = R(y1); ctx.fillStyle = c;
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy, n = 0, o = t >> 1;
      for (let guard = 0; guard < 4000; guard++) {
        if (!dash || (n++ % (dash * 2)) < dash) ctx.fillRect(x0 - o, y0 - o, t, t);
        if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx } if (e2 <= dx) { e += dx; y0 += sy }
      }
    },
    poly(pts, c) {
      let lo = Infinity, hi = -Infinity; pts.forEach(q => { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]) }); ctx.fillStyle = c;
      for (let y = Math.ceil(lo); y <= Math.floor(hi); y++) {
        const xs = [];
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) }
        xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) ctx.fillRect(R(xs[i]), y, Math.max(1, R(xs[i + 1]) - R(xs[i])), 1);
      }
    },
    arrow(x0, y0, x1, y1, c, t = 2) {
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 3) return;
      const ux = dx / L, uy = dy / L, h = Math.min(7, L * .6), bx = x1 - ux * h, by = y1 - uy * h;
      p.line(x0, y0, bx, by, c, t); p.poly([[x1, y1], [bx - uy * h * .6, by + ux * h * .6], [bx + uy * h * .6, by - ux * h * .6]], c);
    },
    disc(cx, cy, r, c) { cx = R(cx); cy = R(cy); ctx.fillStyle = c; for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy) + .35); ctx.fillRect(cx - w, cy + dy, 2 * w + 1, 1) } },
    box(x, y, w, h, fill, border = C.dark) { p.rect(x, y, w, h, border); p.rect(R(x) + 1, R(y) + 1, R(w) - 2, R(h) - 2, fill) },
    text(s, x, y, c = C.ink, align = 'l') {
      s = String(s); if (align === 'c') x -= s.length * 4; else if (align === 'r') x -= s.length * 8; x = R(x); y = R(y); ctx.fillStyle = c;
      for (let i = 0; i < s.length; i++) { if (s[i] === ' ') continue; const g = glyph(s[i]); for (let k = 0; k < g.length; k += 2) ctx.fillRect(x + i * 8 + g[k], y + g[k + 1], 1, 1) }
    },
    tag(s, x, y, c = C.ink, align = 'c') { s = String(s); const w = s.length * 8 + 4, x0 = align === 'c' ? x - w / 2 : align === 'r' ? x - w : x; p.rect(x0, y - 2, w, 12, C.bg); p.text(s, x0 + 2, y, c) },
    zig(x0, y0, x1, y1, c, n = 8, amp = 4) { const dx = (x1 - x0) / n, dy = (y1 - y0) / n, L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L; let px0 = x0, py0 = y0; for (let i = 1; i <= n; i++) { const s = i === n ? 0 : (i % 2 ? amp : -amp), qx = x0 + dx * i + nx * s, qy = y0 + dy * i + ny * s; p.line(px0, py0, qx, qy, c, 2); px0 = qx; py0 = qy } }
  };
  return p;
}

/* ---------- the diagram kinds ---------- */
const KINDS = {};

/* Concept map / table cards: boxes joined by links, held apart by a force field. Drag and throw them. */
/* Layered layout: a card sits one row below the cards that point to it, so the map reads top to bottom
   and widens like a trapezium. Each card is then sprung to that spot. */
function graphLayout(spec, W) {
  const src = (Array.isArray(spec.nodes) ? spec.nodes : []).slice(0, 40), by = {};
  const ns = src.map((n, i) => {
    const label = String(n.label != null ? n.label : n.id).slice(0, 18), rows = (Array.isArray(n.rows) ? n.rows : []).slice(0, 5).map(r => String(r).slice(0, 18));
    return by[String(n.id != null ? n.id : i)] = { i, label, rows, w: Math.max(label.length, ...rows.map(r => r.length), 2) * 8 + 8, h: 14 + rows.length * 10, g: (n.group | 0) % GROUP.length, lev: 0, out: [], inn: 0, vx: 0, vy: 0 };
  });
  const ls = (Array.isArray(spec.links) ? spec.links : []).map(l => ({ a: by[String(l.a)], b: by[String(l.b)], label: String(l.label || '').slice(0, 14) })).filter(l => l.a && l.b && l.a !== l.b);
  ls.forEach(l => { l.a.out.push(l); l.b.inn++ });
  const seen = new Map(), dfs = u => { seen.set(u, 1); u.out.forEach(l => { const s = seen.get(l.b); if (s === 1) l.back = true; else if (!s) dfs(l.b) }); seen.set(u, 2) };   // links that close a loop do not set rows
  ns.filter(n => !n.inn).forEach(n => { if (!seen.get(n)) dfs(n) }); ns.forEach(n => { if (!seen.get(n)) dfs(n) });
  for (let k = 0; k < ns.length; k++) ls.forEach(l => { if (!l.back && l.b.lev < l.a.lev + 1) l.b.lev = l.a.lev + 1 });
  const levels = []; ns.forEach(n => (levels[n.lev] = levels[n.lev] || []).push(n));
  const rowsOut = [], pos = new Map(); ns.forEach(n => pos.set(n, n.i));
  levels.filter(Boolean).forEach(lv => {
    lv.forEach(n => { const ps = ls.filter(l => l.b === n && !l.back).map(l => pos.get(l.a)); n.bc = ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : pos.get(n) });
    lv.sort((a, b) => a.bc - b.bc || a.i - b.i); lv.forEach((n, k) => pos.set(n, n.bc + k * .01));
    let row = [], wsum = 0; lv.forEach(n => { if (row.length && wsum + n.w + 12 > W - 12) { rowsOut.push(row); row = []; wsum = 0 } row.push(n); wsum += n.w + 12 }); if (row.length) rowsOut.push(row);
  });
  const gapY = 30; let y = 14, wide = 0;
  rowsOut.forEach(row => { const rh = Math.max(...row.map(n => n.h)), sw = row.reduce((a, n) => a + n.w, 0), gap = row.length > 1 ? Math.min(44, (W - 16 - sw) / (row.length - 1)) : 0; let x = (W - sw - gap * (row.length - 1)) / 2;
    wide = Math.max(wide, sw + 20 * (row.length - 1));
    row.forEach(n => { n.x = n.hx = R(x + n.w / 2); n.y = n.hy = R(y + rh / 2); x += n.w + gap }); y += rh + gapY });
  return { ns, ls, wide, H: y - gapY + 14 };
}
KINDS.graph = {
  name: 'SPRING MAP', hint: 'Drag or throw a card: it floats back to its own spot. Scroll or use ZOOM to zoom, drag the background to look around',
  controls: () => [{ k: 'pull', label: 'SPRING STIFFNESS', min: 1, max: 10, v: 5, step: 1 }, { k: 'grav', label: 'GRAVITY', min: 0, max: 10, v: 0, step: 1 }],
  buttons: [['ZOOM +', st => KINDS.graph.zoomBy(st, 1)], ['ZOOM -', st => KINDS.graph.zoomBy(st, -1)], ['FIT', st => KINDS.graph.fit(st)], ['SHAKE', st => st.ns.forEach(n => { n.vx += (Math.random() - .5) * 500; n.vy += (Math.random() - .5) * 500 })]],
  // the map lives in its own world, as wide as its widest row needs; the canvas is a window onto it
  init(st, spec) { const WW = clamp(graphLayout(spec, 4000).wide + 24, st.W, Math.max(st.W, st.boxW)), g = graphLayout(spec, WW); st.ns = g.ns; st.ls = g.ls; st.WW = WW; st.WH = g.H; st.cam = { x: 0, y: 0 }; st.z0 = st.zoom; st.grab = null; st.pan = null; st.free = false; st.wh = 0; KINDS.graph.fit(st) },
  camFix(st) { [['x', st.WW, st.W], ['y', st.WH, st.H]].forEach(([k, world, view]) => { st.cam[k] = world <= view ? -Math.floor((view - world) / 2) : clamp(Math.round(st.cam[k]), 0, world - view) }) },
  fit(st) { let z = st.z0; while (z > 1 && (st.WW > Math.floor(st.boxW / z) || st.WH > Math.floor(st.boxH / z))) z--; st.setZoom(z); st.cam.x = (st.WW - st.W) / 2; st.cam.y = 0; KINDS.graph.camFix(st) },
  zoomBy(st, d) { const cx = st.cam.x + st.W / 2, cy = st.cam.y + st.H / 2; st.setZoom(st.zoom + d); st.cam.x = cx - st.W / 2; st.cam.y = cy - st.H / 2; KINDS.graph.camFix(st) },
  wheel(st, dy) { st.wh += dy; if (Math.abs(st.wh) >= 60) { KINDS.graph.zoomBy(st, st.wh < 0 ? 1 : -1); st.wh = 0 } },
  world: (st, q) => ({ x: q.x + st.cam.x, y: q.y + st.cam.y }),
  drag(st, q) { if (st.pan) { st.cam.x = st.pan[2] - (q.x - st.pan[0]); st.cam.y = st.pan[3] - (q.y - st.pan[1]); KINDS.graph.camFix(st) } },
  hit: (st, q) => st.ns.slice().reverse().find(n => Math.abs(q.x - n.x) <= n.w / 2 && Math.abs(q.y - n.y) <= n.h / 2),
  down(st, q) { const w = KINDS.graph.world(st, q), n = KINDS.graph.hit(st, w); if (n) { st.grab = n; st.off = [w.x - n.x, w.y - n.y]; st.ns.splice(st.ns.indexOf(n), 1); st.ns.push(n) } else st.pan = [q.x, q.y, st.cam.x, st.cam.y] },
  up(st) { st.grab = null; st.pan = null },   // hx, hy (the card's origin) are set once by the layout and never change
  // a card and a link label are drawn once into a small off-screen canvas, then stamped each frame
  sprite(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(PX(c.getContext('2d'), w, h)); return c },
  card(n, hot) { if (!n.spr || n.spr.v !== gver) n.spr = { v: gver }; const k = hot ? 1 : 0, col = GROUP[n.g];
    return n.spr[k] || (n.spr[k] = KINDS.graph.sprite(n.w + 2, n.h + 3, q => { q.rect(2, 3, n.w, n.h, C.dark); q.box(0, 0, n.w, n.h, hot ? '#453a7d' : C.panel, col); q.rect(1, 1, n.w - 2, 11, col); q.text(n.label, 4, 2, C.dark); n.rows.forEach((r, i) => q.text(r, 4, 14 + i * 10, C.ink)) })) },
  tagOf(l) { if (!l.spr || l.sv !== gver) { l.sv = gver; l.spr = KINDS.graph.sprite(l.label.length * 8 + 4, 12, q => { q.clear(); q.text(l.label, 2, 2, C.dim) }) } return l.spr },
  tone: l => { const s = l.rest ? l.d / l.rest : 1; return s > 1.35 ? C.gold : s < .7 ? C.sky : C.line },
  // everything the picture depends on; when it has not changed the frame is not redrawn
  sig(st) { const hot = st.hot = st.grab || (st.ptr && KINDS.graph.hit(st, KINDS.graph.world(st, st.ptr))) || null; let s = gver + ' ' + st.zoom + ' ' + st.cam.x + ' ' + st.cam.y + ' ' + (hot ? hot.i : -1);
    for (const n of st.ns) s += ' ' + n.i + ':' + R(n.x) + ',' + R(n.y); for (const l of st.ls) s += KINDS.graph.tone(l)[1]; return s },
  step(st, dt) {
    const { ns, ls, p } = st;
    // cards only push on each other when they touch (a soft bump), never at a distance
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
      const a = ns[i], b = ns[j], dx = b.x - a.x, dy = b.y - a.y, ox = (a.w + b.w) / 2 + 6 - Math.abs(dx), oy = (a.h + b.h) / 2 + 6 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) { const f = ox * 140 * (dx < 0 ? -1 : 1) * dt; a.vx -= f; b.vx += f } else { const f = oy * 140 * (dy < 0 ? -1 : 1) * dt; a.vy -= f; b.vy += f }
    }
    // every link is a spring with a rest length: force = stiffness x stretch, plus a little damping along the spring
    ls.forEach(l => { const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; l.rest = !st.free ? Math.hypot(l.b.hx - l.a.hx, l.b.hy - l.a.hy) || 1 : p.len + Math.min((l.a.w + l.b.w) / 2 / (Math.abs(ux) || 1e-6), (l.a.h + l.b.h) / 2 / (Math.abs(uy) || 1e-6)); l.d = d;
      const f = ((d - l.rest) * p.pull * (st.free ? 9 : 5) + ((l.b.vx - l.a.vx) * ux + (l.b.vy - l.a.vy) * uy) * 1.6) * dt;
      l.a.vx += ux * f; l.a.vy += uy * f; l.b.vx -= ux * f; l.b.vy -= uy * f });
    const damp = Math.pow(st.free ? .3 : .002, dt);
    ns.forEach(n => {
      if (n === st.grab && st.ptr) { const nx = st.ptr.x + st.cam.x - st.off[0], ny = st.ptr.y + st.cam.y - st.off[1]; n.vx = n.vx * .6 + (nx - n.x) / dt * .2; n.vy = n.vy * .6 + (ny - n.y) / dt * .2; n.x = nx; n.y = ny; return }   // throw speed is averaged over the last few frames
      if (st.free) { n.vx += (st.W / 2 - n.x) * .2 * dt; n.vy += (st.H / 2 - n.y) * .2 * dt } else { n.vx += (n.hx - n.x) * 60 * dt; n.vy += (n.hy - n.y) * 60 * dt }   // each card is sprung to its own place
      n.vy += p.grav * 90 * dt; n.vx *= damp; n.vy *= damp; n.x += n.vx * dt; n.y += n.vy * dt;
      if (!p.grav && Math.abs(n.vx) + Math.abs(n.vy) < 2 && Math.abs(n.hx - n.x) + Math.abs(n.hy - n.y) < .4) { n.x = n.hx; n.y = n.hy; n.vx = n.vy = 0 }   // home: stop exactly on the origin
      const hw = n.w / 2, hh = n.h / 2;
      if (n.x < hw) { n.x = hw; n.vx = Math.abs(n.vx) * .6 } if (n.x > st.WW - hw) { n.x = st.WW - hw; n.vx = -Math.abs(n.vx) * .6 }
      if (n.y < hh) { n.y = hh; n.vy = Math.abs(n.vy) * .6 } if (n.y > st.WH - hh) { n.y = st.WH - hh; n.vy = -Math.abs(n.vy) * .6 }
    });
  },
  draw(st, px) {
    px.grid(); st.ctx.setTransform(1, 0, 0, 1, -st.cam.x, -st.cam.y);
    st.ls.forEach(l => { px.zig(l.a.x, l.a.y, l.b.x, l.b.y, KINDS.graph.tone(l), Math.max(8, Math.round((l.rest || 60) / 6)), 3) });
    st.ls.forEach(l => { const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, edge = n => Math.min((n.w / 2 + 2) / (Math.abs(ux) || 1e-6), (n.h / 2 + 2) / (Math.abs(uy) || 1e-6)), ea = edge(l.a), eb = edge(l.b);
      if (d > ea + eb + 6) { const tx = l.b.x - ux * eb, ty = l.b.y - uy * eb; px.poly([[tx, ty], [tx - ux * 7 - uy * 4, ty - uy * 7 + ux * 4], [tx - ux * 7 + uy * 4, ty - uy * 7 - ux * 4]], C.ink) }
      if (l.label) { const m = (ea + d - eb) / 2; const t = KINDS.graph.tagOf(l); st.ctx.drawImage(t, R(l.a.x + ux * m - t.width / 2), R(l.a.y + uy * m - 6)) } });
    st.ns.forEach(n => st.ctx.drawImage(KINDS.graph.card(n, n === st.hot), R(n.x - n.w / 2), R(n.y - n.h / 2)));
    st.ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (st.WW > st.W || st.WH > st.H) px.tag('DRAG THE BACKGROUND TO LOOK AROUND', st.W / 2, st.H - 12, C.dim);
  }
};

/* Free-body diagram: a block on a flat or tilted surface. Change the forces and watch it move. */
KINDS.fbd = {
  name: 'FREE-BODY DIAGRAM', hint: 'Drag from the block to push or pull it',
  controls: s => [{ k: 'mass', label: 'MASS kg', min: 1, max: 20, v: 5, step: 1 }, { k: 'angle', label: 'SLOPE deg', min: 0, max: 60, v: s.scene === 'incline' ? 25 : 0, step: 1 }, { k: 'mu', label: 'FRICTION', min: 0, max: 1, v: .3, step: .05 }, { k: 'push', label: 'PUSH N', min: -100, max: 100, v: s.scene === 'incline' ? 0 : 25, step: 1 }],
  buttons: [['RESET', st => { st.s = .5; st.v = 0 }], ['NO FRICTION', st => st.set('mu', 0)]],
  init(st) { st.s = .5; st.v = 0; st.f = {} },
  geo(st) { const th = st.p.angle * Math.PI / 180, L = st.W - 110, u = [Math.cos(th), -Math.sin(th)], n = [-Math.sin(th), -Math.cos(th)], O = [44, st.H - 30 - (th ? 0 : 0)]; return { th, L, u, n, O, at: s => [O[0] + u[0] * (24 + s * (L - 48)) + n[0] * 13, O[1] + u[1] * (24 + s * (L - 48)) + n[1] * 13] } },
  drag(st, q) { const g = KINDS.fbd.geo(st), c = g.at(st.s); st.set('push', clamp(R(((q.x - c[0]) * g.u[0] + (q.y - c[1]) * g.u[1]) * 1.2), -100, 100)) },
  down(st, q) { KINDS.fbd.drag(st, q) },
  step(st, dt) {
    const { mass: m, mu, push } = st.p, th = st.p.angle * Math.PI / 180, N = m * 9.8 * Math.cos(th), par = push - m * 9.8 * Math.sin(th); let fr;
    if (Math.abs(st.v) < .02) { if (Math.abs(par) <= mu * N) { fr = -par; st.v = 0 } else fr = -Math.sign(par) * mu * N } else fr = -Math.sign(st.v) * mu * N;
    const a = (par + fr) / m, v0 = st.v; st.v += a * dt; if (v0 * st.v < 0 && Math.abs(par) <= mu * N) st.v = 0;
    st.s += st.v * dt / 12; if (st.s < 0) { st.s = 0; st.v = 0 } if (st.s > 1) { st.s = 1; st.v = 0 }
    st.f = { W: m * 9.8, N, fr, par, a: Math.abs(st.v) < .001 && Math.abs(par) <= mu * N ? 0 : a };
  },
  draw(st, px) {
    px.grid(); const g = KINDS.fbd.geo(st), { u, n, O, L } = g, E = [O[0] + u[0] * L, O[1] + u[1] * L], f = st.f, k = 34 / (st.p.mass * 9.8 || 1);
    px.poly([O, E, [E[0], O[1] + 1], [O[0], O[1] + 1]], '#2a2350'); px.line(O[0], O[1], E[0], E[1], C.dim, 2); px.rect(10, O[1], st.W - 20, 2, C.line);
    for (let i = 0; i < L; i += 12) px.line(O[0] + u[0] * i, O[1] + u[1] * i, O[0] + u[0] * i - 4, O[1] + u[1] * i + 5, C.line);
    const c = g.at(st.s), h = 12, cor = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => [c[0] + u[0] * q[0] * h + n[0] * q[1] * h, c[1] + u[1] * q[0] * h + n[1] * q[1] * h]);
    px.poly(cor, C.dark); px.poly(cor.map(q => [c[0] + (q[0] - c[0]) * .82, c[1] + (q[1] - c[1]) * .82]), C.violet);
    const A = (dx, dy, F, col, label) => { if (Math.abs(F) < .5) return; const Lp = clamp(Math.abs(F) * k, 8, 70) * Math.sign(F), x1 = c[0] + dx * Lp, y1 = c[1] + dy * Lp; px.arrow(c[0], c[1], x1, y1, col, 2); px.tag(label + ' ' + f1(Math.abs(F)), clamp(x1 + dx * Math.sign(F) * 14, 44, st.W - 44), clamp(y1 + dy * Math.sign(F) * 8 - 4, 14, st.H - 12), col) };
    A(0, 1, f.W, C.coral, 'W'); A(n[0], n[1], f.N, C.teal, 'N'); A(u[0], u[1], f.fr, C.gold, 'f'); A(u[0], u[1], st.p.push, C.sky, 'P');
    px.text('NET ' + f1((f.par || 0) + (f.fr || 0)) + ' N', 8, 8, C.ink); px.text('a ' + f1(f.a || 0) + ' m/s/s', 8, 20, C.gold); px.text('v ' + f1(st.v) + ' m/s', 8, 32, C.dim);
    if (st.p.angle) px.text(st.p.angle + ' deg', O[0] + 30, O[1] - 12, C.dim);
  }
};

/* Projectile: aim, launch, compare shots. */
KINDS.projectile = {
  name: 'PROJECTILE', hint: 'Drag from the cannon to aim, let go to fire',
  controls: () => [{ k: 'speed', label: 'SPEED m/s', min: 5, max: 40, v: 20, step: 1 }, { k: 'angle', label: 'ANGLE deg', min: 5, max: 85, v: 45, step: 1 }, { k: 'g', label: 'GRAVITY', min: 1, max: 25, v: 9.8, step: .1 }, { k: 'h0', label: 'START HEIGHT m', min: 0, max: 20, v: 0, step: 1 }],
  buttons: [['FIRE', st => KINDS.projectile.fire(st)], ['CLEAR', st => { st.shots = []; st.ball = null }]],
  init(st) { st.shots = []; st.ball = null },
  fire(st) { const { speed: v, angle, g, h0 } = st.p, a = angle * Math.PI / 180; st.ball = { x: 0, y: h0, vx: v * Math.cos(a), vy: v * Math.sin(a), g, tr: [], t: 0, top: h0 } },
  scale(st) { const m = 40 * 40 / Math.max(1, st.p.g) * 1.05; return Math.min((st.W - 50) / Math.max(30, m), (st.H - 60) / Math.max(15, 40 * 40 / (2 * Math.max(1, st.p.g)) + st.p.h0)) },
  aim(st, q) { const dx = q.x - 28, dy = (st.H - 26 - st.p.h0 * KINDS.projectile.scale(st)) - q.y; if (dx > 2) { st.set('angle', clamp(R(Math.atan2(Math.max(0, dy), dx) * 57.3), 5, 85)); st.set('speed', clamp(R(Math.hypot(dx, dy) / 4), 5, 40)) } },
  down(st, q) { KINDS.projectile.aim(st, q) }, drag(st, q) { KINDS.projectile.aim(st, q) }, up(st) { KINDS.projectile.fire(st) },
  step(st, dt) { const b = st.ball; if (!b || b.done) return; for (let i = 0; i < 3; i++) { const h = dt * .6; b.vy -= b.g * h; b.x += b.vx * h; b.y += b.vy * h; b.t += h; b.top = Math.max(b.top, b.y); b.tr.push([b.x, b.y]); if (b.y <= 0) { b.y = 0; b.done = true; st.shots.push(b); if (st.shots.length > 4) st.shots.shift(); break } } },
  draw(st, px) {
    px.grid(); const k = KINDS.projectile.scale(st), gy = st.H - 26, X = x => 28 + x * k, Y = y => gy - y * k, { speed: v, angle, g, h0 } = st.p, a = angle * Math.PI / 180;
    px.rect(0, gy, st.W, 2, C.dim); const stepM = [5, 10, 20, 50, 100].find(s => s * k > 40) || 100;
    for (let m = 0; X(m) < st.W - 8; m += stepM) { px.rect(X(m), gy, 1, 5, C.dim); px.text(m, X(m), gy + 9, C.dim, 'c') }
    if (h0) px.rect(X(0) - 8, Y(h0), 16, h0 * k, '#2a2350');
    for (let t = 0, i = 0; i < 200; i++, t += .06) { const y = h0 + v * Math.sin(a) * t - .5 * g * t * t; if (y < 0) break; if (i % 2) px.rect(X(v * Math.cos(a) * t), Y(y), 1, 1, C.line) }
    st.shots.forEach((s, i) => s.tr.forEach((q, j) => { if (j % 3 === 0) px.rect(X(q[0]), Y(q[1]), 2, 2, i === st.shots.length - 1 ? C.teal : '#28806f') }));
    px.line(X(0), Y(h0), X(0) + Math.cos(a) * 16, Y(h0) - Math.sin(a) * 16, C.gold, 4); px.disc(X(0), Y(h0), 4, C.dim);
    const b = st.ball; if (b) { if (!b.done) b.tr.forEach((q, j) => { if (j % 3 === 0) px.rect(X(q[0]), Y(q[1]), 2, 2, C.pink) }); px.disc(X(b.x), Y(b.y), 3, C.ink) }
    const last = st.shots[st.shots.length - 1];
    px.text('RANGE ' + (last ? f1(last.x) : '--') + ' m', 8, 8, C.teal); px.text('PEAK  ' + (last ? f1(last.top) : '--') + ' m', 8, 20, C.gold); px.text('TIME  ' + (last ? f1(last.t) : '--') + ' s', 8, 32, C.dim);
  }
};

/* Function plot with sliders, a movable cursor, slope and (optionally) area under the curve. */
const FN = ['sin', 'cos', 'tan', 'sqrt', 'abs', 'exp', 'log', 'pow', 'min', 'max', 'floor', 'atan', 'PI', 'E'];
function compile(expr, names) {
  const e = String(expr || '').slice(0, 140).replace(/\^/g, '**'), ids = e.match(/[A-Za-z_]\w*/g) || [];
  if (!e.trim() || /[^\w\s+\-*/().,%]/.test(e)) return null;
  for (const id of ids) if (id !== 'x' && !names.includes(id) && !FN.includes(id)) return null;
  try { return new Function('x', 'p', `const {${FN.join(',')}}=Math;${names.length ? `const {${names.join(',')}}=p;` : ''}return (${e})`) } catch (err) { return null }
}
const plotParams = s => (Array.isArray(s.params) ? s.params : []).filter(q => q && /^[A-Za-z]\w{0,7}$/.test(q.name) && q.name !== 'x' && q.name !== 'p' && !FN.includes(q.name)).slice(0, 4);
KINDS.plot = {
  name: 'GRAPH', hint: 'Drag across the graph to read values',
  controls: s => plotParams(s).map(q => { const min = num(q.min, 0, -1e6, 1e6), max = Math.max(min + 1e-6, num(q.max, 10, -1e6, 1e6)); return { k: q.name, label: String(q.label || q.name).slice(0, 14).toUpperCase(), min, max, v: num(q.value, (min + max) / 2, min, max), step: num(q.step, (max - min) / 100, 1e-6, 1e6) } }),
  init(st, spec) { st.fn = compile(spec.expr, plotParams(spec).map(q => q.name)); st.x0 = num(spec.xMin, 0, -1e6, 1e6); st.x1 = Math.max(st.x0 + 1e-6, num(spec.xMax, 10, -1e6, 1e6)); st.xl = String(spec.xLabel || 'x').slice(0, 20); st.yl = String(spec.yLabel || 'y').slice(0, 20); st.area = !!spec.area; st.cx = st.x0 + (st.x1 - st.x0) * .6; st.fixed = typeof spec.yMin === 'number' && typeof spec.yMax === 'number' && spec.yMax > spec.yMin ? [spec.yMin, spec.yMax] : null; st.lo = null; st.hi = null },
  f(st, x) { try { const y = st.fn(x, st.p); return typeof y === 'number' && isFinite(y) ? y : NaN } catch (e) { return NaN } },
  drag(st, q) { st.cx = clamp(st.x0 + (q.x - 40) / (st.W - 52) * (st.x1 - st.x0), st.x0, st.x1) }, down(st, q) { KINDS.plot.drag(st, q) },
  draw(st, px) {
    if (!st.fn) return px.text('THIS GRAPH COULD NOT BE DRAWN', st.W / 2, st.H / 2, C.coral, 'c');
    const K = KINDS.plot, L = 40, T = 12, w = st.W - 52, h = st.H - 46, ys = []; for (let i = 0; i <= w; i++) ys.push(K.f(st, st.x0 + i / w * (st.x1 - st.x0)));
    let lo = Math.min(0, ...ys.filter(isFinite)), hi = Math.max(0, ...ys.filter(isFinite)); if (!(hi > lo)) hi = lo + 1; const pad = (hi - lo) * .08; lo -= lo < 0 ? pad : 0; hi += pad;
    if (st.fixed) [lo, hi] = st.fixed; if (st.lo == null) { st.lo = lo; st.hi = hi } st.lo += (lo - st.lo) * .25; st.hi += (hi - st.hi) * .25; lo = st.lo; hi = st.hi;
    const X = x => L + (x - st.x0) / (st.x1 - st.x0) * w, Y = y => T + h - (y - lo) / (hi - lo) * h;
    for (let i = 0; i <= 4; i++) { const gx = L + w * i / 4, gy = T + h * i / 4; px.rect(gx, T, 1, h, C.grid); px.rect(L, gy, w, 1, C.grid); px.text(f1(st.x0 + (st.x1 - st.x0) * i / 4).replace(/\.0+$/, ''), gx, T + h + 5, C.dim, 'c'); if (i < 4 || lo < 0) px.text(f1(hi - (hi - lo) * i / 4).replace(/\.0+$/, ''), L - 3, gy - 3, C.dim, 'r') }
    const zy = clamp(Y(0), T, T + h); px.rect(L, zy, w, 1, C.dim); px.rect(L, T, 1, h, C.dim);
    const ci = R((st.cx - st.x0) / (st.x1 - st.x0) * w); let area = 0;
    if (st.area) for (let i = 0; i <= ci; i++) if (isFinite(ys[i])) { const y = clamp(Y(ys[i]), T, T + h); px.rect(L + i, Math.min(y, zy), 1, Math.abs(y - zy) || 1, '#1f6e63'); area += ys[i] * (st.x1 - st.x0) / w }
    for (let i = 1; i <= w; i++) if (isFinite(ys[i]) && isFinite(ys[i - 1])) px.line(L + i - 1, clamp(Y(ys[i - 1]), T - 2, T + h + 2), L + i, clamp(Y(ys[i]), T - 2, T + h + 2), C.gold, 2);
    const cy = K.f(st, st.cx), dx = (st.x1 - st.x0) / 200, slope = (K.f(st, st.cx + dx) - K.f(st, st.cx - dx)) / (2 * dx);
    px.line(X(st.cx), T, X(st.cx), T + h, C.sky, 1, 2); if (isFinite(cy)) { px.rect(X(st.cx) - 3, Y(cy) - 3, 7, 7, C.dark); px.rect(X(st.cx) - 2, Y(cy) - 2, 5, 5, C.ink) }
    px.text(st.yl, L + 4, 2, C.dim); px.text(st.xl, L + w, T + h + 16, C.dim, 'r');
    const rd = [st.xl + ' ' + f1(st.cx), st.yl + ' ' + (isFinite(cy) ? f1(cy) : '--'), 'SLOPE ' + (isFinite(slope) ? f1(slope) : '--')]; if (st.area) rd.push('AREA ' + f1(area));
    const bw = Math.max(...rd.map(s => s.length)) * 8 + 8, bx = X(st.cx) > L + w / 2 ? L + 6 : L + w - bw - 4; px.box(bx, T + 4, bw, rd.length * 10 + 6, C.bg, C.line); rd.forEach((s, i) => px.text(s, bx + 4, T + 8 + i * 10, [C.sky, C.gold, C.pink, C.teal][i]));
  }
};

KINDS.pendulum = {
  name: 'PENDULUM', hint: 'Drag the bob and let go',
  controls: () => [{ k: 'len', label: 'LENGTH m', min: .2, max: 3, v: 1, step: .1 }, { k: 'g', label: 'GRAVITY', min: 1, max: 25, v: 9.8, step: .1 }, { k: 'damp', label: 'AIR DRAG', min: 0, max: 1, v: .05, step: .05 }],
  init(st) { st.th = .9; st.om = 0; st.tr = [] },
  drag(st, q) { st.th = clamp(Math.atan2(q.x - st.W / 2, q.y - 18), -1.5, 1.5); st.om = 0; st.hold = true }, down(st, q) { KINDS.pendulum.drag(st, q) }, up(st) { st.hold = false },
  step(st, dt) { if (st.hold) return; for (let i = 0; i < 4; i++) { const h = dt / 4; st.om += (-st.p.g / st.p.len * Math.sin(st.th) - st.p.damp * st.om) * h; st.th += st.om * h } st.tr.push(st.th); if (st.tr.length > 60) st.tr.shift() },
  draw(st, px) {
    px.grid(); const cx = st.W / 2, Lp = 40 + st.p.len / 3 * (st.H - 90), bx = cx + Math.sin(st.th) * Lp, by = 18 + Math.cos(st.th) * Lp;
    px.rect(cx - 40, 12, 80, 4, C.dim); px.line(cx, 16, cx, 16 + Lp, C.grid, 1, 3);
    st.tr.forEach((t, i) => px.rect(cx + Math.sin(t) * Lp, 18 + Math.cos(t) * Lp, 2, 2, i > 40 ? C.pink : '#7a4a6b'));
    px.line(cx, 16, bx, by, C.ink, 2); px.disc(bx, by, 9, C.dark); px.disc(bx, by, 7, C.sky); px.rect(bx - 3, by - 4, 2, 2, C.ink);
    const pe = st.p.g * st.p.len * (1 - Math.cos(st.th)), ke = .5 * (st.p.len * st.om) ** 2, tot = Math.max(.001, pe + ke), bw = 90;
    px.text('PERIOD ' + f1(2 * Math.PI * Math.sqrt(st.p.len / st.p.g)) + ' s', 8, 8, C.gold); px.text('SPEED ' + f1(Math.abs(st.p.len * st.om)) + ' m/s', 8, 20, C.dim);
    px.text('PE', st.W - bw - 30, 8, C.teal); px.box(st.W - bw - 10, 6, bw + 2, 10, C.bg, C.line); px.rect(st.W - bw - 9, 7, bw * pe / tot, 8, C.teal);
    px.text('KE', st.W - bw - 30, 22, C.coral); px.box(st.W - bw - 10, 20, bw + 2, 10, C.bg, C.line); px.rect(st.W - bw - 9, 21, bw * ke / tot, 8, C.coral);
  }
};

KINDS.spring = {
  name: 'MASS ON A SPRING', hint: 'Drag the block and let go',
  controls: () => [{ k: 'k', label: 'STIFFNESS N/m', min: 5, max: 100, v: 20, step: 1 }, { k: 'mass', label: 'MASS kg', min: .5, max: 10, v: 2, step: .5 }, { k: 'damp', label: 'DAMPING', min: 0, max: 2, v: .1, step: .05 }],
  init(st) { st.x = 1; st.v = 0; st.tr = [] },
  drag(st, q) { st.x = clamp((q.x - st.W / 2) / 50, -1.8, 1.8); st.v = 0; st.hold = true }, down(st, q) { KINDS.spring.drag(st, q) }, up(st) { st.hold = false },
  step(st, dt) { if (!st.hold) for (let i = 0; i < 4; i++) { const h = dt / 4; st.v += (-st.p.k * st.x - st.p.damp * st.v) / st.p.mass * h; st.x += st.v * h } st.tr.push(st.x); if (st.tr.length > st.W - 20) st.tr.shift() },
  draw(st, px) {
    px.grid(); const y = 56, bx = st.W / 2 + st.x * 50, F = -st.p.k * st.x;
    px.rect(10, y - 26, 6, 52, C.dim); px.rect(10, y + 24, st.W - 20, 2, C.dim); px.rect(st.W / 2, y - 30, 1, 56, C.line);
    px.zig(16, y, bx - 16, y, C.ink, 14, 7); px.box(bx - 16, y - 16, 32, 32, C.violet, C.dark); px.text(st.p.mass + 'kg', bx, y - 4, C.dark, 'c');
    if (Math.abs(F) > .5) { px.arrow(bx, y - 24, bx + clamp(F * 1.5, -70, 70), y - 24, C.coral, 2); px.tag('F ' + f1(Math.abs(F)) + ' N', bx + clamp(F * 1.5, -70, 70), y - 40, C.coral) }
    const base = st.H - 46; px.rect(10, base, st.W - 20, 1, C.line); st.tr.forEach((x, i) => px.rect(10 + i, base - x * 18, 2, 2, C.teal));
    px.text('PERIOD ' + f1(2 * Math.PI * Math.sqrt(st.p.mass / st.p.k)) + ' s', 8, 8, C.gold); px.text('x ' + f1(st.x) + ' m', st.W - 8, 8, C.teal, 'r');
  }
};

KINDS.collide = {
  name: 'COLLISION', hint: 'Set the carts up, then press RUN',
  controls: () => [{ k: 'm1', label: 'MASS A kg', min: 1, max: 10, v: 2, step: 1 }, { k: 'v1', label: 'SPEED A m/s', min: 0, max: 10, v: 5, step: .5 }, { k: 'm2', label: 'MASS B kg', min: 1, max: 10, v: 4, step: 1 }, { k: 'v2', label: 'SPEED B m/s', min: -10, max: 0, v: -1, step: .5 }, { k: 'e', label: 'BOUNCINESS', min: 0, max: 1, v: 1, step: .1 }],
  buttons: [['RUN', st => { KINDS.collide.init(st); st.go = true }], ['RESET', st => KINDS.collide.init(st)]],
  change(st) { if (!st.go) KINDS.collide.init(st) },
  init(st) { st.a = { x: st.W * .2, v: st.p.v1 }; st.b = { x: st.W * .8, v: st.p.v2 }; st.go = false; st.hit = false; st.after = null },
  step(st, dt) {
    if (!st.go) return; const { a, b, p } = st, wa = 14 + p.m1 * 2, wb = 14 + p.m2 * 2; a.x += a.v * 14 * dt; b.x += b.v * 14 * dt;
    if (!st.hit && a.x + wa / 2 >= b.x - wb / 2) { const u1 = a.v, u2 = b.v, pt = p.m1 * u1 + p.m2 * u2; a.v = (pt + p.m2 * p.e * (u2 - u1)) / (p.m1 + p.m2); b.v = (pt + p.m1 * p.e * (u1 - u2)) / (p.m1 + p.m2); st.hit = true; st.flash = .3; st.after = [a.v, b.v] }
    st.flash = Math.max(0, (st.flash || 0) - dt); if (a.x < -40 || b.x > st.W + 40 || (st.hit && a.x > st.W + 40)) st.go = false;
  },
  draw(st, px) {
    px.grid(); const y = st.H - 70, { a, b, p } = st, cart = (c, m, col, name) => { const w = 14 + m * 2; px.box(c.x - w / 2, y - w, w, w, col, C.dark); px.rect(c.x - w / 2 + 2, y, 4, 4, C.ink); px.rect(c.x + w / 2 - 6, y, 4, 4, C.ink); px.text(name, c.x, y - w / 2 - 4, C.dark, 'c'); if (Math.abs(c.v) > .05) px.arrow(c.x, y - w - 8, c.x + clamp(c.v * 6, -60, 60), y - w - 8, col, 2) };
    px.rect(0, y + 4, st.W, 2, C.dim); cart(a, p.m1, C.sky, 'A'); cart(b, p.m2, C.pink, 'B'); if (st.flash > 0) px.disc((a.x + b.x) / 2, y - 14, 10, C.gold);
    const row = (label, v1, v2, yy, col) => px.text(label + ' p ' + f1(p.m1 * v1 + p.m2 * v2) + '  KE ' + f1(.5 * p.m1 * v1 * v1 + .5 * p.m2 * v2 * v2), 8, yy, col);
    row('BEFORE', p.v1, p.v2, 8, C.dim); if (st.after) { row('AFTER ', st.after[0], st.after[1], 20, C.teal); px.text('A ' + f1(st.after[0]) + ' m/s   B ' + f1(st.after[1]) + ' m/s', 8, 34, C.gold) }
    px.text('MOMENTUM IS KEPT. ENERGY ONLY IF BOUNCINESS IS 1', st.W / 2, st.H - 16, C.line, 'c');
  }
};

KINDS.orbit = {
  name: 'ORBIT', hint: 'Drag anywhere to throw a new planet',
  controls: () => [{ k: 'M', label: 'STAR MASS', min: 1, max: 10, v: 5, step: 1 }, { k: 'v', label: 'LAUNCH SPEED', min: .2, max: 1.6, v: 1, step: .05 }],
  buttons: [['RELAUNCH', st => KINDS.orbit.init(st)]], change(st, k) { if (k === 'v') KINDS.orbit.init(st) },
  init(st) { const r = st.H * .32; st.b = { x: r, y: 0, vx: 0, vy: -Math.sqrt(st.p.M * 4000 / r) * st.p.v }; st.tr = []; st.aim = null },
  down(st, q) { st.aim = [q.x, q.y] }, up(st, q) { if (st.aim) { st.b = { x: st.aim[0] - st.W / 2, y: st.aim[1] - st.H / 2, vx: (q.x - st.aim[0]) * 1.5, vy: (q.y - st.aim[1]) * 1.5 }; st.tr = []; st.aim = null } },
  step(st, dt) { const b = st.b; for (let i = 0; i < 6; i++) { const h = dt / 6, r = Math.hypot(b.x, b.y); if (r < 9) { KINDS.orbit.init(st); return } const a = -st.p.M * 4000 / (r * r * r); b.vx += a * b.x * h; b.vy += a * b.y * h; b.x += b.vx * h; b.y += b.vy * h } st.tr.push([b.x, b.y]); if (st.tr.length > 400) st.tr.shift() },
  draw(st, px) {
    const cx = st.W / 2, cy = st.H / 2, b = st.b; for (let i = 0; i < 40; i++) px.rect((i * 97) % st.W, (i * 53) % st.H, 1, 1, i % 3 ? C.line : C.dim);
    st.tr.forEach((q, i) => { if (i % 2) px.rect(cx + q[0], cy + q[1], 1, 1, i > st.tr.length - 80 ? C.teal : '#1f6e63') });
    px.disc(cx, cy, 8 + st.p.M / 2, C.gold); px.disc(cx - 2, cy - 2, 3, C.ink); px.disc(cx + b.x, cy + b.y, 4, C.sky); px.arrow(cx + b.x, cy + b.y, cx + b.x + b.vx * .25, cy + b.y + b.vy * .25, C.pink, 1);
    if (st.aim && st.ptr) px.arrow(st.aim[0], st.aim[1], st.ptr.x, st.ptr.y, C.ink, 1);
    px.text('DISTANCE ' + f1(Math.hypot(b.x, b.y)), 8, 8, C.dim); px.text('SPEED ' + f1(Math.hypot(b.vx, b.vy)), 8, 20, C.pink);
  }
};

KINDS.wave = {
  name: 'WAVES ADDING UP', hint: 'Match the two waves, then shift one by half a wave',
  controls: () => [{ k: 'a1', label: 'HEIGHT 1', min: 0, max: 2, v: 1, step: .1 }, { k: 'f1', label: 'FREQUENCY 1', min: 1, max: 6, v: 2, step: .5 }, { k: 'a2', label: 'HEIGHT 2', min: 0, max: 2, v: 1, step: .1 }, { k: 'f2', label: 'FREQUENCY 2', min: 1, max: 6, v: 2, step: .5 }, { k: 'ph', label: 'SHIFT (WAVES)', min: 0, max: 1, v: 0, step: .05 }],
  draw(st, px) {
    px.grid(); const p = st.p, rows = [[st.H * .2, C.sky, x => p.a1 * Math.sin(x * p.f1 - st.t * 3)], [st.H * .47, C.pink, x => p.a2 * Math.sin(x * p.f2 - st.t * 3 + p.ph * 6.283)], [st.H * .8, C.gold, x => p.a1 * Math.sin(x * p.f1 - st.t * 3) + p.a2 * Math.sin(x * p.f2 - st.t * 3 + p.ph * 6.283)]];
    rows.forEach(([y0, col, fn], r) => { px.rect(8, y0, st.W - 16, 1, C.line); let py = null; for (let x = 8; x < st.W - 8; x++) { const y = y0 - fn((x - 8) / (st.W - 16) * 6.283) * (r === 2 ? 11 : 12); if (py != null) px.line(x - 1, py, x, y, col, 2); py = y } px.text(['WAVE 1', 'WAVE 2', 'SUM'][r], 10, y0 - (r === 2 ? 36 : 30), col) });
  }
};

KINDS.gas = {
  name: 'GAS IN A BOX', hint: 'Squeeze the box or heat it and watch the pressure',
  controls: () => [{ k: 'n', label: 'PARTICLES', min: 5, max: 80, v: 30, step: 1 }, { k: 'temp', label: 'TEMPERATURE', min: 1, max: 10, v: 5, step: .5 }, { k: 'vol', label: 'VOLUME %', min: 30, max: 100, v: 100, step: 1 }],
  init(st) { st.ps = []; st.P = 0; st.acc = 0; st.T0 = st.p.temp },
  drag(st, q) { st.set('vol', clamp(R((q.x - 12) / (st.W - 24) * 100), 30, 100)) }, down(st, q) { KINDS.gas.drag(st, q) },
  step(st, dt) {
    const p = st.p, x1 = 12 + (st.W - 24) * p.vol / 100, y0 = 44, y1 = st.H - 10;
    while (st.ps.length < p.n) { const a = Math.random() * 6.283, s = 30 * Math.sqrt(p.temp) * (.6 + Math.random() * .8); st.ps.push({ x: 14 + Math.random() * (x1 - 30), y: y0 + 4 + Math.random() * (y1 - y0 - 8), vx: Math.cos(a) * s, vy: Math.sin(a) * s }) }
    st.ps.length = p.n; if (p.temp !== st.T0) { const k = Math.sqrt(p.temp / st.T0); st.ps.forEach(q => { q.vx *= k; q.vy *= k }); st.T0 = p.temp }
    st.ps.forEach(q => { q.x += q.vx * dt; q.y += q.vy * dt; if (q.x < 14) { q.x = 14; q.vx = Math.abs(q.vx); st.acc += q.vx } if (q.x > x1 - 2) { q.x = x1 - 2; q.vx = -Math.abs(q.vx); st.acc -= q.vx } if (q.y < y0 + 2) { q.y = y0 + 2; q.vy = Math.abs(q.vy); st.acc += q.vy } if (q.y > y1 - 2) { q.y = y1 - 2; q.vy = -Math.abs(q.vy); st.acc -= q.vy } });
    st.win = (st.win || 0) + dt; if (st.win > .5) { const per = 2 * ((x1 - 12) + (y1 - y0)); st.P += (st.acc / st.win / per * 10 - st.P) * .5; st.acc = 0; st.win = 0 }
  },
  draw(st, px) {
    const p = st.p, x1 = 12 + (st.W - 24) * p.vol / 100, y0 = 44, y1 = st.H - 10; px.box(12, y0, st.W - 24, y1 - y0, '#191533', C.line); px.box(12, y0, x1 - 12, y1 - y0, C.bg, C.dim);
    px.rect(x1, y0, 6, y1 - y0, C.gold); px.rect(x1 + 6, (y0 + y1) / 2 - 3, st.W - x1 - 18, 6, C.line);
    const hot = p.temp / 10; st.ps.forEach(q => px.rect(q.x - 1, q.y - 1, 3, 3, hot > .66 ? C.coral : hot > .33 ? C.gold : C.sky));
    px.text('PRESSURE ' + f1(st.P), 8, 8, C.coral); px.text('P x V / (N x T) ' + f1(st.P * p.vol / (p.n * p.temp)), 8, 22, C.teal); px.text('STAYS ABOUT THE SAME', st.W - 8, 22, C.line, 'r');
  }
};

const ALGOS = {
  bubble: function* (a) { for (let n = a.length; n > 1; n--) { let sw = false; for (let i = 0; i + 1 < n; i++) { yield [i, i + 1, 0, n]; if (a[i] > a[i + 1]) { [a[i], a[i + 1]] = [a[i + 1], a[i]]; sw = true; yield [i, i + 1, 1, n] } } if (!sw) return } },
  selection: function* (a) { for (let s = 0; s < a.length - 1; s++) { let m = s; for (let i = s + 1; i < a.length; i++) { yield [m, i, 0, s]; if (a[i] < a[m]) m = i } if (m !== s) { [a[s], a[m]] = [a[m], a[s]]; yield [s, m, 1, s] } } },
  insertion: function* (a) { for (let s = 1; s < a.length; s++) for (let i = s; i > 0; i--) { yield [i - 1, i, 0, s]; if (a[i - 1] > a[i]) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; yield [i - 1, i, 1, s] } else break } }
};
KINDS.sort = {
  name: 'SORTING', hint: 'Press STEP to go one comparison at a time',
  controls: () => [{ k: 'n', label: 'ITEMS', min: 5, max: 24, v: 12, step: 1 }, { k: 'speed', label: 'SPEED', min: 1, max: 10, v: 4, step: 1 }],
  buttons: [['PLAY / PAUSE', st => { if (st.done) KINDS.sort.shuffle(st); st.play = !st.play }], ['STEP', st => { st.play = false; KINDS.sort.one(st) }], ['SHUFFLE', st => KINDS.sort.shuffle(st)], ['ALGORITHM', st => { const k = Object.keys(ALGOS); st.algo = k[(k.indexOf(st.algo) + 1) % k.length]; KINDS.sort.shuffle(st) }]],
  change(st, k) { if (k === 'n') KINDS.sort.shuffle(st) },
  init(st, spec) { st.algo = ALGOS[spec.algo] ? spec.algo : 'bubble'; KINDS.sort.shuffle(st); st.play = true },
  shuffle(st) { const a = []; for (let i = 1; i <= st.p.n; i++) a.push(i); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]] } st.a = a; st.it = ALGOS[st.algo](a); st.cur = null; st.cmp = 0; st.sw = 0; st.done = false; st.acc = 0 },
  one(st) { if (st.done) return; const r = st.it.next(); if (r.done) { st.done = true; st.cur = null; st.play = false; return } st.cur = r.value; r.value[2] ? st.sw++ : st.cmp++ },
  step(st, dt) { if (!st.play) return; st.acc += dt * st.p.speed * 3; while (st.acc >= 1) { st.acc--; KINDS.sort.one(st) } },
  draw(st, px) {
    px.grid(); const n = st.a.length, bw = Math.floor((st.W - 24) / n), x0 = (st.W - bw * n) >> 1, base = st.H - 14, c = st.cur;
    st.a.forEach((v, i) => { const h = R(v / n * (st.H - 70)), on = c && (i === c[0] || i === c[1]); px.rect(x0 + i * bw + 1, base - h, bw - 2, h, st.done ? C.teal : on ? (c[2] ? C.coral : C.gold) : C.sky); if (bw >= 18) px.text(v, x0 + i * bw + bw / 2, base - h - 11, C.dim, 'c') });
    px.rect(8, base, st.W - 16, 2, C.dim); px.text(st.algo.toUpperCase() + ' SORT', 8, 8, C.gold); px.text('COMPARES ' + st.cmp + '  SWAPS ' + st.sw, 8, 20, C.dim); px.text(st.done ? 'SORTED' : c ? (c[2] ? 'SWAP' : 'COMPARE') : '', st.W - 8, 8, st.done ? C.teal : C.coral, 'r');
  }
};

KINDS.lever = {
  name: 'LEVER AND TURNING FORCE', hint: 'Drag the weights along the beam to balance it',
  controls: () => [{ k: 'm1', label: 'LEFT MASS kg', min: 1, max: 10, v: 4, step: 1 }, { k: 'm2', label: 'RIGHT MASS kg', min: 1, max: 10, v: 2, step: 1 }],
  init(st) { st.d1 = .4; st.d2 = .6; st.th = 0; st.om = 0; st.g = 0 },
  down(st, q) { st.g = q.x < st.W / 2 ? 1 : 2; KINDS.lever.drag(st, q) }, up(st) { st.g = 0 },
  drag(st, q) { const d = clamp(Math.abs(q.x - st.W / 2) / (st.W * .4), .1, 1); if (st.g === 1) st.d1 = d; else if (st.g === 2) st.d2 = d },
  step(st, dt) { const p = st.p, tq = (p.m2 * st.d2 - p.m1 * st.d1) * 9.8 * Math.cos(st.th), I = p.m1 * st.d1 ** 2 + p.m2 * st.d2 ** 2 + .5; st.om += (tq / I - 3 * st.om) * dt; st.th += st.om * dt; if (st.th > .3) { st.th = .3; st.om = 0 } if (st.th < -.3) { st.th = -.3; st.om = 0 } },
  draw(st, px) {
    px.grid(); const p = st.p, cx = st.W / 2, cy = st.H * .58, L = st.W * .4, c = Math.cos(st.th), s = Math.sin(st.th), at = d => [cx + d * L * c, cy + d * L * s];
    px.poly([[cx, cy + 2], [cx - 16, cy + 40], [cx + 16, cy + 40]], C.dim); px.rect(20, cy + 40, st.W - 40, 2, C.line);
    const A = at(-1), B = at(1); px.line(A[0], A[1], B[0], B[1], C.ink, 4); for (let i = -4; i <= 4; i++) { const q = at(i / 4); px.rect(q[0], q[1] + 3, 1, 4, C.dim) }
    const wt = (d, m, col) => { const q = at(d), w = 12 + m * 2; px.line(q[0], q[1], q[0], q[1] + 10, C.dim); px.box(q[0] - w / 2, q[1] + 10, w, w, col, C.dark); px.text(m, q[0], q[1] + 10 + w / 2 - 4, C.dark, 'c') };
    wt(-st.d1, p.m1, C.sky); wt(st.d2, p.m2, C.pink);
    const t1 = p.m1 * 9.8 * st.d1, t2 = p.m2 * 9.8 * st.d2; px.text('LEFT ' + f1(t1) + ' Nm', 8, 8, C.sky); px.text('RIGHT ' + f1(t2) + ' Nm', st.W - 8, 8, C.pink, 'r');
    px.text(Math.abs(t1 - t2) < .6 ? 'BALANCED' : t1 > t2 ? 'TIPS LEFT' : 'TIPS RIGHT', cx, 22, Math.abs(t1 - t2) < .6 ? C.teal : C.gold, 'c'); px.text('TURNING FORCE = WEIGHT x DISTANCE', cx, st.H - 14, C.line, 'c');
  }
};

KINDS.circuit = {
  name: 'CIRCUIT', hint: 'Change the battery and the resistors',
  controls: () => [{ k: 'V', label: 'BATTERY V', min: 1, max: 12, v: 6, step: 1 }, { k: 'r1', label: 'R1 ohm', min: 1, max: 20, v: 4, step: 1 }, { k: 'r2', label: 'R2 ohm', min: 1, max: 20, v: 8, step: 1 }],
  buttons: [['SERIES / PARALLEL', st => { st.par = !st.par }]],
  init(st, spec) { st.par = spec.mode === 'parallel'; st.d = 0 },
  step(st, dt) { st.d += dt },
  draw(st, px) {
    px.grid(); const p = st.p, x0 = 50, x1 = st.W - 40, y0 = 52, y1 = st.H - 26, ym = (y0 + y1) / 2, wire = (pts, I) => { let len = 0; const segs = []; for (let i = 0; i + 1 < pts.length; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push([pts[i], pts[i + 1], l]); len += l; px.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], C.dim, 2) } for (let k = 0; k < len / 14; k++) { let d = (k * 14 + st.d * I * 30) % len; for (const [a, b, l] of segs) { if (d <= l) { px.rect(a[0] + (b[0] - a[0]) * d / l - 1, a[1] + (b[1] - a[1]) * d / l - 1, 3, 3, C.gold); break } d -= l } } };
    const res = (x, y, name, r, vert) => { vert ? px.box(x - 7, y - 18, 14, 36, C.coral, C.dark) : px.box(x - 18, y - 7, 36, 14, C.coral, C.dark); px.tag(name + ' ' + r, x + (vert ? 34 : 0), y - (vert ? 4 : 22), C.coral) };
    let lines;
    if (!st.par) { const I = p.V / (p.r1 + p.r2); wire([[x0, y1], [x0, y0], [x1, y0], [x1, y1], [x0, y1]], I); res((x0 + x1) / 2 - 50, y0, 'R1', p.r1); res((x0 + x1) / 2 + 50, y0, 'R2', p.r2); lines = ['I ' + f1(I) + ' A', 'V1 ' + f1(I * p.r1) + ' V', 'V2 ' + f1(I * p.r2) + ' V', 'R ' + f1(p.r1 + p.r2) + ' ohm'] }
    else { const i1 = p.V / p.r1, i2 = p.V / p.r2, xm = (x0 + x1) / 2 + 20; wire([[x0, y1], [x0, y0], [xm, y0], [xm, y1], [x0, y1]], i1); wire([[x0, y1], [x0, y0], [x1, y0], [x1, y1], [x0, y1]], i2); res(xm, ym, 'R1', p.r1, true); res(x1, ym, 'R2', p.r2, true); lines = ['I ' + f1(i1 + i2) + ' A', 'I1 ' + f1(i1) + ' A', 'I2 ' + f1(i2) + ' A', 'R ' + f1(1 / (1 / p.r1 + 1 / p.r2)) + ' ohm'] }
    px.rect(x0 - 10, ym - 8, 20, 3, C.ink); px.rect(x0 - 5, ym + 4, 10, 3, C.ink); px.rect(x0 - 1, ym - 5, 3, 9, C.bg); px.tag(p.V + ' V', x0 - 30, ym - 4, C.ink);
    lines.forEach((s, i) => px.text(s, 8 + (i % 2) * (st.W / 2), 8 + (i >> 1) * 12, [C.gold, C.teal, C.sky, C.dim][i])); px.text(st.par ? 'PARALLEL' : 'SERIES', st.W - 8, st.H - 14, C.line, 'r');
  }
};

KINDS.vectors = {
  name: 'ADDING VECTORS', hint: 'Drag the tip of A or B',
  controls: () => [], init(st) { st.A = [70, -40]; st.B = [40, 50]; st.g = null },
  down(st, q) { const o = [st.W / 2 - 40, st.H / 2 + 10], dA = Math.hypot(q.x - o[0] - st.A[0], q.y - o[1] - st.A[1]), dB = Math.hypot(q.x - o[0] - st.B[0], q.y - o[1] - st.B[1]); st.g = dA <= dB ? st.A : st.B; KINDS.vectors.drag(st, q) },
  drag(st, q) { if (st.g) { st.g[0] = R(q.x - (st.W / 2 - 40)); st.g[1] = R(q.y - (st.H / 2 + 10)) } }, up(st) { st.g = null },
  draw(st, px) {
    px.grid(); const o = [st.W / 2 - 40, st.H / 2 + 10], { A, B } = st, S = [A[0] + B[0], A[1] + B[1]], m = v => f1(Math.hypot(v[0], v[1]) / 10);
    px.rect(8, o[1], st.W - 16, 1, C.line); px.rect(o[0], 8, 1, st.H - 16, C.line);
    px.line(o[0] + A[0], o[1] + A[1], o[0] + S[0], o[1] + S[1], C.pink, 1, 3); px.line(o[0] + B[0], o[1] + B[1], o[0] + S[0], o[1] + S[1], C.sky, 1, 3);
    px.line(o[0] + S[0], o[1], o[0] + S[0], o[1] + S[1], C.line, 1, 2); px.arrow(o[0], o[1], o[0] + S[0], o[1] + S[1], C.gold, 3); px.arrow(o[0], o[1], o[0] + A[0], o[1] + A[1], C.sky, 2); px.arrow(o[0], o[1], o[0] + B[0], o[1] + B[1], C.pink, 2);
    px.rect(o[0] + A[0] - 3, o[1] + A[1] - 3, 7, 7, C.sky); px.rect(o[0] + B[0] - 3, o[1] + B[1] - 3, 7, 7, C.pink);
    px.text('A ' + m(A), 8, 8, C.sky); px.text('B ' + m(B), 8, 20, C.pink); px.text('A+B ' + m(S), 8, 32, C.gold); px.text('ANGLE ' + R(Math.atan2(-S[1], S[0]) * 57.3) + ' deg', 8, 44, C.dim);
    px.text('ACROSS ' + f1(S[0] / 10) + '  UP ' + f1(-S[1] / 10), st.W - 8, 8, C.dim, 'r');
  }
};

KINDS.lens = {
  name: 'LENS AND IMAGE', hint: 'Drag the gold object left and right',
  controls: () => [{ k: 'f', label: 'FOCAL LENGTH', min: 20, max: 80, v: 45, step: 1 }, { k: 'u', label: 'OBJECT DISTANCE', min: 15, max: 200, v: 110, step: 1 }, { k: 'h', label: 'OBJECT HEIGHT', min: 8, max: 40, v: 24, step: 1 }],
  drag(st, q) { st.set('u', clamp(R(st.W / 2 - q.x), 15, 200)) }, down(st, q) { KINDS.lens.drag(st, q) },
  draw(st, px) {
    px.grid(); const { f, u, h } = st.p, cx = st.W / 2, cy = st.H / 2 + 6, real = Math.abs(u - f) > .5, v = real ? 1 / (1 / f - 1 / u) : 1e5, m = -v / u, ox = cx - u, ix = cx + v, ih = h * m;
    px.rect(6, cy, st.W - 12, 1, C.dim); px.line(cx, cy - 70, cx, cy + 70, C.sky, 3); px.poly([[cx, cy - 78], [cx - 6, cy - 68], [cx + 6, cy - 68]], C.sky); px.poly([[cx, cy + 78], [cx - 6, cy + 68], [cx + 6, cy + 68]], C.sky);
    [-2, -1, 1, 2].forEach(k => { px.rect(cx + k * f - 1, cy - 3, 3, 7, C.dim); px.text(Math.abs(k) === 1 ? 'F' : '2F', cx + k * f, cy + 8, C.dim, 'c') });
    px.arrow(ox, cy, ox, cy - h, C.gold, 3); const far = st.W;
    px.line(ox, cy - h, cx, cy - h, C.pink); px.line(cx, cy - h, cx + far, cy - h + far * h / f, C.pink); px.line(ox, cy - h, ox + far, cy - h + far * h / u, C.teal);
    if (u < f) { px.line(cx, cy - h, cx - far, cy - h - far * h / f, C.pink, 1, 2); px.line(ox, cy - h, ox - far, cy - h - far * h / u, C.teal, 1, 2) }
    if (Math.abs(ix - cx) < 2000) px.arrow(ix, cy, ix, cy - ih, C.violet, 3);
    px.tag('IMAGE DISTANCE ' + (Math.abs(v) > 9999 ? 'FAR AWAY' : f1(v)), 8, 8, C.violet, 'l'); px.tag('SIZE x' + f1(Math.abs(m)), 8, 22, C.gold, 'l'); px.tag(u > f ? 'REAL, UPSIDE DOWN' : 'VIRTUAL, UPRIGHT', st.W - 8, 8, C.teal, 'r');
  }
};

/* ---------- example library ---------- */
const N = (id, label, group, rows) => ({ id, label, group, rows }), Lk = (a, b, label) => ({ a, b, label });
const PRESETS = [
  { cat: 'CODED FOR A SUBJECT', title: 'Stack and queue', kind: 'code', caption: 'Push the same value into both, then pop: they give back different ones.', controls: [{ k: 'value', label: 'Value', min: 1, max: 9, value: 5, step: 1 }], buttons: ['PUSH', 'POP'], code: "let stack=[],queue=[],n=1,msg='';\nfunction init(){stack=[3,7];queue=[4,9];n=1}\nfunction button(b){const v=Math.round(p.value);\n if(b==='PUSH'){if(stack.length<6)stack.push(v);if(queue.length<6)queue.push(v);msg='ADDED '+v}\n if(b==='POP'){const a=stack.pop(),c=queue.shift();msg='STACK GAVE '+(a===undefined?'-':a)+', QUEUE GAVE '+(c===undefined?'-':c)}}\nfunction draw(px){px.grid(16);const cw=40,bx=W*.25,qx=W*.72,base=H-30;\n px.text('STACK',bx,10,C.gold,'c');px.text('LAST IN FIRST OUT',bx,22,C.dim,'c');\n px.text('QUEUE',qx,10,C.teal,'c');px.text('FIRST IN FIRST OUT',qx,22,C.dim,'c');\n px.rect(bx-cw/2-3,base-6*20,2,6*20+2,C.line);px.rect(bx+cw/2+1,base-6*20,2,6*20+2,C.line);px.rect(bx-cw/2-3,base+2,cw+6,2,C.line);\n stack.forEach((v,i)=>{px.box(bx-cw/2,base-(i+1)*20+2,cw,18,i===stack.length-1?C.gold:C.panel,C.dark);px.text(v,bx,base-(i+1)*20+7,i===stack.length-1?C.dark:C.ink,'c')});\n if(stack.length)px.arrow(bx+cw,base-stack.length*20+11,bx+cw/2+6,base-stack.length*20+11,C.gold);\n const qy=H*.5,qw=26,x0=qx-queue.length*qw/2;\n queue.forEach((v,i)=>{px.box(x0+i*qw,qy,qw-2,18,i===0?C.teal:C.panel,C.dark);px.text(v,x0+i*qw+qw/2-1,qy+5,i===0?C.dark:C.ink,'c')});\n if(queue.length){px.arrow(x0+qw/2,qy+38,x0+qw/2,qy+22,C.teal);px.text('OUT',x0+qw/2,qy+42,C.teal,'c')}\n px.tag(msg||'PUSH A VALUE, THEN POP',W/2,H-14,C.ink)}" },
  { cat: 'CODED FOR A SUBJECT', title: 'Supply and demand', kind: 'code', caption: 'Shift either line and watch the market price and quantity move.', controls: [{ k: 'demand', label: 'Demand', min: 40, max: 100, value: 80, step: 1 }, { k: 'supply', label: 'Supply', min: 0, max: 50, value: 15, step: 1 }], code: "function draw(px){px.grid(16);const L=40,B=H-28,w=W-60,h=H-50,X=q=>L+q/100*w,Y=v=>B-v/100*h;\n px.rect(L,B-h,1,h,C.dim);px.rect(L,B,w,1,C.dim);px.text('PRICE',4,6,C.dim);px.text('QUANTITY',W-8,B+8,C.dim,'r');\n const D=q=>p.demand-q*.8,S=q=>p.supply+q*.6;\n px.line(X(0),Y(clamp(D(0),0,100)),X(100),Y(clamp(D(100),0,100)),C.coral,2);px.line(X(0),Y(clamp(S(0),0,100)),X(100),Y(clamp(S(100),0,100)),C.sky,2);\n px.tag('DEMAND',X(84),Y(clamp(D(84),4,96))-12,C.coral);px.tag('SUPPLY',X(84),Y(clamp(S(84),4,96))-12,C.sky);\n const q=(p.demand-p.supply)/1.4,pr=D(q);\n if(q>0&&q<100){px.line(X(q),Y(pr),X(q),B,C.gold,1,2);px.line(L,Y(pr),X(q),Y(pr),C.gold,1,2);px.box(X(q)-3,Y(pr)-3,7,7,C.gold);px.tag('PRICE '+pr.toFixed(0)+'  QTY '+q.toFixed(0),W/2,4,C.gold)}\n else px.tag('NO TRADE AT THESE SETTINGS',W/2,4,C.gold)}" },
  { cat: 'FORCES', title: 'Block on a table', kind: 'fbd', scene: 'flat', caption: 'Push harder until friction gives way.' },
  { cat: 'FORCES', title: 'Block on a ramp', kind: 'fbd', scene: 'incline', caption: 'Tilt the ramp until the block slides.' },
  { cat: 'FORCES', title: 'Ice rink (no friction)', kind: 'fbd', scene: 'flat', mu: 0, push: 10, caption: 'With no friction any push keeps speeding it up.' },
  { cat: 'FORCES', title: 'Heavy crate up a steep hill', kind: 'fbd', scene: 'incline', mass: 15, angle: 40, mu: .5, push: 100, caption: 'Is 100 N enough to get it moving?' },
  { cat: 'FORCES', title: 'Adding two forces', kind: 'vectors', caption: 'The gold arrow is the single force that does the same job.' },
  { cat: 'FORCES', title: 'See-saw', kind: 'lever', caption: 'A small weight far out balances a big one close in.' },
  { cat: 'FORCES', title: 'Crowbar', kind: 'lever', m1: 10, m2: 1, caption: 'How far out must 1 kg sit to lift 10 kg?' },
  { cat: 'MOTION', title: 'Cannon', kind: 'projectile', caption: 'Which angle throws furthest?' },
  { cat: 'MOTION', title: 'Cliff throw', kind: 'projectile', h0: 15, angle: 20, caption: 'From a height, 45 degrees is no longer the best angle.' },
  { cat: 'MOTION', title: 'Moon golf', kind: 'projectile', g: 1.6, speed: 12, caption: 'Low gravity, long flight.' },
  { cat: 'MOTION', title: 'Speed-time graph', kind: 'plot', expr: 'u + a*x', xLabel: 'time s', yLabel: 'speed m/s', xMax: 10, area: true, params: [{ name: 'u', label: 'start speed', min: 0, max: 20, value: 4 }, { name: 'a', label: 'acceleration', min: -3, max: 5, value: 2, step: .1 }], caption: 'The slope is the acceleration and the shaded area is the distance.' },
  { cat: 'MOTION', title: 'Distance-time graph', kind: 'plot', expr: 'u*x + 0.5*a*x^2', xLabel: 'time s', yLabel: 'distance m', xMax: 10, params: [{ name: 'u', label: 'start speed', min: 0, max: 20, value: 2 }, { name: 'a', label: 'acceleration', min: -3, max: 5, value: 1.5, step: .1 }], caption: 'Here the slope is the speed.' },
  { cat: 'MOTION', title: 'Head-on crash', kind: 'collide', caption: 'Total momentum is the same before and after.' },
  { cat: 'MOTION', title: 'Sticky crash', kind: 'collide', e: 0, m1: 3, m2: 3, v1: 6, v2: 0, caption: 'They stick together. Where did the energy go?' },
  { cat: 'MOTION', title: 'Bowling ball hits a marble', kind: 'collide', m1: 10, m2: 1, v1: 4, v2: 0, caption: 'The light one shoots off at nearly twice the speed.' },
  { cat: 'MOTION', title: 'Planet and star', kind: 'orbit', caption: 'Throw planets at different speeds: circle, ellipse or crash.' },
  { cat: 'MOTION', title: 'Too slow to orbit', kind: 'orbit', v: .6, caption: 'Slower than circular speed gives a squashed ellipse.' },
  { cat: 'ENERGY AND WAVES', title: 'Pendulum', kind: 'pendulum', caption: 'Energy swaps between height and speed.' },
  { cat: 'ENERGY AND WAVES', title: 'Pendulum on the Moon', kind: 'pendulum', g: 1.6, caption: 'Weaker gravity, slower swing.' },
  { cat: 'ENERGY AND WAVES', title: 'Mass on a spring', kind: 'spring', caption: 'Stiffer spring or lighter mass: faster bounce.' },
  { cat: 'ENERGY AND WAVES', title: 'Car suspension', kind: 'spring', k: 60, mass: 6, damp: 1.4, caption: 'Damping kills the bounce.' },
  { cat: 'ENERGY AND WAVES', title: 'Waves adding up', kind: 'wave', caption: 'Shift one wave by half and they cancel.' },
  { cat: 'ENERGY AND WAVES', title: 'Beats', kind: 'wave', f1: 5, f2: 5.5, caption: 'Two close frequencies make a slow pulse.' },
  { cat: 'ENERGY AND WAVES', title: 'Gas in a box', kind: 'gas', caption: 'Halve the volume and the pressure doubles.' },
  { cat: 'ENERGY AND WAVES', title: 'Hot crowded gas', kind: 'gas', n: 70, temp: 9, caption: 'More and faster particles hit the walls harder.' },
  { cat: 'ELECTRICITY AND LIGHT', title: 'Series circuit', kind: 'circuit', caption: 'One path: the same current through both.' },
  { cat: 'ELECTRICITY AND LIGHT', title: 'Parallel circuit', kind: 'circuit', mode: 'parallel', caption: 'Two paths: the current splits.' },
  { cat: 'ELECTRICITY AND LIGHT', title: "Ohm's law graph", kind: 'plot', expr: 'x / R', xLabel: 'volts', yLabel: 'amps', xMax: 12, params: [{ name: 'R', label: 'resistance', min: 1, max: 20, value: 4 }], caption: 'Bigger resistance, flatter line.' },
  { cat: 'ELECTRICITY AND LIGHT', title: 'Magnifying glass', kind: 'lens', u: 30, f: 50, caption: 'Inside the focal length the image is upright and bigger.' },
  { cat: 'ELECTRICITY AND LIGHT', title: 'Camera lens', kind: 'lens', u: 160, f: 40, caption: 'A far object makes a small upside-down image.' },
  { cat: 'MATHS', title: 'Straight line', kind: 'plot', expr: 'm*x + c', xMin: -5, xMax: 5, yMin: -10, yMax: 10, params: [{ name: 'm', label: 'slope', min: -4, max: 4, value: 1, step: .1 }, { name: 'c', label: 'intercept', min: -8, max: 8, value: 0, step: .5 }], caption: 'm tilts the line, c slides it up and down.' },
  { cat: 'MATHS', title: 'Parabola', kind: 'plot', expr: 'a*x^2 + b*x + c', xMin: -5, xMax: 5, yMin: -10, yMax: 10, params: [{ name: 'a', min: -2, max: 2, value: 1, step: .1 }, { name: 'b', min: -5, max: 5, value: 0, step: .5 }, { name: 'c', min: -8, max: 8, value: -4, step: .5 }], caption: 'Watch where it crosses zero.' },
  { cat: 'MATHS', title: 'Sine wave', kind: 'plot', expr: 'A*sin(k*x + s)', xMin: 0, xMax: 12.57, yMin: -3, yMax: 3, params: [{ name: 'A', label: 'height', min: 0, max: 3, value: 1, step: .1 }, { name: 'k', label: 'squeeze', min: .2, max: 4, value: 1, step: .1 }, { name: 's', label: 'shift', min: 0, max: 6.28, value: 0, step: .1 }], caption: 'Height, squeeze and shift.' },
  { cat: 'MATHS', title: 'Growth and decay', kind: 'plot', expr: 'A*exp(r*x)', xMax: 10, area: true, params: [{ name: 'A', label: 'start', min: 1, max: 10, value: 2 }, { name: 'r', label: 'rate', min: -1, max: .5, value: .25, step: .05 }], caption: 'A negative rate decays, a positive one explodes.' },
  { cat: 'MATHS', title: 'Inverse square law', kind: 'plot', expr: 'k / x^2', xMin: .5, xMax: 6, yMin: 0, yMax: 40, params: [{ name: 'k', label: 'strength', min: 1, max: 40, value: 10 }], caption: 'Double the distance, a quarter of the strength.' },
  { cat: 'COMPUTING', title: 'Bubble sort', kind: 'sort', algo: 'bubble', caption: 'Big values bubble to the right.' },
  { cat: 'COMPUTING', title: 'Selection sort', kind: 'sort', algo: 'selection', caption: 'Find the smallest, put it at the front, repeat.' },
  { cat: 'COMPUTING', title: 'Insertion sort', kind: 'sort', algo: 'insertion', caption: 'Like sorting a hand of cards.' },
  { cat: 'COMPUTING', title: 'Anatomy of a class', kind: 'graph', caption: 'A class bundles data with the methods that use it.', nodes: [N('c', 'class Dog', 0, ['name: String', 'age: int']), N('k', 'constructor', 1, ['Dog(n, a)']), N('m', 'methods', 2, ['bark()', 'getAge()']), N('o1', 'object rex', 3, ['name "Rex"', 'age 3']), N('o2', 'object fido', 3, ['name "Fido"', 'age 7']), N('s', 'static count', 4, ['shared by all'])], links: [Lk('c', 'k', 'has'), Lk('c', 'm', 'has'), Lk('k', 'o1', 'builds'), Lk('k', 'o2', 'builds'), Lk('c', 's', 'owns')] },
  { cat: 'COMPUTING', title: 'References and objects', kind: 'graph', caption: 'Two variables can point at the same object.', nodes: [N('a', 'var a', 0), N('b', 'var b', 0), N('c', 'var c', 0), N('x', 'Dog object', 3, ['name "Rex"']), N('y', 'Dog object', 3, ['name "Fido"']), N('n', 'null', 4)], links: [Lk('a', 'x', 'refers'), Lk('b', 'x', 'refers'), Lk('c', 'y', 'refers')] },
  { cat: 'COMPUTING', title: 'Data structures', kind: 'graph', caption: 'Pick the structure that fits the job.', nodes: [N('l', 'Array', 0, ['index O(1)', 'insert O(n)']), N('ll', 'Linked list', 0, ['index O(n)', 'insert O(1)']), N('s', 'Stack', 1, ['last in', 'first out']), N('q', 'Queue', 1, ['first in', 'first out']), N('h', 'Hash map', 2, ['lookup O(1)']), N('t', 'Tree', 2, ['search O(log n)'])], links: [Lk('l', 's', 'can build'), Lk('ll', 'q', 'can build'), Lk('l', 'h', 'backs'), Lk('ll', 't', 'generalises')] },
  { cat: 'CONCEPT MAPS', title: "Newton's three laws", kind: 'graph', caption: 'Throw the cards around.', nodes: [N('f', 'Force', 4, ['push or pull', 'unit N']), N('1', '1st law', 0, ['no net force', 'no change']), N('2', '2nd law', 1, ['F = m a']), N('3', '3rd law', 2, ['equal and', 'opposite pairs']), N('m', 'Mass', 3, ['resists change']), N('a', 'Acceleration', 3, ['change of v'])], links: [Lk('f', '1'), Lk('f', '2'), Lk('f', '3'), Lk('2', 'm'), Lk('2', 'a'), Lk('1', 'm', 'inertia')] },
  { cat: 'CONCEPT MAPS', title: 'Energy stores', kind: 'graph', caption: 'Energy moves between stores; the total stays the same.', nodes: [N('k', 'Kinetic', 0, ['1/2 m v v']), N('g', 'Gravitational', 1, ['m g h']), N('e', 'Elastic', 2, ['1/2 k x x']), N('t', 'Thermal', 4, ['heat']), N('c', 'Chemical', 3, ['fuel, food']), N('w', 'Work done', 5, ['F x distance'])], links: [Lk('g', 'k', 'falling'), Lk('e', 'k', 'release'), Lk('k', 't', 'friction'), Lk('c', 'k', 'engine'), Lk('w', 'k'), Lk('w', 'g', 'lifting')] },
  { cat: 'CONCEPT MAPS', title: 'Parts of a cell', kind: 'graph', caption: 'Each part has a job.', nodes: [N('n', 'Nucleus', 0, ['holds DNA']), N('m', 'Mitochondria', 1, ['release energy']), N('r', 'Ribosome', 2, ['builds protein']), N('c', 'Membrane', 3, ['controls entry']), N('y', 'Cytoplasm', 4, ['reactions here']), N('p', 'Chloroplast', 5, ['plants only'])], links: [Lk('n', 'r', 'instructs'), Lk('m', 'y', 'in'), Lk('r', 'y', 'in'), Lk('c', 'y', 'surrounds'), Lk('p', 'm', 'feeds')] },
  { cat: 'CONCEPT MAPS', title: 'States of matter', kind: 'graph', gravSeed: 1, caption: 'Turn gravity up and watch them settle.', nodes: [N('s', 'Solid', 0, ['fixed shape', 'vibrating']), N('l', 'Liquid', 1, ['flows', 'fixed volume']), N('g', 'Gas', 2, ['fills space', 'fast, far apart'])], links: [Lk('s', 'l', 'melt'), Lk('l', 'g', 'boil'), Lk('g', 's', 'deposit')] }
];

/* ---------- code: a diagram the AI wrote as a program ----------
   The program never runs in the page. It runs in a worker with no DOM, no bridge to the app and no network,
   and only sends back a list of drawing commands, which are checked and then drawn here with the pixel kit.
   A program that hangs is stopped after two seconds. */
const PXCMD = ['rect', 'clear', 'grid', 'line', 'poly', 'arrow', 'disc', 'box', 'text', 'tag', 'zig'];
const WORKER_SRC = `'use strict';
for (const k of ['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','indexedDB','caches','BroadcastChannel','Worker','SharedWorker','WebTransport','RTCPeerConnection']) { try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }) } catch (e) {} }
const __post = self.postMessage.bind(self); let __api = null, __cmds = [], __p = {}, __in = { ptr: null, down: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a);
const px = {}; ${JSON.stringify(PXCMD)}.forEach(n => px[n] = (...a) => { if (__cmds.length < 2500) __cmds.push([n, ...a]) });
const __nice = r => { const q = Math.pow(10, Math.floor(Math.log10(r))), m = r / q; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * q };
const __plane = (W, H, C) => (x0, x1, y0, y1, bx, by, bw, bh) => { if (bx == null) { bx = 34; by = 6; bw = W - 42; bh = H - 26 }
  const X = x => bx + (x - x0) / (x1 - x0) * bw, Y = y => by + bh - (y - y0) / (y1 - y0) * bh, lab = v => String(+v.toPrecision(4));
  return { X, Y, x: s => x0 + (s - bx) / bw * (x1 - x0), y: s => y0 + (by + bh - s) / bh * (y1 - y0),
    axes(c) { const sx = __nice((x1 - x0) / bw * 48), sy = __nice((y1 - y0) / bh * 32);
      for (let k = Math.ceil(x0 / sx); k * sx <= x1 + 1e-9; k++) { px.rect(X(k * sx), by, 1, bh, C.grid); px.text(lab(k * sx), X(k * sx), by + bh + 4, C.dim, 'c') }
      for (let k = Math.ceil(y0 / sy); k * sy <= y1 + 1e-9; k++) { px.rect(bx, Y(k * sy), bw, 1, C.grid); px.text(lab(k * sy), bx - 3, Y(k * sy) - 3, C.dim, 'r') }
      if (y0 <= 0 && y1 >= 0) px.rect(bx, Y(0), bw, 1, c || C.dim); if (x0 <= 0 && x1 >= 0) px.rect(X(0), by, 1, bh, c || C.dim) },
    plot(f, c, t) {   // the curve is cut exactly where it leaves the box, never bent along the edge; a jump (an asymptote) is left as a gap
      const top = by, bot = by + bh, val = x => { const y = f(x); return typeof y === 'number' && isFinite(y) ? y : null }; let pv = null, ps = 0;
      for (let s = 0; s <= bw; s += 1) { const v = val(x0 + s / bw * (x1 - x0));
        if (pv !== null && v !== null) { let ax = bx + ps, ay = Y(pv), cx = bx + s, cy = Y(v), ok = !((ay < top && cy < top) || (ay > bot && cy > bot));
          if (ok && Math.abs(cy - ay) > bh / 2) { const m = val(x0 + (s - .5) / bw * (x1 - x0)); ok = m !== null && m >= Math.min(pv, v) && m <= Math.max(pv, v) }
          if (ok) { const cut = (e) => { const k = (e - ay) / (cy - ay); return ax + (cx - ax) * k };
            if (ay < top) { ax = cut(top); ay = top } else if (ay > bot) { ax = cut(bot); ay = bot }
            if (cy < top) { cx = cut(top); cy = top } else if (cy > bot) { cx = cut(bot); cy = bot }
            px.line(ax, ay, cx, cy, c || C.gold, t || 2) } }
        pv = v; ps = s } },
    dot(x, y, c, label) { px.disc(X(x), Y(y), 3, c || C.ink); if (label != null) px.tag(String(label), X(x), Y(y) - 14, c || C.ink) } } };
const __view3 = (yaw, pitch, scale, cx, cy) => { const cw = Math.cos(yaw), sw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch); return (x, y, z) => { const xr = x * cw - y * sw, yr = x * sw + y * cw; return [cx + xr * scale, cy + (yr * sp - z * cp) * scale, yr * cp + z * sp] } };
self.onmessage = e => { const m = e.data; try {
  if (m.t === 'init') { px.W = m.W; px.H = m.H; __p = m.p;
    __api = (new Function('W', 'H', 'C', 'p', 'input', 'clamp', 'lerp', 'rnd', 'plane', 'view3', 'self', 'globalThis', 'postMessage', '"use strict";' + m.code + '\\n;return {' + ['init', 'step', 'draw', 'down', 'drag', 'up', 'button'].map(n => n + ':typeof ' + n + '==="function"?' + n + ':null').join(',') + '}'))(m.W, m.H, m.C, __p, __in, clamp, lerp, rnd, __plane(m.W, m.H, m.C), __view3);
    if (!__api.draw) throw new Error('the program has no draw function'); if (__api.init) __api.init(); __post({ t: 'ready' }) }
  else if (m.t === 'tick' && __api) { Object.assign(__p, m.p); __in.ptr = m.ptr; __in.down = m.down;
    for (const ev of m.ev) { const f = __api[ev[0]]; if (f) f(ev[1]) } if (__api.step) __api.step(m.dt); __cmds = []; __api.draw(px); __post({ t: 'frame', cmds: __cmds }) }
} catch (err) { __post({ t: 'error', msg: String(err && err.message || err).slice(0, 200) }) } };`;
const RESERVED = ['kind', 'title', 'caption', 'code', 'controls', 'buttons', 'cat'];
const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function cleanArg(a, depth) {   // numbers finite and bounded, strings short, arrays small; anything else is dropped
  if (typeof a === 'number') return isFinite(a) ? clamp(a, -2000, 2000) : null;
  if (typeof a === 'string') return a.slice(0, 80);
  if (a === undefined || a === null) return undefined;
  if (Array.isArray(a) && depth < 2 && a.length <= 64) { const o = a.map(x => cleanArg(x, depth + 1)); return o.some(x => x === null || x === undefined) ? null : o }
  return null;
}
function cleanCmds(list) {
  const out = []; if (!Array.isArray(list)) return out;
  for (const c of list.slice(0, 2500)) { if (!Array.isArray(c) || !PXCMD.includes(c[0]) || c.length > 9) continue; const a = c.slice(1).map(x => cleanArg(x, 0)); if (a.some(x => x === null)) continue; if (c[0] === 'disc') a[2] = clamp(a[2] || 0, 0, 300); out.push([c[0], a]) }
  return out;
}
KINDS.code = {
  name: 'Coded diagram', hint: 'Written for this topic: drag, click and slide',
  controls(spec) { const seen = {}; return (Array.isArray(spec.controls) ? spec.controls : []).filter(c => c && typeof c.k === 'string' && /^[A-Za-z_]\w{0,15}$/.test(c.k) && !RESERVED.includes(c.k) && !seen[c.k] && (seen[c.k] = 1)).slice(0, 5).map(c => {
    const min = num(c.min, 0, -1e6, 1e6), max = Math.max(min + 1e-6, num(c.max, min + 10, -1e6, 1e6)), r = max - min, step = typeof c.step === 'number' && c.step > 0 && c.step <= r ? c.step : r >= 20 ? 1 : r >= 2 ? .1 : .01;
    return { k: c.k, label: escH(String(c.label || c.k).slice(0, 18)), min, max, v: num(c.value, min, min, max), step } }) },
  buttons(spec) { return (Array.isArray(spec.buttons) ? spec.buttons : []).filter(b => typeof b === 'string' && b.trim()).slice(0, 3).map(b => [b.slice(0, 12).toUpperCase(), st => { st.ev.push(['button', b]) }]).concat([['RESTART', st => { st.tries = 0; KINDS.code.start(st) }]]) },
  start(st) {
    const K = KINDS.code; K.destroy(st); st.cmds = []; st.ev = []; st.wait = false; st.ready = false; st.err = null; st.acc = 0; st.sent = performance.now();
    KINDS.code.controls(st.spec).forEach(d => { if (st.p[d.k] === undefined) st.p[d.k] = d.v });
    try {
      st.url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })); const w = st.w = new Worker(st.url);
      w.onmessage = e => { if (st.w !== w) return; const m = e.data || {}; if (m.t === 'ready') st.ready = true; else if (m.t === 'frame') { st.cmds = cleanCmds(m.cmds); st.wait = false } else if (m.t === 'error') { st.err = String(m.msg || 'error'); st.wait = false } };
      w.onerror = e => { if (st.w === w) st.err = String(e.message || 'the program failed to start') };
      w.postMessage({ t: 'init', code: String(st.spec.code), W: st.W, H: st.H, C, p: { ...st.p } });
    } catch (e) { st.err = 'Coded diagrams cannot run here.' }
  },
  init(st, spec) { st.spec = spec; st.tries = 0; KINDS.code.start(st) },
  destroy(st) { if (st.w) { st.w.terminate(); st.w = null } if (st.url) { URL.revokeObjectURL(st.url); st.url = null } },
  step(st, dt) {
    if (st.err || !st.w) return; const now = performance.now(); st.acc = Math.min(.1, st.acc + dt);
    if (!st.ready) { if (now - st.sent > 2500) { if (st.tries < 2) { st.tries++; KINDS.code.start(st) } else { KINDS.code.destroy(st); st.err = 'The diagram did not start.' } } return }
    if (st.wait) { if (now - st.sent > 2000) { KINDS.code.destroy(st); st.err = 'The diagram stopped responding.' } return }
    const ev = st.ev.splice(0, 20); st.wait = true; st.sent = now;
    st.w.postMessage({ t: 'tick', dt: st.acc, p: { ...st.p }, ptr: st.ptr ? { x: st.ptr.x, y: st.ptr.y } : null, down: !!st.down, ev }); st.acc = 0;
  },
  down(st, q) { st.ev.push(['down', { x: q.x, y: q.y }]) }, up(st, q) { st.ev.push(['up', { x: q.x, y: q.y }]) },
  drag(st, q) { const l = st.ev[st.ev.length - 1]; if (l && l[0] === 'drag') l[1] = { x: q.x, y: q.y }; else st.ev.push(['drag', { x: q.x, y: q.y }]) },
  draw(st, px) {
    if (st.err) { px.text('THIS DIAGRAM HIT AN ERROR', st.W / 2, st.H / 2 - 24, C.coral, 'c'); const m = st.err.toUpperCase(), n = Math.max(10, Math.floor((st.W - 16) / 8)); for (let i = 0; i < 3 && i * n < m.length; i++) px.text(m.slice(i * n, i * n + n), 8, st.H / 2 - 6 + i * 12, C.dim); px.text('PRESS RESTART TO TRY AGAIN', st.W / 2, st.H - 20, C.gold, 'c'); return }
    if (!st.ready && !st.cmds.length) return px.text('STARTING...', st.W / 2, st.H / 2, C.dim, 'c');
    for (const [n, a] of st.cmds) { try { px[n](...a) } catch (e) { } }
  }
};

/* ---------- checking a spec (used on AI-written diagrams) ---------- */
function validate(spec) {
  if (!spec || !KINDS[spec.kind]) return false;
  if (spec.kind === 'code') { if (typeof spec.code !== 'string' || spec.code.length < 20 || spec.code.length > 24000 || !/\bdraw\b/.test(spec.code)) return false; try { new Function(spec.code); return true } catch (e) { return false } }
  if (KINDS[spec.kind].valid) return !!KINDS[spec.kind].valid(spec);
  if (spec.kind === 'graph') return Array.isArray(spec.nodes) && spec.nodes.length >= 2 && spec.nodes.every(n => n && (n.label != null || n.id != null));
  if (spec.kind === 'plot') { const ps = plotParams(spec), fn = compile(spec.expr, ps.map(q => q.name)); if (!fn) return false; const p = {}; ps.forEach(q => p[q.name] = num(q.value, 1, -1e6, 1e6)); try { let ok = 0; for (let i = 0; i <= 10; i++) { const y = fn(num(spec.xMin, 0, -1e6, 1e6) + i / 10 * (num(spec.xMax, 10, -1e6, 1e6) - num(spec.xMin, 0, -1e6, 1e6)), p); if (typeof y === 'number' && isFinite(y)) ok++ } return ok >= 6 } catch (e) { return false } }
  return true;
}

/* ---------- mounting ---------- */
function mount(el, spec, opt) {
  const K = KINDS[spec && spec.kind];
  if (!K) { el.textContent = 'This diagram type is not available.'; return { destroy() { }, tick() { } } }
  const avail = Math.max(320, el.clientWidth || 960), big = opt && opt.w && opt.h, s = big ? opt.scale || 2 : avail >= 1440 ? 3 : avail >= 640 ? 2 : 1, W = big ? Math.max(160, Math.floor(opt.w / s)) : Math.min(480, Math.floor(avail / s)), H = big ? Math.max(100, Math.floor(opt.h / s)) : K.height ? K.height(spec, W) : Math.round(W * .5625);
  el.innerHTML = `<div class="sbx" style="width:${W * s}px"><canvas width="${W}" height="${H}" style="width:${W * s}px;height:${H * s}px" aria-label="${K.name} sandbox"></canvas><div class="sbx-hint">${K.hint || ''}</div><div class="sbx-ctl"></div><div class="sbx-btn"></div></div>`;
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d'), st = { W, H, p: {}, t: 0, ptr: null, ctx, zoom: s, boxW: W * s, boxH: H * s }, inputs = {}; let px = PX(ctx, W, H);
  // zoom = how many screen pixels one art pixel takes; changing it changes the canvas resolution, so everything stays crisp pixel art
  st.setZoom = z => { z = clamp(Math.round(z), 1, 4); st.zoom = z; st.W = Math.floor(st.boxW / z); st.H = Math.floor(st.boxH / z); cv.width = st.W; cv.height = st.H; cv.style.width = st.W * z + 'px'; cv.style.height = st.H * z + 'px'; px = PX(ctx, st.W, st.H); st.dirty = true };
  const defs = K.controls ? K.controls(spec) : [], ctl = el.querySelector('.sbx-ctl'), dec = d => (String(d.step).split('.')[1] || '').length;
  st.set = (k, v) => { const d = defs.find(d => d.k === k); if (!d) return; v = clamp(v, d.min, d.max); st.p[k] = v; inputs[k].value = v; inputs[k].previousElementSibling.lastChild.textContent = (+v).toFixed(Math.min(3, dec(d))); if (K.change) K.change(st, k) };
  defs.forEach(d => {
    st.p[d.k] = num(spec[d.k], d.v, d.min, d.max);
    const lab = document.createElement('label'); lab.className = 'sbx-s'; lab.innerHTML = `<span>${d.label} <b></b></span><input type="range" min="${d.min}" max="${d.max}" step="${d.step || 1}">`;
    const inp = lab.querySelector('input'); inputs[d.k] = inp; inp.value = st.p[d.k]; lab.querySelector('b').textContent = (+st.p[d.k]).toFixed(Math.min(3, dec(d)));
    inp.oninput = () => st.set(d.k, +inp.value); ctl.appendChild(lab);
  });
  (typeof K.buttons === 'function' ? K.buttons(spec) : K.buttons || []).forEach(([label, fn]) => { const b = document.createElement('button'); b.className = 'btn sm ghost'; b.textContent = label; b.onclick = () => fn(st); el.querySelector('.sbx-btn').appendChild(b) });
  if (K.init) K.init(st, spec);
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * st.W, y: (e.clientY - r.top) / r.height * st.H } };
  if (K.wheel) cv.addEventListener('wheel', e => { e.preventDefault(); K.wheel(st, e.deltaY) }, { passive: false });
  cv.onpointerdown = e => { try { cv.setPointerCapture(e.pointerId) } catch (x) { } st.ptr = pos(e); st.down = true; if (K.down) K.down(st, st.ptr) };
  cv.onpointermove = e => { st.ptr = pos(e); if (st.down && K.drag) K.drag(st, st.ptr) };
  cv.onpointerup = cv.onpointercancel = e => { st.ptr = pos(e); st.down = false; if (K.up) K.up(st, st.ptr) };
  cv.onpointerleave = () => { if (!st.down) st.ptr = null };
  let alive = true, last = performance.now(), raf = 0, sig = null;
  const frame = dt => { st.t += dt; if (K.step) K.step(st, dt); if (K.sig) { const s = K.sig(st); if (s === sig && !st.dirty) return; sig = s; st.dirty = false } px.clear(); K.draw(st, px) };
  const loop = now => { if (!alive) return; if (!cv.isConnected) { alive = false; if (K.destroy) K.destroy(st); return } frame(Math.min(.05, Math.max(.001, (now - last) / 1000))); last = now; raf = requestAnimationFrame(loop) };
  frame(.016); raf = requestAnimationFrame(loop);
  return { st, destroy() { alive = false; cancelAnimationFrame(raf); if (K.destroy) K.destroy(st) }, tick(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) frame(dt) }, canvas: cv };
}

window.Sandbox = { mount, validate, KINDS, PRESETS, PX, C };
})();
