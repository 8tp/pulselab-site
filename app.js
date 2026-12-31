'use strict';
// Everything on this page is drawn from made-up data with a fixed seed.

const $ = id => document.getElementById(id);
const root = document.documentElement;
const number = (v, digits = 0) => v.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---- Sample run: ten seconds at 8,000 Hz with five late reports, the third while the mouse rests ----

const LATE = new Map([[8950, .739], [22900, .601], [36000, 1.076], [53600, .664], [67300, .844]]);
const REST = 36000;
const run = (() => {
  const next = random(7), normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const n = 79995, interval = new Float64Array(n), time = new Float64Array(n), dx = new Int8Array(n);
  let now = 0, angle = 0, carry = 0;
  for (let i = 0; i < n; i++) {
    interval[i] = LATE.get(i) ?? Math.max(.07, .125 + normal() * .01);
    now += interval[i];
    time[i] = now / 1000;
    const t = i / 8000, rest = Math.min(1, Math.abs(i - REST) / 1800);
    angle += 2 * Math.PI * (1.25 + .18 * Math.sin(t * .9)) / 8000;
    carry += (9 + 1.6 * Math.sin(t * 2.3)) * rest * Math.cos(angle) + (next() - .5) * 1.4 * rest;
    dx[i] = Math.round(carry);
    carry -= dx[i];
  }

  const sorted = Float64Array.from(interval).sort(), at = p => sorted[Math.floor(p * (n - 1))] * 1000;
  const late = [...LATE.keys()].map((i, k) => ({ i, number: k + 1, time: time[i], us: interval[i] * 1000, moving: i !== REST }));
  const error = interval.reduce((sum, ms, i) => i === REST ? sum : sum + Math.abs(ms - .125) / .125, 0) / (n - 1);
  return { n, error, interval, time, dx, late, rate: (n + 1) / now * 1000, median: at(.5), half: at(.75) - at(.25), p99: at(.99), p999: at(.999), longest: at(1) };
})();

// ---- Plots ----

const plots = [];
let colours = {};

function readColours() {
  const style = getComputedStyle(root);
  for (const name of ['plot', 'grid', 'line', 'text', 'dim', 'edge', 'trace', 'trace2', 'bad']) colours[name] = style.getPropertyValue('--' + name).trim();
}

/** Calls draw(context, width, height) now, on resize and when the theme changes. */
function canvas(id, draw) {
  const host = $(id), element = host.appendChild(document.createElement('canvas'));
  const paint = () => {
    const width = host.clientWidth, height = host.clientHeight, scale = devicePixelRatio || 1;
    if (!width || !height) return;
    element.width = Math.round(width * scale);
    element.height = Math.round(height * scale);
    element.style.width = width + 'px';
    element.style.height = height + 'px';
    const c = element.getContext('2d');
    c.scale(scale, scale);
    c.font = '12px B612, "Segoe UI", sans-serif';
    draw(c, width, height);
  };
  new ResizeObserver(paint).observe(host);
  plots.push(paint);
  return paint;
}

/** Tick positions at 1, 2 or 5 times a power of ten, with four or five small ones in between. */
function ticks(from, to, room) {
  const rough = (to - from) / Math.max(2, room), power = 10 ** Math.floor(Math.log10(rough));
  const lead = [1, 2, 5, 10].find(m => m * power >= rough), step = lead * power, small = step / (lead === 2 ? 4 : 5);
  const list = s => { const out = []; for (let k = Math.ceil(from / s - 1e-9); k * s <= to + s * 1e-6; k++) out.push(k * s + 0); return out; };
  return { major: list(step), minor: list(small), digits: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) };
}

