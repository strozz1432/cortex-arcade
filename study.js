/* Study Lab: folders of your own material -> AI topic map -> neuron path of learn / practice / test / revision.
   Runs on top of the globals in index.html (show, reset, ACT, S, save, hud, sfx, burst, MASCOT ...).
   Talks to the Mac app through window.webkit.messageHandlers.native (see main.swift). */
(() => {
'use strict';
const bridge = window.__MOCK_NATIVE__ || (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.native
  ? m => window.webkit.messageHandlers.native.postMessage(m) : null);
const N = (op, a = {}) => bridge ? bridge({ op, ...a }) : Promise.reject(new Error('The Study Lab needs the Mac app.'));

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const TIERS = ['NEW', 'SPARK', 'SYNAPSE', 'CIRCUIT', 'MYELINATED'];
const TCOL = ['#59b7ff', '#ffc94a', '#3ed6b5', '#ff8ad0', '#fff6e0'];
const FCOL = ['#ffc94a', '#3ed6b5', '#ff8ad0', '#59b7ff', '#ff6b5e', '#a77bff'];
const KIND = { pdf: 'PDF', png: 'IMG', jpg: 'IMG', jpeg: 'IMG', gif: 'IMG', webp: 'IMG', txt: 'TXT', md: 'TXT', csv: 'TXT', tex: 'TXT', json: 'TXT', html: 'TXT' };
const GAPS = [1, 3, 7, 14, 30];
const SYS = 'You write study material for a learning app from a student\'s own notes. Reply with exactly one JSON object and nothing else: no markdown fences, no commentary.';

let ST = null, cur = {}, busy = false, prog = 0;
window.__aiProgress = n => { prog = n };
const persist = () => N('save', { data: JSON.stringify(ST) }).catch(() => {});
const F = id => ST.folders.find(f => f.id === id);
const TP = (f, id) => f.topics.find(t => t.id === id);
const ext = n => (n.split('.').pop() || '').toLowerCase();
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const blank = () => ({ learn: false, practice: 0, test: 0, tier: 0, due: null, gap: 0 });
const mastery = f => { const p = pathTopics(f); return p.length ? Math.round(p.reduce((a, t) => a + t.m.tier, 0) / (p.length * 4) * 100) : 0 };
const pathTopics = f => (f.path || []).map(id => TP(f, id)).filter(Boolean);
const dueTopics = f => pathTopics(f).filter(t => t.m.tier >= 3 && t.m.due && t.m.due <= dayKey());
const xp = n => { S.xp += n; save(); hud() };

window.toast = (m, b) => toast(m, b);
function toast(msg, bad) {
  let box = $('#toast'); if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.appendChild(box) }
  const d = document.createElement('div'); d.textContent = msg; if (bad) d.className = 'bad'; box.appendChild(d);
  setTimeout(() => d.remove(), bad ? 5000 : 2600);
}
function frame(title, back, body, right = '') {
  if (window.MathsLab) MathsLab.lock(null);
  show(`<div class="study"><div class="runbar panel"><button class="btn ghost sm" data-a="${back}">BACK</button><div class="rname">${esc(title)}</div>${right}<button class="btn ghost sm" data-a="maths">CALCULATOR</button></div>${body}</div>`);
}
const spriteCache = {};
function sprite(rows, color) {
  const k = color + rows.join(''); if (spriteCache[k]) return spriteCache[k];
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), pal = { '#': color, '+': shade(color, .62), '-': tint(color, .38), o: '#fff6e0', k: '#120e24' };
  rows.forEach((row, j) => { for (let i = 0; i < 32; i++) if (row[i] !== '.') { x.fillStyle = pal[row[i]]; x.fillRect(i, j, 1, 1) } });
  return spriteCache[k] = c;
}
const sheets = {};
function sheetURL(name, color = '#ff8ad0') {   // one PNG strip per animation: frames side by side, 32x32 each
  if (sheets[name + color]) return sheets[name + color];
  const fr = ART[name], c = document.createElement('canvas'); c.width = 32 * fr.length; c.height = 32; const x = c.getContext('2d');
  fr.forEach((f, i) => x.drawImage(sprite(f, color), i * 32, 0)); return sheets[name + color] = c.toDataURL();
}
const brainEl = (anim, u, cls = '') => `<i class="spr n${ART['brain' + anim].length} ${cls}" style="--u:${u}px;--n:${ART['brain' + anim].length};background-image:url(${sheetURL('brain' + anim)})" role="img" aria-label="Brain mascot"></i>`;
const fold = c => `<span class="fold"><img src="${rowsURL(ART.folder, c)}" alt=""><img class="open" src="${rowsURL(ART.folderOpen, c)}" alt=""></span>`;

