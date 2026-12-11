/* Maths Lab: a maths engine and three more sandbox kinds (curves, surface, geo), plus a pop-up lab with a
   grapher, a 3D grapher, a geometry board and a calculator. Everything draws through the pixel sandbox,
   and every diagram is plain data, so the AI can write one for a topic and the student can build one by hand.
   Loaded after sandbox.js and before study.js. */
(() => {
'use strict';
const { KINDS, PRESETS, PX, C } = window.Sandbox;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = Math.round;
const num = (v, d, a = -1e9, b = 1e9) => clamp(typeof v === 'number' && isFinite(v) ? v : d, a, b);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PAL = [C.gold, C.sky, C.pink, C.teal, C.coral, C.violet];
const fmt = v => !isFinite(v) ? '?' : Math.abs(v) < 1e-9 ? '0' : (Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3) ? v.toExponential(2) : String(+v.toPrecision(4));

/* =====================================================================================
   1. The expression engine: text -> tree -> a fast function. No eval, so AI-written maths is safe.
   ===================================================================================== */
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function gamma(z) { if (z < .5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z)); z -= 1; let x = LG[0]; for (let i = 1; i < 9; i++) x += LG[i] / (z + i); const t = z + 7.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, z + .5) * Math.exp(-t) * x }
const fact = x => { if (Number.isInteger(x) && x >= 0 && x <= 170) { let r = 1; for (let i = 2; i <= x; i++) r *= i; return r } return gamma(x + 1) };
const gcd = (a, b) => { a = Math.abs(R(a)); b = Math.abs(R(b)); while (b) [a, b] = [b, a % b]; return a };
const powr = (x, y) => { const r = Math.pow(x, y); if (r === r || !(x < 0)) return r; for (const q of [3, 5, 7, 9, 11]) { const p = y * q; if (Math.abs(p - R(p)) < 1e-9) return (R(p) % 2 ? -1 : 1) * Math.pow(-x, y) } return NaN };   // (-8)^(1/3) = -2
// functions of single numbers; given a list they work on every entry
const BUILT = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x), cot: x => 1 / Math.tan(x), sech: x => 1 / Math.cosh(x), csch: x => 1 / Math.sinh(x), coth: x => 1 / Math.tanh(x),
  asec: x => Math.acos(1 / x), acsc: x => Math.asin(1 / x), acot: x => Math.PI / 2 - Math.atan(x),
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log2: Math.log2, log: (x, b) => b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b),
  floor: Math.floor, ceil: Math.ceil, round: (x, d = 0) => { const k = Math.pow(10, d); return Math.round(x * k) / k }, sign: Math.sign, hypot: Math.hypot, atan2: Math.atan2,
  mod: (a, b) => a - b * Math.floor(a / b), root: (x, n = 2) => powr(x, 1 / n), nthroot: (x, n = 2) => powr(x, 1 / n), gcd, lcm: (a, b) => Math.abs(R(a) * R(b)) / (gcd(a, b) || 1),
  nCr: (n, r) => fact(n) / (fact(r) * fact(n - r)), nPr: (n, r) => fact(n) / fact(n - r), fact, gamma
};
// functions of whole lists: statistics and list tools
const isL = Array.isArray, flat = a => [].concat(...a.map(v => isL(v) ? v : [v])).filter(v => typeof v === 'number'), sorted = l => l.slice().sort((a, b) => a - b), mean = l => l.reduce((a, b) => a + b, 0) / l.length;
const quant = (l, p) => { const s = sorted(l), k = (s.length - 1) * p, lo = Math.floor(k), hi = Math.ceil(k); return s[lo] + (s[hi] - s[lo]) * (k - lo) };
const vari = (l, pop) => { const m = mean(l); return l.reduce((a, b) => a + (b - m) * (b - m), 0) / (l.length - (pop ? 0 : 1)) };
const covar = (a, b, pop) => { a = flat([a]); b = flat([b]); const n = Math.min(a.length, b.length), ma = mean(a.slice(0, n)), mb = mean(b.slice(0, n)); let s = 0; for (let i = 0; i < n; i++) s += (a[i] - ma) * (b[i] - mb); return s / (n - (pop ? 0 : 1)) };
const AGG = {
  mean: (...a) => mean(flat(a)), median: (...a) => quant(flat(a), .5), total: (...a) => flat(a).reduce((x, y) => x + y, 0), length: l => isL(l) ? l.length : NaN, count: l => isL(l) ? l.length : NaN,
  min: (...a) => Math.min(...flat(a)), max: (...a) => Math.max(...flat(a)),
  stdev: (...a) => Math.sqrt(vari(flat(a))), stdevp: (...a) => Math.sqrt(vari(flat(a), 1)), var: (...a) => vari(flat(a)), varp: (...a) => vari(flat(a), 1), mad: (...a) => { const l = flat(a), m = mean(l); return mean(l.map(x => Math.abs(x - m))) },
  quantile: (l, p) => quant(flat([l]), p),
  quartile: (l, q) => { const s = sorted(flat([l])), n = s.length, h = Math.floor(n / 2); q = R(q); return q <= 0 ? s[0] : q >= 4 ? s[n - 1] : q === 2 ? quant(s, .5) : quant(q === 1 ? s.slice(0, h) : s.slice(n - h), .5) },
  sort: l => sorted(flat([l])), unique: l => [...new Set(flat([l]))], join: (...a) => flat(a), repeat: (l, n) => { const o = []; for (let i = 0; i < Math.min(R(n), 1000); i++) o.push(...flat([l])); return o },
  cov: (a, b) => covar(a, b), covp: (a, b) => covar(a, b, 1), corr: (a, b) => covar(a, b) / Math.sqrt(covar(a, a) * covar(b, b))
};
const TRIG = ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'], ATRIG = ['asin', 'acos', 'atan', 'asec', 'acsc', 'acot'];
const ALIAS = { arcsin: 'asin', arccos: 'acos', arctan: 'atan', arcsec: 'asec', arccsc: 'acsc', arccot: 'acot', arcsinh: 'asinh', arccosh: 'acosh', arctanh: 'atanh', arsinh: 'asinh', arcosh: 'acosh', artanh: 'atanh', cosec: 'csc', lg: 'log', stddev: 'stdev', stddevp: 'stdevp', variance: 'var', signum: 'sign' };
const CONSTS = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2, inf: Infinity, infty: Infinity };
const FORMS = ['sum', 'prod', 'int'], CMP = ['<', '>', '<=', '>=', '='];
const KN0 = { names: new Set(), fns: new Set() };
const isName = (w, kn) => !!(BUILT[w] || AGG[w] || ALIAS[w] || w in CONSTS || FORMS.includes(w) || w === 'theta' || kn.names.has(w) || kn.fns.has(w));
function liftN(f, vals) {   // run a number function over lists, entry by entry
  let n = -1; for (const v of vals) { if (isL(v)) n = n < 0 ? v.length : Math.min(n, v.length); else if (typeof v !== 'number') return NaN }
  if (n < 0) return f(...vals); const out = new Array(n); for (let i = 0; i < n; i++) out[i] = f(...vals.map(v => isL(v) ? v[i] : v)); return out;
}

/* Text copied out of a LaTeX editor (\frac{a}{b}, \sqrt{x}, x^{2}, \sum_{n=1}^{10}, \left( ... ) is turned into plain typing first. */
function delatex(src) {
  let s = String(src); if (!/\\|[\^_]\{/.test(s)) return s;
  s = s.replace(/\\left|\\right/g, '').replace(/\\\{/g, '{').replace(/\\\}/g, '}').replace(/\\[ ,;!]/g, ' ').replace(/\\cdot|\\times/g, '*').replace(/\\div/g, '/').replace(/\\leq?(?![a-z])/g, '<=').replace(/\\geq?(?![a-z])/g, '>=').replace(/\\lt(?![a-z])/g, '<').replace(/\\gt(?![a-z])/g, '>').replace(/\\operatorname\{([A-Za-z]+)\}/g, ' $1').replace(/\\frac\{d\}\{d([A-Za-z])\}/g, ' d/d$1 ');
  const grp = i => { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && !--d) return [s.slice(i + 1, j), j + 1] } return [s.slice(i + 1), s.length] };
  for (let guard = 0; guard < 200; guard++) { let m;
    if ((m = /\\frac\s*\{/.exec(s))) { const a = grp(m.index + m[0].length - 1), b = s[a[1]] === '{' ? grp(a[1]) : ['1', a[1]]; s = s.slice(0, m.index) + '((' + a[0] + ')/(' + b[0] + '))' + s.slice(b[1]); continue }
    if ((m = /\\sqrt\s*\[([^\]]*)\]\s*\{/.exec(s))) { const a = grp(m.index + m[0].length - 1); s = s.slice(0, m.index) + 'nthroot(' + a[0] + ',' + m[1] + ')' + s.slice(a[1]); continue }
    if ((m = /\\sqrt\s*\{/.exec(s))) { const a = grp(m.index + m[0].length - 1); s = s.slice(0, m.index) + 'sqrt(' + a[0] + ')' + s.slice(a[1]); continue }
    if ((m = /\\(sum|prod)_\{\s*([A-Za-z])\s*=/.exec(s))) { const a = grp(m.index + m[1].length + 2), b = s[a[1]] === '^' && s[a[1] + 1] === '{' ? grp(a[1] + 1) : null; if (!b) break; s = s.slice(0, m.index) + ' ' + m[1] + '(' + m[2] + ',' + a[0].slice(a[0].indexOf('=') + 1) + ',' + b[0] + ')' + s.slice(b[1]); continue }
    if ((m = /\\int_\{/.exec(s))) { const a = grp(m.index + 5), b = s[a[1]] === '^' && s[a[1] + 1] === '{' ? grp(a[1] + 1) : null; if (!b) break; const rest = s.slice(b[1]), d = /d([A-Za-z])(?![A-Za-z])(?!.*d[A-Za-z](?![A-Za-z]))/.exec(rest); if (!d) break; s = s.slice(0, m.index) + ' int(' + d[1] + ',' + a[0] + ',' + b[0] + ',(' + rest.slice(0, d.index) + '))' + rest.slice(d.index + 2); continue }
    if ((m = /\^\{/.exec(s))) { const a = grp(m.index + 1); s = s.slice(0, m.index) + '^(' + a[0] + ')' + s.slice(a[1]); continue }
    if ((m = /_\{/.exec(s))) { const a = grp(m.index + 1); s = s.slice(0, m.index) + '_' + a[0].replace(/\W/g, '') + ' ' + s.slice(a[1]); continue }
    break }
  return s.replace(/\\([A-Za-z]+)(?=_)/g, ' $1').replace(/\\([A-Za-z]+)/g, ' $1 ');
}
// "2ax" means 2 * a * x: a word that is not a known name is split into known names and single letters
function splitId(w, kn) {
  if (isName(w, kn) || w.includes('_')) return [w]; const out = []; let i = 0;
  while (i < w.length) { let hit = null; for (let n = w.length - i; n >= 2 && !hit; n--) if (isName(w.substr(i, n), kn)) hit = w.substr(i, n);
    if (!hit) { const m = /^[A-Za-z]\d*/.exec(w.slice(i)); hit = m ? m[0] : w[i] } out.push(hit); i += hit.length }
  return out;
}
const SHOWFN = new Set(['polygon', 'solve', 'factor', 'expand', 'simplify', 'diff', 'integrate']);
// soft = for drawing what is being typed: the text is taken exactly as it is and nothing is ever an error
function lex(src, kn, soft) {
  const s = soft ? String(src) : delatex(src).replace(/π/g, ' pi ').replace(/θ/g, ' theta ').replace(/∞/g, ' infty ').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/√/g, ' sqrt ').replace(/\*\*/g, '^').replace(/²/g, '^2').replace(/³/g, '^3').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/…/g, '...'), out = [];
  const push = (t, n, x) => out.push(Object.assign({ t, s: i0, e: i0 + n }, x)); let i0 = 0;
  for (let i = 0; i < s.length;) { const ch = s[i]; i0 = i;
    if (/\s/.test(ch)) { i++; continue }
    if (s.startsWith('...', i)) { push('...', 3); i += 3; continue }
    if (/[0-9.]/.test(ch)) { const m = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i)); if (!m) { if (soft) { push('bad', 1); i++; continue } throw Error('A dot needs digits after it') } i += m[0].length; let n = m[0].length; if (s[i] === '.' && !s.startsWith('...', i) && !/\d/.test(s[i + 1] || '')) { i++; n++ } push('num', n, { v: +m[0] }); continue }
    if (/[A-Za-z_]/.test(ch)) { const w = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i))[0], lb = /^log_(\w+)$/.exec(w); i += w.length;
      if (lb) push('id', w.length, { v: 'log', base: /^\d+$/.test(lb[1]) ? { t: 'num', v: +lb[1], s: i0 + 4, e: i } : { t: 'var', n: lb[1], s: i0 + 4, e: i } }); else splitId(w, kn).forEach(n => { push('id', n.length, { v: n }); i0 += n.length }); continue }
    if ((ch === '<' || ch === '>') && s[i + 1] === '=') { push(ch + '=', 2); i += 2; continue }
    if ("+-*/^(),!|'[]{}:<>=".includes(ch)) { push(ch, 1); i++; continue }
    if (soft) { push('bad', 1); i++; continue }
    throw Error('Cannot read "' + ch + '"');
  }
  return out;
}
function parse(src, kn = KN0, soft = false) {
  const tk = lex(src, kn, soft); let p = 0, bars = 0; if (!tk.length) { if (soft) return { t: 'hole', s: 0, e: 0 }; throw Error('Nothing to work out') }
  const eat = t => tk[p] && tk[p].t === t ? (p++, true) : false, need = t => { if (!eat(t) && !soft) throw Error(tk[p] ? 'Expected "' + t + '"' : 'Something is missing at the end') };
  const here = () => tk[p] ? tk[p].s : tk[tk.length - 1].e, hole = () => { const at = here(); return { t: 'hole', s: at, e: at } };
  const starts = () => { const k = tk[p]; return k && (k.t === 'num' || k.t === 'id' || k.t === '(' || k.t === '{' || (k.t === '|' && !bars)) };
  const isCmp = () => tk[p] && CMP.includes(tk[p].t), fn = n => BUILT[n] || AGG[n];
  const add = () => { let a = mul(); for (;;) { if (eat('+')) a = { t: '+', a, o: tk[p - 1], b: mul() }; else if (eat('-')) a = { t: '-', a, o: tk[p - 1], b: mul() }; else return a } };
  const mul = () => { let a = unary(); for (;;) { if (eat('*')) a = { t: '*', a, o: tk[p - 1], b: unary() }; else if (eat('/')) a = { t: '/', a, o: tk[p - 1], b: unary() }; else if (starts()) a = { t: '*', a, imp: true, b: pow() }; else return a } };
  const unary = () => eat('-') ? { t: 'neg', o: tk[p - 1], a: unary() } : eat('+') ? unary() : pow();
  const pow = () => { let a = post(); if (eat('^')) a = { t: '^', a, o: tk[p - 1], b: unary() }; return a };
  const post = () => { let a = prim(); for (;;) { if (eat('!')) a = { t: 'call', f: 'fact', o: tk[p - 1], args: [a] }; else if (eat('[')) { const idx = add(); need(']'); a = { t: 'index', a, idx } } else return a } };
  const chain = () => { if (eat('-')) return { t: 'neg', o: tk[p - 1], a: chain() }; let a = pow(); while (tk[p] && (tk[p].t === 'num' || (tk[p].t === 'id' && !fn(ALIAS[tk[p].v] || tk[p].v) && !kn.fns.has(tk[p].v)))) a = { t: '*', a, imp: true, b: pow() }; return a };   // sin 2x
  const args = () => { const a = [add()]; while (eat(',')) a.push(add()); need(')'); return a };
  function prim() {
    const k = tk[p]; if (!k) { if (soft) return hole(); throw Error('Something is missing at the end') }
    if (soft && (!['num', '(', '|', '[', '{', 'id'].includes(k.t) || (k.t === '|' && bars))) return hole();
    p++;
    if (k.t === 'num') return { t: 'num', v: k.v, s: k.s, e: k.e };
    if (k.t === '(') { if (!soft) { const a = add(); need(')'); return a } const items = [add()]; while (eat(',')) items.push(add()); return { t: 'par', items, o: k, c: eat(')') ? tk[p - 1] : null } }
    if (k.t === '|') { bars++; const a = add(); bars--; need('|'); return { t: 'call', f: 'abs', bar: true, args: [a] } }
    if (k.t === '[') { const pre = []; if (eat(']')) return { t: 'list', items: [] };   // [1, 2, 3]   [1...10]   [0, 2, ..., 10]
      for (;;) { if (eat('...')) { eat(','); const end = add(); need(']'); if (!pre.length && !soft) throw Error('A range needs a start, like [1...10]'); return { t: 'range', pre, end } } pre.push(add()); if (tk[p] && tk[p].t === '...') continue; if (!eat(',')) break }
      need(']'); return { t: 'list', items: pre } }
    if (k.t === '{') { const br = []; let dflt = null;   // {x < 0: -x, x}  a rule for each case; {x > 0} alone is 1 where true
      for (;;) { const first = add(); if (isCmp()) { const parts = [first], ops = []; while (isCmp()) { ops.push(tk[p++]); parts.push(add()) } br.push({ parts, ops: soft ? ops : ops.map(o => o.t), val: eat(':') ? add() : null }) } else dflt = first; if (!eat(',')) break }
      need('}'); return { t: 'pw', br, dflt } }
    if (k.t === 'id') { const n = ALIAS[k.v] || k.v;
      if (n === 'd' && tk[p] && tk[p].t === '/' && tk[p + 1] && tk[p + 1].v === 'd' && tk[p + 2] && tk[p + 2].t === 'id') { const v = tk[p + 2].v; p += 3; return { t: 'deriv', v, s: k.s, e: tk[p - 1].e, body: mul() } }   // d/dx
      if (FORMS.includes(n) && (!soft || (tk[p] && tk[p].t === '('))) { need('('); let v = tk[p]; if (v && v.t === 'id') p++; else if (soft) v = { v: '?', s: here(), e: here() }; else throw Error(n + ' needs a letter first, like ' + n + '(n, 1, 10, n^2)');
        need(','); const lo = add(); need(','); const hi = add(); let body; if (eat(',')) { body = add(); need(')') } else { need(')'); body = mul() } return { t: n, v: v.v, vt: v, nm: k, lo, hi, body } }
      if (fn(n) || (soft && SHOWFN.has(n) && tk[p] && tk[p].t === '(')) { let inv = false, pw = null;
        if (BUILT[n] && tk[p] && tk[p].t === '^') { if (tk[p + 1] && tk[p + 1].t === '-' && tk[p + 2] && tk[p + 2].t === 'num' && tk[p + 2].v === 1 && BUILT['a' + n]) { inv = true; p += 3 } else if (tk[p + 1] && tk[p + 1].t === 'num') { pw = { t: 'num', v: tk[p + 1].v, s: tk[p + 1].s, e: tk[p + 1].e }; p += 2 } }   // sin^-1 x, sin^2 x
        const f = inv ? 'a' + n : n, br = eat('('), a = br ? args() : [chain()]; if (k.base) a.push(k.base); const call = { t: 'call', f, nm: k, inv, pw, br, args: a }; return pw && !soft ? { t: '^', a: call, b: pw } : call }
      let d = 0; while (eat("'")) d++;
      if (kn.fns.has(n) || d) { need('('); return { t: 'ucall', f: n, nm: k, args: args(), d } }
      return { t: 'var', n, s: k.s, e: k.e };
    }
    throw Error('Unexpected "' + k.t + '"');
  }
  if (soft) { const parts = [add()], ops = []; while (isCmp()) { ops.push(tk[p++]); parts.push(add()) } return { t: 'rel', parts, ops, rest: tk.slice(p) } }
  const a = add(); if (p < tk.length) throw Error('Unexpected "' + (tk[p].v != null ? tk[p].v : tk[p].t) + '"'); return a;
}
function free(n, out = new Set(), bound = []) {
  if (!n) return out; const go = (x, b = bound) => free(x, out, b);
  if (n.t === 'var') { if (!bound.includes(n.n) && !(n.n in CONSTS)) out.add(n.n) }
  else if (FORMS.includes(n.t)) { go(n.lo); go(n.hi); go(n.body, bound.concat(n.v)) }
  else if (n.t === 'deriv') { out.add(n.v); go(n.body) }
  else if (n.t === 'pw') { n.br.forEach(b => { b.parts.forEach(q => go(q)); go(b.val) }); go(n.dflt) }
  else { go(n.a); go(n.b); go(n.idx); go(n.end); (n.args || n.items || n.pre || []).forEach(a => go(a)) }
  return out;
}
const holds = (a, op, b) => op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : Math.abs(a - b) < 1e-9;
// cx = { fn: user functions by name, deg: true for degrees }. The result takes a scope object of variable values.
function comp(n, cx) {
  const two = f => { const a = comp(n.a, cx), b = comp(n.b, cx); return s => { const x = a(s), y = b(s); return typeof x === 'number' && typeof y === 'number' ? f(x, y) : liftN(f, [x, y]) } };
  switch (n.t) {
    case 'num': { const v = n.v; return () => v }
    case 'var': { const k = n.n; if (k in CONSTS) { const v = CONSTS[k]; return () => v } return s => { const v = s[k]; return typeof v === 'number' || isL(v) ? v : NaN } }
    case 'neg': { const a = comp(n.a, cx); return s => { const x = a(s); return typeof x === 'number' ? -x : isL(x) ? x.map(q => -q) : NaN } }
    case '+': return two((x, y) => x + y);
    case '-': return two((x, y) => x - y);
    case '*': return two((x, y) => x * y);
    case '/': return two((x, y) => x / y);
    case '^': return two(powr);
    case 'list': { const it = n.items.map(x => comp(x, cx)); return s => it.map(f => f(s)) }
    case 'range': { const pre = n.pre.map(x => comp(x, cx)), end = comp(n.end, cx); return s => { const a = pre.map(f => f(s)), z = end(s), st = a.length > 1 ? a[a.length - 1] - a[a.length - 2] : z >= a[0] ? 1 : -1, out = a.slice(0, -1); if (!st || !isFinite(st + z) || Math.abs((z - a[a.length - 1]) / st) > 10000) return NaN; for (let v = a[a.length - 1]; st > 0 ? v <= z + 1e-9 : v >= z - 1e-9; v += st) out.push(+v.toPrecision(12)); return out } }
    case 'index': { const a = comp(n.a, cx), ix = comp(n.idx, cx), at = (l, i) => { const v = l[R(i) - 1]; return v === undefined ? NaN : v }; return s => { const l = a(s), i = ix(s); return !isL(l) ? NaN : isL(i) ? i.map(j => at(l, j)) : at(l, i) } }
    case 'pw': { const br = n.br.map(b => ({ fs: b.parts.map(q => comp(q, cx)), ops: b.ops, val: b.val ? comp(b.val, cx) : null })), dflt = n.dflt ? comp(n.dflt, cx) : null;
      return s => { for (const b of br) { let ok = true, prev = b.fs[0](s); for (let k = 0; k < b.ops.length && ok; k++) { const nx = b.fs[k + 1](s); ok = holds(prev, b.ops[k], nx); prev = nx } if (ok) return b.val ? b.val(s) : 1 } return dflt ? dflt(s) : NaN } }
    case 'deriv': { const b = comp(n.body, cx), v = n.v; return s => { const x = s[v]; if (typeof x !== 'number') return NaN; const c = Object.create(s), h = 1e-4 * Math.max(1, Math.abs(x)); c[v] = x + h; const hi = b(c); c[v] = x - h; return (hi - b(c)) / (2 * h) } }
    case 'call': { const a = n.args.map(x => comp(x, cx)), k = Math.PI / 180;
      if (AGG[n.f]) { const g = AGG[n.f]; return s => { try { const r = g(...a.map(x => x(s))); return r === undefined ? NaN : r } catch (e) { return NaN } } }
      let f = BUILT[n.f]; if (cx.deg && TRIG.includes(n.f)) { const g = f; f = x => g(x * k) } else if (cx.deg && ATRIG.includes(n.f)) { const g = f; f = x => g(x) / k }
      if (a.length === 1) { const a0 = a[0]; return s => { const x = a0(s); return typeof x === 'number' ? f(x) : isL(x) ? x.map(q => f(q)) : NaN } }
      return s => liftN(f, a.map(x => x(s))) }
    case 'ucall': { const a = n.args.map(x => comp(x, cx)), name = n.f, d = n.d;
      const call = (s, vals) => { const f = cx.fn[name]; if (!f || (cx.depth | 0) > 40) return NaN; const c = Object.create(s); f.params.forEach((q, i) => c[q] = vals[i]); cx.depth = (cx.depth | 0) + 1; try { return f.body(c) } finally { cx.depth-- } };
      if (!d) return s => call(s, a.map(x => x(s)));
      return s => { const x = a[0](s), h = 1e-3 * Math.max(1, Math.abs(x)); return d === 1 ? (call(s, [x + h]) - call(s, [x - h])) / (2 * h) : (call(s, [x + h]) - 2 * call(s, [x]) + call(s, [x - h])) / (h * h) } }
    case 'sum': case 'prod': { const lo = comp(n.lo, cx), hi = comp(n.hi, cx), b = comp(n.body, cx), v = n.v, sum = n.t === 'sum';
      return s => { const a = R(lo(s)), z = R(hi(s)); if (!(z - a < 20000)) return NaN; const c = Object.create(s); let r = sum ? 0 : 1; for (let k = a; k <= z; k++) { c[v] = k; r = sum ? r + b(c) : r * b(c) } return r } }
    case 'int': { const lo = comp(n.lo, cx), hi = comp(n.hi, cx), b = comp(n.body, cx), v = n.v;   // Simpson's rule
      return s => { const a = lo(s), z = hi(s), N = 200, h = (z - a) / N, c = Object.create(s); let r = 0; for (let k = 0; k <= N; k++) { c[v] = a + k * h; r += b(c) * (k === 0 || k === N ? 1 : k % 2 ? 4 : 2) } return r * h / 3 } }
  }
  throw Error('Cannot work that out');
}

/* =====================================================================================
   2. Reading the lines of a graph: each line becomes a curve, a region, a point, a slider or a value.
   ===================================================================================== */
const DRAWN = new Set(['fx', 'fy', 'imp', 'param', 'polar', 'point', 'poly']);
const HEAD = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*(?:\(\s*([A-Za-z]\w*(?:\s*,\s*[A-Za-z]\w*)*)\s*\))?\s*=(?!=)/;
const norm = s => delatex(String(s == null ? '' : s).slice(0, 300)).replace(/≤/g, '<=').replace(/≥/g, '>=');
const fmtV = v => isL(v) ? '[' + v.slice(0, 12).map(q => isL(q) ? '..' : fmt(q)).join(', ') + (v.length > 12 ? ', ...' : '') + ']' : fmt(v);
function splitRel(str) {
  const parts = [], ops = []; let d = 0, last = 0;
  for (let i = 0; i < str.length; i++) { const ch = str[i];
    if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--;
    else if (!d && (ch === '=' || ch === '<' || ch === '>')) { let op = ch, n = 1; if (str[i + 1] === '=') { op = ch === '=' ? '=' : ch + '='; n = 2 } parts.push(str.slice(last, i)); ops.push(op); i += n - 1; last = i + 1 } }
  parts.push(str.slice(last)); return { parts, ops };
}
const topSplit = s => { const out = []; let d = 0, last = 0; for (let i = 0; i < s.length; i++) { if ('([{'.includes(s[i])) d++; else if (')]}'.includes(s[i])) d--; else if (s[i] === ',' && !d) { out.push(s.slice(last, i)); last = i + 1 } } out.push(s.slice(last)); return out };
function pairOf(b) {   // "(a, b)" with exactly one comma at the top level
  if (b[0] !== '(' || b[b.length - 1] !== ')') return null; let d = 0, cut = -1;
  for (let i = 0; i < b.length; i++) { const ch = b[i]; if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) { d--; if (!d && i < b.length - 1) return null } else if (ch === ',' && d === 1) { if (cut >= 0) return null; cut = i } }
  return cut < 0 ? null : [b.slice(1, cut), b.slice(cut + 1, -1)];
}
function build(lines, deg) {
  const cx = { fn: {}, deg: !!deg }, S = Object.create(null), kn = { names: new Set(), fns: new Set() }, items = [], auto = new Set(), defined = new Set();
  lines.forEach(src => { const m = HEAD.exec(norm(src)); if (!m) return; const n = m[1]; if (BUILT[n] || AGG[n] || ALIAS[n] || n in CONSTS || FORMS.includes(n) || ['x', 'y', 'r', 'z', 'theta'].includes(n)) return; if (m[2] !== undefined) kn.fns.add(n); else kn.names.add(n) });
  lines.forEach((raw, i) => {
    const it = { src: String(raw == null ? '' : raw), i, color: PAL[i % PAL.length], type: 'empty', c: Object.create(S) }, c = it.c; items.push(it);
    let body = norm(raw).trim(); if (!body) return;
    try {
      const use = new Set(), special = ['x', 'y'], P = q => { const a = parse(q, kn); free(a).forEach(v => use.add(v)); return a }, F = a => comp(a, cx);
      const rb = /\{([^{}:,]*)\}\s*$/.exec(body); let res = null;
      if (rb && rb.index > 0) { body = body.slice(0, rb.index).trim(); res = splitRel(rb[1]); if (!res.ops.length) throw Error('A limit needs < or >, like {x > 0}'); res.asts = res.parts.map(P); res.fns = res.asts.map(F) }
      const range = v => { if (res && res.parts.length === 3 && res.asts[1].t === 'var' && res.asts[1].n === v) { const lo = res.fns[0], hi = res.fns[2]; it.lo = () => lo(c); it.hi = () => hi(c); res = null } else { it.lo = () => 0; it.hi = () => 2 * Math.PI } };
      const rel = splitRel(body), m = HEAD.exec(body), pair = rel.ops.length ? null : pairOf(body);
      const poly = /^polygon\s*\((.*)\)$/.exec(body);
      if (rel.ops.length > 1) throw Error('Use one = or < on a line');
      if (poly) { const ps = topSplit(poly[1]).map(q => pairOf(q.trim())); if (ps.length < 3 || ps.some(q => !q)) throw Error('polygon needs points, like polygon((0,0),(4,0),(0,3))'); const fs = ps.map(q => [F(P(q[0])), F(P(q[1]))]); it.type = 'poly'; it.at = () => fs.map(f => [f[0](c), f[1](c)]) }
      else if (pair) { const fx = F(P(pair[0])), fy = F(P(pair[1]));
        if (use.has('t')) { it.type = 'param'; special.push('t'); range('t'); it.at = t => { c.t = t; return [fx(c), fy(c)] } }
        else { it.type = 'point'; it.at = () => [fx(c), fy(c)] } }
      else if (m && m[2] !== undefined && kn.fns.has(m[1]) && rel.ops[0] === '=') { const params = m[2].split(',').map(q => q.trim()), f = F(P(rel.parts.slice(1).join('=')));
        cx.fn[m[1]] = { params, body: f }; params.forEach(q => special.push(q));
        if (params.length === 1) { it.type = 'fx'; it.op = '='; it.f = x => { c[params[0]] = x; return f(c) } } else it.type = 'def' }
      else if (rel.ops.length) { const op = rel.ops[0], L = P(rel.parts[0]), Rt = P(rel.parts[1]), rf = free(Rt), lv = L.t === 'var' ? L.n : null, f = F(Rt);
        if (lv === 'y' && !rf.has('y')) { it.type = 'fx'; it.op = op; it.f = x => { c.x = x; return f(c) } }
        else if (lv === 'x' && op === '=' && !rf.has('x')) { it.type = 'fy'; it.f = y => { c.y = y; return f(c) } }
        else if (lv === 'r' && op === '=' && !rf.has('x') && !rf.has('y') && !rf.has('r')) { const v = rf.has('theta') || !rf.has('t') ? 'theta' : 't'; it.type = 'polar'; special.push('r', v); range(v); it.at = a => { c[v] = a; const r = f(c); return [r * Math.cos(a), r * Math.sin(a)] } }
        else if (lv === 'z') throw Error('z = ... belongs in the 3D tab');
        else if (lv && op === '=' && !['x', 'y'].includes(lv) && !rf.has('x') && !rf.has('y')) { it.type = 'var'; it.name = lv; special.push(lv); defined.add(lv);
          const lit = Rt.t === 'num' ? Rt.v : Rt.t === 'neg' && Rt.a.t === 'num' ? -Rt.a.v : null; if (lit !== null) { it.slider = true; it.value = lit } else it.calc = () => f(c) }
        else { const a = F(L); it.type = 'imp'; it.op = op; it.F = (x, y) => { c.x = x; c.y = y; return a(c) - f(c) } }
      } else { const f = F(P(body));
        if (use.has('y')) throw Error('Make it an equation, like y = ... or ... = 0');
        if (use.has('x')) { it.type = 'fx'; it.op = '='; it.f = x => { c.x = x; return f(c) } }
        else if (use.has('theta')) { it.type = 'polar'; special.push('theta'); range('theta'); it.at = a => { c.theta = a; const r = f(c); return [r * Math.cos(a), r * Math.sin(a)] } }
        else { it.type = 'value'; it.calc = () => f(c) } }
      if (res) { const fs = res.fns, ops = res.ops; it.ok = () => { for (let k = 0; k < ops.length; k++) if (!holds(fs[k](c), ops[k], fs[k + 1](c))) return false; return true } }
      use.forEach(v => { if (!special.includes(v)) auto.add(v) });
    } catch (e) { it.type = 'error'; it.err = String(e.message || e).slice(0, 80) }
  });
  const sliders = items.filter(it => it.type === 'var' && it.slider).map(it => ({ name: it.name, value: it.value, lit: true, i: it.i }));
  auto.forEach(v => { if (!defined.has(v) && !kn.fns.has(v)) sliders.push({ name: v, value: 1 }) });
  return { items, S, cx, sliders };
}
function refresh(prog, p) {
  prog.sliders.forEach(s => { prog.S[s.name] = typeof p[s.name] === 'number' ? p[s.name] : s.value });
  for (let k = 0; k < 2; k++) prog.items.forEach(it => { if (it.type === 'var' && it.calc) prog.S[it.name] = it.value = it.calc() });
  prog.items.forEach(it => { if (it.type === 'value') it.value = it.calc() });
}
const specLines = spec => (Array.isArray(spec.exprs) ? spec.exprs : spec.expr != null ? [spec.expr] : []).slice(0, 8).map(e => String(e == null ? '' : e));
function sliderDefs(spec, sliders) {
  if (spec.lab) return []; const given = {}; (Array.isArray(spec.sliders) ? spec.sliders : []).forEach(g => { if (g && typeof g.name === 'string') given[g.name] = g });
  return sliders.filter(s => /^[A-Za-z_]\w{0,11}$/.test(s.name)).slice(0, 4).map(s => { const g = given[s.name] || {}, v0 = num(g.value, s.value), min = num(g.min, Math.min(-10, -2 * Math.abs(v0))), max = Math.max(min + 1e-6, num(g.max, Math.max(10, 2 * Math.abs(v0))));
    return { k: s.name, label: esc(String(g.label || s.name).slice(0, 14)), min, max, v: clamp(v0, min, max), step: num(g.step, (max - min) > 50 ? 1 : .1, 1e-6, 1e6) } });
}