/** An instrument plot: a box, a grid, ticks on all four sides and labelled axes. */
function frame(c, width, height, o, draw) {
  const left = o.left ?? 58, top = 8, w = width - left - 14, h = height - top - 40;
  const f = o.log ? Math.log : v => v, [x0, x1] = o.x, [y0, y1] = o.y.map(f);
  const X = v => left + w * (v - x0) / (x1 - x0), Y = v => top + h * (1 - (f(v) - y0) / (y1 - y0)), snap = v => Math.round(v) + .5;
  const x = o.xTicks ?? ticks(x0, x1, w / 62), y = o.yTicks ?? ticks(...o.y, h / 45);
  const line = (list, vertical, from, to) => { for (const t of list) { const p = snap(vertical ? X(t) : Y(t)); vertical ? (c.moveTo(p, from), c.lineTo(p, to)) : (c.moveTo(from, p), c.lineTo(to, p)); } };

  c.fillStyle = colours.plot;
  c.fillRect(left, top, w, h);
  c.strokeStyle = colours.grid;
  c.lineWidth = 1;
  c.beginPath();
  line(x.major, true, top, top + h);
  line(y.major, false, left, left + w);
  c.stroke();

  c.save();
  c.beginPath();
  c.rect(left, top, w, h);
  c.clip();
  draw(X, Y, { left, top, w, h });
  c.restore();

  c.strokeStyle = colours.dim;
  c.beginPath();
  c.rect(snap(left), snap(top), Math.round(w), Math.round(h));
  for (const [set, size] of [[x.major, 6], [x.minor, 3]]) { line(set, true, top + h - size, top + h); line(set, true, top, top + size); }
  for (const [set, size] of [[y.major, 6], [y.minor, 3]]) { line(set, false, left, left + size); line(set, false, left + w - size, left + w); }
  c.stroke();

  c.fillStyle = colours.text;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  for (const t of x.major) if (X(t) < left + w - 8 || t >= x1) c.fillText(number(t, x.digits), Math.min(X(t), width - 16), top + h + 14);
  c.textAlign = 'right';
  for (const t of y.major) c.fillText(number(t, y.digits), left - 8, Y(t));
  c.fillStyle = colours.dim;
  c.textAlign = 'center';
  c.fillText(o.xLabel, left + w / 2, height - 7);
  c.translate(9, top + h / 2);
  c.rotate(-Math.PI / 2);
  c.fillText(o.yLabel, 0, 0);
}

// ---- The line of reports at the top ----

canvas('comb', (c, width, height) => {
  const span = width < 560 ? 3 : 5, bottom = height - 24, X = t => 1 + (width - 2) * t / span;
  const reports = [];
  for (let i = 67300 - (span === 3 ? 7 : 14), t = .06; t < span; t += run.interval[++i]) reports.push([t, run.interval[i]]);
  c.fillStyle = colours.plot;
  c.fillRect(0, 0, width, bottom);
  c.fillStyle = colours.dim;
  for (let t = .06; t < span; t += .125) c.fillRect(X(t) - .5, 9, 1, 9);
  c.fillStyle = colours.trace;
  for (const [t] of reports) c.fillRect(X(t) - 1.25, 28, 2.5, bottom - 40);

  const late = reports.findIndex(r => r[1] > .25), from = X(reports[late - 1][0]) + 5, to = X(reports[late][0]) - 5, y = 28 + (bottom - 40) * .62;
  c.strokeStyle = c.fillStyle = colours.bad;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(from + 6, y);
  c.lineTo(to - 6, y);
  c.stroke();
  for (const [x, side] of [[from, 1], [to, -1]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 9 * side, y - 4.5); c.lineTo(x + 9 * side, y + 4.5); c.fill(); }
  c.font = `${span === 3 ? 17 : 24}px B612, sans-serif`;
  c.textAlign = 'center';
  c.fillText('0.844 ms', (from + to) / 2, y - 14);

  c.strokeStyle = colours.dim;
  c.lineWidth = 1;
  c.strokeRect(.5, .5, width - 1, bottom - 1);
  c.fillStyle = colours.dim;
  c.font = '13px B612, sans-serif';
  for (let t = 0; t <= span; t++) {
    c.textAlign = t === 0 ? 'left' : t === span ? 'right' : 'center';
    c.fillText(t ? String(t) : '0 ms', t === span ? width : X(t) - (t ? 0 : 1), height - 5);
    if (t && t < span) c.fillRect(Math.round(X(t)), bottom - 6, 1, 6);
  }
});

// ---- Timing ----

let view = [0, 10], chosen = 0;
const first = t => { let a = 0, b = run.n; while (a < b) { const m = a + b >> 1; run.time[m] < t ? a = m + 1 : b = m; } return a; };