/* ---------- AI ---------- */
async function ai(args) {
  if (busy) throw new Error('Still working on the last request. Give it a moment.');
  busy = true; prog = 0;
  try { const r = await N('ai', { system: SYS, ...args }); if (!r || r.error) throw new Error(r ? r.error : 'No reply from the app.'); return r.text }
  finally { busy = false }
}
function parseJSON(t) {
  t = String(t).replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('The AI reply was not in the expected format. Try again.');
  try { return JSON.parse(t.slice(a, b + 1)) } catch (e) { throw new Error('The AI reply could not be read (broken JSON). Try again.') }
}
function thinking(title, lines, back) {
  reset(); const tk = token;
  frame(title, back, `<div class="panel area"><div class="orbit">${brainEl('Walk', 4)}<i></i><i></i><i></i></div><h2>${esc(title)}</h2><div class="prompt" id="tline"></div><div class="hint" id="tsec">0s</div><p class="hint">Usually 20 to 90 seconds, longer for big PDFs. You can go back: the result is saved when it lands.</p></div>`);
  let n = 0, s = 0; const tick = () => { const e = $('#tline'); if (e) e.textContent = lines[n++ % lines.length] }; tick();
  intervals.push(setInterval(tick, 2600));
  intervals.push(setInterval(() => { s++; const e = $('#tsec'); if (e) e.textContent = s + 's' + (prog ? ` · ${prog} characters written` : '') }, 1000));
  return tk;
}
function failed(e, back, retry) {
  reset(); sfx.bad();
  frame('SOMETHING WENT WRONG', back, `<div class="panel area"><h2>THE AI CALL FAILED</h2><p class="how">${esc(e.message || e)}</p><div class="row"><button class="btn ghost" data-a="sset">AI CONNECTION</button><button class="btn" data-a="${retry}">TRY AGAIN</button></div></div>`);
}
const analysePrompt = f => `These files are one student's study material for the subject folder "${f.name}":
${f.files.map(x => '- ' + x.name).join('\n')}

If the files are attached to this message, use them. Otherwise read every one from the current folder with the Read tool before answering: for a PDF longer than 10 pages, read it in page ranges until every page is covered, and read the images too.

Break the material into the topics a student would study one at a time, ordered so each builds on the earlier ones. Use 3 to 12 topics depending on how much material there is, and cover all of it. Reply with one JSON object:
{"summary":"two sentences on what this material covers","topics":[{"title":"at most 6 words","summary":"one or two sentences","notes":["8 to 20 entries: the specific facts, definitions, formulas, units, worked-example methods and diagram descriptions from the material that a test on this topic would draw on"],"files":["source file names"]}]}
Write formulas in plain Unicode (v = u + at, ½mv², λ), never LaTeX. Stay within what the files teach.`;
const KDOC = `- code: a diagram you program yourself in JavaScript, for anything the ready-made kinds cannot show well (a titration curve beside a flask that changes colour, a cell dividing, supply and demand, a stack and a queue, a tree being searched, logic gates with switches, a timeline, a food web, a reaction-rate model: whatever THIS subject needs). {"controls":[0 to 4 of {"k":"name","label":"at most 14 characters","min":0,"max":10,"value":5,"step":0.1}],"buttons":[0 to 3 short labels],"code":"the program"}. The program runs in an isolated worker with no DOM and no network. It defines plain functions: draw(px) (required), init(), step(dt) with dt in seconds, pointer handlers down(q) drag(q) up(q) where q is {x,y}, and button(label). In scope: W and H, the canvas size in art pixels (W is between 320 and 480 and H is W*0.5625, so place everything relative to W and H); p, the live slider values by k; input.ptr ({x,y} or null) and input.down; C, the colours bg grid line panel ink dim coral gold teal sky pink violet dark; clamp(v,a,b), lerp(a,b,t), rnd(a,b); for maths, plane(xMin,xMax,yMin,yMax) returns g with g.axes(), g.plot(x => formula, colour) (always draw a curve with g.plot and never with your own loop of px.line, because g.plot cuts the curve cleanly where it leaves the axes and leaves a gap at an asymptote), g.dot(x,y,colour,label), g.X(x) and g.Y(y) to turn a value into a pixel and g.x(pixel) g.y(pixel) to turn it back (add left,top,width,height as four more arguments to place it in part of the canvas), and view3(yaw,pitch,scale,cx,cy) returns a function (x,y,z) => [screenX,screenY,depth] for 3D drawings. Keep state in top-level let variables. Drawing is pixel art on a dark background: px.rect(x,y,w,h,c), px.box(x,y,w,h,fill,border), px.line(x0,y0,x1,y1,c,thickness,dash), px.arrow(x0,y0,x1,y1,c), px.poly([[x,y],...],c), px.disc(cx,cy,r,c), px.zig(x0,y0,x1,y1,c), px.grid(16), px.text(string,x,y,c,'l' or 'c' or 'r') and px.tag(string,x,y,c), which is centred text on a backing. Text is a fixed 8 by 8 pixel font, so a string is 8*length pixels wide: keep labels short and never let them overlap or run off the canvas. Make it truly interactive (something to drag, slide or click that changes the outcome), show live numbers, at most 120 lines, no comments.
- graph: cards joined by links that the student drags and throws around. {"nodes":[4 to 12 of {"id":"short","label":"at most 16 characters","group":0 to 5,"rows":[0 to 4 strings of at most 16 characters: key facts, fields, values]}],"links":[{"a":"id","b":"id","label":"at most 12 characters, or empty"}]}. Use it for concept maps, comparison tables (one card per row of the table), class and object diagrams, processes and cause-and-effect chains.
- curves: a full graphing calculator for maths. {"exprs":[1 to 6 strings, one line each],"sliders":[optional, up to 4 of {"name":"a","min":-5,"max":5,"value":1,"step":0.1}],"view":{"xMin":-10,"xMax":10} with optional "yMin" and "yMax"}. A line can be a function "y = a x^2 + c", a named function "f(x) = sin(x)/x" and then its slope "y = f'(x)", any equation in x and y "x^2 + y^2 = 25", an inequality that shades a region "y < 2x + 1", a parametric curve "(3cos(t), 2sin(t))", a polar curve "r = 2 + cos(3theta)", a point "(2, 3)", or any of these with a limit in braces "y = x^2 {x > 0}". The typing follows Desmos, so anything you would type there works: cases "y = {x < 0: -x, x^2}", lists "a = [1, 2, 3]" and ranges "[0...10]" (a formula using a list draws one curve per entry, and "(a, a^2)" plots a point per entry), "d/dx sin(x)", "polygon((0,0),(4,0),(0,3))", sin^2(x), sin^-1(x), log_2(x), nthroot(x,3), statistics on lists (mean median total stdev var quartile quantile corr), and LaTeX such as \\frac{1}{2}x^{2} or \\sqrt{x}. Every letter other than x, y, t, r, theta and the constants pi and e becomes a slider. Write maths the normal way: 2x means 2 times x, ^ is a power, |x| is absolute value, and sin cos tan asin acos atan sqrt cbrt abs ln log(x) log(x,base) exp floor ceil round min max mod nCr(n,r) n! sum(n,1,10,n^2) int(x,0,1,x^2) all work. The app marks roots, turning points and intersections itself. Use it for any maths topic with graphs, equations, functions, inequalities, trigonometry, coordinate geometry or calculus.
- surface: a 3D graph the student can turn around. {"exprs":[1 or 2 strings, each a height in x and y such as "sin(x) cos(y)" or "(x^2 - y^2)/a"],"range":5 (x and y run from -range to range),"sliders":[as in curves]}. Use it only for advanced topics with functions of two variables.
- mech: a forces and motion set-up that runs and draws its own free body diagram, for mechanics (springs, pendulums, friction, ramps, tension, tipping, collisions, projectiles, equilibrium). {"bodies":[1 to 12 of {"id":"A","x":0,"y":3,"m":1} in metres and kilograms; optional "shape":"box" or "ball" or "tri" or "ramp" (a right-angled wedge), "w" and "h" for its size, "angle" in degrees, "vx" and "vy" for a starting velocity; {"id":"P","x":0,"y":6,"fixed":true} alone is a pin, and "fixed":true together with a shape and size is a solid that cannot move, such as a slope or a wall],"links":[{"type":"spring" or "rod" or "rope","a":"P","b":"A","k":30 (springs, N/m),"len":2 (natural length; left out, it is the starting distance),"aAt":[0,0],"bAt":[0.5,0.2] (where it is tied on each object, in metres from its centre; left out, the centre)}],"forces":[{"on":"A","fx":12,"fy":0,"at":[0,0.4],"label":"PUSH"} in newtons],"gravity":9.8 (0 for none),"ground":true (a floor at y = 0),"mu":0.3 (friction, for the floor and between objects),"drag":0,"show":[any of "forces","values","net","velocity","trail","energy"],"run":true to start moving at once}. Objects turn, tip, roll and push each other. The student can drag any object. Weight, normal force, friction, spring force and tension are worked out and labelled automatically, so never add those as forces yourself.
- mech3: the same in three dimensions, for circular motion, 3D equilibrium, toppling and projectiles seen in space. {"bodies":[{"id":"A","x":3,"y":0,"z":3,"m":1,"shape":"box" or "ball" or "ramp" or "pyr","w":1,"d":1,"h":1,"turn":0,"tip":0,"roll":0 (degrees),"vx":0,"vy":5,"vz":0} with z upwards; {"id":"P","x":0,"y":0,"z":6,"fixed":true} alone is a pin, and "fixed":true with a shape is a solid that cannot move],"links":[as in mech, with "aAt" and "bAt" as [x,y,z]],"forces":[{"on":"A","fx":0,"fy":6,"fz":0,"at":[0,0,0.4],"label":"PULL"}],"gravity":9.8,"ground":true,"mu":0.3,"show":[as in mech],"run":true}.
- geo: a geometry board that measures itself while the student drags the points. {"points":[1 to 12 of {"id":"A","x":0,"y":0}],"segments":[["A","B"]],"polygons":[["A","B","C"]],"circles":[{"center":"O","through":"P"} or {"center":"O","radius":3}],"show":[any of "lengths","angles","area","coords"],"snap":0.5}. It shows every side length, every angle, the area and perimeter of each polygon, the type of each triangle and the radius, area and circumference of each circle. Use it for triangles, quadrilaterals, polygons, circles, angles, Pythagoras, similarity, area and perimeter.
- plot: the graph of a formula with sliders. {"expr":"u + a*x","params":[up to 4 of {"name":"u","label":"start speed","min":0,"max":20,"value":4}],"xLabel":"time s","yLabel":"speed m/s","xMin":0,"xMax":10,"area":true or false}. expr may use x, the param names, + - * / ^ ( ) and sin cos tan sqrt abs exp log pow min max PI. Use it for any formula in the notes.
- fbd: free-body diagram of a block with weight, normal force, friction and a push. {"scene":"flat" or "incline","mass":kg,"angle":degrees,"mu":0 to 1,"push":newtons}
- projectile {"speed":m/s,"angle":degrees,"g":number,"h0":metres}
- pendulum {"len":metres,"g":number,"damp":0 to 1}
- spring {"k":N/m,"mass":kg,"damp":0 to 2}
- collide: two carts on a track {"m1":kg,"v1":m/s,"m2":kg,"v2":m/s (zero or negative),"e":0 to 1}
- orbit {"M":1 to 10,"v":0.2 to 1.6 (1 is a circular orbit)}
- wave: two waves and their sum {"a1","f1","a2","f2","ph":0 to 1}
- gas: particles in a box with a piston {"n":5 to 80,"temp":1 to 10,"vol":30 to 100}
- lever {"m1":kg,"m2":kg}
- circuit {"mode":"series" or "parallel","V":volts,"r1":ohms,"r2":ohms}
- vectors {} (adding two vectors by dragging)
- lens {"f":20 to 80,"u":15 to 200,"h":8 to 40}
- sort {"algo":"bubble" or "selection" or "insertion","n":5 to 24}`;
const packPrompt = (f, t) => `Subject: ${f.name}. ${f.summary || ''}
Topic: ${t.title}. ${t.summary}
Notes from the student's own material:
${t.notes.map(n => '- ' + n).join('\n')}
Other topics in this subject, covered separately (do not test them here): ${f.topics.filter(x => x.id !== t.id).map(x => x.title).join('; ') || 'none'}

Build the study pack for this one topic. Reply with one JSON object:
{"cards":[6 to 10 of {"front":"a question or cue","back":"the answer, at most 3 short sentences","diagram":one diagram or null}],
 "explore":[1 to 3 interactive diagrams],
 "questions":[18 questions]}

explore: the app draws each diagram itself as a pixel-art physics sandbox the student can drag and change; you only pick the kind and its settings. Every diagram is {"kind":"...","title":"...","caption":"one sentence saying what to try", ...settings}. Always include one "graph" and one "code" diagram programmed specifically for this topic, plus any other kinds that truly fit. Kinds and their settings:
${KDOC}

cards: "diagram" uses exactly the same format as explore and sits next to the card on both sides, where the student plays with it like a graphing calculator while recalling the answer. You choose which cards get one: only where it truly makes the idea easier to grasp, such as a formula to play with or a structure to see. Use null for cards that are fine as plain words; in a wordy topic most cards may have none. When a card does get one: a plot with sliders for every formula, rate, trend or relationship; a small graph of 3 to 6 nodes for definitions, parts, comparisons and processes; any other kind where it fits, including a short code diagram (under 50 lines) when the card needs something specific to the subject. Make each card's diagram about that card, not a copy of another one, and keep the answer out of its title.

questions: a mix of types, and about a third each of difficulty 1 (recall), 2 (application) and 3 (multi-step or tricky). Every question has "type", "d", "q" and "explain" (one or two sentences on why the answer is right). Types:
{"type":"mcq","options":[4 strings],"answer":index of the correct option} with wrong options that are plausible mistakes
{"type":"num","answer":number,"tol":allowed absolute error,"unit":"unit or empty string"} wherever the notes support a calculation
{"type":"order","items":[3 to 6 strings in the CORRECT order]} for steps, sequences and rankings
{"type":"label","svg":"<svg viewBox=\\"0 0 400 260\\">...</svg>","targets":[3 to 6 of {"x":number,"y":number,"label":"..."}]} for a diagram to label: the svg draws the diagram WITHOUT the answer labels as blocky pixel art for a dark background: only <rect>, <polygon>, <polyline> and <line> with whole-number coordinates that are multiples of 4, stroke-width 4, flat fills from #f6ecd2 #ffc94a #3ed6b5 #59b7ff #ff8ad0 #ff6b5e #3a3266, no circles, ellipses, curves, gradients or rounded corners, any text in font-family 'Press Start 2P' at font-size 10, inline attributes only (no <style>, scripts or external references); each target is the point its label belongs to, in viewBox coordinates
An mcq or num question may also carry "svg" (same pixel-art rules, labels allowed) when a figure makes it clearer.
An mcq, num or order question may instead carry "diagram": one interactive diagram in exactly the explore format (curves, geo, surface, plot, graph or any other kind), shown above the answer box for the student to read and move. Use it for questions that are about a graph or a shape: reading a gradient, an intercept or a turning point off a curve, finding a missing angle or side, comparing two graphs, picking the equation of a drawn line. Never put the answer in its title or caption, and for a geo diagram list in "show" only the measurements the student is allowed to see (leave out "angles" when the question asks for an angle, "lengths" when it asks for a side, "area" when it asks for an area).
In a maths or numerical subject every question also carries "calc": true if a calculator is allowed (awkward numbers, trigonometry, decimals, several steps of arithmetic) or false for a non-calculator question (exact values, mental or written methods, algebra, numbers chosen to work out cleanly). Make roughly half of each. On a non-calculator question the app closes the calculator and hides the read-outs on graphs. In a subject with no calculation, leave "calc" out.
Use label questions and figures only when the topic has something worth drawing (you decide; a topic with nothing visual needs none), order questions where there are real sequences, and num questions wherever there are formulas. Plain Unicode for maths, never LaTeX or markdown. Every question must be answerable from the notes above.`;