/* ---------- a window onto the plane, shared by the grapher and the geometry board ---------- */
const view = st => { const hw = st.W / 2, hh = st.H / 2, sy = st.s * st.ky; return { X: x => hw + (x - st.cx) / st.s, Y: y => hh - (y - st.cy) / sy, x: q => st.cx + (q - hw) * st.s, y: q => st.cy - (q - hh) * sy } };
const nice = r => { const q = Math.pow(10, Math.floor(Math.log10(r))), m = r / q; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * q };
const tick = v => { const s = String(+v.toPrecision(6)); return s.length > 7 ? v.toExponential(1) : s };
function zoomView(st, f, q) { const ax = q ? q.x : st.W / 2, ay = q ? q.y : st.H / 2, v = view(st), wx = v.x(ax), wy = v.y(ay); st.s = clamp(st.s * f, 1e-7, 1e5); st.cx = wx - (ax - st.W / 2) * st.s; st.cy = wy + (ay - st.H / 2) * st.s * st.ky; st.ver++ }
function drawGrid(st, px) {
  const v = view(st), W = st.W, H = st.H, sx = nice(st.s * 56), sy = nice(st.s * st.ky * 40), ax = R(v.X(0)), ay = R(v.Y(0));
  for (let k = Math.ceil(v.x(0) / sx); k * sx <= v.x(W); k++) px.rect(R(v.X(k * sx)), 0, 1, H, C.grid);
  for (let k = Math.ceil(v.y(H) / sy); k * sy <= v.y(0); k++) px.rect(0, R(v.Y(k * sy)), W, 1, C.grid);
  if (ax >= 0 && ax < W) px.rect(ax, 0, 1, H, C.dim); if (ay >= 0 && ay < H) px.rect(0, ay, W, 1, C.dim);
  const ly = clamp(ay + 4, 2, H - 10), left = ax > 44 && ax < W;
  for (let k = Math.ceil(v.x(0) / sx); k * sx <= v.x(W); k++) if (k) { const t = tick(k * sx), X = v.X(k * sx); if (X > t.length * 4 + 2 && X < W - t.length * 4 - 2) px.text(t, X, ly, C.dim, 'c') }
  for (let k = Math.ceil(v.y(H) / sy); k * sy <= v.y(0); k++) if (k && v.Y(k * sy) > 6 && v.Y(k * sy) < H - 8) px.text(tick(k * sy), left ? ax - 3 : clamp(ax + 4, 2, W - 50), v.Y(k * sy) - 3, C.dim, left ? 'r' : 'l');
}
const bisect = (f, a, b) => { let fa = f(a); for (let k = 0; k < 44; k++) { const m = (a + b) / 2, fm = f(m); if ((fa < 0) === (fm < 0)) { a = m; fa = fm } else b = m } return (a + b) / 2 };
const SEG = { 1: 'LT', 2: 'TR', 3: 'LR', 4: 'RB', 5: 'LTRB', 6: 'TB', 7: 'LB', 8: 'LB', 9: 'TB', 10: 'TRLB', 11: 'RB', 12: 'LR', 13: 'TR', 14: 'LT' };

/* =====================================================================================
   3. curves: the grapher. Functions, equations, inequalities, parametric and polar curves, points, sliders.
   ===================================================================================== */
const CV = KINDS.curves = {
  name: 'GRAPHER', hint: 'Drag to move around, scroll to zoom, point at a curve to read it',
  valid(spec) { try { const ls = specLines(spec); if (!ls.length || !ls.some(l => l.trim())) return false; const pr = build(ls); return !pr.items.some(it => it.type === 'error') && pr.items.some(it => DRAWN.has(it.type)) } catch (e) { return false } },
  controls: spec => sliderDefs(spec, build(specLines(spec)).sliders),
  buttons: [['ZOOM +', st => zoomView(st, .6)], ['ZOOM -', st => zoomView(st, 1 / .6)], ['HOME', st => CV.home(st)]],
  init(st, spec) { st.spec = spec; st.lab = !!spec.lab; st.quiet = !!spec.quiet; st.ver = 0; st.pan = null; CV.set(st, specLines(spec)); CV.home(st) },
  set(st, lines) { st.prog = build(lines); st.ver++ },
  refresh(st) { refresh(st.prog, st.p) },
  home(st) { const v = st.spec.view || {}, x0 = num(v.xMin, -10, -1e6, 1e6), x1 = Math.max(x0 + 1e-6, num(v.xMax, 10, -1e6, 1e6)); st.s = (x1 - x0) / st.W; st.cx = (x0 + x1) / 2;
    if (typeof v.yMin === 'number' && typeof v.yMax === 'number' && v.yMax > v.yMin) { st.ky = (v.yMax - v.yMin) / st.H / st.s; st.cy = (v.yMin + v.yMax) / 2 } else { st.ky = 1; st.cy = 0 } st.ver++ },
  change(st) { st.ver++ },
  wheel(st, dy) { zoomView(st, Math.exp(clamp(dy, -60, 60) * .004), st.ptr) },
  down(st, q) { st.pan = [q.x, q.y, st.cx, st.cy] },
  drag(st, q) { if (st.pan) { st.cx = st.pan[2] - (q.x - st.pan[0]) * st.s; st.cy = st.pan[3] + (q.y - st.pan[1]) * st.s * st.ky; st.ver++ } },
  up(st) { st.pan = null; st.ver++ },
  sig: st => st.ver + ' ' + (st.ptr && !st.pan ? R(st.ptr.x) + ',' + R(st.ptr.y) : ''),
  // the curves are painted once into a layer; pointing at the graph only redraws the read-out on top
  paint(st) {
    const W = st.W, H = st.H; if (!st.layer || st.layer.width !== W || st.layer.height !== H) { st.layer = document.createElement('canvas'); st.layer.width = W; st.layer.height = H; st.lctx = st.layer.getContext('2d') }
    const ctx = st.lctx, px = PX(ctx, W, H), v = view(st), sp = st.sp = [], shade = (x, y, w, h, col) => { ctx.globalAlpha = .2; ctx.fillStyle = col; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1 };
    const seg = (x0, y0, x1, y1, col) => { if (!isFinite(x0 + y0 + x1 + y1) || Math.max(x0, x1) < -4 || Math.min(x0, x1) > W + 4 || Math.max(y0, y1) < -4 || Math.min(y0, y1) > H + 4) return; px.line(clamp(x0, -40, W + 40), clamp(y0, -40, H + 40), clamp(x1, -40, W + 40), clamp(y1, -40, H + 40), col, 2) };
    px.clear(); drawGrid(st, px); refresh(st.prog, st.p);
    const fxs = [];
    st.prog.items.forEach(it => { const col = it.color, c = it.c;
      if (it.type === 'fx') { const probe = it.f(v.x(W / 2)), fam = isL(probe) ? Math.min(probe.length, 12) : 0;   // a list in the formula draws one curve per entry
        const one = (f, col, keep) => { const ys = new Float64Array(W + 1), strict = it.op === '<' || it.op === '>'; if (keep) it.ys = ys;
          for (let i = 0; i <= W; i++) { const x = v.x(i); let y = f(x); if (typeof y !== 'number') y = NaN; if (it.ok && y === y) { c.x = x; c.y = y; if (!it.ok()) y = NaN } ys[i] = y }
          if (it.op !== '=') for (let i = 0; i < W; i++) if (isFinite(ys[i])) { const q = clamp(R(v.Y(ys[i])), 0, H); if (it.op[0] === '<') shade(i, q, 1, H - q, col); else shade(i, 0, 1, q, col) }
          for (let i = 1; i <= W; i++) { const a = ys[i - 1], b = ys[i]; if (!isFinite(a) || !isFinite(b) || (strict && (i >> 2) & 1)) continue; const pa = v.Y(a), pb = v.Y(b);
            if (Math.abs(pa - pb) > H / 2) { const m = f(v.x(i - .5)); if (!(m >= Math.min(a, b) && m <= Math.max(a, b))) continue }   // a jump, not a steep line
            seg(i - 1, pa, i, pb, col) } };
        if (fam) for (let k = 0; k < fam; k++) one(x => { const r = it.f(x); return isL(r) ? r[k] : r }, PAL[(it.i + k) % PAL.length], false);
        else { one(it.f, col, true); if (it.op === '=') fxs.push(it) } }
      else if (it.type === 'fy') { let px0 = NaN; for (let j = 0; j <= H; j++) { const y = v.y(j); let x = it.f(y); if (it.ok && x === x) { c.x = x; c.y = y; if (!it.ok()) x = NaN } const q = v.X(x); if (isFinite(px0) && isFinite(q) && Math.abs(q - px0) < W / 2) seg(px0, j - 1, q, j, col); px0 = q } }
      else if (it.type === 'param' || it.type === 'polar') { const lo = it.lo(), hi = it.hi(), N = 600; let a = null; if (!(hi > lo)) return;
        for (let k = 0; k <= N; k++) { let q = it.at(lo + (hi - lo) * k / N); if (it.ok && isFinite(q[0] + q[1])) { c.x = q[0]; c.y = q[1]; if (!it.ok()) q = [NaN, NaN] } const b = [v.X(q[0]), v.Y(q[1])]; if (a && Math.hypot(a[0] - b[0], a[1] - b[1]) < W) seg(a[0], a[1], b[0], b[1], col); a = isFinite(b[0] + b[1]) ? b : null } }
      else if (it.type === 'imp') { const g = st.pan ? 6 : 3, nx = Math.ceil(W / g) + 1, ny = Math.ceil(H / g) + 1, val = new Float64Array(nx * ny), strict = it.op === '<' || it.op === '>';
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let f = it.F(v.x(i * g), v.y(j * g)); if (it.ok && f === f && !it.ok()) f = NaN; val[j * nx + i] = f }
        for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = val[j * nx + i], b = val[j * nx + i + 1], d = val[(j + 1) * nx + i], e = val[(j + 1) * nx + i + 1]; if (!isFinite(a + b + d + e)) continue;
          if (it.op !== '=' && (it.op[0] === '<' ? a + b + d + e < 0 : a + b + d + e > 0)) shade(i * g, j * g, g, g, col);
          const idx = (a > 0) | (b > 0) << 1 | (e > 0) << 2 | (d > 0) << 3, code = SEG[idx]; if (!code || (strict && ((i + j) >> 1) & 1)) continue;
          const at = { L: [i * g, j * g + g * a / (a - d)], T: [i * g + g * a / (a - b), j * g], R: [i * g + g, j * g + g * b / (b - e)], B: [i * g + g * d / (d - e), j * g + g] };
          for (let k = 0; k < code.length; k += 2) { const p0 = at[code[k]], p1 = at[code[k + 1]]; seg(p0[0], p0[1], p1[0], p1[1], col) } } }
      else if (it.type === 'point') { const q = it.at(), l = liftN((x, y) => [x, y], q); (isL(l) && isL(l[0]) ? l : [l]).slice(0, 200).forEach(w => { if (isL(w) && isFinite(w[0] + w[1])) sp.push({ x: w[0], y: w[1], col, big: true }) }) }
      else if (it.type === 'poly') { const ps = it.at().filter(q => isFinite(q[0] + q[1])).map(q => [v.X(q[0]), v.Y(q[1])]); if (ps.length > 2 && ps.every(q => Math.abs(q[0]) < 4000 && Math.abs(q[1]) < 4000)) { ctx.globalAlpha = .2; px.poly(ps, col); ctx.globalAlpha = 1; ps.forEach((q, k) => { const r = ps[(k + 1) % ps.length]; seg(q[0], q[1], r[0], r[1], col) }) } }
    });
    // points worth reading: where a curve crosses the axes, turns, or meets another curve
    if (!st.pan && !st.quiet) { const tol = st.s * st.ky * 2, add = (x, y) => { if (sp.length < 60 && isFinite(x + y)) sp.push({ x, y }) };
      fxs.slice(0, 6).forEach((it, n) => { const ys = it.ys, f = it.f;
        if (v.x(0) < 0 && v.x(W) > 0) add(0, f(0));
        for (let i = 0; i < W; i++) { const a = ys[i], b = ys[i + 1]; if (!isFinite(a) || !isFinite(b)) continue;
          if ((a < 0) !== (b < 0)) { const r = bisect(f, v.x(i), v.x(i + 1)); if (Math.abs(f(r)) < tol) add(r, 0) }
          if (i > 0 && isFinite(ys[i - 1])) { const d1 = a - ys[i - 1], d2 = b - a; if (d1 * d2 < 0) { let lo = v.x(i - 1), hi = v.x(i + 1), sgn = d1 > 0 ? 1 : -1; for (let k = 0; k < 40; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (sgn * f(m1) < sgn * f(m2)) lo = m1; else hi = m2 } const x = (lo + hi) / 2; if (Math.abs(f(x) - a) < H * st.s * st.ky) add(x, f(x)) } } }
        fxs.slice(n + 1, 6).forEach(o => { const g = x => f(x) - o.f(x); for (let i = 0; i < W; i++) { const a = ys[i] - o.ys[i], b = ys[i + 1] - o.ys[i + 1]; if (isFinite(a) && isFinite(b) && (a < 0) !== (b < 0)) { const r = bisect(g, v.x(i), v.x(i + 1)); if (Math.abs(g(r)) < tol) add(r, f(r)) } } }) }) }
    sp.forEach(q => { const x = R(v.X(q.x)), y = R(v.Y(q.y)); if (q.big) { px.rect(x - 3, y - 3, 7, 7, C.dark); px.rect(x - 2, y - 2, 5, 5, q.col) } else px.rect(x - 1, y - 1, 3, 3, C.dim) });
    if (!st.lab) st.prog.items.filter(it => DRAWN.has(it.type)).slice(0, 6).forEach((it, k) => px.tag(it.src.trim().slice(0, 30), 3, 4 + k * 12, it.color, 'l'));
    st.fxs = st.prog.items.filter(it => it.type === 'fx' && it.ys);
  },
  draw(st, px) {
    if (st.lv !== st.ver || !st.layer || st.layer.width !== st.W || st.layer.height !== st.H) { CV.paint(st); st.lv = st.ver }
    st.ctx.drawImage(st.layer, 0, 0); if (!st.ptr || st.pan || st.quiet) return;
    const v = view(st), q = st.ptr; let best = null, bd = 8;
    st.sp.forEach(s => { const d = Math.hypot(v.X(s.x) - q.x, v.Y(s.y) - q.y); if (d < bd) { bd = d; best = { x: s.x, y: s.y, col: s.col || C.ink } } });
    if (!best) { bd = 9; st.fxs.forEach(it => { const x = v.x(q.x), y = it.f(x), d = Math.abs(v.Y(y) - q.y); if (d < bd) { bd = d; best = { x, y, col: it.color } } }) }
    if (!best) return; const X = R(v.X(best.x)), Y = R(v.Y(best.y)), s = '(' + fmt(best.x) + ', ' + fmt(best.y) + ')', hw = s.length * 4 + 4;
    px.rect(X - 3, Y - 3, 7, 7, C.dark); px.rect(X - 2, Y - 2, 5, 5, C.ink); px.tag(s, clamp(X, hw, st.W - hw), Y < 22 ? Y + 10 : Y - 16, best.col);
  }
};

/* =====================================================================================
   4. surface: z = f(x, y) as a mesh you can turn around.
   ===================================================================================== */
const RAMPS = [['#3b2f8f', '#4a5bd4', '#59b7ff', '#3ed6b5', '#9be05a', '#ffc94a', '#ff8a4a', '#ff6b5e'], ['#3a2a5c', '#5b3f8f', '#8a55c4', '#a77bff', '#c99bff', '#ff8ad0', '#ffb3e0', '#ffe0f2'], ['#1d3b46', '#1f6e63', '#2a9d8f', '#3ed6b5', '#8be8d4', '#c9f5ea', '#eafcf7', '#ffffff']];
function build3(lines) {
  const cx = { fn: {}, deg: false }, S = Object.create(null), auto = new Set();
  const items = lines.slice(0, 3).map((raw, i) => { const it = { src: String(raw == null ? '' : raw), i, color: RAMPS[i % 3][5], type: 'empty' }, b = norm(raw).replace(/^\s*(z|[A-Za-z]\w*\(\s*x\s*,\s*y\s*\))\s*=/, '');
    if (!b.trim()) return it;
    try { if (splitRel(b).ops.length) throw Error('Write z = an expression in x and y'); const a = parse(b, KN0), f = comp(a, cx), c = Object.create(S); free(a).forEach(v => { if (v !== 'x' && v !== 'y') auto.add(v) }); it.type = 'surf'; it.f = (x, y) => { c.x = x; c.y = y; return f(c) } } catch (e) { it.type = 'error'; it.err = String(e.message || e).slice(0, 80) }
    return it });
  return { items, S, sliders: [...auto].map(name => ({ name, value: 1 })) };
}
const SF = KINDS.surface = {
  name: '3D GRAPH', hint: 'Drag to turn it around, scroll to zoom',
  valid(spec) { try { const ls = specLines(spec); if (!ls.length) return false; const pr = build3(ls); return !pr.items.some(it => it.type === 'error') && pr.items.some(it => it.type === 'surf') } catch (e) { return false } },
  controls: spec => sliderDefs(spec, build3(specLines(spec)).sliders),
  buttons: [['SPIN', st => { st.spin = !st.spin }], ['RANGE +', st => { st.rg = clamp(st.rg * 2, .125, 512); st.ver++ }], ['RANGE -', st => { st.rg = clamp(st.rg / 2, .125, 512); st.ver++ }], ['HOME', st => SF.home(st)]],
  init(st, spec) { st.spec = spec; st.lab = !!spec.lab; st.ver = 0; st.spin = !!spec.spin; SF.set(st, specLines(spec)); SF.home(st) },
  set(st, lines) { st.prog = build3(lines); st.ver++ },
  refresh(st) { st.prog.sliders.forEach(s => { st.prog.S[s.name] = typeof st.p[s.name] === 'number' ? st.p[s.name] : s.value }) },
  home(st) { st.yaw = -.65; st.pitch = .5; st.zm = 1; st.rg = num(st.spec.range, 5, .125, 512); st.ver++ },
  change(st) { st.ver++ },
  wheel(st, dy) { st.zm = clamp(st.zm * Math.exp(-clamp(dy, -60, 60) * .004), .3, 4) },
  down(st, q) { st.last = q }, drag(st, q) { if (st.last) { st.yaw += (q.x - st.last.x) * .012; st.pitch = clamp(st.pitch + (q.y - st.last.y) * .012, .05, 1.5); st.last = q } }, up(st) { st.last = null },
  step(st, dt) { if (st.spin && !st.down) st.yaw += dt * .5 },
  sig: st => st.ver + ' ' + st.yaw.toFixed(3) + ' ' + st.pitch.toFixed(3) + ' ' + st.zm.toFixed(3),
  mesh(st) {   // heights on a grid, and a z range that ignores the wildest 2% at each end
    SF.refresh(st); const N = st.N = st.lab ? 28 : 22, rg = st.rg, all = [];
    st.zs = st.prog.items.filter(it => it.type === 'surf').map(it => { const z = new Float64Array((N + 1) * (N + 1)); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const q = it.f(-rg + 2 * rg * i / N, -rg + 2 * rg * j / N); z[j * (N + 1) + i] = q; if (isFinite(q)) all.push(q) } return { z, ramp: RAMPS[it.i % 3] } });
    all.sort((a, b) => a - b); let lo = all.length ? all[Math.floor(all.length * .02)] : -1, hi = all.length ? all[Math.ceil(all.length * .98) - 1] : 1;
    if (typeof st.spec.zMin === 'number' && typeof st.spec.zMax === 'number' && st.spec.zMax > st.spec.zMin) { lo = st.spec.zMin; hi = st.spec.zMax }
    if (!(hi - lo > 1e-9)) { lo -= 1; hi += 1 } st.zlo = lo; st.zhi = hi;
  },
  draw(st, px) {
    if (st.mv !== st.ver) { SF.mesh(st); st.mv = st.ver }
    const N = st.N, W = st.W, H = st.H, sc = Math.min(W * .3, H * .5) * st.zm, cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), ox = W / 2, oy = H / 2 + 4;
    const pr = (x, y, z) => { const xr = x * cy - y * sy, yr = x * sy + y * cy; return [ox + xr * sc, oy + (yr * sp - z * cp) * sc, yr * cp + z * sp] };
    const zn = z => (clamp((z - st.zlo) / (st.zhi - st.zlo), 0, 1) - .5) * 1.1, ln = (a, b, c) => px.line(a[0], a[1], b[0], b[1], c, 1);
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => pr(q[0], q[1], -.55)); let far = 0; cs.forEach((q, i) => { if (q[2] < cs[far][2]) far = i });
    for (let i = 0; i < 4; i++) ln(cs[i], cs[(i + 1) % 4], C.line);
    const fc = [[-1, -1], [1, -1], [1, 1], [-1, 1]][far]; ln(pr(fc[0], fc[1], -.55), pr(fc[0], fc[1], .55), C.line);
    const lab = (s, q, c) => px.tag(s, clamp(q[0], s.length * 4 + 4, W - s.length * 4 - 4), clamp(q[1], 4, H - 12), c);
    lab('z ' + fmt(st.zhi), pr(fc[0], fc[1], .68), C.sky); lab(fmt(st.zlo), pr(fc[0] * 1.12, fc[1] * 1.12, -.55), C.sky);
    const quads = [];
    st.zs.forEach(s => { const P = new Array((N + 1) * (N + 1)); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const z = s.z[j * (N + 1) + i]; P[j * (N + 1) + i] = isFinite(z) ? pr(-1 + 2 * i / N, -1 + 2 * j / N, zn(z)).concat(zn(z)) : null }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = P[j * (N + 1) + i], b = P[j * (N + 1) + i + 1], c = P[(j + 1) * (N + 1) + i + 1], d = P[(j + 1) * (N + 1) + i]; if (a && b && c && d) quads.push([a[2] + b[2] + c[2] + d[2], a, b, c, d, s.ramp[clamp(Math.floor(((a[3] + b[3] + c[3] + d[3]) / 4.4 + .5) * 8), 0, 7)]]) } });
    quads.sort((a, b) => a[0] - b[0]);
    quads.forEach(q => { px.poly([q[1], q[2], q[3], q[4]], q[5]); ln(q[1], q[2], C.dark); ln(q[1], q[4], C.dark) });
    lab('x ' + tick(st.rg), pr(1.15, 0, -.55), C.coral); lab('y ' + tick(st.rg), pr(0, 1.15, -.55), C.teal);
    if (!st.lab) st.prog.items.filter(it => it.type === 'surf').forEach((it, k) => px.tag(('z = ' + it.src.trim().replace(/^z\s*=\s*/, '')).slice(0, 30), 3, 4 + k * 12, it.color, 'l'));
    if (!quads.length) px.text('NOTHING TO DRAW YET', W / 2, H / 2, C.dim, 'c');
  }
};

/* =====================================================================================
   5. geo: points, lines, shapes and circles that measure themselves as you drag them.
   ===================================================================================== */