const paintInterval = canvas('interval', (c, width, height) => frame(c, width, height, {
  x: view, y: [70, 1550], log: true, xLabel: 'time (s)', yLabel: 'interval (µs)',
  yTicks: { major: [100, 200, 500, 1000], minor: [80, 90, 300, 400, 600, 700, 800, 900], digits: 0 },
}, (X, Y, area) => {
  const from = Math.max(0, first(view[0]) - 1), to = Math.min(run.n, first(view[1]) + 1);
  c.fillStyle = c.strokeStyle = colours.trace;
  if (to - from < 400) {
    c.beginPath();
    let pen = false;
    for (let i = from; i < to; i++) {
      if (LATE.has(i)) { pen = false; continue; }
      const x = X(run.time[i]), y = Y(run.interval[i] * 1000);
      pen ? c.lineTo(x, y) : c.moveTo(x, y);
      pen = true;
    }
    c.stroke();
    for (let i = from; i < to; i++) if (!LATE.has(i)) { c.beginPath(); c.arc(X(run.time[i]), Y(run.interval[i] * 1000), 2, 0, 7); c.fill(); }
  } else {
    const columns = Math.floor(area.w * 2);
    for (let k = 0; k < columns; k++) {
      let low = 9, high = 0;
      for (let i = from + Math.floor(k * (to - from) / columns), end = from + Math.floor((k + 1) * (to - from) / columns); i < end; i++) {
        if (LATE.has(i)) continue;
        low = Math.min(low, run.interval[i]);
        high = Math.max(high, run.interval[i]);
      }
      if (high) c.fillRect(area.left + k / 2, Y(high * 1000), .5, Math.max(1, Y(low * 1000) - Y(high * 1000)));
    }
  }

  c.textAlign = 'left';
  c.textBaseline = 'middle';
  for (const r of run.late) {
    const x = Math.round(X(r.time)) + .5, y = Y(r.us);
    c.strokeStyle = r.moving ? colours.bad : colours.dim;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, Y(150));
    c.lineTo(x, y);
    c.stroke();
    c.lineWidth = 1.5;
    c.beginPath();
    for (const s of [1, -1]) { c.moveTo(x - 4, y - 4 * s); c.lineTo(x + 4, y + 4 * s); }
    c.stroke();
    c.fillStyle = colours.text;
    c.fillText(r.number, x + 8, y);
  }
}));

canvas('distribution', (c, width, height) => {
  const share = new Array(20).fill(0);
  for (const v of run.interval) { const k = Math.floor((v * 1000 - 75) / 5); if (k >= 0 && k < 20) share[k] += 100 / run.n; }
  frame(c, width, height, { x: [75, 175], y: [0, 22], left: 44, xLabel: 'interval (µs)', yLabel: 'reports (%)' }, (X, Y) => {
    c.beginPath();
    c.moveTo(X(75), Y(0));
    share.forEach((v, k) => { c.lineTo(X(75 + k * 5), Y(v)); c.lineTo(X(80 + k * 5), Y(v)); });
    c.lineTo(X(175), Y(0));
    c.fillStyle = c.strokeStyle = colours.trace;
    c.globalAlpha = .22;
    c.fill();
    c.globalAlpha = 1;
    c.lineWidth = 1.25;
    c.stroke();
  });
});

const paintCounts = canvas('counts', (c, width, height) => frame(c, width, height, { x: view, y: [-13, 13], left: 44, xLabel: 'time (s)', yLabel: 'counts' }, (X, Y) => {
  const from = first(view[0]), to = first(view[1]), size = to - from < 400 ? 3 : 1.5;
  c.fillStyle = colours.trace;
  for (let i = from; i < to; i++) c.fillRect(X(run.time[i]) - size / 2, Y(run.dx[i]) - size / 2, size, size);
}));

function choose(report) {
  chosen = report?.number ?? 0;
  const goal = report ? [report.time - .005, report.time + .005] : [0, 10], start = view, began = performance.now();
  const steps = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 260;
  $('all').hidden = !report;
  for (const row of $('late').tBodies[0].rows) row.setAttribute('aria-current', row.dataset.number == chosen);
  // Zoom evenly by factor, not by distance, so the way in does not end in a jump.
  const size = v => v[1] - v[0], ratio = size(goal) / size(start);
  const step = () => {
    if (chosen !== (report?.number ?? 0)) return;
    const t = Math.min(1, (performance.now() - began) / steps), now = size(start) * ratio ** t;
    const part = Math.abs(ratio - 1) < 1e-6 ? t : (now - size(start)) / (size(goal) - size(start)), a = start[0] + (goal[0] - start[0]) * part;
    view = t === 1 ? goal : [a, a + now];
    paintInterval();
    paintCounts();
    if (t < 1) requestAnimationFrame(step);
  };
  step();
}

const cells = (row, ...values) => { for (const v of values) { const cell = row.insertCell(); v instanceof Node ? cell.append(v) : cell.textContent = v; } return row; };

$('rate').textContent = number(run.rate);
const moving = run.late.filter(r => r.moving).length;
$('finding').textContent = moving;
// As in the app: ten, minus parts for late reports, the longest wait and the average timing error (Scoring.cs).
const score = 10 - 4 * Math.sqrt(moving / run.n / .02) - 10 * Math.log10(1 + (Math.max(...run.late.filter(r => r.moving).map(r => r.us)) - 250) / 1000) / 3 - 2 * run.error / .5;
$('score').textContent = number(score, 1);
for (const [name, value, unit = 'µs', bad] of [['Median', number(run.median, 1)], ['Timing error', number(run.error * 100, 1), '%'], ['Middle 50 %', number(run.half, 1)], ['99 %', number(run.p99, 1)], ['99.9 %', number(run.p999, 1)],
  ['Longest', number(run.longest, 1)], ['Late (> 250 µs)', moving, '', true], ['Buffered', 0, '']]) {
  const row = cells($('stats').insertRow(), name, value, unit);
  row.cells[2].className = 'u';
  if (bad) row.cells[1].className = 'bad';
}
for (const r of run.late) {
  const open = document.createElement('button');
  open.type = 'button';
  open.textContent = r.number;
  open.setAttribute('aria-label', 'Zoom in on late report ' + r.number);
  const row = cells($('late').tBodies[0].insertRow(), open, number(r.time, 3), number(r.us, 1), r.moving ? 'yes' : 'no');
  row.dataset.number = r.number;
  if (!r.moving) row.className = 'dim';
  row.onclick = () => choose(chosen === r.number ? null : r);
}
$('all').onclick = () => choose(null);