const diagPrompt = (f, t) => `Subject: ${f.name}. Topic: ${t.title}. ${t.summary}
These are a student's flash cards:
${t.pack.cards.map((c, i) => `${i + 1}. FRONT: ${c.front} | BACK: ${c.back}`).join('\n')}

Give each card an interactive diagram that sits next to it on both sides, which the student plays with like a graphing calculator while recalling the answer. The app draws it as a pixel-art sandbox; you only pick the kind and its settings. Reply with one JSON object {"diagrams":[exactly ${t.pack.cards.length} entries, in card order, each a diagram or null]}. You choose which cards get one: only where it truly makes the idea easier to grasp, such as a formula to play with or a structure to see. Use null for cards that are fine as plain words; in a wordy topic most cards may have none. When a card does get one: a plot with sliders for every formula, rate, trend or relationship; a small graph of 3 to 6 nodes for definitions, parts, comparisons and processes; any other kind where it fits. Make each about its own card and keep the answer out of its title. Every diagram is {"kind":"...","title":"...","caption":"one sentence saying what to try", ...settings}. Kinds and their settings:
${KDOC}`;
const upgradePrompt = (f, t, cards) => `Subject: ${f.name}. ${f.summary || ''}
Topic: ${t.title}. ${t.summary}
Notes from the student's own material:
${t.notes.map(n => '- ' + n).join('\n')}
${cards ? `The student's flash cards:\n${t.pack.cards.map((c, i) => `${i + 1}. FRONT: ${c.front} | BACK: ${c.back}`).join('\n')}\n` : ''}
Make the interactive diagrams for this topic. The app draws each one as a pixel-art sandbox the student can drag and change. Reply with one JSON object {"explore":[2 or 3 diagrams: one "graph", one "code" diagram programmed specifically for this topic, and optionally one more that truly fits]${cards ? `,"diagrams":[exactly ${t.pack.cards.length} entries in card order, each a diagram or null]` : ''}}.${cards ? ' "diagrams" sit next to each flash card on both sides: you choose which cards get one, only where it truly makes the idea easier to grasp, and use null for the rest; in a wordy topic most cards may have none (when a card does get one: a plot with sliders for any formula, rate or trend; a small graph of 3 to 6 nodes for definitions, parts and comparisons; a short code diagram under 50 lines when the card needs something specific), each about its own card, with the answer kept out of its title.' : ''} Every diagram is {"kind":"...","title":"...","caption":"one sentence saying what to try", ...settings}. Kinds and their settings:
${KDOC}`;
const codePrompt = (f, t) => `Subject: ${f.name}. ${f.summary || ''}
Topic: ${t.title}. ${t.summary}
Notes from the student's own material:
${t.notes.map(n => '- ' + n).join('\n')}
Diagrams this topic already has: ${exList(t).map(e => e.title).join('; ') || 'none'}.