const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', f2 = v => String(+v.toFixed(2));
const GE = KINDS.geo = {
  name: 'GEOMETRY', hint: 'Drag a point to reshape it. Drag the background to move, scroll to zoom',
  valid: spec => Array.isArray(spec.points) && spec.points.length >= 1 && spec.points.length <= 26 && spec.points.every(q => q && typeof q.x === 'number' && typeof q.y === 'number' && isFinite(q.x + q.y)),
  buttons: [['ZOOM +', st => zoomView(st, .7)], ['ZOOM -', st => zoomView(st, 1 / .7)], ['FIT', st => GE.home(st)]],
  init(st, spec) { st.lab = !!spec.lab; st.ky = 1; st.ver = 0; st.tool = 'move'; st.chain = []; st.pend = null; st.grab = null; st.pan = null; st.snap = num(spec.snap, .5, 0, 10); st.show = new Set(Array.isArray(spec.show) ? spec.show.map(String) : ['lengths', 'angles', 'area']); GE.load(st, spec); GE.home(st) },
  load(st, spec) {
    const pts = [], ids = new Set(), ok = id => ids.has(String(id));
    (Array.isArray(spec.points) ? spec.points : []).slice(0, 26).forEach((q, i) => { if (!q || !isFinite(q.x + q.y)) return; const id = String(q.id != null ? q.id : LET[i]).slice(0, 3); if (ids.has(id)) return; ids.add(id); pts.push({ id, x: +q.x, y: +q.y, fixed: !!q.fixed }) });
    st.g = { pts,
      segs: (Array.isArray(spec.segments) ? spec.segments : []).filter(s => Array.isArray(s) && s.length === 2 && ok(s[0]) && ok(s[1]) && String(s[0]) !== String(s[1])).map(s => s.map(String)),
      polys: (Array.isArray(spec.polygons) ? spec.polygons : []).filter(q => Array.isArray(q) && q.length >= 3 && q.every(ok)).map(q => q.map(String)),
      circs: (Array.isArray(spec.circles) ? spec.circles : []).filter(q => q && ok(q.center) && (ok(q.through) || q.radius > 0)).map(q => ok(q.through) ? { c: String(q.center), p: String(q.through) } : { c: String(q.center), r: +q.radius }) };
    st.chain = []; st.pend = null; st.ver++;
  },
  save: st => ({ points: st.g.pts.map(q => ({ id: q.id, x: q.x, y: q.y })), segments: st.g.segs, polygons: st.g.polys, circles: st.g.circs.map(q => q.p ? { center: q.c, through: q.p } : { center: q.c, radius: q.r }), show: [...st.show], snap: st.snap }),
  P: (st, id) => st.g.pts.find(q => q.id === id),
  rad(st, c) { const o = GE.P(st, c.c), q = c.p && GE.P(st, c.p); return q ? Math.hypot(q.x - o.x, q.y - o.y) : c.r },
  home(st) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const ext = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) };
    st.g.pts.forEach(q => ext(q.x, q.y)); st.g.circs.forEach(c => { const o = GE.P(st, c.c), r = GE.rad(st, c); ext(o.x - r, o.y - r); ext(o.x + r, o.y + r) });
    if (!isFinite(x0)) { x0 = -8; x1 = 8; y0 = -4; y1 = 4 } st.s = Math.max((x1 - x0) / (st.W * .6), (y1 - y0) / (st.H * .55), 4 / st.W); st.cx = (x0 + x1) / 2; st.cy = (y0 + y1) / 2 + st.s * 8; st.ver++ },
  wheel(st, dy) { zoomView(st, Math.exp(clamp(dy, -60, 60) * .004), st.ptr) },
  hit(st, q) { const v = view(st); let best = null, bd = 9; st.g.pts.forEach(k => { const d = Math.hypot(v.X(k.x) - q.x, v.Y(k.y) - q.y); if (d < bd) { bd = d; best = k } }); return best },
  at(st, q) { const v = view(st), sn = x => st.snap ? R(x / st.snap) * st.snap : x; return { x: sn(v.x(q.x)), y: sn(v.y(q.y)) } },
  add(st, q) { if (st.g.pts.length >= 26) return null; const w = GE.at(st, q), used = new Set(st.g.pts.map(k => k.id)), id = [...LET].find(l => !used.has(l)), k = { id, x: w.x, y: w.y }; st.g.pts.push(k); return k },
  tool(st, t) { st.tool = t; st.chain = []; st.pend = null; st.ver++ },
  down(st, q) { const hit = GE.hit(st, q), t = st.tool; st.ver++;
    if (t === 'move') { if (hit && !hit.fixed) st.grab = hit; else st.pan = [q.x, q.y, st.cx, st.cy]; return }
    if (t === 'erase') { if (hit) { const id = hit.id, g = st.g; g.pts = g.pts.filter(k => k !== hit); g.segs = g.segs.filter(s => !s.includes(id)); g.polys = g.polys.filter(s => !s.includes(id)); g.circs = g.circs.filter(c => c.c !== id && c.p !== id) } return }
    const k = hit || GE.add(st, q); if (!k) return;
    if (t === 'segment' || t === 'circle') { if (st.pend && st.pend !== k) { if (t === 'segment') st.g.segs.push([st.pend.id, k.id]); else st.g.circs.push({ c: st.pend.id, p: k.id }); st.pend = null } else st.pend = k }
    else if (t === 'polygon') { if (st.chain.length >= 3 && k === st.chain[0]) { st.g.polys.push(st.chain.map(c => c.id)); st.chain = [] } else if (!st.chain.includes(k)) st.chain.push(k) }
  },
  drag(st, q) { if (st.grab) { const w = GE.at(st, q); st.grab.x = w.x; st.grab.y = w.y; st.ver++ } else if (st.pan) { st.cx = st.pan[2] - (q.x - st.pan[0]) * st.s; st.cy = st.pan[3] + (q.y - st.pan[1]) * st.s; st.ver++ } },
  up(st) { st.grab = null; st.pan = null; st.ver++ },
  sig: st => st.ver + ' ' + (st.ptr ? R(st.ptr.x) + ',' + R(st.ptr.y) : ''),
  draw(st, px) {
    drawGrid(st, px); const v = view(st), g = st.g, W = st.W, H = st.H, S = q => [v.X(q.x), v.Y(q.y)], show = k => st.show.has(k), notes = [], edges = new Map();
    const cen = g.pts.length ? [g.pts.reduce((a, q) => a + q.x, 0) / g.pts.length, g.pts.reduce((a, q) => a + q.y, 0) / g.pts.length] : [0, 0];
    const edge = (a, b, col, mid) => { const k = [a.id, b.id].sort().join('|'); if (!edges.has(k)) edges.set(k, { a, b, col, mid }) };
    g.polys.forEach((ids, n) => { const ps = ids.map(id => GE.P(st, id)), col = PAL[(n + 1) % PAL.length]; st.ctx.globalAlpha = .22; px.poly(ps.map(S), col); st.ctx.globalAlpha = 1;
      let A2 = 0, per = 0; const m = [0, 0]; ps.forEach((q, i) => { const r = ps[(i + 1) % ps.length]; A2 += q.x * r.y - r.x * q.y; per += Math.hypot(r.x - q.x, r.y - q.y); m[0] += q.x / ps.length; m[1] += q.y / ps.length });
      ps.forEach((q, i) => edge(q, ps[(i + 1) % ps.length], col, m));
      const ccw = A2 > 0, angs = ps.map((q, i) => { const a = ps[(i + ps.length - 1) % ps.length], b = ps[(i + 1) % ps.length], ta = Math.atan2(a.y - q.y, a.x - q.x), tb = Math.atan2(b.y - q.y, b.x - q.x), from = ccw ? tb : ta, ang = ((ccw ? ta - tb : tb - ta) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); return { q, from, ang } });
      if (show('angles') && ps.length <= 6) angs.forEach(({ q, from, ang }) => { const o = S(q), deg = ang * 180 / Math.PI, mid = from + ang / 2;
        if (Math.abs(deg - 90) < .5) { const u = [Math.cos(from) * 8, -Math.sin(from) * 8], w = [Math.cos(from + ang) * 8, -Math.sin(from + ang) * 8]; px.line(o[0] + u[0], o[1] + u[1], o[0] + u[0] + w[0], o[1] + u[1] + w[1], col); px.line(o[0] + w[0], o[1] + w[1], o[0] + u[0] + w[0], o[1] + u[1] + w[1], col) }
        else for (let k = 0; k < 8; k++) { const t0 = from + ang * k / 8, t1 = from + ang * (k + 1) / 8; px.line(o[0] + Math.cos(t0) * 10, o[1] - Math.sin(t0) * 10, o[0] + Math.cos(t1) * 10, o[1] - Math.sin(t1) * 10, col) }
        px.text(f2(+deg.toFixed(1)) + '°', o[0] + Math.cos(mid) * 24, o[1] - Math.sin(mid) * 24 - 4, col, 'c') });
      if (show('area')) { let kind = ''; if (ps.length === 3) { const d = [0, 1, 2].map(i => Math.hypot(ps[i].x - ps[(i + 1) % 3].x, ps[i].y - ps[(i + 1) % 3].y)).sort((a, b) => a - b), eq = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, b), big = Math.max(...angs.map(a => a.ang)) * 180 / Math.PI;
          kind = (eq(d[0], d[2]) ? ' EQUILATERAL' : eq(d[0], d[1]) || eq(d[1], d[2]) ? ' ISOSCELES' : ' SCALENE') + (Math.abs(big - 90) < .5 ? ' RIGHT' : big > 90 ? ' OBTUSE' : '') }
        notes.push([ids.join('') + kind + '  AREA ' + f2(Math.abs(A2) / 2) + '  PERIMETER ' + f2(per), col]) } });
    g.segs.forEach(s => edge(GE.P(st, s[0]), GE.P(st, s[1]), C.ink, null));
    g.circs.forEach(c => { const o = GE.P(st, c.c), r = GE.rad(st, c), n = 72; for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI, b = (k + 1) / n * 2 * Math.PI; px.line(v.X(o.x + r * Math.cos(a)), v.Y(o.y + r * Math.sin(a)), v.X(o.x + r * Math.cos(b)), v.Y(o.y + r * Math.sin(b)), C.sky, 2) }
      if (c.p) edge(o, GE.P(st, c.p), C.sky, null); if (show('area')) notes.push(['CIRCLE ' + o.id + '  R ' + f2(r) + '  AREA ' + f2(Math.PI * r * r) + '  ROUND ' + f2(2 * Math.PI * r), C.sky]) });
    edges.forEach(e => { const a = S(e.a), b = S(e.b); px.line(a[0], a[1], b[0], b[1], e.col, 2) });
    if (show('lengths')) edges.forEach(e => { const a = S(e.a), b = S(e.b), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
      if (e.mid) { const m = [v.X(e.mid[0]), v.Y(e.mid[1])]; if ((m[0] - mx) * nx + (m[1] - my) * ny > 0) { nx = -nx; ny = -ny } }
      if (L > 24) px.tag(f2(Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y)), mx + nx * 12, my + ny * 10 - 4, C.ink) });
    const live = st.ptr && (st.pend || st.chain.length) ? st.ptr : null;
    if (live) { const from = st.pend || st.chain[st.chain.length - 1], a = S(from); px.line(a[0], a[1], live.x, live.y, C.gold, 1, 2); if (st.tool === 'circle') { const r = Math.hypot(live.x - a[0], live.y - a[1]); for (let k = 0; k < 48; k++) { const t0 = k / 48 * 2 * Math.PI, t1 = (k + 1) / 48 * 2 * Math.PI; if (k % 2) px.line(a[0] + r * Math.cos(t0), a[1] + r * Math.sin(t0), a[0] + r * Math.cos(t1), a[1] + r * Math.sin(t1), C.gold) } } }
    st.chain.forEach((q, i) => { if (i) { const a = S(st.chain[i - 1]), b = S(q); px.line(a[0], a[1], b[0], b[1], C.gold, 2) } });
    const hot = st.grab || (st.ptr && GE.hit(st, st.ptr));
    g.pts.forEach(q => { const o = S(q), dx = q.x - cen[0], dy = q.y - cen[1], L = Math.hypot(dx, dy) || 1, ux = L > 1e-9 ? dx / L : .7, uy = L > 1e-9 ? dy / L : .7, on = q === hot || q === st.pend || st.chain.includes(q);
      px.disc(o[0], o[1], on ? 5 : 4, C.dark); px.disc(o[0], o[1], on ? 4 : 3, q.fixed ? C.dim : on ? C.ink : C.gold);
      const s = show('coords') ? q.id + '(' + f2(q.x) + ',' + f2(q.y) + ')' : q.id; px.text(s, o[0] + ux * 13, o[1] - uy * 13 - 4, C.ink, 'c') });
    notes.slice(0, 5).forEach((n, k) => px.tag(n[0].slice(0, Math.floor((W - 8) / 8)), 3, 4 + k * 12, n[1], 'l'));
    if (st.lab && st.tool !== 'move') px.tag({ point: 'CLICK TO PLACE A POINT', segment: 'CLICK TWO POINTS TO JOIN THEM', circle: 'CLICK THE CENTRE, THEN THE EDGE', polygon: 'CLICK EACH CORNER, THEN THE FIRST AGAIN', erase: 'CLICK A POINT TO REMOVE IT' }[st.tool] || '', W / 2, H - 12, C.gold);
  }
};

/* =====================================================================================
   6. Ready-made maths diagrams for the sandbox.
   ===================================================================================== */
const reg = (n, r, rot = Math.PI / 2) => Array.from({ length: n }, (_, i) => ({ id: LET[i], x: +(r * Math.cos(rot + i * 2 * Math.PI / n)).toFixed(3), y: +(r * Math.sin(rot + i * 2 * Math.PI / n)).toFixed(3) }));
PRESETS.push(
  { cat: 'MATHS', title: 'Quadratic explorer', kind: 'curves', exprs: ['y = a x^2 + b x + c'], sliders: [{ name: 'a', min: -3, max: 3, value: 1 }, { name: 'b', min: -6, max: 6, value: 0 }, { name: 'c', min: -8, max: 8, value: -4 }], caption: 'Slide a, b and c. Point at the dots to read the roots and the turning point.' },
  { cat: 'MATHS', title: 'Circle meets line', kind: 'curves', exprs: ['x^2 + y^2 = 25', 'y = m x + c'], sliders: [{ name: 'm', min: -4, max: 4, value: 1 }, { name: 'c', min: -8, max: 8, value: 1 }], caption: 'When does the line cut the circle twice, touch it once, or miss it?' },
  { cat: 'MATHS', title: 'Sine waves', kind: 'curves', exprs: ['y = a sin(b x)', 'y = sin(x)'], sliders: [{ name: 'a', min: -4, max: 4, value: 2 }, { name: 'b', min: .2, max: 4, value: 2 }], caption: 'a stretches the wave up, b squeezes it sideways.' },
  { cat: 'MATHS', title: 'A function and its slope', kind: 'curves', exprs: ['f(x) = x^3 - 3x', "y = f'(x)"], view: { xMin: -4, xMax: 4 }, caption: 'The slope curve crosses zero exactly where the function turns.' },
  { cat: 'MATHS', title: 'Regions', kind: 'curves', exprs: ['y < 6 - x', 'y >= x^2 / 4 - 3'], caption: 'Each inequality shades a region. The overlap satisfies both.' },
  { cat: 'MATHS', title: 'Polar rose', kind: 'curves', exprs: ['r = 6 sin(n theta)'], sliders: [{ name: 'n', min: 1, max: 8, value: 3, step: 1 }], caption: 'Change n and count the petals.' },
  { cat: 'MATHS', title: 'Triangle', kind: 'geo', points: [{ id: 'A', x: -4, y: -2 }, { id: 'B', x: 4, y: -2 }, { id: 'C', x: -1, y: 3 }], polygons: [['A', 'B', 'C']], caption: 'Drag a corner. The angles always add up to 180.' },
  { cat: 'MATHS', title: 'Right-angled triangle', kind: 'geo', points: [{ id: 'A', x: 0, y: 0 }, { id: 'B', x: 4, y: 0 }, { id: 'C', x: 0, y: 3 }], polygons: [['A', 'B', 'C']], caption: 'Sides 3, 4 and 5. Move B or C along the grid and check Pythagoras.' },
  { cat: 'MATHS', title: 'Circle', kind: 'geo', points: [{ id: 'O', x: 0, y: 0 }, { id: 'P', x: 3, y: 0 }], circles: [{ center: 'O', through: 'P' }], caption: 'Drag P to change the radius and watch area and circumference.' },
  { cat: 'MATHS', title: 'Hexagon', kind: 'geo', points: reg(6, 4), polygons: [[...'ABCDEF']], show: ['angles', 'area'], snap: 0, caption: 'A regular hexagon has six angles of 120. Pull it out of shape.' },
  { cat: 'MATHS', title: 'Saddle', kind: 'surface', exprs: ['(x^2 - y^2) / a'], sliders: [{ name: 'a', min: 1, max: 10, value: 4 }], range: 4, caption: 'Up one way, down the other. Drag to turn it.' },
  { cat: 'MATHS', title: 'Ripples', kind: 'surface', exprs: ['sin(k sqrt(x^2 + y^2))'], sliders: [{ name: 'k', min: .5, max: 4, value: 1.5 }], range: 6, spin: true, caption: 'A wave spreading from the middle.' }
);

/* =====================================================================================
   5b. FORCES: build a set-up from masses, pins, springs, rods, ropes and pushes, then run it.
   Every force on every object is worked out each step and drawn as a free body diagram.
   ===================================================================================== */