// ---- Buttons: the visitor's own ----

const NAMES = { 0: 'M1', 2: 'M2', 1: 'M3', 3: 'M4', 4: 'M5' }, ORDER = [0, 2, 1, 3, 4];
let presses;
function showPresses() {
  const body = $('presses').tBodies[0];
  body.replaceChildren();
  for (const b of ORDER) {
    const p = presses[b], ms = v => v === undefined ? '–' : number(v, v < 100 ? 1 : 0) + ' ms';
    const row = cells(body.insertRow(), NAMES[b], p.count, ms(p.hold), ms(p.gap));
    if (p.gap < 15) row.cells[3].className = 'bad';
  }
}
$('reset').onclick = () => { presses = Object.fromEntries(ORDER.map(b => [b, { count: 0 }])); showPresses(); };
$('reset').click();
const mark = (b, down) => $('mouse').querySelector(`[data-b="${b}"]`)?.classList.toggle('down', down);
const mouse = $('mouse');
// A second button while one is held arrives as mousedown but not as pointerdown.
mouse.addEventListener('mousedown', e => {
  e.preventDefault();
  const p = presses[e.button];
  if (!p) return;
  p.count++;
  p.down = e.timeStamp;
  if (p.up !== undefined) p.gap = Math.min(p.gap ?? Infinity, e.timeStamp - p.up);
  mark(e.button, true);
  showPresses();
});
addEventListener('mouseup', e => {
  const p = presses[e.button];
  if (p?.down === undefined) return;
  e.preventDefault();
  p.hold = e.timeStamp - p.down;
  p.up = e.timeStamp;
  p.down = undefined;
  mark(e.button, false);
  showPresses();
});
for (const name of ['contextmenu', 'auxclick', 'dragstart']) mouse.addEventListener(name, e => e.preventDefault());

const wheel = Array.from({ length: 40 }, (_, i) => i === 12 || i === 29 ? -.5 : i % 3 ? .5 : 1);
canvas('wheel', (c, width, height) => frame(c, width, height, { x: [0, 40], y: [-1.2, 1.2], xLabel: 'reports', yLabel: 'steps' }, (X, Y) => {
  const sum = wheel.reduce((a, b) => a + b);
  let total = 0;
  wheel.forEach((v, i) => {
    c.fillStyle = v < 0 || wheel[i - 1] < 0 ? colours.bad : colours.trace;
    c.fillRect(X(i + .22), Math.min(Y(v), Y(0)), X(.56) - X(0), Math.abs(Y(v) - Y(0)));
  });
  c.strokeStyle = colours.text;
  c.beginPath();
  c.moveTo(X(0), Math.round(Y(0)) + .5);
  c.lineTo(X(40), Math.round(Y(0)) + .5);
  c.stroke();
  c.beginPath();
  wheel.forEach((v, i) => { total += v; const y = Y(total / sum * 1.1); i ? c.lineTo(X(i + .5), y) : c.moveTo(X(i + .5), y); });
  c.lineWidth = 1.25;
  c.stroke();
}));

// ---- Reaction: sample trials until the visitor starts their own ----