Program ONE new interactive diagram that teaches the heart of this topic in a way that is specific to this subject, and different from the ones it already has. The app runs it as a pixel-art sandbox. Reply with one JSON object {"kind":"code","title":"...","caption":"one sentence saying what to try", ...settings} in this format:
${KDOC.split('\n')[0]}`;
const str = v => typeof v === 'string' && v.trim().length > 0;
function normTopics(j) {
  const ts = (Array.isArray(j.topics) ? j.topics : []).filter(t => t && str(t.title)).map(t => ({
    id: uid(), title: String(t.title).slice(0, 80), summary: String(t.summary || ''), sel: true, pack: null, m: blank(),
    notes: (Array.isArray(t.notes) ? t.notes : []).filter(str).map(String), files: Array.isArray(t.files) ? t.files.map(String) : [] }));
  if (!ts.length) throw new Error('The AI found no topics in these files. Check that they contain readable material.');
  return ts;
}
function normPack(j) {
  const qs = (Array.isArray(j.questions) ? j.questions : []).filter(q => {
    if (!q || !str(q.q)) return false;
    if (q.type === 'mcq') return Array.isArray(q.options) && q.options.length >= 2 && q.options.every(o => o != null) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length;
    if (q.type === 'num') return typeof q.answer === 'number' && isFinite(q.answer);
    if (q.type === 'order') return Array.isArray(q.items) && q.items.length >= 3 && q.items.every(str);
    if (q.type === 'label') return str(q.svg) && cleanSVG(q.svg) && Array.isArray(q.targets) && q.targets.length >= 2 && q.targets.every(t => t && str(t.label) && isFinite(t.x) && isFinite(t.y));
    return false;
  }).map(q => ({ ...q, id: uid(), diagram: q.type !== 'label' && Sandbox.validate(q.diagram) ? q.diagram : null, calc: typeof q.calc === 'boolean' ? q.calc : null }));
  if (qs.length < 4) throw new Error('The AI returned too few usable questions. Try again.');
  const cards = (Array.isArray(j.cards) ? j.cards : []).filter(c => c && str(c.front) && str(c.back)).map(c => ({ front: String(c.front), back: String(c.back), diagram: Sandbox.validate(c.diagram) ? c.diagram : null }));
  const ex = (Array.isArray(j.explore) ? j.explore : j.explore ? [j.explore] : []).filter(e => Sandbox.validate(e)).slice(0, 3).map(e => ({ ...e, title: String(e.title || Sandbox.KINDS[e.kind].name), caption: String(e.caption || '') }));
  return { cards, explore: ex, questions: qs, seen: [], dv: 2 };
}
function cleanSVG(s) {
  try {
    s = String(s); if (!/<svg[^>]*\sxmlns=/i.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    const d = new DOMParser().parseFromString(s, 'image/svg+xml'), r = d.documentElement;
    if (!r || r.nodeName.toLowerCase() !== 'svg' || d.querySelector('parsererror')) return null;
    r.querySelectorAll('script,foreignObject,iframe,object,embed,a,image,use,style').forEach(n => n.remove());
    r.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => { if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) n.removeAttribute(a.name) }));
    r.removeAttribute('width'); r.removeAttribute('height');
    if (!r.getAttribute('viewBox')) r.setAttribute('viewBox', '0 0 400 260');
    const out = document.importNode(r, true), vb = out.getAttribute('viewBox').split(/[\s,]+/).map(Number);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) out.setAttribute('style', 'aspect-ratio:' + vb[2] + ' / ' + vb[3]);
    return out;
  } catch (e) { return null }
}

/* ---------- drag and drop (Finder files, and file cards between folders) ---------- */
const hit = e => { const t = e.target.closest ? e.target : e.target.parentElement; return t ? t.closest('[data-drop]') : null };
const clearOver = keep => document.querySelectorAll('.over').forEach(x => { if (x !== keep) x.classList.remove('over') });
document.addEventListener('dragover', e => { e.preventDefault(); const t = hit(e); clearOver(t); if (t && !t.classList.contains('over')) { t.classList.add('over'); sfx.tick() } });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) clearOver() });
document.addEventListener('dragend', () => clearOver());
document.addEventListener('dragstart', e => { const c = e.target.closest && e.target.closest('[data-file]'); if (c) { e.dataTransfer.setData('text/plain', 'cortex-file:' + c.dataset.file); e.dataTransfer.effectAllowed = 'move' } });
document.addEventListener('drop', async e => {
  e.preventDefault(); const t = hit(e); clearOver(); if (!t || !ST) return;
  const fid = t.dataset.drop, files = [...e.dataTransfer.files];
  try {
    if (files.length) await upload(fid, files, t);
    else { const d = e.dataTransfer.getData('text/plain'); if (d.startsWith('cortex-file:')) await moveFile(d.slice(12), fid, t) }
  } catch (err) { toast(String(err.message || err), true) }
});
function gulp(el) { if (!el) return; el.classList.remove('gulp'); void el.offsetWidth; el.classList.add('gulp'); const [x, y] = center(el); burst(x, y, 22); sfx.ok(2) }
const b64 = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Could not read ' + file.name)); r.readAsDataURL(file) });
function putFile(f, info) { f.files = f.files.filter(x => x.name !== info.name); f.files.push({ name: info.name, size: info.size }); f.dirty = true }
async function upload(fid, files, el) {
  const f = F(fid); if (!f) return; let n = 0; const skipped = [];
  for (const file of files) {
    if (!KIND[ext(file.name)] || file.size > 30 * 1048576) { skipped.push(file.name); continue }
    putFile(f, await N('write', { folder: fid, name: file.name, b64: await b64(file) })); n++;
  }
  persist(); if (n) gulp(el);
  if (skipped.length) toast(`Skipped ${skipped.join(', ')}: use PDF, image or text files under 30 MB`, true);
  else if (n) toast(`${n} file${n > 1 ? 's' : ''} added to ${f.name}`);
  setTimeout(refresh, 420);
}
async function moveFile(key, to, el) {
  const [from, name] = [key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1)];
  if (from === to || !F(from) || !F(to)) return;
  putFile(F(to), await N('move', { folder: from, to, name }));
  F(from).files = F(from).files.filter(x => x.name !== name); F(from).dirty = true;
  persist(); gulp(el); toast(`Moved to ${F(to).name}`); setTimeout(refresh, 420);
}
const refresh = () => { if (cur.screen === 'folder' && F(cur.fid)) folderView(cur.fid); else if (cur.screen === 'library') library() };

/* ---------- library ---------- */
ACT.study = async () => {
  reset(); run = null;
  if (!bridge) return frame('STUDY LAB', 'home', `<div class="panel area"><h2>STUDY LAB NEEDS THE MAC APP</h2><p class="how">Open Cortex Arcade from your Applications folder. The Study Lab stores files and talks to the AI through the app, which a browser tab cannot do.</p></div>`);
  if (!ST) { try { const raw = await N('load'); ST = raw ? JSON.parse(raw) : null } catch (e) { } ST = ST && Array.isArray(ST.folders) ? ST : { v: 1, folders: [] } }
  library();
};
function library() {
  reset(); cur = { screen: 'library' };
  frame('STUDY LAB', 'home', `<div class="fgrid">${ST.folders.map((f, i) => `<div class="fcard" data-drop="${f.id}" data-a="sfolder:${f.id}">${fold(FCOL[i % FCOL.length])}<b>${esc(f.name)}</b><span>${f.files.length} file${f.files.length === 1 ? '' : 's'}${f.path && f.path.length ? ' · ' + mastery(f) + '% mastered' : ''}</span>${dueTopics(f).length ? `<span class="gold">${dueTopics(f).length} due for revision</span>` : ''}</div>`).join('')}
    <div class="fcard new" data-a="snew"><div class="plus">+</div><b>NEW FOLDER</b><span>one per subject</span></div></div>
    <p class="hint center">Make a folder for each subject, then drag PDFs, images or notes from Finder onto it.</p>`,
    `<button class="btn ghost sm" data-a="sbox:study">SANDBOX</button><button class="btn ghost sm" data-a="sset">AI CONNECTION</button>`);
}
ACT.snew = (_, b) => {
  if (b.querySelector('input')) return;
  b.innerHTML = `<div class="plus">+</div><input id="fname" maxlength="40" placeholder="Physics" aria-label="Folder name"><span>ENTER to create</span>`;
  const inp = $('#fname'); inp.focus();
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && inp.value.trim()) { ST.folders.push({ id: 'f' + uid(), name: inp.value.trim(), files: [], topics: [], path: [], pos: 0 }); persist(); sfx.level(); library() } else if (e.key === 'Escape') library() };
};

/* ---------- folder ---------- */
ACT.sfolder = id => folderView(id);
function folderView(fid) {
  const f = F(fid); if (!f) return library();
  reset(); cur = { screen: 'folder', fid };
  const due = dueTopics(f).length, sel = f.topics.filter(t => t.sel).length, hasPath = f.path && f.path.length;
  const strip = `<div class="strip">${ST.folders.map((x, i) => `<div class="mini${x.id === fid ? ' cur' : ''}" data-drop="${x.id}" data-a="sfolder:${x.id}">${fold(FCOL[i % FCOL.length])}${esc(x.name)}</div>`).join('')}</div>`;
  const files = f.files.length ? `<div class="files">${f.files.map(x => `<div class="file" draggable="true" data-file="${esc(fid + '/' + x.name)}"><em class="${KIND[ext(x.name)] || 'TXT'}">${KIND[ext(x.name)] || 'FILE'}</em><b>${esc(x.name)}</b><small>${kb(x.size)}</small><button class="x" data-a="sdel:${esc(x.name)}" aria-label="Delete ${esc(x.name)}">DEL</button></div>`).join('')}</div>` : '';
  let right;
  if (!f.files.length) right = `<h3>START HERE</h3><p>Add what you are studying: lecture slides, textbook chapters, photos of your notes. The AI reads all of it and lays out the topics.</p>`;
  else if (!f.topics.length) right = `<h3>READY TO READ</h3><p>${f.files.length} file${f.files.length > 1 ? 's' : ''} waiting. The AI will read them and split the material into topics you can pick from.</p><button class="btn" data-a="sanalyse">ANALYSE MY FILES</button>`;
  else right = `<h3>CHOOSE WHAT TO LEARN</h3><p>${esc(f.summary || '')}</p>
    <div class="row" style="justify-content:flex-start"><button class="btn ghost sm" data-a="sall:1">EVERYTHING</button><button class="btn ghost sm" data-a="sall:0">NOTHING</button>${f.dirty ? `<button class="btn ghost sm" data-a="sanalyse">FILES CHANGED · RE-ANALYSE</button>` : ''}</div>
    <div class="topics">${f.topics.map((t, i) => `<button class="topic${t.sel ? ' on' : ''}" data-a="stog:${t.id}"><i class="box"></i><div><b>${i + 1}. ${esc(t.title)}${t.m.tier ? ` · <span style="color:${TCOL[t.m.tier]}">${TIERS[t.m.tier]}</span>` : ''}</b><span>${esc(t.summary)}</span></div></button>`).join('')}</div>
    <div class="row" style="justify-content:flex-start"><button class="btn" data-a="sbuild"${sel ? '' : ' disabled'}>${hasPath ? 'OPEN' : 'BUILD'} MY PATH · ${sel} TOPIC${sel === 1 ? '' : 'S'}</button>${due ? `<button class="btn ghost" data-a="srev">REVISION · ${due} DUE</button>` : ''}</div>`;
  frame(f.name, 'study', `${strip}<div class="cols">
    <section class="panel pane"><h3>FILES</h3>${files}<div class="dropzone" data-drop="${fid}">Drop files here</div>
      <div class="row" style="justify-content:flex-start"><button class="btn sm" data-a="spick">ADD FILES</button><button class="btn ghost sm" data-a="sreveal">SHOW IN FINDER</button><button class="btn ghost sm" data-a="srmdir">DELETE FOLDER</button></div></section>
    <section class="panel pane">${right}</section></div>`,
    hasPath ? `<div class="rstat teal">${mastery(f)}% MASTERED</div>` : '');
}
ACT.spick = async () => { const f = F(cur.fid); try { const r = await N('pick', { folder: f.id }); r.added.forEach(i => putFile(f, i)); persist(); if (r.skipped.length) toast(`Skipped ${r.skipped.join(', ')}: use PDF, image or text files`, true); if (r.added.length) { sfx.ok(2); toast(`${r.added.length} file${r.added.length > 1 ? 's' : ''} added`) } folderView(f.id) } catch (e) { toast(String(e.message || e), true) } };
ACT.sdel = name => { const f = F(cur.fid); f.files = f.files.filter(x => x.name !== name); f.dirty = true; N('rm', { folder: f.id, name }); persist(); folderView(f.id) };
ACT.sreveal = () => N('reveal', { folder: cur.fid });
ACT.srmdir = (_, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'SURE? CLICK AGAIN'; b.style.color = 'var(--coral)'; return } N('rmdir', { folder: cur.fid }); ST.folders = ST.folders.filter(f => f.id !== cur.fid); persist(); library() };
ACT.stog = id => { const f = F(cur.fid), t = TP(f, id); t.sel = !t.sel; persist(); const st = $('#stage').scrollTop; folderView(f.id); $('#stage').scrollTop = st };
ACT.sall = v => { const f = F(cur.fid); f.topics.forEach(t => t.sel = v === '1'); persist(); folderView(f.id) };
ACT.sbuild = () => { const f = F(cur.fid); f.path = f.topics.filter(t => t.sel).map(t => t.id); if (f.pos >= f.path.length) f.pos = 0; persist(); pathView(f.id) };
ACT.sanalyse = async () => {
  const f = F(cur.fid), back = 'sfolder:' + f.id;
  const tk = thinking('READING YOUR FILES', ['Opening every page', 'Looking at the diagrams', 'Finding the big ideas', 'Sorting topics from first to last', 'Pulling out formulas and definitions'], back);
  try {
    const reply = parseJSON(await ai({ prompt: analysePrompt(f), folder: f.id, files: f.files.map(x => x.name) })), j = normTopics(reply);
    j.forEach(t => { const old = f.topics.find(o => o.title.toLowerCase() === t.title.toLowerCase()); if (old) { t.id = old.id; t.m = old.m; t.sel = old.sel; t.pack = old.pack } });
    f.summary = String(reply.summary || ''); f.topics = j; f.path = (f.path || []).filter(id => TP(f, id)); f.dirty = false; persist();
    if (tk === token) { sfx.level(); folderView(f.id) } else toast(`${f.name} is analysed: ${j.length} topics`);
  } catch (e) { if (tk === token) failed(e, back, 'sanalyse'); else toast(String(e.message || e), true) }
};

/* ---------- neuron path: one low-resolution canvas scaled up by a whole number ---------- */
function pathView(fid) {
  const f = F(fid); if (!f) return library();
  const ts = pathTopics(f); if (!ts.length) return folderView(fid);
  reset(); cur = { screen: 'path', fid };
  const first = ts.findIndex(t => t.m.tier < 3), here = first < 0 ? ts.length - 1 : first, from = Math.min(f.pos || 0, ts.length - 1);
  frame(f.name + ' · PATH', 'sfolder:' + fid, `<div class="panel pathwrap"><div class="pxpath" id="pp"></div></div>
    <p class="hint center">Each brain cell is a topic. Pass its test to fire the connection and unlock the next one.</p>`,
    `<div class="rstat teal">${mastery(f)}% MASTERED</div>${dueTopics(f).length ? `<button class="btn sm" data-a="srev">REVISION · ${dueTopics(f).length}</button>` : ''}`);
  const host = $('#pp'), avail = host.parentElement.clientWidth - 16 || 960, s = avail >= 900 ? 3 : 2, W = Math.max(300, Math.floor(avail / s)), cols = 4, cw = W / cols, RH = 92;
  const P = ts.map((_, i) => { const r = Math.floor(i / cols), c = i % cols; return [Math.round(cw * ((r % 2 ? cols - 1 - c : c) + .5)), 52 + r * RH] }), H = 52 + Math.floor((ts.length - 1) / cols) * RH + 56;
  const locked = i => i > here && ts[i].m.tier === 0;
  host.style.cssText = `width:${W * s}px;height:${H * s}px`;
  host.innerHTML = `<canvas width="${W}" height="${H}" style="width:${W * s}px;height:${H * s}px"></canvas>` + ts.map((t, i) =>
    `<button class="pnode" data-a="stopic:${t.id}" data-i="${i}" style="left:${(P[i][0] - 16) * s}px;top:${(P[i][1] - 16) * s}px;width:${32 * s}px;height:${32 * s}px" aria-label="${esc(t.title)}${locked(i) ? ' (locked)' : ''}"></button><div class="plabel${locked(i) ? ' locked' : ''}" style="left:${Math.round(P[i][0] - cw / 2 + 2) * s}px;top:${(P[i][1] + 20) * s}px;width:${Math.round(cw - 4) * s}px">${esc(t.title.toUpperCase())}</div>`).join('');
  const ctx = host.firstChild.getContext('2d'), px = Sandbox.PX(ctx, W, H); let hov = -1;
  host.onmouseover = e => { const b = e.target.closest('.pnode'); hov = b ? +b.dataset.i : -1 }; host.onmouseleave = () => { hov = -1 };
  // the axon between cell i and i+1: straight along a row, or out and around at the end of one
  const route = i => { const a = P[i], b = P[i + 1]; if (a[1] === b[1]) return [a, b]; const xo = a[0] > W / 2 ? Math.min(W - 5, a[0] + Math.round(cw / 2) - 4) : Math.max(4, a[0] - Math.round(cw / 2) + 4); return [a, [xo, a[1]], [xo, b[1]], b] };
  const plen = pts => pts.slice(1).reduce((n, q, i) => n + Math.abs(q[0] - pts[i][0]) + Math.abs(q[1] - pts[i][1]), 0);
  const along = (pts, d) => { for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]); if (d <= l || i + 2 === pts.length) { const k = l ? Math.min(1, d / l) : 0; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] } d -= l } return pts[0] };
  const routes = ts.slice(1).map((_, i) => route(i));
  // the walk: every axon from where the brain last stood to the current cell
  let walk = null, n = 0, cheer = 0;
  if (from !== here) { let pts = []; if (here > from) for (let i = from; i < here; i++) pts = pts.concat(i > from ? routes[i].slice(1) : routes[i]); else for (let i = from - 1; i >= here; i--) { const r = routes[i].slice().reverse(); pts = pts.concat(i < from - 1 ? r.slice(1) : r) } walk = { pts, d: 0, len: plen(pts) }; f.pos = here; persist() }
  const draw = () => {
    n++; ctx.clearRect(0, 0, W, H);
    for (let y = 8; y < H; y += 16) for (let x = 8; x < W; x += 16) px.rect(x, y, 1, 1, '#322a5c');
    routes.forEach((r, i) => { const lit = ts[i].m.tier >= 3, L = plen(r); for (let d = 0; d <= L; d += lit ? 2 : 6) { const q = along(r, d); px.rect(q[0] - 1, q[1] - 1, 2, 2, lit ? ((d - n * 4) % 24 + 24) % 24 < 6 ? '#c9fff3' : '#3ed6b5' : '#3a3266') } });
    ts.forEach((t, i) => { const lk = locked(i), live = i === here || i === hov; ctx.drawImage(sprite(live && (n >> 2) % 2 ? ART.neuron2 : ART.neuron, lk ? (i === hov ? '#51478c' : '#3a3266') : TCOL[t.m.tier]), P[i][0] - 16, P[i][1] - 16 - (i === hov && !lk ? 1 : 0)); px.text(t.m.tier === 4 ? '*' : i + 1, P[i][0] + 1, P[i][1] - 4, lk ? '#9d93c4' : '#120e24', 'c') });
    let bx = P[here][0], by = P[here][1] - 41, fr = ART.brainIdle[(n >> 2) % 4];
    if (walk) { walk.d += 5; const q = along(walk.pts, walk.d); bx = q[0]; by = q[1] - 31; fr = ART.brainWalk[(n >> 1) % 4]; if (n % 4 === 0) sfx.tick(); if (walk.d >= walk.len) { walk = null; cheer = 14; sfx.level(); const r = host.getBoundingClientRect(); burst(r.left + P[here][0] * s, r.top + (P[here][1] - 20) * s, 26) } }
    else if (cheer > 0) { cheer--; fr = ART.brainCheer[(n >> 1) % 2]; by = P[here][1] - 31 - Math.round((14 - cheer) / 14 * 10) - (cheer % 4 < 2 ? 3 : 0) }
    ctx.drawImage(sprite(fr, '#ff8ad0'), Math.round(bx) - 16, Math.round(by));
  };
  draw(); intervals.push(setInterval(draw, 90));
}
ACT.stopic = id => {
  const f = F(cur.fid), ts = pathTopics(f), i = ts.findIndex(t => t.id === id), first = ts.findIndex(t => t.m.tier < 3), here = first < 0 ? ts.length - 1 : first;
  if (i > here && ts[i].m.tier === 0) return toast('Pass the test on the cell before this one to unlock it', true);
  topicView(f.id, id);
};

/* ---------- topic ---------- */
async function topicView(fid, tid) {
  const f = F(fid), t = TP(f, tid); if (!t) return pathView(fid);
  if (!t.pack) return buildPack(fid, tid);
  reset(); cur = { screen: 'topic', fid, tid };
  const m = t.m, n = t.pack.questions.length;
  frame(t.title, 'spath', `<section class="panel pane"><p>${esc(t.summary)}</p>
      <div class="ladder">${TIERS.slice(1).map((x, i) => `<div class="${m.tier > i ? 'got' : ''}" style="${m.tier > i ? 'background:' + TCOL[i + 1] : ''}">${x}</div>`).join('')}</div>
      <div class="lbl">${m.tier >= 3 && m.due ? `NEXT REVISION ${m.due <= dayKey() ? 'DUE NOW' : 'ON ' + m.due}` : 'LEARN IT, PRACTISE IT, THEN PASS THE TEST'}</div></section>
    <div class="stages">
      <button class="stagebtn" data-a="slearn"><b>1 · LEARN</b><span>${t.pack.cards.length} flash cards${exList(t).length ? ` and ${exList(t).length} sandbox diagram${exList(t).length > 1 ? 's' : ''}` : ''}</span><em>${m.learn ? 'DONE' : 'START HERE'}</em></button>
      <button class="stagebtn" data-a="squiz:practice"><b>2 · PRACTICE</b><span>${Math.min(6, n)} questions with feedback after each one. 70% lights the synapse.</span><em>${m.practice ? 'BEST ' + m.practice + '%' : 'NOT TRIED'}</em></button>
      <button class="stagebtn" data-a="squiz:test"><b>3 · TEST</b><span>${Math.min(8, n)} questions, no hints, answers at the end. 80% fires the circuit.</span><em>${m.test ? 'BEST ' + m.test + '%' : 'NOT TRIED'}</em></button>
    </div>
    <div class="foot"><button class="link" data-a="scode">CODE A NEW DIAGRAM FOR THIS TOPIC</button> <button class="link" data-a="sfresh">MAKE FRESH QUESTIONS FOR THIS TOPIC</button></div>`,
    `<div class="rstat" style="color:${TCOL[m.tier]}">${TIERS[m.tier]}</div>`);
}
ACT.spath = () => pathView(cur.fid);
ACT.sfresh = () => { TP(F(cur.fid), cur.tid).pack = null; buildPack(cur.fid, cur.tid) };
ACT.sretry = () => buildPack(cur.fid, cur.tid);
async function buildPack(fid, tid) {
  const f = F(fid), t = TP(f, tid); cur = { screen: 'topic', fid, tid };
  const tk = thinking('BUILDING ' + t.title.toUpperCase(), ['Writing flash cards', 'Drawing diagrams to label', 'Wiring up an interactive model', 'Setting trick questions', 'Checking the answers'], 'spath');
  try { t.pack = normPack(parseJSON(await ai({ prompt: packPrompt(f, t) }))); persist(); if (tk === token) { sfx.level(); topicView(fid, tid) } else toast(`${t.title} is ready`) }
  catch (e) { if (tk === token) failed(e, 'spath', 'sretry'); else toast(String(e.message || e), true) }
}

/* ---------- learn ---------- */
ACT.slearn = async () => {
  const f = F(cur.fid), t = TP(f, cur.tid);
  if (t.pack.dv !== 2) {   // packs made before diagrams were pixel sandboxes: replace old free-form ones, add card diagrams
    const needCards = t.pack.cards.length && !t.pack.cards.some(c => c.diagram);
    const tk = thinking('REDRAWING DIAGRAMS', ['Reading the notes', 'Programming a diagram for this topic', 'Making it pixel art', 'Wiring up sliders and buttons'], 'sback');
    try { const j = parseJSON(await ai({ prompt: upgradePrompt(f, t, needCards) })), ds = Array.isArray(j.diagrams) ? j.diagrams : [];
      const ex = (Array.isArray(j.explore) ? j.explore : []).filter(e => Sandbox.validate(e)).slice(0, 3).map(e => ({ ...e, title: String(e.title || Sandbox.KINDS[e.kind].name), caption: String(e.caption || '') }));
      if (!ex.length) throw new Error('no usable diagrams came back');
      t.pack.explore = ex.concat(exList(t).filter(e => e.kind && Sandbox.validate(e))).slice(0, 6);
      if (needCards) t.pack.cards.forEach((c, i) => { if (Sandbox.validate(ds[i])) c.diagram = ds[i] }); t.pack.dv = 2; persist() }
    catch (e) { toast('Could not redraw the diagrams: ' + (e.message || e), true); t.pack.explore = exList(t).filter(e => e.kind) }
    if (tk !== token) return;
  }
  reset();
  const slides = exList(t).filter(ex => ex.kind).map(ex => ({ ex })).concat(t.pack.cards.map(c => ({ c }))); let i = 0, flipped = false;
  if (!slides.length) return finishLearn(t);
  frame(t.title + ' · LEARN', 'sback', `<div id="la" class="panel area"></div>`, `<div class="rstat" id="ln"></div>`);
  const draw = () => {
    const s = slides[i], a = $('#la'); flipped = false; $('#ln').textContent = `${i + 1} / ${slides.length}`;
    const nav = `<div class="row"><button class="btn ghost" id="lp"${i ? '' : ' disabled'}>PREV</button><button class="btn" id="lx">${i === slides.length - 1 ? 'DONE' : 'NEXT'} <kbd>→</kbd></button></div>`;
    if (s.ex && s.ex.kind) { a.innerHTML = `<h2>${esc(s.ex.title)}</h2><div class="sbxhost"></div><p class="how">${esc(s.ex.caption)}</p>${nav}`; Sandbox.mount(a.querySelector('.sbxhost'), s.ex) }
    else if (s.ex) { a.innerHTML = `<h2>${esc(s.ex.title)}</h2><iframe class="sim" sandbox="allow-scripts" title="${esc(s.ex.title)}"></iframe><p class="how">${esc(s.ex.caption)}</p>${nav}`;
      a.querySelector('iframe').srcdoc = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#141127;color:#f6ecd2;font:15px Menlo,monospace;overflow:hidden}input[type=range]{accent-color:#ffc94a}button{font:inherit}</style>` + s.ex.html }
    else { const d = s.c.diagram && Sandbox.validate(s.c.diagram) ? s.c.diagram : null;
      a.innerHTML = `<div class="lbl">CARD · CLICK OR PRESS SPACE TO FLIP${d ? ' · PLAY WITH THE DIAGRAM' : ''}</div>${d ? `<div class="cardrow"><div class="card" id="cd">${esc(s.c.front)}</div><div class="cardfig"><div class="lbl">${esc(d.title || '')}</div><div class="sbxhost"></div><p class="hint">${esc(d.caption || '')}</p></div></div>` : `<div class="card" id="cd">${esc(s.c.front)}</div>`}${nav}`;
      if (d) Sandbox.mount(a.querySelector('.sbxhost'), d);
      $('#cd').onclick = flip }
    $('#lp').onclick = () => { if (i) { i--; sfx.click(); draw() } };
    $('#lx').onclick = () => { sfx.click(); if (i === slides.length - 1) finishLearn(t); else { i++; draw() } };
  };
  const flip = () => { const c = $('#cd'); if (!c) return; sfx.tick(); c.classList.add('flip'); T(() => { flipped = !flipped; c.textContent = flipped ? slides[i].c.back : slides[i].c.front; c.classList.toggle('backside', flipped); c.classList.remove('flip') }, 160) };
  keyH = e => { if (e.key === ' ') { e.preventDefault(); flip() } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); $('#lx').click() } else if (e.key === 'ArrowLeft') { e.preventDefault(); $('#lp').click() } };
  draw();
};
ACT.sback = () => topicView(cur.fid, cur.tid);
ACT.scode = async () => {
  const f = F(cur.fid), t = TP(f, cur.tid), tk = thinking('CODING A DIAGRAM', ['Reading the notes', 'Deciding what to show', 'Writing the program', 'Wiring up sliders and buttons'], 'sback');
  try { const d = parseJSON(await ai({ prompt: codePrompt(f, t) })); if (!Sandbox.validate(d) || d.kind !== 'code') throw new Error('The AI wrote a program that does not run. Try again.');
    t.pack.explore = [{ ...d, title: String(d.title || 'Coded diagram'), caption: String(d.caption || '') }].concat(exList(t)).slice(0, 8); persist();
    if (tk === token) { sfx.level(); ACT.slearn() } else toast('New diagram ready in ' + t.title) }
  catch (e) { if (tk === token) failed(e, 'sback') }
};
const exList = t => { const e = t.pack && t.pack.explore; return Array.isArray(e) ? e : e ? [e] : [] };
function finishLearn(t) { const first = !t.m.learn; t.m.learn = true; t.m.tier = Math.max(t.m.tier, 1); persist(); if (first) { xp(40); sfx.level(); const [x, y] = center(); burst(x, y, 40); toast('SPARK! +40 XP') } topicView(cur.fid, cur.tid) }