const MTYPES = ['spring', 'rod', 'rope'], FCOL = { W: C.coral, N: C.teal, f: C.pink, Fs: C.gold, T: C.violet, D: C.dim, F: C.sky };
const n3 = x => String(+(+x).toPrecision(3)), bsize = m => +clamp(.62 * Math.cbrt(m), .4, 2).toFixed(2);
const rot = (b, lx, ly) => { const c = Math.cos(b.a), s = Math.sin(b.a); return [lx * c - ly * s, lx * s + ly * c] };   // a spot on the box, as an offset in the world
const loc = (b, wx, wy) => { const c = Math.cos(b.a), s = Math.sin(b.a), dx = wx - b.x, dy = wy - b.y; return [dx * c + dy * s, -dx * s + dy * c] };   // and back again
const BSHAPES = ['box', 'ball', 'tri', 'ramp'], isPin = b => b.shape === 'pin';
const lverts = b => b.shape === 'tri' ? [[-b.w / 2, -b.h / 3], [b.w / 2, -b.h / 3], [0, 2 * b.h / 3]] : b.shape === 'ramp' ? [[-b.w / 3, -b.h / 3], [2 * b.w / 3, -b.h / 3], [-b.w / 3, 2 * b.h / 3]] : [[-b.w / 2, -b.h / 2], [b.w / 2, -b.h / 2], [b.w / 2, b.h / 2], [-b.w / 2, b.h / 2]];   // the outline, anticlockwise, around the centre of mass
const lbox = b => { const v = lverts(b); return [Math.min(...v.map(q => q[0])), Math.min(...v.map(q => q[1])), Math.max(...v.map(q => q[0])), Math.max(...v.map(q => q[1]))] };
const toW = (b, q) => { const o = rot(b, q[0], q[1]); return [b.x + o[0], b.y + o[1]] };
const corners = b => lverts(b).map(q => toW(b, q)), grips = b => { const l = lbox(b); return [[l[0], l[1]], [l[2], l[1]], [l[2], l[3]], [l[0], l[3]]].map(q => toW(b, q)) };
const endOf = (l, e) => { const b = l[e]; return isPin(b) ? [b.x, b.y] : toW(b, [l[e + 'x'], l[e + 'y']]) };   // where a spring, rod or rope is tied on
const lowest = b => b.shape === 'ball' ? b.y - b.w / 2 : Math.min(...corners(b).map(q => q[1]));
const lift = (st, b) => { if (!st.ground || b.fixed) return; const lo = lowest(b); if (lo < 0) b.y -= lo };
const inBox = (b, x, y) => { if (b.shape === 'ball') { const d = Math.hypot(x, y), r = b.w / 2; return d > r ? [x * r / d, y * r / d] : [x, y] } const l = lbox(b); return [clamp(x, l[0], l[2]), clamp(y, l[1], l[3])] };
const inertia = b => b.shape === 'ball' ? b.m * b.w * b.w / 8 : b.shape === 'tri' ? b.m * (b.w * b.w / 24 + b.h * b.h / 18) : b.shape === 'ramp' ? b.m * (b.w * b.w + b.h * b.h) / 18 : b.m * (b.w * b.w + b.h * b.h) / 12;   // how hard each shape is to spin
const ME = KINDS.mech = {
  name: 'FORCES', hint: 'Drag an object to move it. Drag the background to look around, scroll to zoom',
  valid: spec => Array.isArray(spec.bodies) && spec.bodies.length >= 1 && spec.bodies.length <= 24 && spec.bodies.every(q => q && typeof q.x === 'number' && typeof q.y === 'number' && isFinite(q.x + q.y)),
  buttons: [['RUN / PAUSE', st => ME.run(st, !st.run)], ['RESET', st => ME.reset(st)], ['ZOOM +', st => zoomView(st, .7)], ['ZOOM -', st => zoomView(st, 1 / .7)], ['FIT', st => ME.home(st)]],
  init(st, spec) { st.lab = !!spec.lab; st.ky = 1; st.ver = 0; st.tool = 'move'; st.grab = null; st.pan = null; st.multi = new Set(); st.snap = .25; st.show = new Set(Array.isArray(spec.show) ? spec.show.map(String) : ['forces', 'values']); ME.load(st, spec); ME.home(st); if (spec.run) ME.run(st, true) },
  load(st, spec) {
    const bodies = [], by = {}, links = [], forces = [], at = (b, q) => isPin(b) || !Array.isArray(q) ? [0, 0] : inBox(b, num(q[0], 0, -50, 50), num(q[1], 0, -50, 50));
    (Array.isArray(spec.bodies) ? spec.bodies : []).slice(0, 24).forEach((q, i) => { if (!q || !isFinite(q.x + q.y)) return; const id = String(q.id != null ? q.id : LET[i]).slice(0, 3); if (by[id]) return; const m = num(q.m, 1, .05, 1000);
      const shape = BSHAPES.includes(q.shape) ? q.shape : q.fixed && q.w == null ? 'pin' : 'box', w = num(q.w, bsize(m), .2, 8);
      by[id] = { id, x: +q.x, y: +q.y, m, shape, fixed: !!q.fixed, vx: num(q.vx, 0, -100, 100), vy: num(q.vy, 0, -100, 100), w, h: shape === 'ball' ? w : num(q.h, bsize(m), .2, 8), a: num(q.angle, 0, -360, 360) * Math.PI / 180, om: 0 }; bodies.push(by[id]) });
    st.ground = spec.ground !== false; bodies.forEach(b => lift(st, b));
    (Array.isArray(spec.links) ? spec.links : []).slice(0, 40).forEach(l => { const a = l && by[String(l.a)], b = l && by[String(l.b)]; if (!a || !b || a === b || !MTYPES.includes(l.type)) return; const p = at(a, l.aAt), q = at(b, l.bAt), o = { type: l.type, a, b, ax: p[0], ay: p[1], bx: q[0], by: q[1], k: num(l.k, 20, .1, 5000), c: num(l.c, 0, 0, 100) }, e0 = endOf(o, 'a'), e1 = endOf(o, 'b'); o.len = num(l.len, Math.hypot(e1[0] - e0[0], e1[1] - e0[1]), .05, 200); links.push(o) });
    (Array.isArray(spec.forces) ? spec.forces : []).slice(0, 16).forEach(f => { const on = f && by[String(f.on)]; if (!on || on.fixed) return; const p = at(on, f.at); forces.push({ on, fx: num(f.fx, 0, -1e4, 1e4), fy: num(f.fy, 0, -1e4, 1e4), px: p[0], py: p[1], label: String(f.label || 'F').slice(0, 8) }) });
    st.g = num(spec.gravity, 9.8, 0, 30); st.mu = num(spec.mu, .3, 0, 2); st.drag = num(spec.drag, 0, 0, 5);
    st.m = { bodies, links, forces }; st.T = 0; st.run = false; st.sel = null; st.pend = null; st.multi = new Set(); st.ver++; ME.scale(st);
  },
  save: (st, home) => { const r = x => +x.toFixed(4); return { bodies: st.m.bodies.map(b => { const q = home && st.T && b.s0 ? b.s0 : [b.x, b.y, b.a, b.vx, b.vy]; return isPin(b) ? { id: b.id, x: r(q[0]), y: r(q[1]), fixed: true } : { id: b.id, x: r(q[0]), y: r(q[1]), m: b.m, shape: b.shape, fixed: b.fixed, w: b.w, h: b.h, angle: r(q[2] * 180 / Math.PI), vx: r(q[3]), vy: r(q[4]) } }),
    links: st.m.links.map(l => ({ type: l.type, a: l.a.id, b: l.b.id, aAt: [r(l.ax), r(l.ay)], bAt: [r(l.bx), r(l.by)], k: l.k, len: r(l.len), c: l.c })), forces: st.m.forces.map(f => ({ on: f.on.id, fx: f.fx, fy: f.fy, at: [r(f.px), r(f.py)], label: f.label })), gravity: st.g, ground: st.ground, mu: st.mu, drag: st.drag, show: [...st.show] } },
  mark(st) { st.m.bodies.forEach(b => { b.s0 = [b.x, b.y, b.a, b.vx, b.vy] }) },   // remember where everything starts
  run(st, on) { if (on && !st.T) ME.mark(st); st.run = !!on; st.ver++ },
  reset(st) { st.m.bodies.forEach(b => { if (b.s0) { [b.x, b.y, b.a, b.vx, b.vy] = b.s0 } b.om = 0; b.tr = [] }); st.T = 0; st.run = false; st.grab = null; st.ver++ },   // back to the start; anything added or changed since stays
  home(st) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; st.m.bodies.forEach(b => (isPin(b) ? [[b.x, b.y]] : corners(b)).forEach(q => { x0 = Math.min(x0, q[0] - .7); x1 = Math.max(x1, q[0] + .7); y0 = Math.min(y0, q[1] - .7); y1 = Math.max(y1, q[1] + .7) }));
    if (!isFinite(x0)) { x0 = -6; x1 = 6; y0 = 0; y1 = 6 } if (st.ground) y0 = Math.min(y0, -.6); const room = st.lab && st.W > 300 ? 160 : 0; st.s = Math.max((x1 - x0) / ((st.W - room) * .8), (y1 - y0) / (st.H * .62), 6 / st.W); st.cx = (x0 + x1) / 2 + room / 2 * st.s; st.cy = (y0 + y1) / 2; st.ver++ },   // in the pop-up the picture keeps clear of the force diagram in the corner
  wheel(st, dy) { zoomView(st, Math.exp(clamp(dy, -60, 60) * .004), st.ptr) },
  scale(st) { let top = 5; st.m.bodies.forEach(b => { if (!b.fixed) top = Math.max(top, b.m * st.g, ...(b.fl || []).map(f => Math.hypot(f.x, f.y))) }); st.m.forces.forEach(f => { top = Math.max(top, Math.hypot(f.fx, f.fy)) }); st.fs = 2.4 / top },   // metres of arrow for each newton
  from(f) { const o = rot(f.on, f.px, f.py); return [f.on.x + o[0], f.on.y + o[1]] },   // where a push acts
  arrows(st) { const s = st.sel, set = st.multi.size ? [...st.multi] : s && s.kind === 'body' ? [s.ref] : []; if (!set.length || (st.tool !== 'move' && st.tool !== 'select')) return null;   // the move arrows on whatever is chosen: one for across, one for up
    const b = set[0], half = set.length === 1 && !isPin(b) ? Math.max(b.w, b.h) / 2 : .3; return { set, o: [set.reduce((a, q) => a + q.x, 0) / set.length, set.reduce((a, q) => a + q.y, 0) / set.length], L: half + 34 * st.s } },
  hit(st, q) { const v = view(st), M = st.m, s = st.sel, near = (x, y, r) => Math.hypot(v.X(x) - q.x, v.Y(y) - q.y) < r; let best = null, bd = Infinity;
    const gz = ME.arrows(st); if (gz) for (const i of [0, 1]) if (near(gz.o[0] + (i ? 0 : gz.L), gz.o[1] + (i ? gz.L : 0), 9)) return { kind: 'axis', i, set: gz.set };
    if (s && s.kind === 'body' && !isPin(s.ref) && st.tool === 'move') { const i = grips(s.ref).findIndex(c => near(c[0], c[1], 6)); if (i >= 0) return { kind: 'size', ref: s.ref, i } }
    if (s && s.kind === 'link' && st.tool === 'move') for (const e of ['a', 'b']) { const p = endOf(s.ref, e); if (!isPin(s.ref[e]) && near(p[0], p[1], 6)) return { kind: 'end', ref: s.ref, end: e } }
    M.forces.forEach(f => { const o = ME.from(f), d = Math.hypot(v.X(o[0] + f.fx * st.fs) - q.x, v.Y(o[1] + f.fy * st.fs) - q.y); if (d < 7 && d < bd) { bd = d; best = { kind: 'force', ref: f } } }); if (best) return best;
    const wx = v.x(q.x), wy = v.y(q.y), pad = 3 * st.s; for (let i = M.bodies.length - 1; i >= 0; i--) { const b = M.bodies[i]; if (isPin(b)) { if (near(b.x, b.y, 8)) return { kind: 'body', ref: b }; continue } const l = loc(b, wx, wy), k = lbox(b); if (l[0] >= k[0] - pad && l[0] <= k[2] + pad && l[1] >= k[1] - pad && l[1] <= k[3] + pad) return { kind: 'body', ref: b } }
    M.links.forEach(l => { const p = endOf(l, 'a'), r = endOf(l, 'b'), ax = v.X(p[0]), ay = v.Y(p[1]), bx = v.X(r[0]), by = v.Y(r[1]), L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = clamp(((q.x - ax) * (bx - ax) + (q.y - ay) * (by - ay)) / L2, 0, 1), d = Math.hypot(ax + (bx - ax) * t - q.x, ay + (by - ay) * t - q.y); if (d < 6 && d < bd) { bd = d; best = { kind: 'link', ref: l } } });
    return best },
  at(st, q, free) { const v = view(st), sn = x => free ? x : R(x / st.snap) * st.snap; return { x: sn(v.x(q.x)), y: sn(v.y(q.y)) } },
  spot(st, b, q) { if (isPin(b)) return [0, 0]; const v = view(st), l = inBox(b, ...loc(b, v.x(q.x), v.y(q.y))); return Math.hypot(l[0], l[1]) < Math.max(.08, 5 * st.s, .2 * Math.min(b.w, b.h)) ? [0, 0] : [+l[0].toFixed(2), +l[1].toFixed(2)] },   // the place on a box that was pressed; close to the middle counts as the middle
  addBody(st, q, shape) { const M = st.m; if (M.bodies.length >= 24) return null; const w = ME.at(st, q), used = new Set(M.bodies.map(b => b.id)), big = shape === 'ramp', b = { id: [...LET].find(l => !used.has(l)), x: w.x, y: w.y, m: 1, shape, fixed: shape === 'pin', vx: 0, vy: 0, w: big ? 3 : bsize(1), h: big ? 1.5 : bsize(1), a: 0, om: 0 }; lift(st, b); b.s0 = [b.x, b.y, 0, 0, 0]; M.bodies.push(b); return b },
  resize(st, b, w, h) { w = clamp(w, .2, 8); h = clamp(h, .2, 8); if (b.shape === 'ball') w = h = w !== b.w ? w : h; const kx = w / b.w, ky = h / b.h; st.m.links.forEach(l => { if (l.a === b) { l.ax *= kx; l.ay *= ky } if (l.b === b) { l.bx *= kx; l.by *= ky } }); st.m.forces.forEach(f => { if (f.on === b) { f.px *= kx; f.py *= ky } }); b.w = w; b.h = h; lift(st, b); ME.fit(st, b) },
  fit(st, b) { if (!st.T) st.m.links.forEach(l => { if (l.type !== 'spring' && (l.a === b || l.b === b)) { const p = endOf(l, 'a'), q = endOf(l, 'b'); l.len = Math.max(.05, Math.hypot(q[0] - p[0], q[1] - p[1])) } }) },   // before it runs, rods and ropes follow what you change
  remove(st, h) { const M = st.m; if (h.kind === 'body') { M.bodies = M.bodies.filter(b => b !== h.ref); M.links = M.links.filter(l => l.a !== h.ref && l.b !== h.ref); M.forces = M.forces.filter(f => f.on !== h.ref); st.multi.delete(h.ref) } else if (h.kind === 'link') M.links = M.links.filter(l => l !== h.ref); else M.forces = M.forces.filter(f => f !== h.ref); st.sel = null; st.pend = null; st.grab = null; st.ver++ },
  grow(st, k) { const B = [...st.multi]; if (!B.length) return; const cx = B.reduce((a, b) => a + b.x, 0) / B.length, cy = B.reduce((a, b) => a + b.y, 0) / B.length; B.forEach(b => { b.x = cx + (b.x - cx) * k; b.y = cy + (b.y - cy) * k; if (!isPin(b)) ME.resize(st, b, +(b.w * k).toFixed(2), +(b.h * k).toFixed(2)) }); st.m.links.forEach(l => { if (st.multi.has(l.a) && st.multi.has(l.b)) l.len = Math.max(.05, l.len * k) }); B.forEach(b => { lift(st, b); ME.fit(st, b) }); st.ver++ },   // make every chosen thing bigger or smaller together, about their middle
  tool(st, t) { st.tool = t; st.pend = null; st.ver++ },
  down(st, q) { const h = ME.hit(st, q), t = st.tool, M = st.m, v = view(st); st.ver++;
    if (h && h.kind === 'axis') { st.grab = { kind: 'axis', i: h.i, set: h.set, wx: v.x(q.x), wy: v.y(q.y), p0: h.set.map(b => [b.x, b.y]) }; return }
    if (t === 'select') { if (h && h.kind === 'body') { if (st.multi.has(h.ref)) st.multi.delete(h.ref); else st.multi.add(h.ref) } else { st.multi.clear(); st.band = [q.x, q.y, q.x, q.y] } st.sel = null; return }
    if (t === 'move') { if (!h) { st.sel = null; st.multi.clear(); st.pan = [q.x, q.y, st.cx, st.cy] } else if (h.kind === 'size' || h.kind === 'end') st.grab = h; else { if (h.kind === 'body' && !st.multi.has(h.ref)) st.multi.clear(); st.sel = h; if (h.kind === 'body') { const set = st.multi.has(h.ref) ? [...st.multi] : [h.ref]; st.grab = { kind: 'body', ref: h.ref, set, wx: v.x(q.x), wy: v.y(q.y), p0: set.map(b => [b.x, b.y]) } } else if (h.kind === 'force') st.grab = h } return }
    if (t === 'erase') { if (h) ME.remove(st, h); return }
    if (t === 'pin' || BSHAPES.includes(t)) { if (h && h.kind === 'body') { st.sel = h; return } const b = ME.addBody(st, q, t); if (b) st.sel = { kind: 'body', ref: b }; return }
    if (t === 'force') { const b = h && h.kind === 'body' ? h.ref : null; if (!b || b.fixed || M.forces.length >= 16) return; const f = { on: b, fx: 0, fy: 0, px: 0, py: 0, label: 'F' };   // a new force acts through the middle, so it pushes without spinning; move it in the side panel
       M.forces.push(f); st.sel = { kind: 'force', ref: f }; st.grab = { kind: 'force', ref: f, fresh: true }; return }
    const b = h && h.kind === 'body' ? h.ref : ME.addBody(st, q, 'pin'); if (!b) return; const p = ME.spot(st, b, q);   // a spring, rod or rope: tied on wherever you press; empty space becomes a pin
    if (st.pend && st.pend.b !== b) { const a = st.pend.b; if (M.links.length < 40 && !(a.fixed && b.fixed)) { const l = { type: t, a, b, ax: st.pend.x, ay: st.pend.y, bx: p[0], by: p[1], k: 20, c: 0 }, e0 = endOf(l, 'a'), e1 = endOf(l, 'b'); l.len = Math.max(.05, Math.hypot(e1[0] - e0[0], e1[1] - e0[1])); M.links.push(l); st.sel = { kind: 'link', ref: l } } st.pend = null } else st.pend = { b, x: p[0], y: p[1] } },
  drag(st, q) { const g = st.grab, v = view(st), wx = v.x(q.x), wy = v.y(q.y); st.ver++;
    if (st.band) { st.band[2] = q.x; st.band[3] = q.y; const x0 = Math.min(st.band[0], q.x), x1 = Math.max(st.band[0], q.x), y0 = Math.min(st.band[1], q.y), y1 = Math.max(st.band[1], q.y); st.multi = new Set(st.m.bodies.filter(b => { const X = v.X(b.x), Y = v.Y(b.y); return X >= x0 && X <= x1 && Y >= y0 && Y <= y1 })) }
    else if (g && g.kind === 'axis') { const live = st.run || st.T > 0, d = g.i ? wy - g.wy : wx - g.wx, k = live ? d : R(d / st.snap) * st.snap; g.set.forEach((b, i) => { b.x = g.p0[i][0] + (g.i ? 0 : k); b.y = g.p0[i][1] + (g.i ? k : 0); b.vx = b.vy = b.om = 0; lift(st, b); ME.fit(st, b) }) }   // an arrow moves things along its own direction only
    else if (g && g.kind === 'body') { const live = st.run || st.T > 0, sn = x => live ? x : R(x / st.snap) * st.snap, dx = sn(wx - g.wx), dy = sn(wy - g.wy); g.set.forEach((b, i) => { b.x = g.p0[i][0] + dx; b.y = g.p0[i][1] + dy; b.vx = b.vy = b.om = 0; lift(st, b); ME.fit(st, b) }) }   // everything chosen moves together
    else if (g && g.kind === 'size') { const b = g.ref, l = loc(b, wx, wy), k = lbox(b), gx = g.i === 0 || g.i === 3 ? k[0] : k[2], gy = g.i < 2 ? k[1] : k[3], sn = x => Math.max(.2, R(x * 10) / 10); ME.resize(st, b, sn(b.w * Math.abs(l[0] / gx)), b.shape === 'ball' ? b.w : sn(b.h * Math.abs(l[1] / gy))) }   // pull a corner grip to stretch the shape
    else if (g && g.kind === 'end') { const l = g.ref, p = ME.spot(st, l[g.end], q); l[g.end + 'x'] = p[0]; l[g.end + 'y'] = p[1]; ME.fit(st, l[g.end]) }
    else if (g) { const f = g.ref, o = ME.from(f); f.fx = R((wx - o[0]) / st.fs * 2) / 2; f.fy = R((wy - o[1]) / st.fs * 2) / 2 }
    else if (st.pan) { st.cx = st.pan[2] - (q.x - st.pan[0]) * st.s; st.cy = st.pan[3] + (q.y - st.pan[1]) * st.s } },
  up(st) { const g = st.grab; if (g && g.kind === 'force' && Math.hypot(g.ref.fx, g.ref.fy) < .5 && g.fresh) ME.remove(st, g); st.grab = null; st.pan = null; st.band = null; st.ver++ },
  step(st, dt) { if (st.run) ME.sim(st, Math.min(dt, .05)) },
  sim(st, dt, quiet) { const n = clamp(Math.round(dt * 1200), 1, 60), M = st.m; M.bodies.forEach(b => { b.acc = new Map() }); for (let k = 0; k < n; k++) ME.sub(st, dt / n, 1 / n);
    M.bodies.forEach(b => { b.fl = [...b.acc.values()]; b.acc = null; if (!quiet && !b.fixed) { (b.tr || (b.tr = [])).push([b.x, b.y]); if (b.tr.length > 260) b.tr.shift() } }); if (!quiet) { st.T += dt; st.ver++ } },
  sub(st, h, w) {   // one small step: add up the forces and their turning effects, move and turn, then make rods, ropes, the ground and touching boxes hold
    const M = st.m, held = st.grab && st.grab.set ? st.grab.set : [], inv = b => b.fixed || held.includes(b) ? 0 : 1 / b.m, invI = b => inv(b) ? 1 / inertia(b) : 0, h2 = h * h;
    const gw = (b, rx, ry, nx, ny) => { const im = inv(b); if (!im) return 0; const c = rx * ny - ry * nx; return im + c * c * invI(b) };   // how easily a shove at this spot moves the box
    const nudge = (b, rx, ry, px, py) => { const im = inv(b); if (!im) return; b.x += px * im; b.y += py * im; b.a += (rx * py - ry * px) * invI(b) };
    const note = (b, key, t, name, fx, fy, rx, ry) => { if (b.fixed) return; let e = b.acc.get(key); if (!e) b.acc.set(key, e = { t, name, x: 0, y: 0, rx: 0, ry: 0 }); e.x += fx * w; e.y += fy * w; e.rx = rx || 0; e.ry = ry || 0 };
    const push = (b, key, t, name, fx, fy, rx, ry) => { b.fx += fx; b.fy += fy; b.tq += (rx || 0) * fy - (ry || 0) * fx; note(b, key, t, name, fx, fy, rx, ry) };
    M.bodies.forEach(b => { b.fx = 0; b.fy = 0; b.tq = 0; b.ox = b.x; b.oy = b.y; b.oa = b.a; if (st.g) push(b, 'W', 'W', 'W', 0, -b.m * st.g); if (st.drag) { push(b, 'D', 'D', 'D', -st.drag * b.vx, -st.drag * b.vy); b.tq -= st.drag * b.om * inertia(b) / b.m } });
    M.forces.forEach(f => { const o = rot(f.on, f.px, f.py); push(f.on, f, 'F', f.label, f.fx, f.fy, o[0], o[1]) });
    const vel = (b, rx, ry) => [b.vx - b.om * ry, b.vy + b.om * rx];
    M.links.forEach(l => { l.lam = 0; if (l.type !== 'spring') return; const p = endOf(l, 'a'), q = endOf(l, 'b'), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1e-9, ux = dx / d, uy = dy / d, ra = [p[0] - l.a.x, p[1] - l.a.y], rb = [q[0] - l.b.x, q[1] - l.b.y], va = vel(l.a, ra[0], ra[1]), vb = vel(l.b, rb[0], rb[1]), F = l.k * (d - l.len) + l.c * ((vb[0] - va[0]) * ux + (vb[1] - va[1]) * uy);
      push(l.a, l, 'Fs', 'Fs', ux * F, uy * F, ra[0], ra[1]); push(l.b, l, 'Fs', 'Fs', -ux * F, -uy * F, rb[0], rb[1]) });
    M.bodies.forEach(b => { if (!inv(b)) { b.vx = b.vy = b.om = 0; return } b.vx += b.fx / b.m * h; b.vy += b.fy / b.m * h; b.om += b.tq * invI(b) * h; b.x += b.vx * h; b.y += b.vy * h; b.a += b.om * h });
    const solid = M.bodies.filter(b => !isPin(b)), cont = new Map(), prev = (b, rx, ry) => { const d = b.oa - b.a, c = Math.cos(d), s = Math.sin(d); return [b.ox + rx * c - ry * s, b.oy + rx * s + ry * c] };   // where this spot of a body was when the step began
    const meet = (A, B, key, p, n, dep) => { const ra = [p[0] - A.x, p[1] - A.y], rb = B ? [p[0] - B.x, p[1] - B.y] : [0, 0], ws = gw(A, ra[0], ra[1], n[0], n[1]) + (B ? gw(B, rb[0], rb[1], n[0], n[1]) : 0); if (!ws) return; const c = dep / ws; nudge(A, ra[0], ra[1], n[0] * c, n[1] * c); if (B) nudge(B, rb[0], rb[1], -n[0] * c, -n[1] * c); const e = cont.get(key) || { A, B, c: 0 }; e.c += c; e.n = n; e.p = p; cont.set(key, e) };   // A is pushed out of B (or out of the ground) along n
    const edges = (B, l, f) => { const vs = lverts(B); for (let i = 0; i < vs.length; i++) { const a = vs[i], b = vs[(i + 1) % vs.length], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey), nx = ey / L, ny = -ex / L; f(a, ex, ey, L, nx, ny, (l[0] - a[0]) * nx + (l[1] - a[1]) * ny) } };
    const within = (B, p) => { const l = loc(B, p[0], p[1]); let best = Infinity, bn = null, out = false; edges(B, l, (a, ex, ey, L, nx, ny, d) => { if (d >= 0) out = true; else if (-d < best) { best = -d; bn = [nx, ny] } }); return out ? null : [rot(B, bn[0], bn[1]), best] };   // a point inside a shape leaves by its nearest face
    const ballOn = (A, B, key) => { const r = A.w / 2, l = loc(B, A.x, A.y); let top = -Infinity, tn = null, near = Infinity, q = null; edges(B, l, (a, ex, ey, L, nx, ny, d) => { if (d > top) { top = d; tn = [nx, ny] } const t = clamp(((l[0] - a[0]) * ex + (l[1] - a[1]) * ey) / (L * L), 0, 1), cx = a[0] + ex * t, cy = a[1] + ey * t, dd = Math.hypot(l[0] - cx, l[1] - cy); if (dd < near) { near = dd; q = [cx, cy] } });
      if (top <= 0) { const n = rot(B, tn[0], tn[1]); meet(A, B, key, [A.x - n[0] * r, A.y - n[1] * r], n, r - top) } else if (near < r && near > 1e-9) { const n = rot(B, (l[0] - q[0]) / near, (l[1] - q[1]) / near); meet(A, B, key, toW(B, q), n, r - near) } };
    for (let it = 0; it < 6; it++) {
      M.links.forEach(l => { if (l.type === 'spring') return; const a = l.a, b = l.b, p = endOf(l, 'a'), q = endOf(l, 'b'), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1e-9, err = d - l.len; if (l.type === 'rope' && err <= 0) return; const ux = dx / d, uy = dy / d, ra = [p[0] - a.x, p[1] - a.y], rb = [q[0] - b.x, q[1] - b.y], ws = gw(a, ra[0], ra[1], ux, uy) + gw(b, rb[0], rb[1], ux, uy); if (!ws) return; const c = err / ws; nudge(a, ra[0], ra[1], ux * c, uy * c); nudge(b, rb[0], rb[1], -ux * c, -uy * c); l.lam += c });
      for (let i = 0; i < solid.length; i++) for (let j = 0; j < solid.length; j++) { const A = solid[i], B = solid[j]; if (i === j || !(inv(A) + inv(B)) || Math.hypot(B.x - A.x, B.y - A.y) > (Math.hypot(A.w, A.h) + Math.hypot(B.w, B.h)) * .75) continue;
        if (A.shape === 'ball') { if (B.shape !== 'ball') ballOn(A, B, i + '|' + j); else if (i < j) { const dx = A.x - B.x, dy = A.y - B.y, d = Math.hypot(dx, dy) || 1e-9, over = (A.w + B.w) / 2 - d; if (over > 0) meet(A, B, i + '|' + j, [B.x + dx / d * B.w / 2, B.y + dy / d * B.w / 2], [dx / d, dy / d], over) } }
        else if (B.shape !== 'ball') corners(A).forEach((p, k) => { const r = within(B, p); if (r) meet(A, B, i + '|' + j + '|' + k, p, r[0], r[1]) }) }
      if (st.ground) solid.forEach((b, i) => { if (!inv(b)) return; if (b.shape === 'ball') { const lo = b.y - b.w / 2; if (lo < 0) meet(b, null, i + '|g', [b.x, lo], [0, 1], -lo) } else corners(b).forEach((p, k) => { if (p[1] < 0) meet(b, null, i + '|g|' + k, p, [0, 1], -p[1]) }) });
    }
    M.links.forEach(l => { if (l.type === 'spring' || !l.lam) return; const p = endOf(l, 'a'), q = endOf(l, 'b'), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1e-9, F = l.lam / h2; note(l.a, l, 'T', 'T', dx / d * F, dy / d * F, p[0] - l.a.x, p[1] - l.a.y); note(l.b, l, 'T', 'T', -dx / d * F, -dy / d * F, q[0] - l.b.x, q[1] - l.b.y) });
    const agg = new Map();   // friction: each touching spot resists sliding, up to its share of the grip; then one normal force and one friction force for each pair
    cont.forEach(e => { const A = e.A, B = e.B, n = e.n, p = e.p, t = [-n[1], n[0]], ra = [p[0] - A.x, p[1] - A.y], rb = B ? [p[0] - B.x, p[1] - B.y] : [0, 0], pa = prev(A, ra[0], ra[1]), pb = B ? prev(B, rb[0], rb[1]) : p, d = (pb[0] - pa[0]) * t[0] + (pb[1] - pa[1]) * t[1], wt = gw(A, ra[0], ra[1], t[0], t[1]) + (B ? gw(B, rb[0], rb[1], t[0], t[1]) : 0); let lt = 0;
      if (wt) { lt = clamp(-d / wt, -st.mu * e.c, st.mu * e.c); nudge(A, ra[0], ra[1], t[0] * lt, t[1] * lt); if (B) nudge(B, rb[0], rb[1], -t[0] * lt, -t[1] * lt) }
      const k = A.id + '|' + (B ? B.id : ''), g = agg.get(k) || { A, B, nx: 0, ny: 0, fx: 0, fy: 0, px: 0, py: 0, c: 0 }; g.nx += n[0] * e.c; g.ny += n[1] * e.c; g.fx += t[0] * lt; g.fy += t[1] * lt; g.px += p[0] * e.c; g.py += p[1] * e.c; g.c += e.c; agg.set(k, g) });
    agg.forEach(g => { if (!g.c) return; const x = g.px / g.c, y = g.py / g.c, rub = Math.hypot(g.fx, g.fy) > 1e-12, A = g.A, B = g.B; note(A, 'N' + (B ? B.id : ''), 'N', 'N', g.nx / h2, g.ny / h2, x - A.x, y - A.y); if (rub) note(A, 'f' + (B ? B.id : ''), 'f', 'f', g.fx / h2, g.fy / h2, x - A.x, y - A.y);
      if (B) { note(B, 'N' + A.id, 'N', 'N', -g.nx / h2, -g.ny / h2, x - B.x, y - B.y); if (rub) note(B, 'f' + A.id, 'f', 'f', -g.fx / h2, -g.fy / h2, x - B.x, y - B.y) } });
    M.bodies.forEach(b => { if (!inv(b)) return; b.vx = (b.x - b.ox) / h; b.vy = (b.y - b.oy) / h; b.om = (b.a - b.oa) / h });
  },
  probe(st) { const M = st.m, keep = M.bodies.map(b => [b.x, b.y, b.vx, b.vy, b.a, b.om]); ME.sim(st, 1 / 60, true); M.bodies.forEach((b, i) => { [b.x, b.y, b.vx, b.vy, b.a, b.om] = keep[i] }) },   // the forces at this instant, without moving anything
  energy(st) { let ke = 0, pe = 0; st.m.bodies.forEach(b => { if (b.fixed) return; ke += .5 * b.m * (b.vx * b.vx + b.vy * b.vy) + .5 * inertia(b) * b.om * b.om; pe += b.m * st.g * b.y }); st.m.links.forEach(l => { if (l.type === 'spring') { const p = endOf(l, 'a'), q = endOf(l, 'b'), e = Math.hypot(q[0] - p[0], q[1] - p[1]) - l.len; pe += .5 * l.k * e * e } }); return { ke, pe } },
  sig: st => st.ver + ' ' + (st.ptr ? R(st.ptr.x) + ',' + R(st.ptr.y) : ''),
  draw(st, px) {
    drawGrid(st, px); const v = view(st), M = st.m, W = st.W, H = st.H, show = k => st.show.has(k), S = b => [v.X(b.x), v.Y(b.y)], P = q => [v.X(q[0]), v.Y(q[1])], is = x => st.sel && st.sel.ref === x;
    if (!st.T && st.pv !== st.ver) { ME.probe(st); st.pv = st.ver } if (!st.T && !st.grab) ME.scale(st);
    const used = [], label = (s, x, y, col) => { const w = s.length * 8 + 4; x = clamp(x, w / 2 + 1, W - w / 2 - 1); let yy = y; for (const d of [0, -14, 14, -28, 28, -42, 42]) { yy = clamp(y + d, 2, H - 12); if (!used.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - yy) < 14)) break } used.push([x, yy, w]); px.tag(s, x, yy, col) };   // labels step aside for each other
    if (st.ground) { const y = R(v.Y(0)); if (y < H && y > -8) { px.rect(0, y, W, 2, C.dim); for (let x = 4; x < W + 8; x += 8) px.line(x, y + 3, x - 5, y + 8, C.line) } }
    if (show('trail')) M.bodies.forEach((b, i) => (b.tr || []).forEach((q, k) => { if (k % 2) px.rect(v.X(q[0]), v.Y(q[1]), 1, 1, PAL[i % PAL.length]) }));
    const hot = st.ptr && !st.grab && !st.band ? ME.hit(st, st.ptr) : null, arrows = [];
    M.bodies.forEach((b, i) => { const o = S(b), on = is(b) || st.multi.has(b) || (hot && hot.ref === b) || (st.pend && st.pend.b === b);
      if (isPin(b)) { px.box(o[0] - 4, o[1] - 4, 9, 9, on ? C.ink : C.dim); return }
      const cs = grips(b).map(P), fill = b.fixed ? '#574e85' : PAL[i % PAL.length];
      if (b.shape === 'ball') { const r = Math.max(3, R(b.w / 2 / st.s)), e = P(toW(b, [b.w / 2, 0])); px.disc(o[0], o[1], r + 1, on ? C.ink : C.dark); px.disc(o[0], o[1], r, fill); px.line(o[0], o[1], e[0], e[1], C.dark, 1) }   // the spoke shows it turning
      else { const vs = corners(b).map(P); px.poly(vs, fill); vs.forEach((c, k) => { const d = vs[(k + 1) % vs.length]; px.line(c[0], c[1], d[0], d[1], on ? C.ink : C.dark, on ? 2 : 1) }) }
      if (b.fixed) { px.text(b.id, o[0], o[1] - 3, C.ink, 'c'); return }
      if (Math.min(b.w, b.h) / st.s >= 12) px.text(b.id, o[0], o[1] - 3, C.dark, 'c'); else px.text(b.id, o[0], Math.min(...cs.map(c => c[1])) - 11, C.ink, 'c');
      if (show('values')) label(n3(b.m) + 'kg', o[0], Math.max(...cs.map(c => c[1])) + 5, C.dim);
      let nx = 0, ny = 0; (b.fl || []).forEach(f => { nx += f.x; ny += f.y; if (show('forces') || f.t === 'F') arrows.push([[v.X(b.x + f.rx), v.Y(b.y + f.ry)], f.x, f.y, FCOL[f.t], f.name, 2]) });
      if (show('net')) arrows.push([o, nx, ny, C.ink, 'NET', 1]);
      if (show('velocity') && Math.hypot(b.vx, b.vy) > .05) { const k = .25 / st.s; px.arrow(o[0], o[1], o[0] + b.vx * k, o[1] - b.vy * k, '#9be05a', 1); label('v ' + n3(Math.hypot(b.vx, b.vy)), o[0] + b.vx * k, o[1] - b.vy * k - 10, '#9be05a') } });
    M.links.forEach(l => { const a = P(endOf(l, 'a')), b = P(endOf(l, 'b')), d = Math.hypot(b[0] - a[0], b[1] - a[1]) * st.s, on = is(l);   // drawn over the boxes, so you can see where each one is tied on
      if (l.type === 'spring') { const e = d - l.len; px.zig(a[0], a[1], b[0], b[1], on ? C.ink : e > .03 ? C.coral : e < -.03 ? C.sky : C.gold, clamp(R(l.len * 4), 6, 20), 4) }
      else if (l.type === 'rod') px.line(a[0], a[1], b[0], b[1], on ? C.ink : C.dim, 3); else px.line(a[0], a[1], b[0], b[1], on ? C.ink : C.violet, 1, d < l.len - 1e-3 ? 2 : 0);
      [['a', a], ['b', b]].forEach(([e, p]) => { if (isPin(l[e])) return; px.disc(p[0], p[1], on ? 3 : 2, C.dark); px.disc(p[0], p[1], on ? 2 : 1, on ? C.gold : C.ink) }) });
    if (st.pend && st.ptr) { const o = isPin(st.pend.b) ? [0, 0] : rot(st.pend.b, st.pend.x, st.pend.y), a = P([st.pend.b.x + o[0], st.pend.b.y + o[1]]); px.line(a[0], a[1], st.ptr.x, st.ptr.y, C.gold, 1, 2) }
    if (st.sel && st.sel.kind === 'body' && !isPin(st.sel.ref) && st.tool === 'move') grips(st.sel.ref).map(P).forEach(c => px.box(c[0] - 3, c[1] - 3, 7, 7, C.ink));   // corner grips: drag one to stretch the box
    arrows.forEach(([o, fx, fy, col, name, t]) => { const mag = Math.hypot(fx, fy); if (mag < .05) return; const k = st.fs / st.s, tx = o[0] + fx * k, ty = o[1] - fy * k, L = Math.hypot(tx - o[0], ty - o[1]) || 1, s = show('values') ? name + ' ' + n3(mag) + 'N' : name; px.arrow(o[0], o[1], tx, ty, col, t); label(s, tx + (tx - o[0]) / L * (s.length * 4 + 6) * Math.abs(tx - o[0]) / L, ty + (ty - o[1]) / L * 10 - 4, col) });
    if (st.tool === 'move' || st.tool === 'force') M.forces.forEach(f => { const o = P(ME.from(f)), k = st.fs / st.s; px.box(o[0] + f.fx * k - 2, o[1] - f.fy * k - 2, 5, 5, is(f) ? C.ink : C.sky) });
    { const gz = ME.arrows(st), v2 = view(st); if (gz) [[gz.L, 0, C.coral, 'x'], [0, gz.L, C.teal, 'y']].forEach(a => { const x0 = v2.X(gz.o[0]), y0 = v2.Y(gz.o[1]), x1 = v2.X(gz.o[0] + a[0]), y1 = v2.Y(gz.o[1] + a[1]); px.arrow(x0, y0, x1, y1, C.dark, 4); px.arrow(x0, y0, x1, y1, a[2], 2); px.text(a[3], x1 + (a[0] ? 7 : 0), y1 - (a[0] ? 4 : 13), a[2], 'c') }) }
    if (st.band) { const b = st.band, x0 = Math.min(b[0], b[2]), x1 = Math.max(b[0], b[2]), y0 = Math.min(b[1], b[3]), y1 = Math.max(b[1], b[3]); px.line(x0, y0, x1, y0, C.gold, 1, 2); px.line(x1, y0, x1, y1, C.gold, 1, 2); px.line(x1, y1, x0, y1, C.gold, 1, 2); px.line(x0, y1, x0, y0, C.gold, 1, 2) }
    const notes = []; if (st.T || st.run) notes.push(['TIME ' + st.T.toFixed(2) + 's', C.ink]); if (show('energy')) { const e = ME.energy(st); notes.push(['MOVING ' + n3(e.ke) + 'J  STORED ' + n3(e.pe) + 'J  TOTAL ' + n3(e.ke + e.pe) + 'J', C.gold]) }
    notes.forEach((n, k) => px.tag(n[0].slice(0, Math.floor((W - 8) / 8)), 3, 4 + k * 12, n[1], 'l'));
    const free = M.bodies.filter(b => !b.fixed), fb = st.sel && st.sel.kind === 'body' && !st.sel.ref.fixed ? st.sel.ref : st.sel && st.sel.kind === 'force' ? st.sel.ref.on : free.length === 1 ? free[0] : null;
    if (fb && fb.fl && W > 300) {   // a free body diagram of the chosen object, in the corner
      const bw = 150, bh = 132, x0 = W - bw - 5, y0 = 30, cx = x0 + bw / 2, cy = y0 + bh / 2 + 2, top = Math.max(.05, ...fb.fl.map(f => Math.hypot(f.x, f.y))), put = [];
      px.box(x0, y0, bw, bh, C.bg, C.line); px.text('FORCES ON ' + fb.id, x0 + 5, y0 + 5, C.dim);
      const lab2 = (s, x, y, col) => { const w = s.length * 8; x = clamp(x, x0 + w / 2 + 3, x0 + bw - w / 2 - 3); let yy = y; for (const d of [0, -11, 11, -22, 22]) { yy = clamp(y + d, y0 + 17, y0 + bh - 24); if (!put.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 + 2 && Math.abs(u[1] - yy) < 10)) break } put.push([x, yy, w]); px.text(s, x, yy, col, 'c') };
      let nx = 0, ny = 0; fb.fl.forEach(f => { const mag = Math.hypot(f.x, f.y); nx += f.x; ny += f.y; if (mag < .05) return; const k = 34 / top, tx = cx + f.x * k, ty = cy - f.y * k, L = Math.hypot(tx - cx, ty - cy) || 1, s = f.name + ' ' + n3(mag), ux = (tx - cx) / L, uy = (ty - cy) / L; px.arrow(cx, cy, tx, ty, FCOL[f.t], 2); lab2(s, tx + ux * (s.length * 4 + 5) * Math.abs(ux), ty + uy * 9 - 4 + (Math.abs(ux) > .8 ? -9 : 0), FCOL[f.t]) });
      px.disc(cx, cy, 3, C.ink); const net = Math.hypot(nx, ny); px.text(net < .05 ? 'BALANCED' : 'NET ' + n3(net) + 'N', x0 + 5, y0 + bh - 12, net < .05 ? C.teal : C.ink) }
    if (st.lab && st.tool !== 'move') px.tag({ select: 'DRAG ROUND THINGS TO CHOOSE THEM', box: 'CLICK TO PLACE A BOX', ball: 'CLICK TO PLACE A BALL', tri: 'CLICK TO PLACE A TRIANGLE', ramp: 'CLICK TO PLACE A RAMP, THEN PIN IT IN PLACE', pin: 'CLICK TO PLACE A FIXED PIN', spring: 'CLICK TWO OBJECTS TO JOIN THEM WITH A SPRING', rod: 'CLICK TWO OBJECTS TO JOIN THEM WITH A ROD', rope: 'CLICK TWO OBJECTS TO JOIN THEM WITH A ROPE', force: 'PRESS ON A MASS AND DRAG OUT A FORCE', erase: 'CLICK ANYTHING TO REMOVE IT' }[st.tool] || '', W / 2, H - 26, C.gold);
  }
};
const MB = (id, x, y, m, more) => Object.assign({ id, x, y, m: m || 1 }, more), PIN = (id, x, y) => ({ id, x, y, fixed: true });
const MECHS = {
  SPRING: { bodies: [PIN('P', 0, 6), MB('A', 0, 2.8, 1)], links: [{ type: 'spring', a: 'P', b: 'A', k: 30, len: 2 }] },
  PENDULUM: { bodies: [PIN('P', 0, 6), MB('A', 3, 4, 1)], links: [{ type: 'rod', a: 'P', b: 'A' }] },
  DOUBLE: { bodies: [PIN('P', 0, 7), MB('A', 2.4, 7, 1), MB('B', 4.8, 7, 1)], links: [{ type: 'rod', a: 'P', b: 'A' }, { type: 'rod', a: 'A', b: 'B' }], show: ['forces', 'trail'] },
  COUPLED: { gravity: 0, ground: false, bodies: [PIN('P', -6, 3), MB('A', -3, 3, 1), MB('B', 2, 3, 1), PIN('Q', 6, 3)], links: [{ type: 'spring', a: 'P', b: 'A', k: 20, len: 4 }, { type: 'spring', a: 'A', b: 'B', k: 20, len: 4 }, { type: 'spring', a: 'B', b: 'Q', k: 20, len: 4 }] },
  'PUSH BOX': { mu: .4, bodies: [MB('A', -4, 0, 2, { w: 1.4, h: .8 })], forces: [{ on: 'A', fx: 12, fy: 0, label: 'PUSH' }], show: ['forces', 'values', 'net'] },
  'TIP IT': { mu: .6, bodies: [MB('A', -2, 0, 2, { w: .8, h: 2.4 })], forces: [{ on: 'A', fx: 7, fy: 0, at: [-.4, 1.1], label: 'PUSH' }], show: ['forces', 'values'] },
  'HUNG BAR': { bodies: [PIN('P', -2, 7), PIN('Q', 2.5, 7), MB('A', 0, 4, 3, { w: 5, h: .5 })], links: [{ type: 'rope', a: 'P', b: 'A', aAt: [0, 0], bAt: [-2, .25] }, { type: 'spring', a: 'Q', b: 'A', bAt: [2.5, .25], k: 60, len: 2 }], show: ['forces', 'values'] },
  HANGING: { bodies: [PIN('P', -3, 7), PIN('Q', 3, 7), MB('A', 0, 4.5, 1), MB('B', 0, 2.5, 2)], links: [{ type: 'spring', a: 'P', b: 'A', k: 40, len: 3 }, { type: 'spring', a: 'Q', b: 'A', k: 40, len: 3 }, { type: 'rope', a: 'A', b: 'B', aAt: [0, -.3], bAt: [0, .35] }] },
  STACK: { mu: .5, bodies: [MB('A', 0, 0, 4, { w: 2.4, h: .8 }), MB('B', .2, 1.3, 2, { w: 1.2, h: 1 }), MB('D', -.1, 2.6, 1, { w: .7, h: .7 })], show: ['forces', 'values'] },
  RAMP: { mu: .3, bodies: [{ id: 'R', x: 0, y: 1, m: 5, shape: 'ramp', fixed: true, w: 6, h: 3 }, MB('A', -.87, 2.77, 1, { w: .8, h: .6, angle: -26.57 }), MB('B', 1.16, 1.82, 1, { shape: 'ball', w: .7 })], show: ['forces', 'values'] },
  SHAPES: { mu: .5, bodies: [MB('A', 0, 0, 3, { shape: 'tri', w: 2.4, h: 1.6 }), MB('B', -.9, 3, 1, { shape: 'ball', w: .8 }), MB('D', 1, 3.4, 2, { w: 1.1, h: .7, angle: 20 }), MB('E', 3, 0, 2, { shape: 'ball', w: 1.2 })], show: ['forces'] },
  THROW: { bodies: [MB('A', -7, 0, 1, { shape: 'ball', vx: 7, vy: 10 })], show: ['forces', 'velocity', 'trail'] },
  EMPTY: { bodies: [] } };
PRESETS.push({ cat: 'PHYSICS', title: 'Mass on a spring', kind: 'mech', bodies: MECHS.SPRING.bodies, links: MECHS.SPRING.links, show: ['forces', 'values'], run: true, caption: 'The spring force and the weight change places as the mass bounces. Drag the mass to start it again.' },
  { cat: 'PHYSICS', title: 'Pushing a box', kind: 'mech', bodies: MECHS['PUSH BOX'].bodies, forces: MECHS['PUSH BOX'].forces, mu: .4, show: ['forces', 'values', 'net'], run: true, caption: 'Push, friction, weight and the normal force on one box. The net force is what speeds it up.' });