let trials = [188, 204, 197, 212, 189, 183, 195, 231, 202, 193], waiting = 0, shown = 0;
const paintTrials = canvas('trials', (c, width, height) => {
  const low = trials.length ? Math.min(...trials) : 180, high = trials.length ? Math.max(...trials) : 240, pad = Math.max(10, (high - low) * .2);
  frame(c, width, height, {
    x: [.5, 10.5], y: [low - pad, high + pad], xLabel: 'trial', yLabel: 'ms', xTicks: { major: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], minor: [], digits: 0 },
  }, (X, Y) => {
    if (!trials.length) return;
    c.strokeStyle = c.fillStyle = colours.trace;
    c.setLineDash([6, 4]);
    c.beginPath();
    c.moveTo(X(.5), Math.round(Y(median())) + .5);
    c.lineTo(X(10.5), Math.round(Y(median())) + .5);
    c.stroke();
    c.setLineDash([]);
    trials.forEach((v, i) => { c.beginPath(); c.arc(X(i + 1), Y(v), 3.5, 0, 7); c.fill(); });
  });
});
function median() { const s = [...trials].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function showTrials() {
  const has = trials.length > 0;
  $('median').textContent = has ? number(median(), 1) : '–';
  $('reactions').replaceChildren();
  for (const [name, v] of [['Best', Math.min(...trials)], ['Worst', Math.max(...trials)]]) cells($('reactions').insertRow(), name, has ? number(v, 1) : '–', 'ms').cells[2].className = 'u';
  cells($('reactions').insertRow(), 'Trials', trials.length, '');
  paintTrials();
}
showTrials();

const stage = $('stage');
function arm() {
  shown = 0;
  stage.className = '';
  stage.textContent = 'Wait for green, then click';
  waiting = setTimeout(() => { stage.className = 'go'; stage.textContent = ''; requestAnimationFrame(t => shown = t); }, 1500 + Math.random() * 2500);
}
function stop() { clearTimeout(waiting); stage.hidden = true; $('start').hidden = false; }
$('start').onclick = () => { trials = []; showTrials(); $('start').hidden = true; stage.hidden = false; stage.focus(); arm(); };
stage.addEventListener('mousedown', respond);
stage.addEventListener('keydown', e => { if (e.key === 'Escape') stop(); else if (e.key === ' ' && !e.repeat) { e.preventDefault(); respond(e); } });
stage.addEventListener('touchstart', e => { e.preventDefault(); respond(e); }, { passive: false });
function respond(e) {
  if (e.button) return;
  if (!shown) {
    if (stage.className !== 'go') { clearTimeout(waiting); stage.textContent = 'Too soon'; waiting = setTimeout(arm, 900); }
    return;
  }
  trials.push(Math.max(1, e.timeStamp - shown));
  showTrials();
  if (trials.length === 10) return stop();
  stage.className = '';
  shown = 0;
  stage.textContent = number(trials.at(-1)) + ' ms';
  waiting = setTimeout(arm, 900);
}

// ---- Runs ----

const hub = 'Chipset › USB 3.20 › Monitor hub', cpu = 'CPU › USB 3.10';
for (const row of [['12-29 11:42', 'A', hub, 'Idle', score, run.rate, run.median, run.p99, moving], ['12-29 10:05', 'A', hub, 'Idle', 9.7, 8003, 125, 148.1, 0], ['12-29 08:28', 'B', hub, 'Idle', 8.8, 7995, 125, 148.5, 4],
  ['12-29 06:51', 'A', cpu, 'Idle', 9.1, 7999, 125, 148.4, 1], ['12-29 03:37', 'B', cpu, 'Idle', 9.0, 8002, 124.9, 148.2, 2], ['12-29 02:00', 'A', hub, 'Gaming', 9.1, 7996, 125.1, 148.2, 1], ['12-28 22:46', 'B', hub, 'Gaming', 8.9, 8000, 125, 148.2, 2]]) {
  const [when, name, way, load, points, rate, mid, p99, late] = row;
  const line = cells($('runs').tBodies[0].insertRow(), '2026-' + when, 'Sample mouse ' + name, way, load, number(points, 1), number(rate) + ' Hz', number(mid, 1) + ' µs', number(p99, 1) + ' µs', late);
  for (const k of [1, 2, 3]) line.cells[k].className = 'l';
}

// ---- USB chain ----

{
  // Line drawings on an 18 px grid, the same as in the app.
  const ICONS = {
    cpu: 'M4.5 4.5H13.5V13.5H4.5Z M6.5 4.5V2 M9 4.5V2 M11.5 4.5V2 M6.5 16V13.5 M9 16V13.5 M11.5 16V13.5 M4.5 6.5H2 M4.5 9H2 M4.5 11.5H2 M16 6.5H13.5 M16 9H13.5 M16 11.5H13.5',
    chipset: 'M4.5 2.5H13.5V15.5H4.5Z M4.5 5.5H2 M4.5 9H2 M4.5 12.5H2 M16 5.5H13.5 M16 9H13.5 M16 12.5H13.5 M7 5H8',
    controller: 'M1.5 5.5H16.5V12.5H1.5Z M4 8.5H14V10.5H4Z',
    hub: 'M2 6.5H6.5V11.5H2Z M6.5 9H11.5 M11.5 3.5H9V14.5H11.5 M11.5 2H15.5V5H11.5Z M11.5 7.5H15.5V10.5H11.5Z M11.5 13H15.5V16H11.5Z',
    mouse: 'M9 1.5C5.9 1.5 4.7 3.9 4.7 7V11.2C4.7 14.4 6.4 16.5 9 16.5S13.3 14.4 13.3 11.2V7C13.3 3.9 12.1 1.5 9 1.5Z M9 4.3V7.2',
    keyboard: 'M1.5 5H16.5V13.5H1.5Z M4 7.7H5 M7 7.7H8 M10 7.7H11 M13 7.7H14 M5.5 10.8H12.5',
    audio: 'M2.5 7.5V10.5 M5.75 5V13 M9 2V16 M12.25 5.5V12.5 M15.5 7.5V10.5',
    camera: 'M9 2A5.2 5.2 0 1 1 9 12.4A5.2 5.2 0 1 1 9 2Z M9 5.4A1.8 1.8 0 1 1 9 9A1.8 1.8 0 1 1 9 5.4Z M9 12.4V15.5 M5 15.5H13',
    storage: 'M1.5 5.5H11.5V12.5H1.5Z M11.5 7H16.5V11H11.5 M4 9H6',
  };
  const NS = 'http://www.w3.org/2000/svg', ROW = 34, host = $('chain'), svg = document.createElementNS(NS, 'svg');
  // [column, row, icon, name, parent, poll rate, free ports]
  const nodes = [
    ['cpu', 0, 'cpu', 'CPU'], ['chipset', 0, 'chipset', 'Chipset', 0], ['controller', 0, 'controller', 'USB 3.20', 1, 0, 4], ['hub', 0, 'hub', 'Monitor hub', 2, 0, 2],
    ['device', 0, 'mouse', 'Sample mouse A', 3, 8000], ['device', 1, 'storage', 'Card reader', 3], ['device', 2, 'audio', 'Sample headset', 2], ['device', 3, 'camera', 'Webcam', 2],
    ['free', 4, '', 'Free ports: 4', 2], ['controller', 5, 'controller', 'USB 3.10', 0, 0, 3], ['device', 5, 'keyboard', 'Sample keyboard', 9, 1000], ['free', 6, '', 'Free ports: 3', 9],
  ].map(([lane, row, icon, name, parent, hz, free]) => ({ lane, row, icon, name, parent, hz, free }));
  const CONTROLLER = 2, HUB = 3, MOUSE = 4, HEADSET = 6, WEBCAM = 7, PORT = 11;
  const way = k => k === undefined ? [] : [k, ...way(nodes[k].parent)];
  const picture = icon => `<svg class="pic" viewBox="0 0 18 18" aria-hidden="true"><path d="${ICONS[icon]}"/>${icon === 'cpu' ? '<path class="die" d="M7 7H11V11H7Z"/>' : ''}</svg>`;
  host.append(svg);
  // The way of the mouse, on one line above the pages about it.
  for (const k of way(MOUSE).reverse()) {
    const box = $('route').appendChild(document.createElement('button'));
    box.type = 'button';
    box.innerHTML = `${picture(nodes[k].icon)}<b>${nodes[k].name}</b>${nodes[k].hz ? `<span>${number(nodes[k].hz)} Hz</span>` : ''}`;
    box.setAttribute('aria-label', nodes[k].name + ', show it on the System page');
    box.onclick = () => open($('t-system'), true);
  }

  const path = (k, kind) => {
    const p = svg.appendChild(document.createElementNS(NS, 'path'));
    p.setAttribute('class', kind);
    p.dataset.k = k;
    return p;
  };
  // One square for each port, filled when it is in use. The mouse's own comes first.
  function ports(k) {
    const used = nodes.filter(n => n.parent === k && n.lane !== 'free').length, all = used + nodes[k].free, rows = all > 4 ? 2 : 1, columns = Math.ceil(all / rows);
    const squares = Array.from({ length: all }, (_, i) => `<rect x="${i % columns * 7 + .5}" y="${Math.floor(i / columns) * 8 + .5}" width="4" height="5" class="${i >= used ? '' : i || !way(MOUSE).includes(k) ? 'used' : 'mine'}"/>`);
    return `<svg class="ports" width="${columns * 7 - 2}" height="${rows * 8 - 2}" aria-hidden="true">${squares.join('')}</svg>`;
  }

  nodes.forEach((n, k) => {
    const box = n.box = host.appendChild(document.createElement('div')), up = nodes[n.parent];
    n.start = up ? up.start + 100 + Math.min((n.row - up.row) * 14, 160) : 0; // the chain grows from the CPU
    box.className = 'box ' + (n.lane === 'free' ? 'free' : n.icon) + (k === PORT ? ' offer' : '') + (way(MOUSE).includes(k) ? ' on' : '');
    box.style.setProperty('--wait', n.start + 'ms');
    box.innerHTML = (n.icon && picture(n.icon)) + n.name + (n.hz ? `<span>${number(n.hz)} Hz</span>` : '') + (n.free ? ports(k) : '');
    if (n.lane === 'device') {
      box.tabIndex = 0;
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', way(k).map(i => nodes[i].name).join(', '));
      box.onpointerenter = box.onfocus = () => follow(k);
      box.onpointerleave = box.onblur = () => follow();
    }
  });
  // Later paths cover earlier ones, so the mouse's own way comes last.
  nodes.map((n, k) => k).filter(k => nodes[k].parent !== undefined).sort((a, b) => way(MOUSE).includes(a) - way(MOUSE).includes(b)).forEach(k => {
    const p = path(k, nodes[k].lane === 'free' ? 'free' : way(MOUSE).includes(k) ? 'wire on' : 'wire');
    p.style.setProperty('--wait', nodes[k].start - 90 + 'ms');
    if (nodes[k].lane !== 'free') p.setAttribute('pathLength', 1);
  });

  // Dots along the way of a device. A higher poll rate puts them closer together.
  function flow(from, kind, { hz = nodes[from].hz || 500, wait = 0, top = 0 } = {}) {
    const gap = Math.min(64, 8 * Math.sqrt(8000 / hz)) * (kind === 'ask' ? 2 : 1);
    for (const k of way(from)) {
      if (nodes[k].parent === undefined || way(k).length <= top || svg.querySelector(`.${kind}[data-k="${k}"]`)) continue;
      const p = path(k, 'dots ' + kind);
      p.dataset.gap = gap;
      p.style.cssText = `--gap:${gap}px;--wait:${wait}ms;stroke-dasharray:0 ${gap};animation-duration:${gap / 30}s,.2s`;
    }
  }
  const clear = kind => svg.querySelectorAll('.' + kind).forEach(p => p.remove());
  function follow(k) {
    clear('other');
    if (k !== undefined && k !== MOUSE) flow(k, 'other');
    place();
  }

  // Pointing at a suggestion acts it out: the mouse moves to the free port, or what is in the way lights up.
  let ghost;
  function attempt(what) {
    clear('demo');
    ghost?.remove();
    ghost = undefined;
    host.classList.toggle('trying', what === 'port');
    nodes.forEach((n, k) => n.box.classList.toggle('mark', { hub: [HUB], shared: [CONTROLLER, HEADSET, WEBCAM] }[what]?.includes(k) ?? false));
    if (what === 'shared') for (const k of [HEADSET, WEBCAM]) flow(k, 'demo', { top: way(CONTROLLER).length });
    if (what === 'port') {
      ghost = host.appendChild(document.createElement('div'));
      ghost.className = 'box mouse ghost';
      ghost.innerHTML = picture('mouse') + nodes[MOUSE].name;
      flow(PORT, 'demo', { hz: nodes[MOUSE].hz, wait: 650 });
    }
    place();
    if (ghost) {
      ghost.style.setProperty('--x', nodes[MOUSE].at.x - nodes[PORT].at.x + 'px');
      ghost.style.setProperty('--y', nodes[MOUSE].at.y - nodes[PORT].at.y + 'px');
    }
  }
  const hints = [...document.querySelectorAll('[data-try]')];
  for (const hint of hints) {
    const what = hint.dataset.try;
    hint.onpointerenter = e => { if (e.pointerType === 'mouse') attempt(what); };
    hint.onpointerleave = e => { if (e.pointerType === 'mouse') attempt(); };
    hint.addEventListener('focusin', () => { if (hint.querySelector(':focus-visible')) attempt(what); });
    hint.addEventListener('focusout', () => attempt());
    hint.addEventListener('click', e => { if (e.pointerType !== 'mouse') attempt(what); }, true);
  }
  addEventListener('click', e => { if (e.pointerType !== 'mouse' && !e.target.closest('[data-try]')) attempt(); });

  // The visitor's own mouse stands in for the one in the drawing. Without one, or without motion, the dots just stay.
  const always = matchMedia('(hover: none), (prefers-reduced-motion: reduce)').matches;
  let rest;
  const line = $('route'), run = on => { for (const e of [host, line]) e.classList.toggle('moving', on); };
  run(always);
  if (!always) addEventListener('pointermove', () => {
    run(true);
    clearTimeout(rest);
    rest = setTimeout(() => run(false), 600);
  }, { passive: true });

  function seat(box, x, y, width) {
    box.style.left = x + 'px';
    box.style.top = y - 13.5 + 'px';
    box.style.width = width ? width + 'px' : '';
  }
  // Puts a dot at the upper end of every wire, so that dots from several wires meet in step.
  function route(p, d) {
    p.setAttribute('d', d);
    if (p.dataset.gap) p.style.setProperty('--from', -p.getTotalLength() % p.dataset.gap + 'px');
  }
  // Too narrow for columns: one row each, stepped in below what it is plugged into.
  function stack(width) {
    host.style.height = nodes.length * ROW + 'px';
    nodes.forEach((n, k) => {
      const x = (way(k).length - 1) * 20;
      n.at = { x, y: k * ROW + 17.5, width: width - x };
      seat(n.box, x, n.at.y, n.lane === 'device' && n.at.width);
    });
    for (const p of svg.children) {
      const from = nodes[p.dataset.k].at, to = nodes[nodes[p.dataset.k].parent].at;
      route(p, `M${from.x} ${from.y}H${to.x + 10.5}V${to.y + 13}`);
    }
  }
  function columns(width) {
    const CPU = 72, CHIPSET = 104, GAP = 36;
    const rest = Math.min(width, 1160) - CPU - CHIPSET - 4 * GAP, controller = Math.round(rest * .27), hub = Math.round(rest * .28), device = rest - controller - hub;
    const at = CPU + CHIPSET + 2 * GAP;
    const lanes = { cpu: [0, CPU], chipset: [CPU + GAP, CHIPSET], controller: [at, controller], hub: [at + controller + GAP, hub], device: [at + controller + hub + 2 * GAP, device] };
    lanes.free = lanes.device;
    host.style.height = 7 * ROW + 'px';
    for (const n of nodes) {
      const [x, w] = lanes[n.lane];
      n.at = { x, right: x + w, y: n.row * ROW + 17.5, width: w };
      seat(n.box, x, n.at.y, w);
    }
    for (const p of svg.children) {
      const from = nodes[p.dataset.k].at, to = nodes[nodes[p.dataset.k].parent].at, turn = to.right + 18.5;
      route(p, from.y === to.y ? `M${from.x} ${from.y}H${to.right}` : `M${from.x} ${from.y}H${turn}V${to.y}H${to.right}`);
    }
  }
  function place() {
    const width = host.clientWidth;
    if (!width) return;
    width < 840 ? stack(width) : columns(width);
    if (ghost) seat(ghost, nodes[PORT].at.x, nodes[PORT].at.y, nodes[PORT].at.width);
  }
  flow(MOUSE, 'answer', { wait: nodes[MOUSE].start + 180 });
  flow(MOUSE, 'ask', { wait: nodes[MOUSE].start + 180, top: way(CONTROLLER).length }); // the controller does the asking
  new ResizeObserver(place).observe(host);
}

// ---- Tabs ----

const tabs = [...document.querySelectorAll('[role=tab]')];
function open(tab, focus) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
  $('route').hidden = !['t-timing', 't-buttons'].includes(tab.id);
  stop();
  if (focus) tab.focus();
}
tabs.forEach((tab, k) => {
  tab.onclick = () => open(tab);
  tab.onkeydown = e => {
    const to = { ArrowRight: k + 1, ArrowLeft: k - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    open(tabs[(to + tabs.length) % tabs.length], true);
  };
});

// ---- (i) ----

const tip = $('tip');
let owner = null;
function show(button) {
  owner = button;
  tip.textContent = button.dataset.tip;
  tip.hidden = false;
  const b = button.getBoundingClientRect(), t = tip.getBoundingClientRect(), wide = root.clientWidth;
  const below = b.bottom + 6 + t.height < innerHeight || b.top < t.height + 6;
  tip.style.transform = `translate(${Math.round(Math.max(12, Math.min(b.left + scrollX, wide - t.width - 12)))}px, ${Math.round(scrollY + (below ? b.bottom + 6 : b.top - t.height - 6))}px)`;
}
function hide() { owner = null; tip.hidden = true; }
for (const old of document.querySelectorAll('i[data-tip]')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'i';
  button.dataset.tip = old.dataset.tip;
  button.setAttribute('aria-label', old.dataset.tip);
  button.innerHTML = '<svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="7.5" cy="7.5" r="6.5"/><path d="M7.5 6.7V11M7.5 4.3V4.4" stroke-width="1.5" stroke-linecap="round"/></svg>';
  button.onpointerenter = e => { if (e.pointerType === 'mouse') show(button); };
  button.onpointerleave = e => { if (e.pointerType === 'mouse') hide(); };
  button.onfocus = () => { if (button.matches(':focus-visible')) show(button); };
  button.onblur = hide;
  button.onclick = e => { e.stopPropagation(); owner === button && e.detail && e.pointerType !== 'mouse' ? hide() : show(button); };
  old.replaceWith(button);
}
addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
addEventListener('click', hide);

// ---- Theme ----

const system = matchMedia('(prefers-color-scheme: light)');
function theme(light) {
  root.dataset.theme = light ? 'light' : 'dark';
  $('theme').textContent = light ? 'Dark' : 'Light';
  readColours();
  plots.forEach(paint => paint());
}
let picked = null;
$('theme').onclick = () => theme(picked = root.dataset.theme !== 'light');
system.onchange = () => { if (picked === null) theme(system.matches); };
theme(system.matches);
document.fonts.load('12px B612').then(() => plots.forEach(paint => paint()));