/* ---------- questions ---------- */
function renderQ(q, area, mode, cb) {
  const fig = q.type !== 'label' && q.svg ? cleanSVG(q.svg) : null;
  const dia = q.type !== 'label' && q.diagram && Sandbox.validate(q.diagram) ? q.diagram : null, calc = typeof q.calc === 'boolean' ? q.calc : null;
  if (window.MathsLab) MathsLab.lock(calc === false ? 'NO CALCULATOR ON THIS QUESTION' : null);   // a non-calculator question shuts the calculator until it is answered
  area.innerHTML = `<div class="lbl">${['', 'WARM-UP', 'APPLY IT', 'CHALLENGE'][q.d] || 'QUESTION'}${q.topic ? ' · ' + esc(q.topic.toUpperCase()) : ''}${calc === true ? ' · <span class="qcalc yes">CALCULATOR ALLOWED</span> <button class="link" data-a="maths:calc">OPEN IT</button>' : calc === false ? ' · <span class="qcalc no">NO CALCULATOR</span>' : ''}</div><div class="qtext">${esc(q.q)}</div><div id="qfig"></div><div id="qbody"></div><div id="qfb"></div>`;
  if (fig) { const d = document.createElement('div'); d.className = 'fig'; d.appendChild(fig); $('#qfig').appendChild(d) }
  if (dia) { const d = document.createElement('div'); d.className = 'sbxhost qdia'; $('#qfig').appendChild(d); Sandbox.mount(d, { ...dia, quiet: calc === false }) }
  const body = $('#qbody'); body.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:14px;width:100%';
  const end = (ok, right) => {
    keyH = null;
    if (mode === 'test') { sfx.tick(); return T(() => cb(ok), 260) }
    ok ? (sfx.ok(1), burst(...center(body), 14)) : (sfx.bad(), shake());
    $('#qfb').innerHTML = `<div class="fb ${ok ? 'ok' : 'bad'}"><b>${ok ? 'CORRECT' : 'NOT QUITE'}</b>${!ok && right ? `Answer: ${esc(right)}<br>` : ''}${esc(q.explain || '')}</div><div class="row" style="margin-top:12px"><button class="btn" id="qn">NEXT <kbd>ENTER</kbd></button></div>`;
    $('#qn').onclick = () => cb(ok); $('#qn').scrollIntoView({ block: 'nearest' });
    T(() => { keyH = e => { if (e.key === 'Enter') { e.preventDefault(); cb(ok) } } }, 150);
  };
  if (q.type === 'mcq') {
    const opts = shuffle(q.options.map((o, i) => ({ o, ok: i === q.answer }))); let done = false;
    body.innerHTML = `<div class="qopts">${opts.map((o, i) => `<button class="opt" data-i="${i}"><kbd>${i + 1}</kbd>${esc(o.o)}</button>`).join('')}</div>`;
    const choose = i => { if (done || !opts[i]) return; done = true; const bs = body.querySelectorAll('.opt'); bs.forEach(b => b.disabled = true);
      if (mode === 'test') bs[i].classList.add('pick'); else { bs.forEach((b, j) => { if (opts[j].ok) b.classList.add('ok', 'pop') }); if (!opts[i].ok) bs[i].classList.add('bad', 'shakeit') }
      end(opts[i].ok, opts.find(o => o.ok).o) };
    body.firstChild.onclick = e => { const b = e.target.closest('.opt'); if (b) choose(+b.dataset.i) };
    keyH = e => { const i = +e.key - 1; if (i >= 0 && i < opts.length) { e.preventDefault(); choose(i) } };
  } else if (q.type === 'num') {
    body.innerHTML = `<form class="row" style="align-items:center"><input class="inp" style="width:240px;font-size:20px" inputmode="decimal" autocomplete="off" aria-label="Your answer"><span class="qtext">${esc(q.unit || '')}</span><button class="btn">OK <kbd>ENTER</kbd></button></form>`;
    const inp = body.querySelector('input'); inp.focus(); let done = false;
    body.firstChild.onsubmit = e => { e.preventDefault(); const v = parseFloat(inp.value.replace(',', '.')); if (done || isNaN(v)) return; done = true; inp.disabled = true; body.querySelector('button').disabled = true;
      const tol = Math.max(typeof q.tol === 'number' ? Math.abs(q.tol) : 0, Math.abs(q.answer) * 0.005, 1e-9); end(Math.abs(v - q.answer) <= tol, q.answer + (q.unit ? ' ' + q.unit : '')) };
  } else if (q.type === 'order') {
    const items = shuffle(q.items.map((t, i) => ({ t, i }))), picked = []; let done = false;
    body.innerHTML = `<div class="lbl">TAP THEM IN THE RIGHT ORDER · TAP A PLACED ONE TO TAKE IT BACK</div><div class="slots" id="sl"></div><div class="chips" id="ch"></div>`;
    const draw = () => { $('#ch').innerHTML = items.map((x, k) => `<button class="chip${picked.includes(k) ? ' used' : ''}" data-k="${k}">${esc(x.t)}</button>`).join(''); $('#sl').innerHTML = picked.map((k, n) => `<button class="chip" data-n="${n}">${n + 1}. ${esc(items[k].t)}</button>`).join('') };
    draw();
    $('#ch').onclick = e => { const b = e.target.closest('.chip'); if (!b || done) return; picked.push(+b.dataset.k); sfx.tone(picked.length); draw();
      if (picked.length === items.length) { done = true; const ok = picked.every((k, n) => items[k].i === n); if (mode !== 'test') $('#sl').querySelectorAll('.chip').forEach((c, n) => c.classList.add(items[picked[n]].i === n ? 'ok' : 'bad')); end(ok, q.items.join(' → ')) } };
    $('#sl').onclick = e => { const b = e.target.closest('.chip'); if (!b || done) return; picked.splice(+b.dataset.n, 1); sfx.click(); draw() };
  } else {
    const svg = cleanSVG(q.svg), vb = (svg.getAttribute('viewBox') || '0 0 400 260').split(/[\s,]+/).map(Number), labels = shuffle(q.targets.map((t, i) => ({ l: t.label, i }))), placed = {}; let sel = null, done = false;
    body.innerHTML = `<div class="lbl">DRAG EACH LABEL ONTO ITS NUMBER, OR TAP A LABEL THEN A NUMBER</div><div class="lab" id="lab"></div><div class="chips" id="ch"></div>`;
    $('#lab').appendChild(svg);
    q.targets.forEach((t, i) => { const p = document.createElement('button'); p.className = 'pin'; p.dataset.pin = i; p.style.left = ((t.x - vb[0]) / vb[2] * 100) + '%'; p.style.top = ((t.y - vb[1]) / vb[3] * 100) + '%'; p.textContent = i + 1; $('#lab').appendChild(p) });
    const draw = () => { $('#ch').innerHTML = labels.map((x, k) => `<button class="chip${Object.values(placed).includes(k) ? ' used' : ''}${sel === k ? ' sel' : ''}" draggable="true" data-k="${k}">${esc(x.l)}</button>`).join('');
      $('#lab').querySelectorAll('.pin').forEach(p => { const k = placed[p.dataset.pin]; p.classList.toggle('set', k != null); p.textContent = k != null ? labels[k].l : +p.dataset.pin + 1 }) };
    const place = (pin, k) => { if (done || k == null) return; Object.keys(placed).forEach(p => { if (placed[p] === k) delete placed[p] }); placed[pin] = k; sel = null; sfx.tone(+pin + 2); draw();
      if (Object.keys(placed).length === q.targets.length) { done = true; let ok = true; $('#lab').querySelectorAll('.pin').forEach(p => { const good = labels[placed[p.dataset.pin]].i === +p.dataset.pin; if (!good) ok = false; if (mode !== 'test') p.classList.add(good ? 'ok' : 'bad') }); end(ok, q.targets.map((t, i) => `${i + 1} ${t.label}`).join(', ')) } };
    draw();
    $('#ch').onclick = e => { const b = e.target.closest('.chip'); if (b && !done) { sel = +b.dataset.k; sfx.click(); draw() } };
    $('#ch').ondragstart = e => { const b = e.target.closest('.chip'); if (b) { e.dataTransfer.setData('text/plain', 'label:' + b.dataset.k); sel = +b.dataset.k } };
    $('#lab').onclick = e => { const p = e.target.closest('.pin'); if (!p || done) return; if (sel != null) place(p.dataset.pin, sel); else if (placed[p.dataset.pin] != null) { delete placed[p.dataset.pin]; draw() } };
    $('#lab').ondragover = e => { e.preventDefault(); e.stopPropagation(); $('#lab').querySelectorAll('.pin').forEach(p => p.classList.toggle('over', p === e.target.closest('.pin'))) };
    $('#lab').ondrop = e => { e.preventDefault(); e.stopPropagation(); const p = e.target.closest('.pin'), d = e.dataTransfer.getData('text/plain'); $('#lab').querySelectorAll('.pin').forEach(x => x.classList.remove('over')); if (p && d.startsWith('label:')) place(p.dataset.pin, +d.slice(6)) };
  }
}
function quiz({ title, qs, mode, back, done }) {
  reset(); let i = 0; const res = [];
  frame(title, back, `<div class="qprog"><i id="qbar"></i><div id="qwalk">${brainEl('Walk', 2)}</div></div><div id="qa" class="panel area"></div>`, `<div class="rstat" id="qcount"></div>`);
  const next = () => { const p = i / qs.length * 100; $('#qbar').style.width = p + '%'; $('#qwalk').style.left = p + '%';
    if (i >= qs.length) return T(() => done(res), 450);
    $('#qcount').textContent = `${i + 1} / ${qs.length}`; $('#stage').scrollTop = 0;
    renderQ(qs[i], $('#qa'), mode, ok => { res[i] = ok; i++; next() }) };
  next();
}
function drawQs(t, n) {   // unseen questions first, easier ones first within a round
  const p = t.pack; let pool = p.questions.filter(q => !p.seen.includes(q.id));
  if (pool.length < n) { p.seen = []; pool = p.questions.slice() }
  const out = shuffle(pool).slice(0, n).sort((a, b) => (a.d || 2) - (b.d || 2)); out.forEach(q => p.seen.push(q.id)); return out;
}
ACT.squiz = mode => {
  const f = F(cur.fid), t = TP(f, cur.tid), qs = drawQs(t, mode === 'test' ? 8 : 6);
  quiz({ title: `${t.title} · ${mode.toUpperCase()}`, qs, mode, back: 'sback', done: res => {
    const right = res.filter(Boolean).length, pct = Math.round(right / qs.length * 100), m = t.m, before = m.tier; let gain = right * (mode === 'test' ? 30 : 15);
    if (mode === 'practice') { m.practice = Math.max(m.practice, pct); if (pct >= 70) m.tier = Math.max(m.tier, 2) }
    else { m.test = Math.max(m.test, pct); if (pct >= 80) { if (m.tier < 3) { m.tier = 3; m.gap = 0; m.due = dayAdd(GAPS[0]); gain += 150 } } }
    persist(); xp(gain); results({ t, qs, res, pct, gain, mode, up: m.tier > before, pass: mode === 'test' ? pct >= 80 : pct >= 70 });
  } });
};
function results({ t, qs, res, pct, gain, mode, up, pass }) {
  reset(); const f = F(cur.fid), ts = pathTopics(f), nxt = ts[ts.indexOf(t) + 1];
  frame(t.title, 'sback', `<div class="panel area"><h2>${pass ? (mode === 'test' ? 'TEST PASSED' : 'NICE WORK') : 'NOT THERE YET'}</h2>
    <div class="statrow"><div><div class="big ${pass ? 'teal' : 'coral'}">${pct}%</div><div class="lbl">${res.filter(Boolean).length} OF ${qs.length} · NEED ${mode === 'test' ? 80 : 70}%</div></div><div><div class="big gold">+${gain}</div><div class="lbl">XP</div></div><div><div class="big" style="color:${TCOL[t.m.tier]}">${t.m.tier}/4</div><div class="lbl">${TIERS[t.m.tier]}</div></div></div>
    ${up ? `<div class="banner">${TIERS[t.m.tier]} UNLOCKED${t.m.tier === 3 && nxt ? ' · NEXT CELL OPEN' : ''}</div>` : ''}
    ${mode === 'test' && pass ? `<div class="lbl">COMES BACK FOR REVISION ON ${t.m.due}</div>` : ''}
    <div class="review">${qs.map((q, i) => `<div class="${res[i] ? '' : 'bad'}">${esc(q.q)}<small>${esc(q.explain || '')}</small></div>`).join('')}</div>
    <div class="row"><button class="btn ghost" data-a="sback">TOPIC</button>${pass && mode === 'test' ? `<button class="btn" data-a="spath">BACK TO THE PATH <kbd>ENTER</kbd></button>` : `<button class="btn" data-a="squiz:${mode}">GO AGAIN <kbd>ENTER</kbd></button>`}</div></div>`);
  if (pass) { sfx.level(); const [x, y] = center(); burst(x, y - 100, 50); if (up) { burst(x - 220, y - 60, 25); burst(x + 220, y - 60, 25) } } else sfx.bad();
  keyH = e => { if (e.key === 'Enter') { e.preventDefault(); $('#stage .row .btn:not(.ghost)').click() } };
}