/* 5c. FORCES IN 3D: solid shapes in space that turn, tip, roll and push each other. Springs, rods and ropes tie on wherever you press. */
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], vlen = a => Math.hypot(a[0], a[1], a[2]);
// a turn is kept as four numbers [x, y, z, w]
const qrot = (q, v) => { const x = q[0], y = q[1], z = q[2], w = q[3], tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx] };
const qinv = q => [-q[0], -q[1], -q[2], q[3]], qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qunit = q => { const L = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / L, q[1] / L, q[2] / L, q[3] / L] }, qturn = (q, w) => { const d = qmul([w[0], w[1], w[2], 0], q); return qunit([q[0] + d[0] / 2, q[1] + d[1] / 2, q[2] + d[2] / 2, q[3] + d[3] / 2]) };   // turn a little more, by the small turn w
const qeul = e => { const h = e.map(d => d * Math.PI / 360), z = [0, 0, Math.sin(h[0]), Math.cos(h[0])], y = [0, Math.sin(h[1]), 0, Math.cos(h[1])], x = [Math.sin(h[2]), 0, 0, Math.cos(h[2])]; return qmul(qmul(z, y), x) };   // turn about up, then tip, then roll
const SH3 = ['box', 'ball', 'ramp', 'pyr'], SHN = { box: 'BOX', ball: 'BALL', ramp: 'RAMP', pyr: 'PYRAMID', tri: 'TRIANGLE' };
const solid3 = b => {   // corners, flat faces (as "n . p <= d") and which corners make each face, around the centre of mass
  const a = b.s[0] / 2, c = b.s[1] / 2, h = b.s[2], w = b.s[0];
  if (b.shape === 'ramp') { const L = Math.hypot(h, w); return { v: [[-w / 3, -c, -h / 3], [2 * w / 3, -c, -h / 3], [-w / 3, -c, 2 * h / 3], [-w / 3, c, -h / 3], [2 * w / 3, c, -h / 3], [-w / 3, c, 2 * h / 3]], pl: [[0, 0, -1, h / 3], [-1, 0, 0, w / 3], [h / L, 0, w / L, w * h / (3 * L)], [0, -1, 0, c], [0, 1, 0, c]], f: [[0, 3, 4, 1], [0, 2, 5, 3], [1, 4, 5, 2], [0, 1, 2], [3, 5, 4]] } }
  if (b.shape === 'pyr') { const La = Math.hypot(h, a), Lc = Math.hypot(h, c), z0 = -h / 4, top = 3 * h / 4; return { v: [[-a, -c, z0], [a, -c, z0], [a, c, z0], [-a, c, z0], [0, 0, top]], pl: [[0, 0, -1, h / 4], [h / La, 0, a / La, a * top / La], [-h / La, 0, a / La, a * top / La], [0, h / Lc, c / Lc, c * top / Lc], [0, -h / Lc, c / Lc, c * top / Lc]], f: [[0, 3, 2, 1], [1, 2, 4], [3, 0, 4], [2, 3, 4], [0, 1, 4]] } }
  const k = h / 2; return { v: [[-a, -c, -k], [a, -c, -k], [a, c, -k], [-a, c, -k], [-a, -c, k], [a, -c, k], [a, c, k], [-a, c, k]], pl: [[0, 0, -1, k], [0, 0, 1, k], [-1, 0, 0, a], [1, 0, 0, a], [0, -1, 0, c], [0, 1, 0, c]], f: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3], [1, 2, 6, 5], [0, 1, 5, 4], [3, 7, 6, 2]] } };
const pin3 = b => b.shape === 'pin', toW3 = (b, l) => vadd(b.p, qrot(b.q, l)), toL3 = (b, p) => qrot(qinv(b.q), vsub(p, b.p)), end3 = (l, e) => pin3(l[e]) ? l[e].p : toW3(l[e], l[e + 't']);
const iner3 = b => { const s = b.s, m = b.m; if (b.shape === 'ball') { const i = .1 * m * s[0] * s[0]; return [i, i, i] } const k = b.shape === 'box' ? 1 / 12 : .06; return [m * k * (s[1] * s[1] + s[2] * s[2]), m * k * (s[0] * s[0] + s[2] * s[2]), m * k * (s[0] * s[0] + s[1] * s[1])] };   // how hard it is to spin about each of its own axes (ramps and pyramids are estimates)
const low3 = b => b.shape === 'ball' ? b.p[2] - b.s[0] / 2 : Math.min(...solid3(b).v.map(q => toW3(b, q)[2])), lift3 = (st, b) => { if (!st.ground || b.fixed) return; const lo = low3(b); if (lo < 0) b.p[2] -= lo };
const in3 = (b, l) => { if (b.shape === 'ball') { const d = vlen(l), r = b.s[0] / 2; return d > r ? vmul(l, r / d) : l } const o = l.slice(); solid3(b).pl.forEach(p => { const d = vdot(p, o) - p[3]; if (d > 0) { o[0] -= p[0] * d; o[1] -= p[1] * d; o[2] -= p[2] * d } }); return o };
const tint = (hex, k) => '#' + [1, 3, 5].map(i => clamp(R(parseInt(hex.substr(i, 2), 16) * k), 0, 255).toString(16).padStart(2, '0')).join('');
const M3 = KINDS.mech3 = {
  name: 'FORCES IN 3D', hint: 'Drag the background to turn the view, scroll to zoom. Drag an object to slide it along the floor',
  valid: spec => Array.isArray(spec.bodies) && spec.bodies.length >= 1 && spec.bodies.length <= 24 && spec.bodies.every(q => q && typeof q.x === 'number' && typeof q.y === 'number' && typeof q.z === 'number' && isFinite(q.x + q.y + q.z)),
  buttons: [['RUN / PAUSE', st => M3.run(st, !st.run)], ['RESET', st => M3.reset(st)], ['ZOOM +', st => { st.S *= 1.3; st.ver++ }], ['ZOOM -', st => { st.S /= 1.3; st.ver++ }], ['FIT', st => M3.home(st)]],
  init(st, spec) { st.lab = !!spec.lab; st.ver = 0; st.tool = 'move'; st.grab = null; st.orbit = null; st.multi = new Set(); st.yaw = num(spec.yaw, .6, -10, 10); st.pitch = num(spec.pitch, .42, .08, 1.45); st.show = new Set(Array.isArray(spec.show) ? spec.show.map(String) : ['forces', 'values']); M3.load(st, spec); M3.home(st); if (spec.run) M3.run(st, true) },
  make(id, q) { const m = num(q.m, 1, .05, 1000), shape = SH3.includes(q.shape) ? q.shape : q.fixed && q.w == null ? 'pin' : 'ball', w = num(q.w, bsize(m), .2, 8), e = [num(q.turn, 0, -360, 360), num(q.tip, 0, -360, 360), num(q.roll, 0, -360, 360)];
    return { id, p: [+q.x, +q.y, +q.z], m, shape, fixed: !!q.fixed, s: shape === 'ball' ? [w, w, w] : [w, num(q.d, bsize(m), .2, 8), num(q.h, bsize(m), .2, 8)], e, q: qeul(e), v: [num(q.vx, 0, -100, 100), num(q.vy, 0, -100, 100), num(q.vz, 0, -100, 100)], om: [0, 0, 0] } },
  load(st, spec) { const bodies = [], by = {}, links = [], forces = [], at = (b, q) => pin3(b) || !Array.isArray(q) ? [0, 0, 0] : in3(b, [num(q[0], 0, -50, 50), num(q[1], 0, -50, 50), num(q[2], 0, -50, 50)]);
    (Array.isArray(spec.bodies) ? spec.bodies : []).slice(0, 24).forEach((q, i) => { if (!q || !isFinite(q.x + q.y + q.z)) return; const id = String(q.id != null ? q.id : LET[i]).slice(0, 3); if (by[id]) return; by[id] = M3.make(id, q); bodies.push(by[id]) });
    st.ground = spec.ground !== false; bodies.forEach(b => lift3(st, b));
    (Array.isArray(spec.links) ? spec.links : []).slice(0, 40).forEach(l => { const a = l && by[String(l.a)], b = l && by[String(l.b)]; if (!a || !b || a === b || !MTYPES.includes(l.type)) return; const o = { type: l.type, a, b, at: at(a, l.aAt), bt: at(b, l.bAt), k: num(l.k, 20, .1, 5000), c: num(l.c, 0, 0, 100) }; o.len = num(l.len, vlen(vsub(end3(o, 'b'), end3(o, 'a'))), .05, 200); links.push(o) });
    (Array.isArray(spec.forces) ? spec.forces : []).slice(0, 16).forEach(f => { const on = f && by[String(f.on)]; if (on && !on.fixed) forces.push({ on, f: [num(f.fx, 0, -1e4, 1e4), num(f.fy, 0, -1e4, 1e4), num(f.fz, 0, -1e4, 1e4)], t: at(on, f.at), label: String(f.label || 'F').slice(0, 8) }) });
    st.g = num(spec.gravity, 9.8, 0, 30); st.mu = num(spec.mu, .3, 0, 2); st.drag = num(spec.drag, 0, 0, 5); st.m = { bodies, links, forces }; st.T = 0; st.run = false; st.sel = null; st.pend = null; st.multi = new Set(); st.ver++; M3.scale(st) },
  save: (st, home) => { const r = x => +x.toFixed(4), ra = a => a.map(r); return { bodies: st.m.bodies.map(b => { const k = home && st.T && b.s0 ? b.s0 : [b.p, b.e, b.v], o = { id: b.id, x: r(k[0][0]), y: r(k[0][1]), z: r(k[0][2]) }; return pin3(b) ? Object.assign(o, { fixed: true }) : Object.assign(o, { m: b.m, shape: b.shape, fixed: b.fixed, w: b.s[0], d: b.s[1], h: b.s[2], turn: r(k[1][0]), tip: r(k[1][1]), roll: r(k[1][2]), vx: r(k[2][0]), vy: r(k[2][1]), vz: r(k[2][2]) }) }),
    links: st.m.links.map(l => ({ type: l.type, a: l.a.id, b: l.b.id, aAt: ra(l.at), bAt: ra(l.bt), k: l.k, len: r(l.len), c: l.c })), forces: st.m.forces.map(f => ({ on: f.on.id, fx: f.f[0], fy: f.f[1], fz: f.f[2], at: ra(f.t), label: f.label })), gravity: st.g, ground: st.ground, mu: st.mu, drag: st.drag, show: [...st.show], yaw: r(st.yaw), pitch: r(st.pitch) } },
  mark(st) { st.m.bodies.forEach(b => { b.s0 = [b.p.slice(), b.e.slice(), b.v.slice(), b.q.slice()] }) },
  run(st, on) { if (on && !st.T) M3.mark(st); st.run = !!on; st.ver++ },
  reset(st) { st.m.bodies.forEach(b => { if (b.s0) { b.p = b.s0[0].slice(); b.e = b.s0[1].slice(); b.v = b.s0[2].slice(); b.q = b.s0[3].slice() } b.om = [0, 0, 0]; b.tr = [] }); st.T = 0; st.run = false; st.grab = null; st.ver++ },
  home(st) { const B = st.m.bodies, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; B.forEach(b => [0, 1, 2].forEach(i => { lo[i] = Math.min(lo[i], b.p[i]); hi[i] = Math.max(hi[i], b.p[i]) })); if (!B.length) { lo.fill(-3); hi.fill(3); lo[2] = 0 } if (st.ground) lo[2] = 0;
    st.cx = (lo[0] + hi[0]) / 2; st.cy = (lo[1] + hi[1]) / 2; st.cz = (lo[2] + hi[2]) / 2; st.S = Math.min(st.W, st.H) * .5 / Math.max(6, vlen(vsub(hi, lo))); st.ver++ },
  proj(st) { const c = Math.cos(st.yaw), s = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), S = st.S, W = st.W, H = st.H; return p => { const X = p[0] - st.cx, Y = p[1] - st.cy, Z = p[2] - st.cz, xr = X * c - Y * s, yr = X * s + Y * c; return [W / 2 + xr * S, H / 2 - (Z * cp + yr * sp) * S, yr * cp - Z * sp] } },
  ray(st, q) { const c = Math.cos(st.yaw), s = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), xr = (q.x - st.W / 2) / st.S, u = (st.H / 2 - q.y) / st.S; return { o: [st.cx + xr * c + u * s * sp, st.cy - xr * s + u * c * sp, st.cz + u * cp], d: [s * cp, c * cp, -sp] } },   // the line of sight through the pointer
  floor(st, q, z) { const r = M3.ray(st, q), t = (z - r.o[2]) / r.d[2]; return [r.o[0] + r.d[0] * t, r.o[1] + r.d[1] * t] },   // the spot at height z that is under the pointer
  cast(b, ray) { const o = toL3(b, ray.o), d = qrot(qinv(b.q), ray.d);   // where the line of sight first meets a shape: [how far, the spot on the shape]
    if (b.shape === 'ball') { const r = b.s[0] / 2, B = vdot(o, d), C2 = vdot(o, o) - r * r, D = B * B - C2; if (D < 0) return null; const t = -B - Math.sqrt(D); return [t, vadd(o, vmul(d, t))] }
    let t0 = -Infinity, t1 = Infinity; for (const p of solid3(b).pl) { const den = vdot(p, d), dist = p[3] - vdot(p, o); if (Math.abs(den) < 1e-12) { if (dist < 0) return null } else if (den < 0) t0 = Math.max(t0, dist / den); else t1 = Math.min(t1, dist / den) } return t0 <= t1 ? [t0, vadd(o, vmul(d, t0))] : null },
  wheel(st, dy) { st.S = clamp(st.S * Math.exp(-clamp(dy, -60, 60) * .004), 4, 200); st.ver++ },
  scale(st) { let top = 5; st.m.bodies.forEach(b => { if (!b.fixed) top = Math.max(top, b.m * st.g, ...(b.fl || []).map(f => vlen(f.f))) }); st.m.forces.forEach(f => { top = Math.max(top, vlen(f.f)) }); st.fs = 2.4 / top },
  grips(b) { return [0, 1, 2].flatMap(i => [-1, 1].map(sg => { const l = [0, 0, 0]; l[i] = sg * b.s[i] / 2 * (b.shape === 'box' || b.shape === 'ball' ? 1 : .7); return { i, sg, p: toW3(b, l) } })) },   // one grip for each face: pull it to stretch the shape that way
  arrows(st) { const s = st.sel, set = st.multi.size ? [...st.multi] : s && s.kind === 'body' ? [s.ref] : []; if (!set.length || !['move', 'lift', 'select'].includes(st.tool)) return null;   // the move arrows on whatever is chosen: x, y and up
    const b = set[0], half = set.length === 1 && !pin3(b) ? Math.max(...b.s) / 2 : .3; return { set, o: [0, 1, 2].map(i => set.reduce((a, q) => a + q.p[i], 0) / set.length), L: half + 34 / st.S } },
  hit(st, q) { const P = M3.proj(st), M = st.m, s = st.sel, ray = M3.ray(st, q), near = (p, r) => { const a = P(p); return Math.hypot(a[0] - q.x, a[1] - q.y) < r }; let best = null, bd = Infinity;
    const gz = M3.arrows(st); if (gz) for (const i of [0, 1, 2]) { const t = gz.o.slice(); t[i] += gz.L; if (near(t, 9)) return { kind: 'axis', i, set: gz.set, o: gz.o } }
    if (s && s.kind === 'body' && !pin3(s.ref) && st.tool === 'move') { const g = M3.grips(s.ref).find(k => near(k.p, 6)); if (g) return { kind: 'size', ref: s.ref, i: g.i, sg: g.sg } }
    if (s && s.kind === 'link' && st.tool === 'move') for (const e of ['a', 'b']) if (!pin3(s.ref[e]) && near(end3(s.ref, e), 6)) return { kind: 'end', ref: s.ref, end: e };
    M.forces.forEach(f => { const a = P(vadd(toW3(f.on, f.t), vmul(f.f, st.fs))), d = Math.hypot(a[0] - q.x, a[1] - q.y); if (d < 7 && d < bd) { bd = d; best = { kind: 'force', ref: f } } }); if (best) return best;
    M.bodies.forEach(b => { if (pin3(b)) { if (near(b.p, 8)) { const d = P(b.p)[2] - 1e3; if (d < bd) { bd = d; best = { kind: 'body', ref: b, at: [0, 0, 0] } } } return } const c = M3.cast(b, ray); if (c && c[0] < bd) { bd = c[0]; best = { kind: 'body', ref: b, at: c[1] } } }); if (best) return best;
    M.links.forEach(l => { const a = P(end3(l, 'a')), b = P(end3(l, 'b')), L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = clamp(((q.x - a[0]) * (b[0] - a[0]) + (q.y - a[1]) * (b[1] - a[1])) / L2, 0, 1), d = Math.hypot(a[0] + (b[0] - a[0]) * t - q.x, a[1] + (b[1] - a[1]) * t - q.y); if (d < 6 && d < bd) { bd = d; best = { kind: 'link', ref: l } } });
    return best },
  spot(st, h, q) { const b = h.ref; if (pin3(b)) return [0, 0, 0]; const c = M3.proj(st)(b.p); return Math.hypot(c[0] - q.x, c[1] - q.y) < Math.max(5, .2 * Math.min(b.s[0], b.s[1], b.s[2]) * st.S) ? [0, 0, 0] : h.at.map(x => +x.toFixed(2)) },   // the place on a shape that was pressed; close to the middle counts as the middle
  addBody(st, q, shape) { const M = st.m; if (M.bodies.length >= 24) return null; const pin = shape === 'pin', w = M3.floor(st, q, pin ? 5 : 0), used = new Set(M.bodies.map(b => b.id)), big = shape === 'ramp', b = M3.make([...LET].find(l => !used.has(l)), { x: R(w[0] * 2) / 2, y: R(w[1] * 2) / 2, z: pin ? 5 : 0, shape, fixed: pin, w: pin ? undefined : big ? 3 : bsize(1), d: big ? 2 : bsize(1), h: big ? 1.5 : bsize(1) }); lift3(st, b); M.bodies.push(b); M3.mark(st); return b },
  resize(st, b, s) { s = s.map(x => clamp(x, .2, 8)); if (b.shape === 'ball') { const d = s.find((x, i) => x !== b.s[i]) || s[0]; s = [d, d, d] } const k = s.map((x, i) => x / b.s[i]), sc = t => { t[0] *= k[0]; t[1] *= k[1]; t[2] *= k[2] }; st.m.links.forEach(l => { if (l.a === b) sc(l.at); if (l.b === b) sc(l.bt) }); st.m.forces.forEach(f => { if (f.on === b) sc(f.t) }); b.s = s; lift3(st, b); M3.fit(st, b) },
  fit(st, b) { if (!st.T) st.m.links.forEach(l => { if (l.type !== 'spring' && (l.a === b || l.b === b)) l.len = Math.max(.05, vlen(vsub(end3(l, 'b'), end3(l, 'a')))) }) },
  grow(st, k) { const B = [...st.multi]; if (!B.length) return; const c = [0, 1, 2].map(i => B.reduce((a, b) => a + b.p[i], 0) / B.length); B.forEach(b => { b.p = b.p.map((x, i) => c[i] + (x - c[i]) * k); if (!pin3(b)) M3.resize(st, b, b.s.map(x => +(x * k).toFixed(2))) }); st.m.links.forEach(l => { if (st.multi.has(l.a) && st.multi.has(l.b)) l.len = Math.max(.05, l.len * k) }); B.forEach(b => { lift3(st, b); M3.fit(st, b) }); st.ver++ },   // make every chosen thing bigger or smaller together, about their middle
  remove(st, h) { const M = st.m; if (h.kind === 'body') { M.bodies = M.bodies.filter(b => b !== h.ref); M.links = M.links.filter(l => l.a !== h.ref && l.b !== h.ref); M.forces = M.forces.filter(f => f.on !== h.ref); st.multi.delete(h.ref) } else if (h.kind === 'link') M.links = M.links.filter(l => l !== h.ref); else M.forces = M.forces.filter(f => f !== h.ref); st.sel = null; st.pend = null; st.grab = null; st.ver++ },
  tool(st, t) { st.tool = t; st.pend = null; st.ver++ },
  down(st, q) { const h = M3.hit(st, q), t = st.tool, M = st.m; st.ver++;
    if (h && h.kind === 'axis') { st.grab = { kind: 'axis', i: h.i, set: h.set, o: h.o, q0: [q.x, q.y], p0: h.set.map(b => b.p.slice()) }; return }
    if (t === 'select') { if (h && h.kind === 'body') { if (st.multi.has(h.ref)) st.multi.delete(h.ref); else st.multi.add(h.ref) } else { st.multi.clear(); st.band = [q.x, q.y, q.x, q.y] } st.sel = null; return }
    if (t === 'move' || t === 'lift') { if (!h) { st.sel = null; st.multi.clear(); st.orbit = [q.x, q.y, st.yaw, st.pitch] } else if (h.kind === 'size') st.grab = Object.assign(h, { q0: [q.x, q.y], s0: h.ref.s[h.i] }); else if (h.kind === 'end') st.grab = h; else { if (h.kind === 'body' && !st.multi.has(h.ref)) st.multi.clear(); st.sel = h; if (h.kind === 'body') { const set = st.multi.has(h.ref) ? [...st.multi] : [h.ref], w = M3.floor(st, q, h.ref.p[2]); st.grab = { kind: t, ref: h.ref, set, y0: q.y, w0: w, p0: set.map(b => b.p.slice()) } } } return }
    if (t === 'erase') { if (h) M3.remove(st, h); return }
    if (t === 'pin' || SH3.includes(t)) { if (h && h.kind === 'body') { st.sel = h; return } const b = M3.addBody(st, q, t); if (b) st.sel = { kind: 'body', ref: b }; return }
    if (t === 'force') { const b = h && h.kind === 'body' ? h.ref : null; if (!b || b.fixed || M.forces.length >= 16) return; const f = { on: b, f: [10, 0, 0], t: [0, 0, 0], label: 'F' }; M.forces.push(f); st.sel = { kind: 'force', ref: f }; return }
    let hb = h && h.kind === 'body' ? h : null; if (!hb) { const b = M3.addBody(st, q, 'pin'); if (!b) return; hb = { ref: b, at: [0, 0, 0] } } const b = hb.ref, p = M3.spot(st, hb, q);   // a spring, rod or rope: tied on wherever you press; empty space becomes a pin
    if (st.pend && st.pend.b !== b) { const a = st.pend.b; if (M.links.length < 40 && !(a.fixed && b.fixed)) { const l = { type: t, a, b, at: st.pend.t, bt: p, k: 20, c: 0 }; l.len = Math.max(.05, vlen(vsub(end3(l, 'b'), end3(l, 'a')))); M.links.push(l); st.sel = { kind: 'link', ref: l } } st.pend = null } else st.pend = { b, t: p } },
  drag(st, q) { const g = st.grab; st.ver++; const live = st.run || st.T > 0, sn = x => live ? x : R(x * 4) / 4;
    if (st.band) { st.band[2] = q.x; st.band[3] = q.y; const P = M3.proj(st), x0 = Math.min(st.band[0], q.x), x1 = Math.max(st.band[0], q.x), y0 = Math.min(st.band[1], q.y), y1 = Math.max(st.band[1], q.y); st.multi = new Set(st.m.bodies.filter(b => { const a = P(b.p); return a[0] >= x0 && a[0] <= x1 && a[1] >= y0 && a[1] <= y1 })) }
    else if (g && g.kind === 'axis') { const P = M3.proj(st), e = g.o.slice(); e[g.i] += 1; const a = P(g.o), b2 = P(e), sx = b2[0] - a[0], sy = b2[1] - a[1], L2 = sx * sx + sy * sy; if (L2 < 9) return; const d = sn(((q.x - g.q0[0]) * sx + (q.y - g.q0[1]) * sy) / L2); g.set.forEach((b, i) => { b.p = g.p0[i].slice(); b.p[g.i] += d; b.v = [0, 0, 0]; b.om = [0, 0, 0]; lift3(st, b); M3.fit(st, b) }) }   // an arrow moves things along its own direction only
    else if (g && g.kind === 'move') { const w = M3.floor(st, q, g.ref.p[2]), dx = sn(w[0] - g.w0[0]), dy = sn(w[1] - g.w0[1]); g.set.forEach((b, i) => { b.p[0] = g.p0[i][0] + dx; b.p[1] = g.p0[i][1] + dy; b.v = [0, 0, 0]; b.om = [0, 0, 0]; M3.fit(st, b) }) }
    else if (g && g.kind === 'lift') { const dz = sn((g.y0 - q.y) / (st.S * Math.cos(st.pitch))); g.set.forEach((b, i) => { b.p[2] = g.p0[i][2] + dz; b.v = [0, 0, 0]; b.om = [0, 0, 0]; lift3(st, b); M3.fit(st, b) }) }
    else if (g && g.kind === 'size') { const b = g.ref, P = M3.proj(st), ax = [0, 0, 0]; ax[g.i] = g.sg; const a = P(b.p), e = P(vadd(b.p, qrot(b.q, ax))), sx = e[0] - a[0], sy = e[1] - a[1], L2 = sx * sx + sy * sy; if (L2 < 4) return; const s = b.s.slice(); s[g.i] = Math.max(.2, R((g.s0 + 2 * ((q.x - g.q0[0]) * sx + (q.y - g.q0[1]) * sy) / L2) * 10) / 10); M3.resize(st, b, s) }
    else if (g && g.kind === 'end') { const l = g.ref, b = l[g.end], c = M3.cast(b, M3.ray(st, q)); if (c) { l[g.end + 't'] = M3.spot(st, { ref: b, at: c[1] }, q); M3.fit(st, b) } }
    else if (st.orbit) { st.yaw = st.orbit[2] + (q.x - st.orbit[0]) * .012; st.pitch = clamp(st.orbit[3] + (q.y - st.orbit[1]) * .012, .08, 1.45) } },
  up(st) { st.grab = null; st.orbit = null; st.band = null; st.ver++ },
  step(st, dt) { if (st.run) M3.sim(st, Math.min(dt, .05)) },
  sim(st, dt, quiet) { const n = clamp(Math.round(dt * 900), 1, 45), M = st.m; M.bodies.forEach(b => { b.acc = new Map() }); for (let k = 0; k < n; k++) M3.sub(st, dt / n, 1 / n);
    M.bodies.forEach(b => { b.fl = [...b.acc.values()]; b.acc = null; if (!quiet && !b.fixed) { (b.tr || (b.tr = [])).push(b.p.slice()); if (b.tr.length > 260) b.tr.shift() } }); if (!quiet) { st.T += dt; st.ver++ } },
  sub(st, h, w) {   // one small step, as in the flat version but with three directions to move in and three ways to turn
    const M = st.m, held = st.grab && st.grab.set ? st.grab.set : [], inv = b => b.fixed || held.includes(b) ? 0 : 1 / b.m, h2 = h * h, Z3 = [0, 0, 0];
    const ii = b => { if (!inv(b)) return Z3; if (!b.ii) b.ii = iner3(b).map(x => 1 / x); return b.ii }, spin = (b, t) => { const l = qrot(qinv(b.q), t), k = ii(b); return qrot(b.q, [l[0] * k[0], l[1] * k[1], l[2] * k[2]]) };   // the turn a twist t gives this body
    const gw = (b, r, n) => { const im = inv(b); if (!im) return 0; const l = qrot(qinv(b.q), vcross(r, n)), k = ii(b); return im + l[0] * l[0] * k[0] + l[1] * l[1] * k[1] + l[2] * l[2] * k[2] };
    const nudge = (b, r, P) => { const im = inv(b); if (!im) return; b.p = vadd(b.p, vmul(P, im)); b.q = qturn(b.q, spin(b, vcross(r, P))) };
    const note = (b, key, t, name, f, r) => { if (b.fixed) return; let e = b.acc.get(key); if (!e) b.acc.set(key, e = { t, name, f: [0, 0, 0], r: Z3 }); e.f = vadd(e.f, vmul(f, w)); e.r = r || Z3 }, push = (b, key, t, name, f, r) => { b.F = vadd(b.F, f); if (r) b.tq = vadd(b.tq, vcross(r, f)); note(b, key, t, name, f, r) };
    M.bodies.forEach(b => { b.ii = null; b.F = [0, 0, 0]; b.tq = [0, 0, 0]; b.p0 = b.p; b.q0 = b.q; if (st.g) push(b, 'W', 'W', 'W', [0, 0, -b.m * st.g]); if (st.drag) { push(b, 'D', 'D', 'D', vmul(b.v, -st.drag)); b.tq = vadd(b.tq, vmul(b.om, -st.drag * iner3(b)[2] / b.m)) } });
    M.forces.forEach(f => push(f.on, f, 'F', f.label, f.f, qrot(f.on.q, f.t)));
    const pv = (b, r) => vadd(b.v, vcross(b.om, r));
    M.links.forEach(l => { l.lam = 0; if (l.type !== 'spring') return; const p = end3(l, 'a'), q = end3(l, 'b'), d = vsub(q, p), L = vlen(d) || 1e-9, u = vmul(d, 1 / L), ra = vsub(p, l.a.p), rb = vsub(q, l.b.p), F = l.k * (L - l.len) + l.c * vdot(vsub(pv(l.b, rb), pv(l.a, ra)), u); push(l.a, l, 'Fs', 'Fs', vmul(u, F), ra); push(l.b, l, 'Fs', 'Fs', vmul(u, -F), rb) });
    M.bodies.forEach(b => { if (!inv(b)) { b.v = [0, 0, 0]; b.om = [0, 0, 0]; return } b.v = vadd(b.v, vmul(b.F, h / b.m)); b.om = vadd(b.om, vmul(spin(b, b.tq), h)); b.p = vadd(b.p, vmul(b.v, h)); b.q = qturn(b.q, vmul(b.om, h)) });
    const solid = M.bodies.filter(b => !pin3(b)), cont = new Map(), geo = new Map(), G = b => { let g = geo.get(b); if (!g) { g = solid3(b); const seen = new Set(); g.c = g.v.slice(); g.f.forEach(f => f.forEach((a, k) => { const e = f[(k + 1) % f.length], key = Math.min(a, e) + '-' + Math.max(a, e); if (!seen.has(key)) { seen.add(key); g.c.push(vmul(vadd(g.v[a], g.v[e]), .5)) } })); geo.set(b, g) } return g }, prev = (b, r) => vadd(b.p0, qrot(b.q0, qrot(qinv(b.q), r)));   // where this spot of a body was when the step began
    const meet = (A, B, key, p, n, dep) => { const ra = vsub(p, A.p), rb = B ? vsub(p, B.p) : Z3, ws = gw(A, ra, n) + (B ? gw(B, rb, n) : 0); if (!ws) return; const c = dep / ws; nudge(A, ra, vmul(n, c)); if (B) nudge(B, rb, vmul(n, -c)); const e = cont.get(key) || { A, B, c: 0 }; e.c += c; e.n = n; e.p = p; cont.set(key, e) };
    const within = (B, p) => { const l = toL3(B, p); let best = -Infinity, bn = null; for (const q of G(B).pl) { const d = vdot(q, l) - q[3]; if (d >= 0) return null; if (d > best) { best = d; bn = q } } return [qrot(B.q, bn), -best] };   // a corner inside a shape leaves by its nearest face
    const ballOn = (A, B, key) => { const r = A.s[0] / 2, l = toL3(B, A.p);
      if (B.shape === 'box') { const hx = B.s.map(x => x / 2), c = l.map((x, i) => clamp(x, -hx[i], hx[i])), d = vsub(l, c), L = vlen(d); if (L > 1e-9) { if (L < r) meet(A, B, key, toW3(B, c), qrot(B.q, vmul(d, 1 / L)), r - L); return } }
      let top = -Infinity, tn = null; for (const q of G(B).pl) { const d = vdot(q, l) - q[3]; if (d > top) { top = d; tn = q } } if (top < r) { const n = qrot(B.q, tn); meet(A, B, key, vsub(A.p, vmul(n, r)), n, r - top) } };
    for (let it = 0; it < 6; it++) {
      M.links.forEach(l => { if (l.type === 'spring') return; const a = l.a, b = l.b, p = end3(l, 'a'), q = end3(l, 'b'), d = vsub(q, p), L = vlen(d) || 1e-9, err = L - l.len; if (l.type === 'rope' && err <= 0) return; const u = vmul(d, 1 / L), ra = vsub(p, a.p), rb = vsub(q, b.p), ws = gw(a, ra, u) + gw(b, rb, u); if (!ws) return; const c = err / ws; nudge(a, ra, vmul(u, c)); nudge(b, rb, vmul(u, -c)); l.lam += c });
      for (let i = 0; i < solid.length; i++) for (let j = 0; j < solid.length; j++) { const A = solid[i], B = solid[j]; if (i === j || !(inv(A) + inv(B)) || vlen(vsub(B.p, A.p)) > (vlen(A.s) + vlen(B.s)) * .75) continue;
        if (A.shape === 'ball') { if (B.shape !== 'ball') ballOn(A, B, i + '|' + j); else if (i < j) { const d = vsub(A.p, B.p), L = vlen(d) || 1e-9, over = (A.s[0] + B.s[0]) / 2 - L; if (over > 0) meet(A, B, i + '|' + j, vadd(B.p, vmul(d, B.s[0] / 2 / L)), vmul(d, 1 / L), over) } }
        else if (B.shape !== 'ball') G(A).c.forEach((lv, k) => { const p = toW3(A, lv), r = within(B, p); if (r) meet(A, B, i + '|' + j + '|' + k, p, r[0], r[1]) }) }
      if (st.ground) solid.forEach((b, i) => { if (!inv(b)) return; if (b.shape === 'ball') { const lo = b.p[2] - b.s[0] / 2; if (lo < 0) meet(b, null, i + '|g', [b.p[0], b.p[1], lo], [0, 0, 1], -lo) } else G(b).v.forEach((lv, k) => { const p = toW3(b, lv); if (p[2] < 0) meet(b, null, i + '|g|' + k, p, [0, 0, 1], -p[2]) }) });
    }
    M.links.forEach(l => { if (l.type === 'spring' || !l.lam) return; const p = end3(l, 'a'), q = end3(l, 'b'), d = vsub(q, p), u = vmul(d, 1 / (vlen(d) || 1e-9)), F = l.lam / h2; note(l.a, l, 'T', 'T', vmul(u, F), vsub(p, l.a.p)); note(l.b, l, 'T', 'T', vmul(u, -F), vsub(q, l.b.p)) });
    const agg = new Map();
    cont.forEach(e => { const A = e.A, B = e.B, n = e.n, p = e.p, ra = vsub(p, A.p), rb = B ? vsub(p, B.p) : Z3, rel = vsub(prev(A, ra), B ? prev(B, rb) : p), sl = vsub(rel, vmul(n, vdot(rel, n))), L = vlen(sl); let fr = Z3;   // friction resists the sideways slip at each touching spot, up to its share of the grip
      if (L > 1e-12) { const t = vmul(sl, 1 / L), wt = gw(A, ra, t) + (B ? gw(B, rb, t) : 0); if (wt) { fr = vmul(t, Math.min(L / wt, st.mu * e.c)); nudge(A, ra, fr); if (B) nudge(B, rb, vmul(fr, -1)) } }
      const k = A.id + '|' + (B ? B.id : ''), g = agg.get(k) || { A, B, n: [0, 0, 0], f: [0, 0, 0], p: [0, 0, 0], c: 0 }; g.n = vadd(g.n, vmul(n, e.c)); g.f = vadd(g.f, fr); g.p = vadd(g.p, vmul(p, e.c)); g.c += e.c; agg.set(k, g) });
    agg.forEach(g => { if (!g.c) return; const x = vmul(g.p, 1 / g.c), rub = vlen(g.f) > 1e-12, A = g.A, B = g.B, o = B ? B.id : ''; note(A, 'N' + o, 'N', 'N', vmul(g.n, 1 / h2), vsub(x, A.p)); if (rub) note(A, 'f' + o, 'f', 'f', vmul(g.f, 1 / h2), vsub(x, A.p)); if (B) { note(B, 'N' + A.id, 'N', 'N', vmul(g.n, -1 / h2), vsub(x, B.p)); if (rub) note(B, 'f' + A.id, 'f', 'f', vmul(g.f, -1 / h2), vsub(x, B.p)) } });
    M.bodies.forEach(b => { if (!inv(b)) return; b.v = vmul(vsub(b.p, b.p0), 1 / h); const d = qmul(b.q, qinv(b.q0)), k = (d[3] < 0 ? -2 : 2) / h; b.om = [d[0] * k, d[1] * k, d[2] * k] });
  },
  probe(st) { const M = st.m, keep = M.bodies.map(b => [b.p, b.q, b.v, b.om]); M3.sim(st, 1 / 60, true); M.bodies.forEach((b, i) => { [b.p, b.q, b.v, b.om] = keep[i] }) },
  energy(st) { let ke = 0, pe = 0; st.m.bodies.forEach(b => { if (b.fixed) return; const l = qrot(qinv(b.q), b.om), I = iner3(b); ke += .5 * b.m * vdot(b.v, b.v) + .5 * (I[0] * l[0] * l[0] + I[1] * l[1] * l[1] + I[2] * l[2] * l[2]); pe += b.m * st.g * b.p[2] }); st.m.links.forEach(l => { if (l.type === 'spring') { const e = vlen(vsub(end3(l, 'b'), end3(l, 'a'))) - l.len; pe += .5 * l.k * e * e } }); return { ke, pe } },
  sig: st => st.ver + ' ' + (st.ptr ? R(st.ptr.x) + ',' + R(st.ptr.y) : ''),
  draw(st, px) { px.clear(); const P = M3.proj(st), M = st.m, W = st.W, H = st.H, show = k => st.show.has(k), is = x => st.sel && st.sel.ref === x, ln = (a, b, c, t, d) => px.line(a[0], a[1], b[0], b[1], c, t || 1, d || 0);
    if (!st.T && st.pv !== st.ver) { M3.probe(st); st.pv = st.ver } if (!st.T && !st.grab) M3.scale(st);
    const used = [], label = (s, x, y, col) => { const w = s.length * 8 + 4; x = clamp(x, w / 2 + 1, W - w / 2 - 1); let yy = y; for (const d of [0, -14, 14, -28, 28, -42, 42]) { yy = clamp(y + d, 2, H - 12); if (!used.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - yy) < 14)) break } used.push([x, yy, w]); px.tag(s, x, yy, col) };
    const gx = R(st.cx), gy = R(st.cy), N = 6; for (let k = -N; k <= N; k++) { const c = k === 0 ? C.line : C.grid; ln(P([gx + k, gy - N, 0]), P([gx + k, gy + N, 0]), c); ln(P([gx - N, gy + k, 0]), P([gx + N, gy + k, 0]), c) }   // the floor
    if (st.ground) { const q = [P([gx - N, gy - N, 0]), P([gx + N, gy - N, 0]), P([gx + N, gy + N, 0]), P([gx - N, gy + N, 0])]; q.forEach((a, i) => ln(a, q[(i + 1) % 4], C.dim, 2)) }
    const ax = P([gx + N + .6, gy, 0]), ay = P([gx, gy + N + .6, 0]); px.text('x', ax[0], ax[1] - 4, C.coral, 'c'); px.text('y', ay[0], ay[1] - 4, C.teal, 'c');
    M.bodies.forEach(b => { const f = P([b.p[0], b.p[1], 0]), o = P(b.p), r = Math.max(2, R((pin3(b) ? .15 : Math.max(b.s[0], b.s[1]) / 2) * st.S)); if (b.p[2] > .05) ln(f, o, C.line, 1, 2); px.rect(f[0] - r, f[1], 2 * r + 1, 1, C.dark); px.rect(f[0] - r * .6, f[1] - 1, 1.2 * r + 1, 3, C.dark) });   // a shadow and a dashed line down show how high each thing is
    if (show('trail')) M.bodies.forEach((b, i) => (b.tr || []).forEach((q, k) => { if (k % 2) { const p = P(q); px.rect(p[0], p[1], 1, 1, PAL[i % PAL.length]) } }));
    const hot = st.ptr && !st.grab && !st.orbit && !st.band ? M3.hit(st, st.ptr) : null, arrows = [], see = [Math.sin(st.yaw) * Math.cos(st.pitch), Math.cos(st.yaw) * Math.cos(st.pitch), -Math.sin(st.pitch)], sun = [.35, -.45, .82];
    const pts = b => pin3(b) || b.shape === 'ball' ? [b.p] : solid3(b).v.map(q => toW3(b, q));
    const rel = (A, B) => { if (pin3(B) || B.shape === 'ball') return 0; const g = solid3(B), r = A.shape === 'ball' ? A.s[0] / 2 : 0, L = pts(A).map(p => toL3(B, p)); let out = 0; for (const pl of g.pl) if (L.every(p => vdot(pl, p) - pl[3] - r > -.03)) { if (vdot(qrot(B.q, pl), see) < 0) return 1; out = -1 } return out };   // a shape wholly outside a face that looks at you is in front of that solid
    const order = M.bodies.map((b, i) => [b, i, P(b.p)]).sort((p, q) => q[2][2] - p[2][2]); for (let i = 1; i < order.length; i++) for (let j = i; j > 0; j--) { const a = order[j - 1][0], b = order[j][0]; if ((rel(a, b) || -rel(b, a)) > 0) { const t = order[j - 1]; order[j - 1] = order[j]; order[j] = t } else break }
    order.forEach(([b, i, o]) => { const on = is(b) || st.multi.has(b) || (hot && hot.ref === b) || (st.pend && st.pend.b === b), edge = on ? C.ink : C.dark;
      if (pin3(b)) { px.box(o[0] - 4, o[1] - 4, 9, 9, on ? C.ink : C.dim); return }
      const base = b.fixed ? '#574e85' : PAL[i % PAL.length]; let top = o[1], bot = o[1];
      if (b.shape === 'ball') { const r = Math.max(3, R(b.s[0] / 2 * st.S)), e = P(toW3(b, [b.s[0] / 2, 0, 0])), e2 = P(toW3(b, [0, 0, b.s[0] / 2])); px.disc(o[0], o[1], r + 1, edge); px.disc(o[0], o[1], r, base); px.disc(o[0] - r * .3, o[1] - r * .3, Math.max(1, R(r * .25)), tint(base, 1.35)); ln(o, e, C.dark); ln(o, e2, C.dark); top = o[1] - r; bot = o[1] + r }   // the spokes show it turning
      else { const g = solid3(b), vs = g.v.map(q => P(toW3(b, q))); top = Math.min(...vs.map(q => q[1])); bot = Math.max(...vs.map(q => q[1])); g.f.forEach((f, k) => { const n = qrot(b.q, g.pl[k]); if (vdot(n, see) >= 0) return; const pts = f.map(v => vs[v]); px.poly(pts, tint(base, .55 + .5 * Math.max(0, vdot(n, sun)))); pts.forEach((a, m) => ln(a, pts[(m + 1) % pts.length], edge, on ? 2 : 1)) }) }   // only the faces turned towards you, lit from above
      if (b.fixed) return; px.text(b.id, o[0], top - 11, C.ink, 'c'); if (show('values')) label(n3(b.m) + 'kg', o[0], bot + 5, C.dim);
      const net = [0, 0, 0]; (b.fl || []).forEach(f => { net[0] += f.f[0]; net[1] += f.f[1]; net[2] += f.f[2]; if (show('forces') || f.t === 'F') arrows.push([vadd(b.p, f.r), f.f, FCOL[f.t], f.name, 2]) }); if (show('net')) arrows.push([b.p, net, C.ink, 'NET', 1]);
      if (show('velocity') && vlen(b.v) > .05) { const t = P(vadd(b.p, vmul(b.v, .25))); px.arrow(o[0], o[1], t[0], t[1], '#9be05a', 1); label('v ' + n3(vlen(b.v)), t[0], t[1] - 10, '#9be05a') } });
    M.links.forEach(l => { const a = P(end3(l, 'a')), b = P(end3(l, 'b')), d = vlen(vsub(end3(l, 'b'), end3(l, 'a'))), on = is(l);
      if (l.type === 'spring') { const e = d - l.len; px.zig(a[0], a[1], b[0], b[1], on ? C.ink : e > .03 ? C.coral : e < -.03 ? C.sky : C.gold, clamp(R(l.len * 4), 6, 20), 4) } else if (l.type === 'rod') ln(a, b, on ? C.ink : C.dim, 3); else ln(a, b, on ? C.ink : C.violet, 1, d < l.len - 1e-3 ? 2 : 0);
      [['a', a], ['b', b]].forEach(([e, p]) => { if (pin3(l[e])) return; px.disc(p[0], p[1], on ? 3 : 2, C.dark); px.disc(p[0], p[1], on ? 2 : 1, on ? C.gold : C.ink) }) });
    if (st.pend && st.ptr) { const a = P(pin3(st.pend.b) ? st.pend.b.p : toW3(st.pend.b, st.pend.t)); px.line(a[0], a[1], st.ptr.x, st.ptr.y, C.gold, 1, 2) }
    if (st.sel && st.sel.kind === 'body' && !pin3(st.sel.ref) && st.tool === 'move') M3.grips(st.sel.ref).forEach(g => { const c = P(g.p); px.box(c[0] - 3, c[1] - 3, 7, 7, [C.coral, C.teal, C.sky][g.i]) });   // face grips, coloured by direction
    { const gz = M3.arrows(st); if (gz) [C.coral, C.teal, C.sky].forEach((col, i) => { const t = gz.o.slice(); t[i] += gz.L; const a = P(gz.o), e = P(t); if (Math.hypot(e[0] - a[0], e[1] - a[1]) < 6) return; px.arrow(a[0], a[1], e[0], e[1], C.dark, 4); px.arrow(a[0], a[1], e[0], e[1], col, 2); px.text('xyz'[i], e[0] + (e[0] - a[0]) * .18, e[1] + (e[1] - a[1]) * .18 - 4, col, 'c') }) }
    arrows.forEach(([from, f, col, name, t]) => { const mag = vlen(f); if (mag < .05) return; const o = P(from), q = P(vadd(from, vmul(f, st.fs))), L = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, s = show('values') ? name + ' ' + n3(mag) + 'N' : name; px.arrow(o[0], o[1], q[0], q[1], col, t); label(s, q[0] + (q[0] - o[0]) / L * (s.length * 4 + 6) * Math.abs(q[0] - o[0]) / L, q[1] + (q[1] - o[1]) / L * 10 - 4, col) });
    M.forces.forEach(f => { const q = P(vadd(toW3(f.on, f.t), vmul(f.f, st.fs))); px.box(q[0] - 2, q[1] - 2, 5, 5, is(f) ? C.ink : C.sky) });
    if (st.band) { const b = st.band, x0 = Math.min(b[0], b[2]), x1 = Math.max(b[0], b[2]), y0 = Math.min(b[1], b[3]), y1 = Math.max(b[1], b[3]); px.line(x0, y0, x1, y0, C.gold, 1, 2); px.line(x1, y0, x1, y1, C.gold, 1, 2); px.line(x1, y1, x0, y1, C.gold, 1, 2); px.line(x0, y1, x0, y0, C.gold, 1, 2) }
    const notes = []; if (st.T || st.run) notes.push(['TIME ' + st.T.toFixed(2) + 's', C.ink]); if (show('energy')) { const e = M3.energy(st); notes.push(['MOVING ' + n3(e.ke) + 'J  STORED ' + n3(e.pe) + 'J  TOTAL ' + n3(e.ke + e.pe) + 'J', C.gold]) }
    notes.forEach((n, k) => px.tag(n[0].slice(0, Math.floor((W - 8) / 8)), 3, 4 + k * 12, n[1], 'l'));
    if (st.lab && st.tool !== 'move') px.tag({ select: 'DRAG ROUND THINGS TO CHOOSE THEM', lift: 'DRAG AN OBJECT UP OR DOWN, OR PULL AN ARROW', box: 'CLICK THE FLOOR TO PLACE A BOX', ball: 'CLICK THE FLOOR TO PLACE A BALL', ramp: 'CLICK THE FLOOR TO PLACE A RAMP, THEN PIN IT', pyr: 'CLICK THE FLOOR TO PLACE A PYRAMID', pin: 'CLICK TO PLACE A FIXED PIN UP HIGH', spring: 'CLICK TWO OBJECTS TO JOIN THEM WITH A SPRING', rod: 'CLICK TWO OBJECTS TO JOIN THEM WITH A ROD', rope: 'CLICK TWO OBJECTS TO JOIN THEM WITH A ROPE', force: 'CLICK A SHAPE TO ADD A FORCE, THEN AIM IT ON THE LEFT', erase: 'CLICK ANYTHING TO REMOVE IT' }[st.tool] || '', W / 2, H - 26, C.gold);
  }
};
const B3 = (id, x, y, z, m, more) => Object.assign({ id, x, y, z, m: m || 1 }, more), P3 = (id, x, y, z) => ({ id, x, y, z, fixed: true });
const MECHS3 = {
  'CONE SWING': { bodies: [P3('P', 0, 0, 6), B3('A', 3, 0, 3, 1, { vy: 5.4 })], links: [{ type: 'rod', a: 'P', b: 'A' }], show: ['forces', 'values', 'trail'] },
  'HUNG SLAB': { bodies: [P3('P', -2, -1.5, 6), P3('Q', 2, -1.5, 6), P3('R', 0, 2, 6), B3('A', 0, 0, 3, 3, { shape: 'box', w: 3, d: 3, h: .4 })], links: [{ type: 'spring', a: 'P', b: 'A', bAt: [-1.4, -1.4, .2], k: 60, len: 2.4 }, { type: 'spring', a: 'Q', b: 'A', bAt: [1.4, -1.4, .2], k: 60, len: 2.4 }, { type: 'rope', a: 'R', b: 'A', bAt: [0, 1.4, .2] }] },
  RAMP: { mu: .3, bodies: [{ id: 'R', x: 0, y: 0, z: 1, m: 5, shape: 'ramp', fixed: true, w: 6, d: 4, h: 3 }, B3('A', -.87, -1, 2.77, 1, { shape: 'box', w: .8, d: .8, h: .6, tip: 26.57 }), B3('B', 1.16, 1, 1.82, 1, { shape: 'ball', w: .7 })] },
  STACK: { mu: .5, bodies: [B3('A', 0, 0, 0, 4, { shape: 'box', w: 2.4, d: 2, h: .8 }), B3('B', .2, .1, 1.3, 2, { shape: 'box', w: 1.2, d: 1.2, h: 1, turn: 30 }), B3('D', 0, 0, 2.4, 1, { shape: 'pyr', w: .9, d: .9, h: .9 }), B3('E', 3, 0, 3, 1, { shape: 'ball', w: .8, vx: -3 })] },
  'SPIN PUSH': { mu: .2, bodies: [B3('A', -2, 0, 0, 2, { shape: 'box', w: 2.4, d: 1, h: .6 })], forces: [{ on: 'A', fx: 0, fy: 9, fz: 0, at: [1.1, 0, 0], label: 'PUSH' }], show: ['forces', 'values'] },
  TOPPLE: { mu: .6, bodies: [B3('A', 0, 0, 0, 2, { shape: 'box', w: .8, d: .8, h: 2.4 })], forces: [{ on: 'A', fx: 7, fy: 0, fz: 0, at: [-.4, 0, 1.1], label: 'PUSH' }], show: ['forces', 'values'] },
  THROW: { bodies: [B3('A', -5, -3, 0, 1, { shape: 'box', vx: 5, vy: 3, vz: 9, tip: 20 })], show: ['forces', 'velocity', 'trail'] },
  EMPTY: { bodies: [] } };