/* ---------- revision ---------- */
ACT.srev = () => {
  const f = F(cur.fid), due = dueTopics(f).filter(t => t.pack); if (!due.length) return toast('Nothing is due yet');
  const per = Math.max(2, Math.min(3, Math.floor(12 / due.length))), qs = [];
  due.slice(0, 6).forEach(t => drawQs(t, per).forEach(q => qs.push({ ...q, topic: t.title, tid: t.id })));
  const list = shuffle(qs);
  quiz({ title: f.name + ' · REVISION', qs: list, mode: 'practice', back: 'sfolder:' + f.id, done: res => {
    let gain = 0; const rows = [];
    due.slice(0, 6).forEach(t => { const mine = list.filter(q => q.tid === t.id), right = mine.filter(q => res[list.indexOf(q)]).length, ok = right / mine.length >= 0.6, m = t.m;
      if (ok) { m.gap = Math.min(m.gap + 1, GAPS.length - 1); m.tier = 4; gain += 60 } else m.gap = 0;
      m.due = dayAdd(GAPS[m.gap]); gain += right * 15; rows.push({ t, right, n: mine.length, ok }) });
    persist(); xp(gain); reset();
    frame(f.name + ' · REVISION', 'sfolder:' + f.id, `<div class="panel area"><h2>REVISION DONE</h2><div class="big gold">+${gain} XP</div>
      <div class="review">${rows.map(r => `<div class="${r.ok ? '' : 'bad'}">${esc(r.t.title)} · ${r.right} of ${r.n}<small>${r.ok ? 'Held. Myelinated. Next check ' + r.t.m.due : 'Slipped. Back tomorrow'}</small></div>`).join('')}</div>
      <div class="row"><button class="btn" data-a="sfolder:${f.id}">DONE <kbd>ENTER</kbd></button></div></div>`);
    sfx.level(); const [x, y] = center(); burst(x, y - 80, 40); keyH = e => { if (e.key === 'Enter') { e.preventDefault(); folderView(f.id) } };
  } });
};

/* ---------- sandbox gallery ---------- */
ACT.sbox = back => {
  reset(); run = null; if (back) cur = { screen: 'sbox', sbBack: back }; const cats = [...new Set(Sandbox.PRESETS.map(p => p.cat))];
  frame('SANDBOX', cur.sbBack || 'home', cats.map(c => `<div class="lbl">${c}</div><div class="sbgrid">${Sandbox.PRESETS.map((p, i) => p.cat === c ? `<button class="tile sbt" data-a="sbopen:${i}"><b>${esc(p.title)}</b><span>${Sandbox.KINDS[p.kind].name}</span></button>` : '').join('')}</div>`).join(''),
    `<div class="rstat teal">${Sandbox.PRESETS.length} DIAGRAMS</div>`);
};
ACT.sbopen = i => {
  const p = Sandbox.PRESETS[+i]; if (!p) return; reset();
  frame(p.title, 'sbox', `<div class="panel area"><div class="sbxhost"></div><p class="how">${esc(p.caption || '')}</p>
    <div class="row"><button class="btn ghost" data-a="sbopen:${(+i + Sandbox.PRESETS.length - 1) % Sandbox.PRESETS.length}">PREV</button><button class="btn" data-a="sbopen:${(+i + 1) % Sandbox.PRESETS.length}">NEXT</button></div></div>`, `<div class="rstat teal">${Sandbox.KINDS[p.kind].name}</div>`);
  Sandbox.mount($('.sbxhost'), p);
};