PRESETS.push({ cat: 'PHYSICS', title: 'Conical pendulum in 3D', kind: 'mech3', bodies: MECHS3['CONE SWING'].bodies, links: MECHS3['CONE SWING'].links, show: ['forces', 'values', 'trail'], run: true, caption: 'The bob circles at a steady height: tension holds it up and pulls it inward at once. Drag the background to look from above.' });

/* =====================================================================================
   7. The pop-up lab.
   ===================================================================================== */
const KEY = 'cortex.maths.v1'; let LS = {}; try { LS = JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch (e) { LS = {} }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(LS)) } catch (e) { } };
const EX2 = [['y = a x^2 + b x + c', 'a = 1', 'b = 0', 'c = -4'], ['x^2 + y^2 = 25', 'y = x + 1'], ['y = sin(x)', 'y = cos(x)', 'y = tan(x)'], ['f(x) = x^3 - 3x', "y = f'(x)"], ['y < 6 - x', 'y >= x^2/4 - 3'], ['r = 6 sin(3 theta)'], ['(5cos(t), 3sin(2t))'], ['y = 2^x', 'y = log(x, 2)', 'y = x'], ['y = |x^2 - 4|', '(2, 0)', '(-2, 0)'], ['x^2/16 - y^2/9 = 1', 'y = 3x/4', 'y = -3x/4']];
const EX3 = [['sin(x) cos(y)'], ['(x^2 - y^2) / 4'], ['a sin(sqrt(x^2 + y^2))', 'a = 1'].slice(0, 1), ['4 exp(-(x^2 + y^2) / 6)'], ['x y / 5', '0'], ['sqrt(25 - x^2 - y^2)']];
const SHAPES = { TRIANGLE: { points: [{ id: 'A', x: -4, y: -2 }, { id: 'B', x: 4, y: -2 }, { id: 'C', x: -1, y: 3 }], polygons: [['A', 'B', 'C']] }, 'RIGHT TRI': { points: [{ id: 'A', x: 0, y: 0 }, { id: 'B', x: 4, y: 0 }, { id: 'C', x: 0, y: 3 }], polygons: [['A', 'B', 'C']] }, SQUARE: { points: [{ id: 'A', x: -2, y: -2 }, { id: 'B', x: 2, y: -2 }, { id: 'C', x: 2, y: 2 }, { id: 'D', x: -2, y: 2 }], polygons: [[...'ABCD']] }, PENTAGON: { points: reg(5, 4), polygons: [[...'ABCDE']] }, HEXAGON: { points: reg(6, 4), polygons: [[...'ABCDEF']] }, CIRCLE: { points: [{ id: 'O', x: 0, y: 0 }, { id: 'P', x: 3, y: 0 }], circles: [{ center: 'O', through: 'P' }] } };
const TABS = [['calc', 'CALCULATE'], ['graph', 'GRAPH'], ['g3', '3D GRAPH'], ['geo', 'SHAPES'], ['mech', 'FORCES']];
let root = null, stop = null, resizeT = 0;

function mountIn(host, spec) { const w = Math.max(320, host.clientWidth - 16), h = Math.max(200, host.clientHeight - 16); return window.Sandbox.mount(host, spec, { w, h, scale: 2 }) }