/* ---------- AI connection ---------- */
ACT.sset = async () => {
  reset(); let st; try { st = await N('status') } catch (e) { return toast(String(e.message || e), true) }
  frame('AI CONNECTION', 'study', `<section class="panel pane"><h3>HOW SHOULD THE APP REACH CLAUDE?</h3>
      <div class="seg"><button class="btn sm${st.provider === 'cli' ? ' on' : ''}" data-a="scfg:provider|cli">CLAUDE CODE LOGIN</button><button class="btn sm${st.provider === 'api' ? ' on' : ''}" data-a="scfg:provider|api">API KEY</button></div>
      <p>${st.provider === 'cli' ? (st.cli ? 'Uses the Claude Code already signed in on this Mac. No key needed, and it counts against that plan.' : 'Claude Code was not found on this Mac. Install it and sign in, or use an API key.') : (st.hasKey ? 'An API key is saved in your Mac keychain. Usage is billed to that key.' : 'Paste an Anthropic API key below. It is stored in your Mac keychain, never in a file.')}</p>
      ${st.provider === 'api' ? `<form class="row" id="kf" style="justify-content:flex-start"><input class="field" style="max-width:420px" type="password" id="key" placeholder="${st.hasKey ? 'saved · paste a new key to replace it' : 'sk-ant-...'}" autocomplete="off" aria-label="API key"><button class="btn sm">SAVE KEY</button></form>` : ''}
      <h3>MODEL</h3>
      <div class="seg">${[['opus', 'OPUS 5.5'], ['sonnet', 'SONNET 5.5'], ['haiku', 'HAIKU 5.5'], ['fable', 'FABLE 5.2']].map(([k, n]) => `<button class="btn sm${st.model === k ? ' on' : ''}" data-a="scfg:model|${k}">${n}</button>`).join('')}</div>
      <p>Opus is the default. Sonnet and Haiku are faster and cheaper; Fable is the most capable and the slowest.</p>
      <div class="row" style="justify-content:flex-start"><button class="btn" data-a="stest">TEST THE CONNECTION</button></div><div class="prompt" id="tres"></div></section>`);
  const kf = $('#kf'); if (kf) kf.onsubmit = async e => { e.preventDefault(); const k = $('#key').value.trim(); if (!k) return; await N('config', { key: k }); toast('Key saved to your keychain'); ACT.sset() };
};
ACT.scfg = async v => { const [k, val] = v.split('|'); await N('config', { [k]: val }); ACT.sset() };
ACT.stest = async () => { const el = $('#tres'), t0 = Date.now(); el.textContent = 'CALLING CLAUDE...';
  try { const r = await ai({ prompt: 'Reply with this JSON exactly: {"ready":true}' }); parseJSON(r); if ($('#tres')) $('#tres').textContent = `CONNECTED · ANSWERED IN ${((Date.now() - t0) / 1000).toFixed(1)}s`; sfx.level() }
  catch (e) { if ($('#tres')) $('#tres').textContent = 'FAILED: ' + String(e.message || e).toUpperCase(); sfx.bad() } };

/* ---------- home tile ---------- */
const baseHome = home;
home = function () {
  baseHome();
  const m = document.querySelector('.home .main'), tiles = m && m.querySelector('.tiles');
  if (!m || m.querySelector('.studytile')) return;
  const b = document.createElement('button'); b.className = 'tile wide studytile'; b.dataset.a = 'study';
  b.innerHTML = `${fold('#3ed6b5')}<div><b>STUDY LAB</b><br><span>Drop in your own PDFs and notes. The AI builds topics, questions, diagrams and tests, and you walk the path to mastery.</span></div>`;
  m.insertBefore(b, tiles);
  const sb = document.createElement('button'); sb.className = 'tile wide studytile'; sb.dataset.a = 'sbox:home';
  sb.innerHTML = `<img src="${rowsURL(ART.neuron, '#59b7ff')}" alt=""><div><b>SANDBOX</b><br><span>${Sandbox.PRESETS.length} pixel diagrams to play with: forces, orbits, circuits, graphs, sorting and concept maps you can throw around.</span></div>`;
  m.insertBefore(sb, tiles);
  const old = document.querySelector('img.mascot'); if (old) old.outerHTML = brainEl('Idle', 5, 'slow');
};
window.__study = { ai, diagPrompt, codePrompt, upgradePrompt, analysePrompt, packPrompt, normPack, normTopics, parseJSON, state: () => ST, set: s => { ST = s }, views: { library, folderView, pathView, topicView, quiz } };
window.__study.sheetURL = sheetURL;
if (document.querySelector('.home')) home();
})();