/* ---------- pixel typesetting: what you type is drawn as written maths (roots, fractions, powers, sums...) ---------- */
const FS = [20, 16], FONT = k => FS[k] + 'px VT323, Menlo, Monaco, monospace';
const BMP = {   // symbols the pixel font may not have, drawn by hand; each dot is 2 by 2
  pi: ['.....', '.....', '#####', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '.....'], theta: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '.###.', '.....'], tau: ['.....', '.....', '#####', '..#..', '..#..', '..#..', '..##.', '.....'], phi: ['..#..', '.###.', '#.#.#', '#.#.#', '#.#.#', '.###.', '..#..', '.....'],
  infty: ['.......', '.......', '.##.##.', '#..#..#', '#..#..#', '.##.##.', '.......', '.......'], le: ['.....', '...##', '.##..', '#....', '.##..', '...##', '.....', '#####'], ge: ['.....', '##...', '..##.', '....#', '..##.', '##...', '.....', '#####'],
  dot: ['...', '...', '...', '.#.', '...', '...', '...', '...'], sum: ['#######', '#.....#', '.#.....', '..#....', '...#...', '..#....', '.#.....', '#.....#', '#######'], prod: ['#######', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#...#.', '.#...#.'],
  int: ['...##', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..', '##...']
};
BMP.inf = BMP.infty; let mctx = null;
function metrics() { if (!mctx) mctx = document.createElement('canvas').getContext('2d'); return FS.map((z, k) => { mctx.font = FONT(k); const w = mctx.measureText('0').width; return w > 2 ? Math.round(w) : Math.round(z * .4) }) }
// every piece is a box { w, h, ax (the height of its middle line), draw(g, x, y) }; pieces that came from typed characters leave caret stops
function typeset(src, ast, wrap) {
  const cw = metrics(), ink = C.ink;
  const stops = (g, s, e, x, y, w, h) => { if (s == null) return; const n = e - s; for (let i = 0; i <= n; i++) g.anc.push([s + i, x + (n ? w * i / n : 0), y, h]) };
  const txt = (str, k, col, s, e) => ({ w: str.length * cw[k], h: FS[k], ax: FS[k] / 2, draw(g, x, y) { g.text(str, x, y, k, col || ink); stops(g, s, e, x, y, this.w, FS[k]) } });
  const tok = (t, k, col) => txt(src.slice(t.s, t.e), k, col, t.s, t.e);
  const bmp = (name, k, col, s, e) => { const rows = BMP[name], w = rows[0].length * 2 + 2, h = Math.max(FS[k], rows.length * 2); return { w, h, ax: h / 2, draw(g, x, y) { const y0 = y + Math.floor((h - rows.length * 2) / 2); rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') g.rect(x + 1 + i * 2, y0 + j * 2, 2, 2, col || ink) }); stops(g, s, e, x, y, w, h) } } };
  const gap = w => ({ w, h: 0, ax: 0, draw() { } });
  const row = bs => { bs = bs.filter(Boolean); const ax = Math.max(0, ...bs.map(b => b.ax)), below = Math.max(0, ...bs.map(b => b.h - b.ax)); return { w: bs.reduce((a, b) => a + b.w, 0), h: ax + below, ax, draw(g, x, y) { bs.forEach(b => { b.draw(g, x, y + ax - b.ax); x += b.w }) } } };
  const stack = (top, bot, bar) => { const w = Math.max(top.w, bot.w) + 4, sep = bar ? 6 : 2; return { w, h: top.h + sep + bot.h, ax: top.h + sep / 2, draw(g, x, y) { top.draw(g, x + (w - top.w) / 2, y); if (bar) g.rect(x, y + top.h + 2, w, 2, ink); bot.draw(g, x + (w - bot.w) / 2, y + top.h + sep) } } };
  const sup = (base, ex) => { const up = Math.max(0, ex.h - 8); return { w: base.w + ex.w, h: up + base.h, ax: up + base.ax, draw(g, x, y) { base.draw(g, x, y + up); ex.draw(g, x + base.w, y) } } };
  const sub = (base, lo) => { const top = base.h - 8; return { w: base.w + lo.w, h: Math.max(base.h, top + lo.h), ax: base.ax, draw(g, x, y) { base.draw(g, x, y); lo.draw(g, x + base.w, y + top) } } };
  const fence = (inner, kind, k, o, c) => {   // brackets as tall as what they hold
    const h = Math.max(inner.h, FS[k]), fw = 8, edge = (g, x, y, ch, right) => { const col = ink;
      if (h <= FS[0] + 2 && ch !== '|') return g.text(ch, x + (fw - cw[k]) / 2, y + (h - FS[k]) / 2, k, col);
      if (ch === '|') return g.rect(x + 3, y, 2, h, col);
      const bx = right ? x + 2 : x + 4, hx = right ? x : x + 6;
      if (ch === '(' || ch === ')') { g.rect(bx, y + 2, 2, h - 4, col); g.rect(right ? x + 0 : x + 6, y, 2, 2, col); g.rect(right ? x + 0 : x + 6, y + h - 2, 2, 2, col) }
      else if (ch === '[' || ch === ']') { g.rect(bx, y, 2, h, col); g.rect(right ? x : x + 4, y, 4, 2, col); g.rect(right ? x : x + 4, y + h - 2, 4, 2, col) }
      else { g.rect(bx, y + 2, 2, h - 4, col); g.rect(hx, y, 2, 2, col); g.rect(hx, y + h - 2, 2, 2, col); g.rect(right ? x + 4 : x + 2, y + Math.floor(h / 2) - 1, 2, 2, col) } };
    return { w: inner.w + fw * 2, h, ax: inner.h === h ? inner.ax : h / 2, draw(g, x, y) { edge(g, x, y, kind[0], false); if (o) stops(g, o.s, o.e, x, y, fw, h); inner.draw(g, x + fw, y + (inner.h === h ? 0 : (h - inner.h) / 2)); edge(g, x + fw + inner.w, y, kind[1], true); if (c) stops(g, c.s, c.e, x + fw + inner.w, y, fw, h) } } };
  const root = (inner, idx) => { const lw = 10 + (idx ? Math.max(0, idx.w - 6) : 0), w = lw + inner.w + 4, h = inner.h + 4; return { w, h, ax: inner.ax + 4, draw(g, x, y) { const sx = x + lw - 10;
    g.rect(sx + 8, y, inner.w + 6, 2, ink); g.rect(sx + 6, y, 2, h, ink); g.rect(sx + 4, y + h - 6, 2, 6, ink); g.rect(sx + 2, y + h - 8, 2, 4, ink); g.rect(sx, y + h - 10, 2, 2, ink); if (idx) idx.draw(g, x, y + Math.max(0, h - 12 - idx.h)); inner.draw(g, x + lw + 2, y + 4) } } };
  const big = (name, lo, hi, side) => { const sym = bmp(name, 0); if (side) { const lim = Math.max(lo.w, hi.w); return { w: sym.w + lim + 2, h: Math.max(sym.h, hi.h + lo.h + 2), ax: Math.max(sym.h, hi.h + lo.h + 2) / 2, draw(g, x, y) { sym.draw(g, x, y + (this.h - sym.h) / 2); hi.draw(g, x + sym.w, y); lo.draw(g, x + sym.w, y + this.h - lo.h) } } }
    const w = Math.max(sym.w, lo.w, hi.w) + 2; return { w, h: hi.h + sym.h + lo.h + 2, ax: hi.h + 1 + sym.h / 2, draw(g, x, y) { hi.draw(g, x + (w - hi.w) / 2, y); sym.draw(g, x + (w - sym.w) / 2, y + hi.h + 1); lo.draw(g, x + (w - lo.w) / 2, y + hi.h + sym.h + 2) } } };
  const bare = n => n && n.t === 'par' && n.items.length === 1 ? n.items[0] : n;   // brackets that only grouped a top, a bottom, a power or a root are not drawn
  const op = (o, k) => !o ? null : o.t === '<=' ? bmp('le', k, null, o.s, o.e) : o.t === '>=' ? bmp('ge', k, null, o.s, o.e) : tok(o, k);
  const commas = (list, k) => { const out = []; list.forEach((q, i) => { if (i) out.push(txt(',', k), gap(4)); out.push(L(q, k)) }); return row(out) };
  const chainOf = (parts, ops, k) => row(parts.reduce((a, q, i) => a.concat([L(q, k)], i < ops.length ? [gap(4), op(ops[i], k), gap(4)] : []), []));
  function L(n, k) {
    if (!n) return gap(0);
    switch (n.t) {
      case 'num': return txt(src.slice(n.s, n.e), k, null, n.s, n.e);
      case 'var': { if (BMP[n.n]) return bmp(n.n, k, null, n.s, n.e); const m = /^([A-Za-z]+)_(\w+)$/.exec(n.n); if (m && n.e - n.s === n.n.length) return sub(txt(m[1], k, null, n.s, n.s + m[1].length), txt(m[2], 1, null, n.s + m[1].length + 1, n.e)); return txt(n.n, k, null, n.s, n.e) }
      case 'hole': return { w: 10, h: FS[k], ax: FS[k] / 2, draw(g, x, y) { const h = FS[k] - 6; g.rect(x + 1, y + 3, 8, 2, C.line); g.rect(x + 1, y + 1 + h, 8, 2, C.line); g.rect(x + 1, y + 3, 2, h, C.line); g.rect(x + 7, y + 3, 2, h, C.line); g.anc.push([n.s, x + 2, y, FS[k]]) } };
      case 'neg': return row([op(n.o, k), L(n.a, k)]);
      case '+': case '-': return row([L(n.a, k), gap(4), op(n.o, k), gap(4), L(n.b, k)]);
      case '*': return n.imp ? row([L(n.a, k), L(n.b, k)]) : row([L(n.a, k), bmp('dot', k, null, n.o.s, n.o.e), L(n.b, k)]);
      case '/': return stack(L(bare(n.a), k), L(bare(n.b), k), true);
      case '^': return sup(L(n.a, k), L(bare(n.b), 1));
      case 'par': return fence(commas(n.items, k), '()', k, n.o, n.c);
      case 'list': return fence(commas(n.items, k), '[]', k);
      case 'range': return fence(row([commas(n.pre, k), txt(n.pre.length ? ',...,' : '...', k), L(n.end, k)]), '[]', k);
      case 'index': return row([L(n.a, k), fence(L(n.idx, k), '[]', k)]);
      case 'pw': return fence(row(n.br.reduce((a, b, i) => a.concat(i ? [txt(',', k), gap(4)] : [], [chainOf(b.parts, b.ops, k)], b.val ? [txt(':', k), gap(2), L(b.val, k)] : []), []).concat(n.dflt ? [n.br.length ? txt(',', k) : null, gap(n.br.length ? 4 : 0), L(n.dflt, k)] : [])), '{}', k);
      case 'deriv': return row([stack(txt('d', k, null, n.s, n.s + 1), txt('d' + n.v, k, null, n.e - 2, n.e), true), gap(2), L(n.body, k)]);
      case 'sum': case 'prod': return row([big(n.t, row([txt(n.v, 1, null, n.vt.s, n.vt.e), txt('=', 1), L(n.lo, 1)]), L(n.hi, 1), false), gap(2), L(n.body, k)]);
      case 'int': return row([big('int', L(n.lo, 1), L(n.hi, 1), true), gap(2), L(n.body, k), gap(4), txt('d' + n.v, k)]);
      case 'ucall': return row([txt(n.f + "'".repeat(n.d), k, null, n.nm.s, n.nm.e), fence(commas(n.args, k), '()', k)]);
      case 'call': { const a = n.args;
        if (n.f === 'fact') return row([L(a[0], k), op(n.o, k)]);
        if (n.f === 'abs' && (n.bar || n.br)) return fence(L(a[0], k), '||', k);
        if (n.f === 'sqrt') return root(L(bare(a[0]), k));
        if ((n.f === 'nthroot' || n.f === 'root') && a.length === 2) return root(L(bare(a[0]), k), L(a[1], 1));
        let name = txt(src.slice(n.nm.s, n.nm.s + (n.nm.base ? 3 : n.nm.e - n.nm.s)), k, null, n.nm.s, n.nm.s + (n.nm.base ? 3 : n.nm.e - n.nm.s)), list = a;
        if (n.nm.base) { name = sub(name, L(n.nm.base, 1)); list = a.slice(0, -1) }
        if (n.inv) name = sup(name, txt('-1', 1)); else if (n.pw) name = sup(name, L(n.pw, 1));
        return n.br ? row([name, fence(commas(list, k), '()', k)]) : row([name, gap(4), L(list[0], k)]) }
      case 'rel': return row([chainOf(n.parts, n.ops, k)].concat(n.rest.map(t => tok(t, k, C.coral))));
    }
    return txt('?', k, C.coral);
  }
  try { const all = L(ast, 0); return wrap ? row([txt(wrap.name, 0, null, wrap.s, wrap.s + wrap.name.length), fence(all, '()', 0, { s: wrap.o, e: wrap.o + 1 }, { s: wrap.c, e: wrap.c + 1 })]) : all } catch (e) { return txt(src, 0, C.coral, 0, src.length) }
}
const KNS = { names: SHOWFN, fns: new Set() };
// plain typing only: pasted LaTeX and typed symbols are turned back into the words for them, so one character on screen is one character of text
const tidyText = v => { let s = String(v == null ? '' : v); if (/\\|[\^_]\{/.test(s)) s = delatex(s).replace(/\s+/g, ' ').trim(); return s.replace(/π/g, 'pi').replace(/θ/g, 'theta').replace(/∞/g, 'infty').replace(/√/g, 'sqrt').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3') };
function paintMath(cv, src, o = {}) {   // draws src into the canvas; returns the caret stops
  const dpr = window.devicePixelRatio || 1, cas = /^(\s*)(solve|factor|expand|simplify|diff|integrate)\((.*)\)\s*$/.exec(src), o1 = cas ? cas[1].length + cas[2].length : 0, c1 = cas ? o1 + 1 + cas[3].length : 0, in1 = cas ? ' '.repeat(o1 + 1) + cas[3] : src;   // solve(...) and friends: the word, then what is inside drawn as an equation
  const box = !src.trim() ? { w: 0, h: FS[0], ax: FS[0] / 2, draw(g, x, y) { g.anc.push([src.length, x, y, FS[0]]) } } : typeset(src, parse(in1, KNS, true), cas ? { name: cas[2], s: cas[1].length, o: o1, c: c1 } : null), W = o.w || Math.ceil(box.w + 8), H = Math.max(o.minH || 0, Math.ceil(box.h + (o.padY == null ? 12 : o.padY)));
  if (cv.width !== R(W * dpr) || cv.height !== R(H * dpr)) { cv.width = R(W * dpr); cv.height = R(H * dpr) } cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.textBaseline = 'middle';
  const g = { anc: [], rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(R(x), R(y), R(w), R(h)) }, text(s, x, y, k, c) { ctx.font = FONT(k); ctx.fillStyle = c; ctx.fillText(s, R(x), R(y + FS[k] / 2) + 1) } };
  box.draw(g, (o.x == null ? 4 : o.x), R((H - box.h) / 2)); return { anc: g.anc, w: box.w, W, H, ctx };
}
// what each symbol button types: [label, text, hint]
const KEYS = [['√', 'sqrt(', 'square root'], ['ⁿ√', 'nthroot(', 'any root: nthroot(x, 3)'], ['a/b', '/', 'fraction'], ['x²', '^2', 'squared'], ['xⁿ', '^', 'power'], ['xₙ', '_', 'subscript'],
  ['|x|', '|', 'absolute value'], ['( )', '(', 'brackets'], ['[ ]', '[', 'list'], ['{ }', '{', 'cases or a limit'], ['π', 'pi', 'pi'], ['θ', 'theta', 'theta'],
  ['e', 'e', "Euler's number"], ['∞', 'infty', 'infinity'], ['≤', '<=', 'at most'], ['≥', '>=', 'at least'], ['<', '<', 'less than'], ['>', '>', 'more than'],
  ['=', '=', 'equals'], ['·', '*', 'times'], ['n!', '!', 'factorial'], ['sin', 'sin(', 'sine'], ['cos', 'cos(', 'cosine'], ['tan', 'tan(', 'tangent'],
  ['ln', 'ln(', 'natural log'], ['log', 'log(', 'log base 10'], ['Σ', 'sum(n, 1, 10, ', 'sum'], ['∫', 'int(x, 0, 1, ', 'integral'], ['d/dx', 'd/dx ', 'slope'], ['mean', 'mean(', 'average of a list']];
/* One editable line: a hidden text box takes the typing, and a canvas on top shows it as written maths with a caret. */
function field(host, value, h) {
  const wrap = document.createElement('div'), cv = document.createElement('canvas'), inp = document.createElement('input'); wrap.className = 'pfield';
  inp.type = 'text'; inp.spellcheck = false; inp.autocomplete = 'off'; inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('aria-label', h.label || 'Maths');
  wrap.appendChild(cv); wrap.appendChild(inp); host.appendChild(wrap); inp.value = tidyText(value);
  let off = 0, anc = [], on = true, timer = 0;
  const caretAt = pos => { let best = null; anc.forEach(a => { if (a[0] <= pos && (!best || a[0] >= best[0])) best = a }); return best || anc[0] || null };
  const draw = () => { const W = Math.max(60, wrap.clientWidth || 220), src = inp.value, focus = document.activeElement === inp, pos = inp.selectionStart == null ? src.length : inp.selectionStart;
    let r = paintMath(cv, src, { w: W, minH: h.minH || 36, x: 6 - off }); anc = r.anc; const c = focus ? caretAt(pos) : null;
    if (c) { const cx = c[1]; let o2 = off; if (cx > W - 10) o2 += cx - (W - 10); else if (cx < 6) o2 = Math.max(0, off - (6 - cx)); if (r.w + 12 <= W) o2 = 0; if (o2 !== off) { off = o2; r = paintMath(cv, src, { w: W, minH: h.minH || 36, x: 6 - off }); anc = r.anc } }
    else if (!focus && off) { off = 0; r = paintMath(cv, src, { w: W, minH: h.minH || 36, x: 6 }); anc = r.anc }
    const ctx = r.ctx; if (!src && h.ph) { ctx.font = FONT(0); ctx.fillStyle = '#5d558c'; ctx.fillText(h.ph, 12, R(r.H / 2) + 1) }
    if (focus && inp.selectionStart !== inp.selectionEnd && src) { ctx.fillStyle = C.sky; ctx.fillRect(4, r.H - 5, Math.min(W - 8, r.w + 4), 2) }
    const k = focus ? caretAt(pos) : null; if (k && on) { ctx.fillStyle = C.gold; ctx.fillRect(R(k[1]), R(k[2]), 2, k[3]) } };
  const changed = () => { const t = tidyText(inp.value); if (t !== inp.value) { const end = t.length - (inp.value.length - inp.selectionEnd); inp.value = t; inp.setSelectionRange(Math.max(0, end), Math.max(0, end)) } on = true; draw(); if (h.edit) h.edit(inp.value) };
  const put = t => { const a = inp.selectionStart == null ? inp.value.length : inp.selectionStart, b = inp.selectionEnd == null ? a : inp.selectionEnd; inp.value = inp.value.slice(0, a) + t + inp.value.slice(b); inp.focus(); inp.setSelectionRange(a + t.length, a + t.length); changed() };
  const api = { get: () => inp.value, set: v => { inp.value = tidyText(v); draw() }, focus: () => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); draw() }, insert: k => put(k[1]),
    back: () => { const a = inp.selectionStart, z = inp.selectionEnd; if (a !== z) inp.value = inp.value.slice(0, a) + inp.value.slice(z); else if (a) inp.value = inp.value.slice(0, a - 1) + inp.value.slice(a); const c = Math.max(0, a - (a === z ? 1 : 0)); inp.focus(); inp.setSelectionRange(c, c); changed() } };
  inp.oninput = changed; inp.onkeyup = inp.onselect = () => { on = true; draw() };
  inp.onfocus = () => { clearInterval(timer); on = true; timer = setInterval(() => { if (!wrap.isConnected) return clearInterval(timer); on = !on; draw() }, 530); draw(); if (h.focus) h.focus(api) };
  inp.onblur = () => { clearInterval(timer); draw() };
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (h.enter) h.enter() } else if (e.key === 'Backspace' && !inp.value && h.empty) { e.preventDefault(); h.empty() } else if (e.key === 'ArrowDown' && h.down) { e.preventDefault(); h.down() } else if (e.key === 'ArrowUp' && h.up) { e.preventDefault(); h.up() } };
  wrap.addEventListener('pointerdown', e => { e.preventDefault(); const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = Infinity;
    anc.forEach(a => { const d = Math.abs(a[1] - x) + (y < a[2] ? a[2] - y : y > a[2] + a[3] ? y - a[2] - a[3] : 0) * 2; if (d < bd) { bd = d; best = a } }); inp.focus(); const p = best ? best[0] : inp.value.length; inp.setSelectionRange(p, p); on = true; draw() });
  wrap.addEventListener('dblclick', () => { inp.select(); draw() });
  draw(); requestAnimationFrame(draw); if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw).catch(() => { });
  return api;
}
/* The symbol picker: a panel that opens beside the line you are typing in. */
const PGROUPS = [['WRITE IT', 0, 10], ['SYMBOLS', 10, 21], ['FUNCTIONS', 21, 30]];
function palette(host) {
  const el = document.createElement('div'); el.className = 'mpal panel'; el.hidden = true; let target = null;
  el.innerHTML = PGROUPS.map(g => `<div class="lbl">${g[0]}</div><div class="mpal-g">${KEYS.slice(g[1], g[2]).map((k, i) => `<button class="mkey" data-k="${g[1] + i}" title="${esc(k[2])}" aria-label="${esc(k[2])}">${k[0]}</button>`).join('')}</div>`).join(''); host.appendChild(el);
  el.addEventListener('pointerdown', e => e.preventDefault());   // the caret stays in the line
  el.onclick = e => { const b = e.target.closest('[data-k]'); if (b && target) target.insert(KEYS[+b.dataset.k]) };
  return { show(f, top) { target = f; el.hidden = false; el.style.top = Math.max(0, Math.min(top, host.clientHeight - el.offsetHeight - 4)) + 'px' }, hide() { el.hidden = true }, aim(f) { target = f }, get open() { return !el.hidden } };
}

/* GRAPH and 3D: a list of lines on the left, the picture on the right */
function exprTab(body, kind, key, examples, max, cheat, note) {
  if (!Array.isArray(LS[key]) || !LS[key].length) LS[key] = examples[0].slice(); const lines = LS[key], vals = LS[key + 'v'] || (LS[key + 'v'] = {}), K = KINDS[kind], plays = {}, fields = [];
  body.innerHTML = `<div class="mlab-side"><div class="ms-head"><span class="lbl">${kind === 'curves' ? 'LINES' : 'SURFACES'}</span><button class="mlink" data-m="ex">LOAD AN EXAMPLE</button><button class="mlink" data-m="clr">CLEAR</button></div><div class="mlab-list"></div><button class="madd" data-m="add">+ ADD A LINE</button><div class="mlab-sl"></div>
    <div class="ms-cheat"><button class="ms-tog" data-m="cheat" aria-expanded="false">WHAT CAN I TYPE?<span></span></button><div class="ms-rows">${cheat.map((c, i) => `<button class="ms-ex" data-ex="${i}" title="Add this line"><span>${c[0]}</span><canvas aria-label="${esc(c[1])}"></canvas></button>`).join('')}<p class="mlab-help">${note}</p></div></div></div><div class="mlab-main"><div class="mlab-host"></div></div>`;
  const list = body.querySelector('.mlab-list'), slBox = body.querySelector('.mlab-sl'), side = body.querySelector('.mlab-side'), m = mountIn(body.querySelector('.mlab-host'), { kind, lab: true, exprs: lines }), st = m.st, pal = palette(body); let slKey = null, exN = 0, palRow = -1;
  const cheatOn = () => { const on = LS.cheat !== false, box = side.querySelector('.ms-cheat'); box.classList.toggle('on', on); side.querySelector('.ms-tog').setAttribute('aria-expanded', on); side.querySelector('.ms-tog span').textContent = on ? 'HIDE' : 'SHOW'; if (on) side.querySelectorAll('.ms-ex canvas').forEach((c, i) => { try { paintMath(c, cheat[i][1], { padY: 8 }) } catch (e) { } }) };
  const status = () => { K.refresh(st); if (kind === 'curves') refresh(st.prog, st.p); st.prog.items.forEach((it, i) => { const row = list.children[i]; if (!row) return; const sm = row.querySelector('small'), drawn = DRAWN.has(it.type) || it.type === 'surf';
    sm.textContent = it.type === 'error' ? it.err : it.type === 'value' || (it.type === 'var' && !it.slider) ? '= ' + fmtV(it.value) : it.type === 'def' ? 'saved' : ''; sm.className = it.type === 'error' ? 'bad' : ''; row.querySelector('i').style.background = drawn ? it.color : 'transparent' }) };
  const sliders = () => { const sl = st.prog.sliders, k = sl.map(s => s.name).join(',');
    sl.forEach(s => { if (s.lit || typeof vals[s.name] !== 'number') vals[s.name] = s.value; st.p[s.name] = vals[s.name] });
    if (k === slKey) { sl.forEach(s => { const r = slBox.querySelector(`[data-n="${s.name}"]`); if (r) { r.querySelector('input').value = vals[s.name]; r.querySelector('b').textContent = fmt(vals[s.name]) } }); return }
    slKey = k; Object.keys(plays).forEach(n => { clearInterval(plays[n]); delete plays[n] });
    slBox.innerHTML = (sl.length ? '<div class="lbl">SLIDERS</div>' : '') + sl.map(s => { const v = vals[s.name], lo = Math.min(-10, -2 * Math.abs(v)), hi = Math.max(10, 2 * Math.abs(v)); return `<div class="msl" data-n="${esc(s.name)}"><label class="sbx-s"><span>${esc(s.name)} <b>${fmt(v)}</b></span><input type="range" min="${lo}" max="${hi}" step="${hi - lo > 50 ? 1 : .1}" value="${v}"></label><button class="mlink">PLAY</button></div>` }).join('') };
  const setVal = (name, v) => { const s = st.prog.sliders.find(q => q.name === name); if (!s) return; v = +(+v).toFixed(4); vals[name] = v; st.p[name] = v; st.ver++; const r = slBox.querySelector(`[data-n="${name}"]`); if (r) { r.querySelector('b').textContent = fmt(v); r.querySelector('input').value = v }
    if (s.lit) { lines[s.i] = name + ' = ' + v; if (fields[s.i]) fields[s.i].set(lines[s.i]) } status(); save() };
  const sync = () => { K.set(st, lines); sliders(); status(); save() };
  const place = i => { const row = list.children[i]; if (!row || !fields[i]) return pal.hide(); palRow = i; pal.show(fields[i], row.getBoundingClientRect().top - body.getBoundingClientRect().top) };
  const rows = focus => { fields.length = 0; pal.hide(); palRow = -1;
    list.innerHTML = lines.map((l, i) => `<div class="mrow" data-i="${i}"><i></i><div class="mfld"></div><button class="mk" title="Pick a symbol" aria-label="Pick a symbol for line ${i + 1}">√π</button><button class="mx" title="Remove this line" aria-label="Remove line ${i + 1}">×</button><small></small></div>`).join('');
    lines.forEach((l, i) => { fields[i] = field(list.children[i].querySelector('.mfld'), l, { label: 'Line ' + (i + 1), ph: kind === 'curves' ? 'y = ...' : 'z = ...', edit: v => { lines[i] = v; sync() },
      enter: () => { if (lines.length < max) { lines.splice(i + 1, 0, ''); rows(i + 1) } }, empty: () => { if (lines.length > 1) { lines.splice(i, 1); rows(Math.max(0, i - 1)) } },
      up: () => fields[i - 1] && fields[i - 1].focus(), down: () => fields[i + 1] && fields[i + 1].focus(), focus: () => { if (pal.open && palRow !== i) place(i) } }) });
    side.querySelector('.madd').disabled = lines.length >= max; sync(); if (focus != null && fields[focus]) fields[focus].focus() };
  list.onclick = e => { const r = e.target.closest('.mrow'); if (!r) return; const i = +r.dataset.i;
    if (e.target.classList.contains('mx')) { lines.splice(i, 1); if (!lines.length) lines.push(''); rows() } else if (e.target.classList.contains('mk')) { if (pal.open && palRow === i) { pal.hide(); palRow = -1 } else { place(i); fields[i].focus() } } };
  list.addEventListener('pointerdown', e => { if (e.target.classList.contains('mk')) e.preventDefault() });
  body.querySelector('.mlab-host').addEventListener('pointerdown', () => { pal.hide(); palRow = -1 });
  side.addEventListener('click', e => { const b = e.target.closest('[data-m],[data-ex]'); if (!b) return; const a = b.dataset.m;
    if (b.dataset.ex != null) { const t = cheat[+b.dataset.ex][1], last = lines.length - 1; if (!lines[last].trim()) { lines[last] = t; rows(last) } else if (lines.length < max) { lines.push(t); rows(lines.length - 1) } else if (typeof toast === 'function') toast('REMOVE A LINE FIRST') }
    else if (a === 'add' && lines.length < max) { lines.push(''); rows(lines.length - 1) } else if (a === 'clr') { lines.length = 0; lines.push(''); rows(0) } else if (a === 'cheat') { LS.cheat = LS.cheat === false; save(); cheatOn() }
    else if (a === 'ex') { exN = (exN + 1) % examples.length; lines.length = 0; examples[exN].forEach(l => lines.push(l)); Object.keys(vals).forEach(k => delete vals[k]); rows(); K.home(st) } });
  slBox.oninput = e => { const r = e.target.closest('.msl'); if (r) setVal(r.dataset.n, e.target.value) };
  slBox.onclick = e => { if (e.target.tagName !== 'BUTTON') return; const r = e.target.closest('.msl'), n = r.dataset.n, inp = r.querySelector('input');
    if (plays[n]) { clearInterval(plays[n]); delete plays[n]; e.target.textContent = 'PLAY'; return } let dir = 1; e.target.textContent = 'STOP';
    plays[n] = setInterval(() => { const lo = +inp.min, hi = +inp.max; let v = vals[n] + dir * (hi - lo) / 240; if (v >= hi) { v = hi; dir = -1 } if (v <= lo) { v = lo; dir = 1 } setVal(n, v) }, 33) };
  rows(); cheatOn(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(cheatOn).catch(() => { });
  return () => { Object.keys(plays).forEach(n => clearInterval(plays[n])); m.destroy(); save() };
}

/* SHAPES: a geometry board with tools */
function geoTab(body) {
  const tools = [['move', 'MOVE'], ['point', 'POINT'], ['segment', 'LINE'], ['polygon', 'SHAPE'], ['circle', 'CIRCLE'], ['erase', 'ERASE']], shows = [['lengths', 'LENGTHS'], ['angles', 'ANGLES'], ['area', 'AREA'], ['coords', 'COORDS']];
  const grid = (g, items) => `<div class="mlab-grid" data-g="${g}">${items.map(t => `<button class="mkey txt" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>`;
  body.innerHTML = `<div class="mlab-side"><div class="lbl">TOOL</div>${grid('tool', tools)}<div class="lbl">START FROM</div>${grid('shape', Object.keys(SHAPES).map(s => [s, s]).concat([['', 'EMPTY']]))}<div class="lbl">SHOW</div>${grid('show', shows.concat([['snap', 'SNAP']]))}<p class="mlab-help">Pick a shape and drag its corners, or build your own with POINT, LINE, SHAPE and CIRCLE. Every length, angle and area updates as you drag.</p></div><div class="mlab-main"><div class="mlab-host"></div></div>`;
  const host = body.querySelector('.mlab-host'), m = mountIn(host, Object.assign({ kind: 'geo', lab: true }, LS.geo && Array.isArray(LS.geo.points) ? LS.geo : Object.assign({ show: ['lengths', 'angles', 'area'], snap: .5 }, SHAPES.TRIANGLE))), st = m.st;
  const keep = () => { LS.geo = GE.save(st); save() }, paint = () => { body.querySelectorAll('[data-g="tool"] button').forEach(b => b.classList.toggle('on', b.dataset.v === st.tool)); body.querySelectorAll('[data-g="show"] button').forEach(b => b.classList.toggle('on', b.dataset.v === 'snap' ? st.snap > 0 : st.show.has(b.dataset.v))) };
  body.querySelector('.mlab-side').onclick = e => { const b = e.target.closest('button'); if (!b) return; const g = b.parentElement.dataset.g, val = b.dataset.v;
    if (g === 'tool') GE.tool(st, val); else if (g === 'shape') { GE.load(st, val ? SHAPES[val] : { points: [] }); GE.tool(st, val ? 'move' : 'point'); GE.home(st) } else if (g === 'show') { if (val === 'snap') st.snap = st.snap ? 0 : .5; else if (st.show.has(val)) st.show.delete(val); else st.show.add(val); st.ver++ }
    paint(); keep() };
  host.addEventListener('pointerup', keep); paint();
  return () => { keep(); m.destroy() };
}

/* FORCES: build a set-up, press RUN, read the free body diagram */
function mechTab(body) {
  const three = !!LS.mech3d, K = three ? M3 : ME, SETS = three ? MECHS3 : MECHS, lsKey = three ? 'mech3' : 'mech';
  const tools = three ? [['move', 'SLIDE'], ['lift', 'LIFT'], ['select', 'SELECT'], ['box', 'BOX'], ['ball', 'BALL'], ['ramp', 'RAMP'], ['pyr', 'PYRAMID'], ['pin', 'PIN'], ['spring', 'SPRING'], ['rod', 'ROD'], ['rope', 'ROPE'], ['force', 'FORCE'], ['erase', 'ERASE']] : [['move', 'MOVE'], ['select', 'SELECT'], ['box', 'BOX'], ['ball', 'BALL'], ['tri', 'TRIANGLE'], ['ramp', 'RAMP'], ['pin', 'PIN'], ['spring', 'SPRING'], ['rod', 'ROD'], ['rope', 'ROPE'], ['force', 'FORCE'], ['erase', 'ERASE']], shows = [['forces', 'FORCES'], ['values', 'VALUES'], ['net', 'NET FORCE'], ['velocity', 'VELOCITY'], ['trail', 'TRAIL'], ['energy', 'ENERGY']];
  const grid = (g, items) => `<div class="mlab-grid${g === 'show' ? '' : ' four'}" data-g="${g}">${items.map(t => `<button class="mkey txt" data-v="${esc(t[0])}">${t[1]}</button>`).join('')}</div>`;
  const sl = (key, label, min, max, step, val, unit) => `<label class="sbx-s" data-s="${key}" data-u="${unit}"><span>${label} <b>${n3(val)}${unit}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
  body.innerHTML = `<div class="mlab-side"><div class="mech-dim"><button class="mkey txt${three ? '' : ' on'}" data-m="flat">FLAT 2D</button><button class="mkey txt${three ? ' on' : ''}" data-m="space">3D SPACE</button></div><div class="mech-go"><button class="mkey txt go" data-m="run">RUN</button><button class="mkey txt" data-m="step">STEP</button><button class="mkey txt" data-m="reset">RESET</button></div>
    <div class="lbl">TOOL</div>${grid('tool', tools)}<div class="lbl">START FROM</div>${grid('shape', Object.keys(SETS).map(s => [s, s]))}<div class="lbl">SELECTED</div><div class="minsp" data-box="sel"></div>
    <div class="lbl">SHOW</div>${grid('show', shows)}<div class="lbl">WORLD</div><div class="minsp" data-box="world"></div></div><div class="mlab-main"><div class="mlab-host"></div></div>`;
  const host = body.querySelector('.mlab-host'), side = body.querySelector('.mlab-side'), selBox = side.querySelector('[data-box="sel"]'), m = mountIn(host, Object.assign({ kind: three ? 'mech3' : 'mech', lab: true }, LS[lsKey] && K.valid(LS[lsKey]) ? LS[lsKey] : SETS[Object.keys(SETS)[0]])), st = m.st; let selKey = null;
  host.querySelector('.sbx-btn').firstChild.remove(); host.querySelector('.sbx-btn').firstChild.remove();   // RUN and RESET live in the side panel here
  side.querySelector('[data-box="world"]').innerHTML = sl('g', 'GRAVITY', 0, 20, .1, st.g, ' N/kg') + sl('mu', 'GROUND FRICTION', 0, 1, .05, st.mu, '') + sl('drag', 'AIR DRAG', 0, 2, .05, st.drag, '') + '<div class="mlab-row"><button class="mlink" data-i="ground"></button></div>';
  const keep = () => { LS[lsKey] = K.save(st, true); save() };
  const vals = () => { const s = st.sel, r = s && s.ref; if (three) return !s ? {} : s.kind === 'body' ? { m: r.m, sx: r.s[0], sy: r.s[1], sz: r.s[2], z: r.p[2], turn: r.e[0], tip: r.e[1], roll: r.e[2], vx: r.v[0], vy: r.v[1], vz: r.v[2] } : s.kind === 'link' ? { k: r.k, len: r.len, c: r.c } : { mag: vlen(r.f), ang: (Math.atan2(r.f[1], r.f[0]) * 180 / Math.PI + 360) % 360, tilt: Math.asin(clamp(r.f[2] / (vlen(r.f) || 1), -1, 1)) * 180 / Math.PI, ox: r.t[0], oy: r.t[1], oz: r.t[2] };
    return !s ? {} : s.kind === 'body' ? { m: r.m, w: r.w, h: r.h, deg: R(r.a * 180 / Math.PI), vx: r.vx, vy: r.vy } : s.kind === 'link' ? { k: r.k, len: r.len, c: r.c } : { mag: Math.hypot(r.fx, r.fy), ang: (Math.atan2(r.fy, r.fx) * 180 / Math.PI + 360) % 360, ox: r.px, oy: r.py } };
  const setS = (box, key, val) => { const el = box.querySelector(`[data-s="${key}"]`); if (!el) return; el.querySelector('b').textContent = n3(val) + el.dataset.u; const inp = el.querySelector('input'); if (document.activeElement !== inp) inp.value = val };
  const paint = () => { const run = side.querySelector('[data-m="run"]'); run.textContent = st.run ? 'PAUSE' : st.T ? 'CARRY ON' : 'RUN'; run.classList.toggle('on', st.run);
    side.querySelectorAll('[data-g="tool"] button').forEach(b => b.classList.toggle('on', b.dataset.v === st.tool)); side.querySelectorAll('[data-g="show"] button').forEach(b => b.classList.toggle('on', st.show.has(b.dataset.v)));
    side.querySelector('[data-i="ground"]').textContent = st.ground ? 'GROUND IS ON · TAKE IT AWAY' : 'NO GROUND · PUT IT BACK';
    const s = st.sel, r = s && s.ref, key = st.multi.size > 1 ? 'multi' + st.multi.size : !s ? '' : s.kind + (s.kind === 'body' ? r.id + r.fixed + r.shape + three : s.kind === 'link' ? st.m.links.indexOf(r) + r.type : st.m.forces.indexOf(r)), v = vals();
    if (key !== selKey) { selKey = key; const del = '<div class="mlab-row"><button class="mlink" data-i="del">DELETE IT</button></div>';
      const pinRow = lab => `<div class="mlab-row"><button class="mlink" data-i="pin">${lab}</button><button class="mlink" data-i="del">DELETE IT</button></div>`, kinds = list => `<div class="mlab-row">${list.map(k => `<button class="mlink${k === r.shape ? ' on' : ''}" data-i="shape" data-v="${k}">${SHN[k]}</button>`).join('')}</div>`;
      selBox.innerHTML = st.multi.size > 1 ? `<b>${st.multi.size} THINGS CHOSEN</b><p class="mlab-help">Drag any one of them with ${three ? 'SLIDE or LIFT' : 'MOVE'} and they all go together.</p><div class="mlab-row"><button class="mlink" data-i="bigger">BIGGER</button><button class="mlink" data-i="smaller">SMALLER</button><button class="mlink" data-i="pinall">PIN THEM</button><button class="mlink" data-i="freeall">FREE THEM</button><button class="mlink" data-i="delall">DELETE THEM</button></div>`
        : three && s ? (s.kind === 'body' && pin3(r) ? `<b>PIN ${esc(r.id)}</b>` + sl('z', 'HEIGHT', 0, 12, .25, v.z, ' m') + pinRow('TURN IT INTO A BALL')
        : s.kind === 'body' ? `<b>${r.fixed ? 'FIXED ' : ''}${SHN[r.shape]} ${esc(r.id)}</b>` + kinds(SH3) + sl('m', 'MASS', .1, 20, .1, v.m, ' kg') + sl('sx', 'WIDTH (X)', .2, 6, .1, v.sx, ' m') + (r.shape === 'ball' ? '' : sl('sy', 'DEPTH (Y)', .2, 6, .1, v.sy, ' m') + sl('sz', 'HEIGHT (UP)', .2, 6, .1, v.sz, ' m')) + sl('z', 'HOW HIGH IT IS', 0, 12, .05, v.z, ' m') + sl('turn', 'TURN', -180, 180, 5, v.turn, '°') + sl('tip', 'TIP', -180, 180, 5, v.tip, '°') + sl('roll', 'ROLL', -180, 180, 5, v.roll, '°') + sl('vx', 'STARTING SPEED ALONG X', -15, 15, .5, v.vx, ' m/s') + sl('vy', 'STARTING SPEED ALONG Y', -15, 15, .5, v.vy, ' m/s') + sl('vz', 'STARTING SPEED UP', -15, 15, .5, v.vz, ' m/s') + pinRow(r.fixed ? 'LET IT MOVE' : 'PIN IT IN PLACE')
        : s.kind === 'link' && r.type === 'spring' ? `<b>SPRING ${esc(r.a.id)} TO ${esc(r.b.id)}</b>` + sl('k', 'STIFFNESS', 1, 200, 1, v.k, ' N/m') + sl('len', 'NATURAL LENGTH', .2, 12, .1, v.len, ' m') + sl('c', 'DAMPING', 0, 5, .1, v.c, '') + del
        : s.kind === 'link' ? `<b>${r.type.toUpperCase()} ${esc(r.a.id)} TO ${esc(r.b.id)}</b>` + sl('len', 'LENGTH', .2, 12, .1, v.len, ' m') + del
        : `<b>FORCE ON ${esc(r.on.id)}</b>` + sl('mag', 'SIZE', 0, 50, .5, v.mag, ' N') + sl('ang', 'COMPASS DIRECTION', 0, 359, 1, v.ang, '°') + sl('tilt', 'TILT UP OR DOWN', -90, 90, 5, v.tilt, '°') + '<p class="mlab-help">It pushes through the middle. Move it off the middle to make the shape spin.</p>' + sl('ox', 'OFF THE MIDDLE: ALONG', -r.on.s[0] / 2, r.on.s[0] / 2, .05, v.ox, ' m') + sl('oy', 'OFF THE MIDDLE: ACROSS', -r.on.s[1] / 2, r.on.s[1] / 2, .05, v.oy, ' m') + sl('oz', 'OFF THE MIDDLE: UP', -r.on.s[2] / 2, r.on.s[2] / 2, .05, v.oz, ' m') + del)
        : !s && three ? '<p class="mlab-help">Click the floor to place shapes, and pins up high. SLIDE moves things across, LIFT raises them. Tap a shape and pull a coloured grip to stretch it. Springs, rods and ropes tie on wherever you press. SELECT chooses several at once. Drag empty space to turn the view.</p>'
        : !s ? '<p class="mlab-help">Place masses and pins, then join them with springs, rods and ropes: each one is tied on wherever you press. Drag a force out of a shape, then press RUN. Tap a shape and pull a corner to stretch it. Pin a ramp or box in place to make a slope or a wall.</p>'
        : s.kind === 'body' && isPin(r) ? `<b>PIN ${esc(r.id)}</b><div class="mlab-row"><button class="mlink" data-i="pin">TURN IT INTO A BOX</button><button class="mlink" data-i="del">DELETE IT</button></div>`
        : s.kind === 'body' ? `<b>${r.fixed ? 'FIXED ' : ''}${{ box: 'BOX', ball: 'BALL', tri: 'TRIANGLE', ramp: 'RAMP' }[r.shape]} ${esc(r.id)}</b><div class="mlab-row">${BSHAPES.map(k => `<button class="mlink${k === r.shape ? ' on' : ''}" data-i="shape" data-v="${k}">${{ box: 'BOX', ball: 'BALL', tri: 'TRIANGLE', ramp: 'RAMP' }[k]}</button>`).join('')}</div>` + sl('m', 'MASS', .1, 20, .1, v.m, ' kg') + sl('w', 'WIDTH', .2, 6, .1, v.w, ' m') + sl('h', 'HEIGHT', .2, 6, .1, v.h, ' m') + sl('deg', 'TILT', -180, 180, 5, v.deg, '°') + sl('vx', 'STARTING SPEED ACROSS', -15, 15, .5, v.vx, ' m/s') + sl('vy', 'STARTING SPEED UP', -15, 15, .5, v.vy, ' m/s') + `<div class="mlab-row"><button class="mlink" data-i="pin">${r.fixed ? 'LET IT MOVE' : 'PIN IT IN PLACE'}</button><button class="mlink" data-i="del">DELETE IT</button></div>`
        : s.kind === 'link' && r.type === 'spring' ? `<b>SPRING ${esc(r.a.id)} TO ${esc(r.b.id)}</b>` + sl('k', 'STIFFNESS', 1, 200, 1, v.k, ' N/m') + sl('len', 'NATURAL LENGTH', .2, 12, .1, v.len, ' m') + sl('c', 'DAMPING', 0, 5, .1, v.c, '') + del
        : s.kind === 'link' ? `<b>${r.type.toUpperCase()} ${esc(r.a.id)} TO ${esc(r.b.id)}</b>` + sl('len', 'LENGTH', .2, 12, .1, v.len, ' m') + del
        : `<b>FORCE ON ${esc(r.on.id)}</b>` + sl('mag', 'SIZE', 0, 50, .5, v.mag, ' N') + sl('ang', 'DIRECTION', 0, 359, 1, v.ang, '°') + '<p class="mlab-help">It pushes through the middle. Move it off the middle to make the shape spin.</p>' + sl('ox', 'OFF THE MIDDLE: ACROSS', -r.on.w / 2, r.on.w / 2, .05, v.ox, ' m') + sl('oy', 'OFF THE MIDDLE: UP', -r.on.h / 2, r.on.h / 2, .05, v.oy, ' m') + del }
    else Object.keys(v).forEach(k => setS(selBox, k, v[k]));
    setS(side, 'g', st.g); setS(side, 'mu', st.mu); setS(side, 'drag', st.drag) };
  side.oninput = e => { const lab = e.target.closest('[data-s]'); if (!lab) return; const k = lab.dataset.s, x = +e.target.value, s = st.sel, r = s && s.ref;
    if (k === 'g') st.g = x; else if (k === 'mu') st.mu = x; else if (k === 'drag') st.drag = x; else if (!r) return; else if (three && (k === 'mag' || k === 'ang' || k === 'tilt')) { const v = vals(), mag = k === 'mag' ? x : Math.max(v.mag, .5), ang = (k === 'ang' ? x : v.ang) * Math.PI / 180, tl = (k === 'tilt' ? x : v.tilt) * Math.PI / 180; r.f = [+(mag * Math.cos(tl) * Math.cos(ang)).toFixed(3), +(mag * Math.cos(tl) * Math.sin(ang)).toFixed(3), +(mag * Math.sin(tl)).toFixed(3)] }
    else if (s.kind === 'force' && k[0] === 'o') { if (three) { const t = r.t.slice(); t['xyz'.indexOf(k[1])] = x; r.t = in3(r.on, t) } else { const t = inBox(r.on, k === 'ox' ? x : r.px, k === 'oy' ? x : r.py); r.px = t[0]; r.py = t[1] } }
    else if (three && s.kind === 'body') { const i3 = { sx: 0, sy: 1, sz: 2, turn: 0, tip: 1, roll: 2, vx: 0, vy: 1, vz: 2 }[k];
      if (k === 'm') r.m = x; else if (k === 'z') { r.p[2] = x; lift3(st, r); M3.fit(st, r) } else if (k[0] === 's') { const z = r.s.slice(); z[i3] = x; M3.resize(st, r, z) } else if (k[0] === 'v') r.v[i3] = x; else { r.e[i3] = x; r.q = qeul(r.e); r.om = [0, 0, 0]; lift3(st, r); M3.fit(st, r) } }
    else if (k === 'mag' || k === 'ang') { const v = vals(), mag = k === 'mag' ? x : Math.max(v.mag, .5), ang = (k === 'ang' ? x : v.ang) * Math.PI / 180; r.fx = +(mag * Math.cos(ang)).toFixed(3); r.fy = +(mag * Math.sin(ang)).toFixed(3) } else if (k === 'w' || k === 'h') ME.resize(st, r, k === 'w' ? x : r.w, k === 'h' ? x : r.h); else if (k === 'deg') { r.a = x * Math.PI / 180; lift(st, r); ME.fit(st, r) } else { r[k] = x; if (k === 'len' && s.kind === 'link') 0 }
    st.ver++; lab.querySelector('b').textContent = n3(x) + lab.dataset.u; keep() };
  side.onclick = e => { const b = e.target.closest('button'); if (!b) return; const g = b.parentElement.dataset.g, val = b.dataset.v, a = b.dataset.m, i = b.dataset.i, s = st.sel;
    if (a === 'flat' || a === 'space') { keep(); LS.mech3d = a === 'space'; save(); return tab('mech') }
    if (a === 'run') K.run(st, !st.run); else if (a === 'step') { if (!st.T) K.mark(st); st.run = false; K.sim(st, 1 / 30) } else if (a === 'reset') K.reset(st);
    else if (g === 'tool') K.tool(st, val); else if (g === 'show') { if (st.show.has(val)) st.show.delete(val); else st.show.add(val); st.ver++ }
    else if (g === 'shape') { const show = SETS[val].show; K.load(st, SETS[val]); st.show = new Set(show || ['forces', 'values']); K.tool(st, val === 'EMPTY' ? 'box' : 'move'); K.home(st); setS(side, 'g', st.g); side.querySelectorAll('[data-box="world"] input').forEach(inp => { inp.value = st[inp.parentElement.dataset.s] }) }
    else if (i === 'ground') { st.ground = !st.ground; if (st.ground) st.m.bodies.forEach(q => three ? lift3(st, q) : lift(st, q)); st.ver++ }
    else if (i === 'bigger' || i === 'smaller') K.grow(st, i === 'bigger' ? 1.15 : 1 / 1.15); else if (i === 'delall') [...st.multi].forEach(q => K.remove(st, { kind: 'body', ref: q })); else if (i === 'pinall' || i === 'freeall') { st.multi.forEach(q => { if (q.shape !== 'pin') { q.fixed = i === 'pinall'; if (three) { q.v = [0, 0, 0]; q.om = [0, 0, 0] } else q.vx = q.vy = q.om = 0 } }); st.m.forces = st.m.forces.filter(f => !f.on.fixed); st.ver++ }
    else if (i === 'del' && s) K.remove(st, s); else if (three && i === 'shape' && s && s.kind === 'body') { s.ref.shape = val; M3.resize(st, s.ref, val === 'ball' ? [s.ref.s[0], s.ref.s[0], s.ref.s[0]] : s.ref.s.slice()); st.ver++ }
    else if (three && i === 'pin' && s && s.kind === 'body') { const q = s.ref; if (pin3(q)) { q.shape = 'ball'; q.fixed = false } else q.fixed = !q.fixed; q.v = [0, 0, 0]; q.om = [0, 0, 0]; lift3(st, q); if (q.fixed) st.m.forces = st.m.forces.filter(f => f.on !== q); st.ver++ } else if (i === 'shape' && s && s.kind === 'body') { s.ref.shape = val; ME.resize(st, s.ref, s.ref.w, s.ref.h); st.ver++ }
    else if (i === 'pin' && s && s.kind === 'body') { if (isPin(s.ref)) { s.ref.shape = 'box'; s.ref.fixed = false } else s.ref.fixed = !s.ref.fixed; s.ref.vx = s.ref.vy = s.ref.om = 0; lift(st, s.ref); if (s.ref.fixed) st.m.forces = st.m.forces.filter(f => f.on !== s.ref); st.ver++ }
    paint(); keep() };
  host.addEventListener('pointerup', () => { paint(); keep() }); host.addEventListener('pointerdown', paint); const tick = setInterval(paint, 200); paint();
  return () => { clearInterval(tick); keep(); m.destroy() };
}

/* Exact algebra (solve, factor, expand, simplify, diff, integrate) is handed to the open-source nerdamer library when it is loaded. */
const NFN = { ln: 'log', log: 'log10', asin: 'asin', acos: 'acos', atan: 'atan', fact: 'factorial' };
function toText(n) {   // a tree back to fully bracketed text with every * written out
  switch (n.t) {
    case 'num': return String(n.v);
    case 'var': return n.n;
    case 'neg': return '(-' + toText(n.a) + ')';
    case '+': case '-': case '*': case '/': case '^': return '(' + toText(n.a) + n.t + toText(n.b) + ')';
    case 'call': if (n.f === 'log' && n.args.length === 2) return '(log(' + toText(n.args[0]) + ')/log(' + toText(n.args[1]) + '))'; return (NFN[n.f] || n.f) + '(' + n.args.map(toText).join(',') + ')';
  }
  throw Error('That is too much for exact algebra');
}
const CAS = /^(solve|factor|expand|simplify|diff|integrate)\s*\((.*)\)$/;
function algebra(src) {
  const m = CAS.exec(src); if (!m) return null; const N = window.nerdamer; if (!N) throw Error('Exact algebra is not installed in this copy');
  const parts = topSplit(m[2]), eq = splitRel(parts[0]), tree = q => parse(q, KN0), text = eq.ops.length === 1 && eq.ops[0] === '=' ? '(' + toText(tree(eq.parts[0])) + ')-(' + toText(tree(eq.parts[1])) + ')' : toText(tree(parts[0]));
  const fv = [...free(tree(eq.parts.join('+')))], v = parts[1] ? parts[1].trim() : fv.includes('x') ? 'x' : fv[0] || 'x', dec = r => String(r).replace(/\(?(-?\d{5,})\/(\d{5,})\)?/g, (_, a, b) => String(+(a / b).toPrecision(8))), tidy = r => dec(r).replace(/\*/g, ' ').replace(/\s+/g, ' '), numOf = q => { try { return Number(N(q).evaluate().text('decimals')) } catch (e) { return NaN } };
  if (m[1] === 'solve') { const seen = [], out = [];   // real answers only, each once; long fractions become decimals
    topSplit(String(N.solve(text, v)).replace(/^\[|\]$/g, '')).forEach(q => { q = q.trim(); if (!q || /(^|[^a-z])i([^a-z]|$)/.test(q)) return; const x = numOf(q); if (isFinite(x)) { if (seen.some(y => Math.abs(y - x) < 1e-6 * Math.max(1, Math.abs(x)))) return; seen.push(x) }
      out.push(/\d{5,}/.test(q) && isFinite(x) ? showNum(+x.toPrecision(10)) + (exact(x) ? ' (' + exact(x) + ')' : '') : tidy(q)) });
    return { text: out.length ? v + ' = ' + out.join(' or ') : 'no real solution found', note: '' } }
  if (m[1] === 'diff') return { text: tidy(N.diff(text, v)), note: '' };
  if (m[1] === 'integrate') return { text: tidy(N.integrate(text, v)) + ' + C', note: '' };
  return { text: tidy(N(m[1] + '(' + text + ')')), note: '' };
}

/* CALCULATOR */
function frac(v) { const a = Math.abs(v); let h1 = 1, h0 = 0, k1 = 0, k0 = 1, x = a; for (let i = 0; i < 24; i++) { const n = Math.floor(x), h = n * h1 + h0, k = n * k1 + k0; h0 = h1; h1 = h; k0 = k1; k1 = k; if (k > 9999) return null; if (Math.abs(a - h / k) < 1e-11 * Math.max(1, a)) return k > 1 ? [v < 0 ? -h : h, k] : null; x = 1 / (x - n); if (!isFinite(x)) return null } return null }
function exact(v) {   // a tidier way to write the same number, when there is one
  if (typeof v !== 'number' || !isFinite(v) || Number.isInteger(+v.toPrecision(12)) || Math.abs(v) > 1e6) return ''; const f = frac(v); if (f) return f[0] + '/' + f[1];
  const q = frac(v / Math.PI); if (q && q[1] <= 12) return (q[0] === 1 ? '' : q[0] === -1 ? '-' : q[0]) + 'pi/' + q[1]; const w = v / Math.PI; if (Math.abs(w - R(w)) < 1e-11 && R(w)) return (R(w) === 1 ? '' : R(w) === -1 ? '-' : R(w)) + 'pi';
  const sq = v * v, n = R(sq); if (Math.abs(sq - n) < 1e-9 && n > 1 && n <= 100000) { let o = 1, i = n; for (let d = 2; d * d <= i; d++) while (i % (d * d) === 0) { o *= d; i /= d * d } return (v < 0 ? '-' : '') + (o > 1 ? o : '') + 'sqrt(' + i + ')' }
  return '';
}
const showNum = v => isL(v) ? '[' + v.map(q => isL(q) ? '..' : showNum(q)).join(', ') + ']' : !isFinite(v) ? (v !== v ? 'undefined' : v > 0 ? 'infinity' : '-infinity') : String(+v.toPrecision(12));
const TRY = ['3(4 + 5)^2', 'sqrt(2)/2', 'sin(30) + cos(60)', 'nCr(5, 2)', 'mean([2, 4, 9])', 'solve(x^2 = 5x - 6)', 'factor(x^2 - 9)', 'f(x) = x^2 + 1'];
// [label, what it types or does, look, hint]
const FNKEYS = [['sin', 'sin(', '', 'sine'], ['cos', 'cos(', '', 'cosine'], ['tan', 'tan(', '', 'tangent'], ['ln', 'ln(', '', 'natural log'], ['log', 'log(', '', 'log base 10'], ['n!', '!', '', 'factorial'],
  ['√', 'sqrt(', '', 'square root'], ['ⁿ√', 'nthroot(', '', 'any root: nthroot(8, 3)'], ['x²', '^2', '', 'squared'], ['xⁿ', '^', '', 'power'], ['|x|', '|', '', 'absolute value'], ['π', 'pi', '', 'pi'],
  ['(', '(', '', 'open bracket'], [')', ')', '', 'close bracket'], [',', ',', '', 'comma'], ['e', 'e', '', "Euler's number"], ['x', 'x', '', 'the letter x'], ['a=b', '=', '', 'equals sign, for solve( ) and for saving a value'],
  ['Σ', 'sum(n, 1, 10, ', '', 'sum'], ['∫', 'int(x, 0, 1, ', '', 'integral'], ['d/dx', 'd/dx ', '', 'slope'], ['[ ]', '[', '', 'list'], ['θ', 'theta', '', 'theta'], ['DEG', 'mode', 'tog', 'switch between degrees and radians']];
const PADKEYS = [['7'], ['8'], ['9'], ['DEL', 'del', 'warn'], ['AC', 'ac', 'warn'], ['4'], ['5'], ['6'], ['×', '*', 'op'], ['÷', '/', 'op'], ['1'], ['2'], ['3'], ['+', '+', 'op'], ['−', '-', 'op'], ['0'], ['.'], ['ANS', 'ans', 'op'], ['=', 'go', 'go']];
function calcTab(body) {
  const cs = LS.calc && Array.isArray(LS.calc.hist) ? LS.calc : (LS.calc = { hist: [], deg: true, vars: {}, defs: {} }); cs.vars = cs.vars || {}; cs.defs = cs.defs || {};
  const cx = { fn: {}, deg: !!cs.deg }, scope = Object.create(null); Object.keys(cs.vars).forEach(k => { if (typeof cs.vars[k] === 'number' || isL(cs.vars[k])) scope[k] = cs.vars[k] });
  const kn = () => ({ names: new Set(Object.keys(scope)), fns: new Set(Object.keys(cx.fn)) });
  const run = (src, commit) => { const s = norm(src).trim(), alg = algebra(s); if (alg) return alg; const m = HEAD.exec(s), name = m && !BUILT[m[1]] && !AGG[m[1]] && !(m[1] in CONSTS) && !FORMS.includes(m[1]) ? m[1] : null; if (m && !name) throw Error(m[1] + ' is already taken');
    if (name && m[2] !== undefined) { const params = m[2].split(',').map(q => q.trim()), k = kn(); k.fns.add(name); const f = comp(parse(s.slice(m[0].length), k), cx); if (commit) { cx.fn[name] = { params, body: f }; cs.defs[name] = s } return { text: name + '(' + params.join(', ') + ') saved', note: commit ? '' : 'press ENTER to save it' } }
    const v = comp(parse(name ? s.slice(m[0].length) : s, kn()), cx)(scope); if (commit) { if (name) scope[name] = cs.vars[name] = v; scope.ans = cs.vars.ans = v } return { text: (name ? name + ' = ' : '') + showNum(v), note: exact(v), v } };
  Object.keys(cs.defs).forEach(n => { try { run(cs.defs[n], true) } catch (e) { delete cs.defs[n] } });
  const key = (k, cls) => `<button class="mkey ${cls} ${k[2] || ''}" data-k="${esc(k[1] || k[0])}"${k[3] ? ` title="${esc(k[3])}" aria-label="${esc(k[3])}"` : ''}>${k[0]}</button>`;
  body.innerHTML = `<div class="mcalc"><section class="mc-tape"><div class="ms-head"><span class="lbl">YOUR WORKING</span><button class="mlink" data-c="wipe">CLEAR ALL</button></div><div class="mc-hist" aria-live="polite"></div><div class="mc-mem"></div></section>
    <section class="mc-pad"><div class="mc-screen"><div class="mc-top"><span class="mc-mode"></span><span>ENTER TO WORK IT OUT</span></div><div class="mc-in"></div><div class="mc-res"></div></div><div class="mc-fn">${FNKEYS.map(k => key(k, 'fn')).join('')}</div><div class="mc-keys">${PADKEYS.map(k => key(k, k[1] ? '' : 'dig')).join('')}</div></section></div>`;
  const res = body.querySelector('.mc-res'), hist = body.querySelector('.mc-hist'), mem = body.querySelector('.mc-mem'), mode = body.querySelector('[data-k="mode"]'), badge = body.querySelector('.mc-mode');
  const paint = () => { mode.textContent = cs.deg ? 'DEG' : 'RAD'; badge.textContent = cs.deg ? 'DEGREES' : 'RADIANS';
    hist.innerHTML = cs.hist.length ? cs.hist.map((h, i) => `<div class="mc-h"><button class="mc-q" data-q="${i}" title="Edit this again"><canvas aria-label="${esc(h.q)}"></canvas></button><button class="mc-a" data-a="${esc(h.a)}"${h.a ? ' title="Use this answer"' : ''}>${/^[-\d\[]/.test(h.t) ? '= ' : ''}${esc(h.t)}</button></div>`).join('')
      : `<div class="mc-empty"><div class="lbl">NOTHING YET. TRY ONE OF THESE:</div>${TRY.map((t, i) => `<button class="mc-try" data-t="${i}"><canvas aria-label="${esc(t)}"></canvas></button>`).join('')}</div>`;
    hist.querySelectorAll('canvas').forEach((c, i) => { try { paintMath(c, tidyText(cs.hist.length ? cs.hist[i].q : TRY[i]), { padY: 8 }) } catch (e) { } }); hist.scrollTop = hist.scrollHeight;
    const names = Object.keys(scope).filter(k => k !== 'ans'), fns = Object.keys(cx.fn);
    mem.innerHTML = names.length + fns.length ? '<span class="lbl">SAVED</span>' + names.map(n => `<button class="mc-chip" data-ins="${esc(n)}">${esc(n)} = ${esc(fmtV(scope[n]))}</button>`).join('') + fns.map(n => `<button class="mc-chip" data-ins="${esc(n)}(">${esc(n)}(${esc(cx.fn[n].params.join(', '))})</button>`).join('') : '' };
  const live = () => { const s = fld.get().trim(); if (!s) { res.textContent = ''; res.className = 'mc-res'; return } try { const r = run(s, false); res.className = 'mc-res'; res.innerHTML = '= ' + esc(r.text) + (r.note ? `<small>${esc(r.note)}</small>` : '') } catch (e) { res.className = 'mc-res bad'; res.textContent = e.message } };
  const go = () => { const s = fld.get().trim(); if (!s) return; try { const r = run(s, true); cs.hist.push({ q: s, t: r.text + (r.note ? '  (' + r.note + ')' : ''), a: r.v !== undefined && !isL(r.v) ? showNum(r.v) : '' }); cs.hist = cs.hist.slice(-40); fld.set(''); res.textContent = ''; paint(); save(); fld.focus() } catch (e) { res.className = 'mc-res bad'; res.textContent = e.message } };
  const fld = field(body.querySelector('.mc-in'), '', { label: 'Calculation', ph: 'Type or tap a sum', minH: 64, edit: live, enter: go });
  const type = t => fld.insert([t, t]);
  const press = e => { const b = e.target.closest('.mkey'); if (!b) return; const k = b.dataset.k;
    if (k === 'go') go(); else if (k === 'ac') { fld.set(''); live(); fld.focus() } else if (k === 'del') fld.back(); else if (k === 'mode') { cs.deg = !cs.deg; cx.deg = cs.deg; paint(); live(); save() } else type(k) };
  body.querySelector('.mc-pad').onclick = press; body.querySelectorAll('.mc-fn,.mc-keys,.mc-tape').forEach(el => el.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault() }));
  body.querySelector('.mc-tape').onclick = e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) { cs.hist = []; cs.vars = {}; cs.defs = {}; Object.keys(scope).forEach(k => delete scope[k]); Object.keys(cx.fn).forEach(k => delete cx.fn[k]); paint(); live(); save(); fld.focus() }
    else if (b.dataset.q != null) { fld.set(cs.hist[+b.dataset.q].q); live(); fld.focus() } else if (b.dataset.t != null) { fld.set(TRY[+b.dataset.t]); live(); fld.focus() } else if (b.dataset.a) type(b.dataset.a); else if (b.dataset.ins) type(b.dataset.ins) };
  paint(); fld.focus(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint).catch(() => { });
  return () => save();
}

const CHEAT2 = [['LINE', 'y = 2x + 1'], ['CIRCLE', 'x^2 + y^2 = 9'], ['SHADE', 'y < x^2'], ['FUNCTION', 'f(x) = sin(x)/x'], ['SLOPE', "y = f'(x)"], ['LOOP', '(3cos(t), 2sin(t))'], ['POLAR', 'r = 2 + cos(3theta)'], ['POINT', '(2, 3)'], ['LIMIT', 'y = x^2 {x > 0}'], ['CASES', 'y = {x < 0: -x, x^2}'], ['LIST', 'a = [1, 2, 3]'], ['SHAPE', 'polygon((0,0),(4,0),(0,3))']];
const CHEAT3 = [['WAVES', 'sin(x) cos(y)'], ['SADDLE', '(x^2 - y^2)/4'], ['RIPPLE', 'sin(sqrt(x^2 + y^2))'], ['HILL', '4 exp(-(x^2 + y^2)/6)'], ['DOME', 'sqrt(25 - x^2 - y^2)'], ['SLOPE', 'x/2 + y/3']];
function tab(name) {
  if (!root) return; if (stop) { stop(); stop = null } LS.tab = name; save();
  root.querySelectorAll('.mlab-tabs button').forEach(b => { b.classList.toggle('on', b.dataset.t === name); b.setAttribute('aria-selected', b.dataset.t === name) });
  const body = root.querySelector('.mlab-body'); body.className = 'mlab-body t-' + name; body.innerHTML = '';
  if (name === 'graph') stop = exprTab(body, 'curves', 'graph', EX2, 8, CHEAT2, 'Tap one to add it. Any spare letter becomes a slider. Drag the graph to move, scroll to zoom.');
  else if (name === 'g3') stop = exprTab(body, 'surface', 'g3', EX3, 3, CHEAT3, 'Type a height using x and y. Any spare letter becomes a slider. Drag to turn it.');
  else if (name === 'geo') stop = geoTab(body);
  else if (name === 'mech') stop = mechTab(body);
  else stop = calcTab(body);
}
const onKey = e => { if (!root) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close() } if (!root.contains(e.target)) e.stopPropagation() };
const onSize = () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (root) tab(LS.tab || 'calc') }, 200) };
function close() { if (!root) return; if (stop) { stop(); stop = null } root.remove(); root = null; document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', onSize) }
let locked = null;
function lock(why) { locked = why || null; if (locked) close() }
function open(name) {
  if (locked) { if (typeof toast === 'function') toast(locked); return }
  if (root) { if (name) tab(name); return } root = document.createElement('div'); root.className = 'mlab'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Calculator');
  root.innerHTML = `<div class="mlab-win panel"><div class="mlab-bar"><b>CALCULATOR</b><div class="mlab-tabs" role="tablist">${TABS.map(t => `<button role="tab" data-t="${t[0]}">${t[1]}</button>`).join('')}</div><button class="mlab-x" aria-label="Close the calculator">CLOSE <kbd>ESC</kbd></button></div><div class="mlab-body"></div></div>`;
  document.body.appendChild(root);
  root.addEventListener('pointerdown', e => { if (e.target === root) close() }); root.addEventListener('keydown', e => e.stopPropagation());
  root.querySelector('.mlab-x').onclick = close; root.querySelector('.mlab-tabs').onclick = e => { const b = e.target.closest('button'); if (b) tab(b.dataset.t) };
  document.addEventListener('keydown', onKey, true); window.addEventListener('resize', onSize);
  tab(name || LS.tab || 'calc');
}
window.MathsLab = { mechs3: MECHS3, open, close, lock, typeset, paintMath, parse, comp, build, build3, refresh, exact, algebra };
if (typeof ACT !== 'undefined') ACT.maths = t => open(t || undefined);
})();
