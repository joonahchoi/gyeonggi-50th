// 전자책 뷰어. 쪽 순서와 차례는 book.js, 검색용 글자는 text.js, 그림은 pages/ thumbs/ 에 있다.
{
const B = window.BOOK, P = B.pages, N = P.length, RATIO = 1505 / 2125;
const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const stage = $('#stage'), view = $('#view'), book = $('#book'), cv = $('#leaf'), cx = cv.getContext('2d');
const slotL = $('.slot.l'), slotR = $('.slot.r'), ribbon = $('#ribbon');
const calm = matchMedia('(prefers-reduced-motion:reduce)');

// ── 저장 (이 브라우저 안에만) ──────────────────────────────
const KEY = 'gghta50-ebook';
let keeps = true, mem = { marks: [], last: null, sound: true, view: 0, open: null };
try { Object.assign(mem, JSON.parse(localStorage.getItem(KEY) || '{}')); localStorage.setItem(KEY, JSON.stringify(mem)); } catch { keeps = false; }
if (!Array.isArray(mem.marks)) mem.marks = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { keeps = false; } };

// ── 쪽 계산: step = 두 쪽 보기면 펼침면 번호, 한 쪽 보기면 쪽 순서 ──
let dbl = true, cur = 0, W = 0, H = 0;
const stepOf = i => dbl ? (i + 1) >> 1 : i, last = () => dbl ? N / 2 : N - 1;
const pageOf = s => dbl ? Math.max(0, 2 * s - 1) : s;
const L = s => dbl && s > 0 ? 2 * s - 1 : null, Rt = s => dbl ? (2 * s < N ? 2 * s : null) : s;
const shown = s => [L(s), Rt(s)].filter(i => i != null);
const idx = {}; P.forEach((p, i) => { idx[p.id] = i; if (p.p) idx['#' + p.p] = i; });
const gapAt = P.findIndex(p => p.gap);
mem.marks = mem.marks.filter(m => m && idx[m.id] != null);
function label(s) {
  const a = shown(s).map(i => P[i]).filter(p => p.p);
  return a.length ? (a.length > 1 ? a[0].p + '–' + a[1].p : '' + a[0].p) : P[shown(s)[0]].label;
}
const unit = s => /\d$/.test(label(s)) ? label(s) + '쪽' : label(s);

// ── 그림 ──────────────────────────────────────────────
const file = (dir, i) => dir + P[i].id + '.webp?v=' + B.v;   // 새로 만들 때마다 v를 바꿔 옛 그림이 남지 않게
const full = new Map(), small = new Map(), tex = new Map();
function pic(map, dir, i) {
  if (i == null || i < 0 || i >= N) return null;
  let e = map.get(i);
  if (!e) {
    const im = new Image(); e = { im, ok: false }; map.set(i, e);
    im.decoding = 'sync'; im.draggable = false; im.alt = P[i].p ? P[i].p + '쪽' : P[i].label;
    im.onload = () => { e.ok = true; }; im.src = file(dir, i);
  }
  return e;
}
const big = i => pic(full, 'pages/', i), thumb = i => pic(small, 'thumbs/', i);
function near() {
  for (const d of [0, 1, 2, 3, -1, -2, 4, 5, -3, 6]) big(cur + d);
  if (full.size > 40) for (const i of [...full.keys()].sort((a, b) => Math.abs(b - cur) - Math.abs(a - cur)).slice(0, full.size - 30)) full.delete(i);
}
let Q = 1;
function paint(i) {                       // 넘어가는 책장에 입힐 그림(화면 크기로 줄여 둔 것)
  if (i == null) return null;
  const t = tex.get(i), b = big(i);
  if (t && (t.hi || !b.ok)) return t.c;
  const src = b.ok ? b.im : thumb(i).ok ? thumb(i).im : null; if (!src) return null;
  const c = document.createElement('canvas'); c.width = Math.round(W * Q); c.height = Math.round(H * Q);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  if (dbl && i > 0 && i < N - 1) {
    const even = i % 2 === 0, s = g.createLinearGradient(even ? 0 : c.width, 0, even ? c.width : 0, 0);
    s.addColorStop(0, 'rgba(52,40,34,.185)'); s.addColorStop(.035, 'rgba(52,40,34,.07)'); s.addColorStop(.1, 'rgba(52,40,34,0)');
    g.fillStyle = s; g.fillRect(0, 0, c.width, c.height);
  }
  if (tex.size > 18) tex.delete(tex.keys().next().value);
  tex.set(i, { c, hi: b.ok }); return c;
}

// ── 멈춰 있는 쪽 ────────────────────────────────────────
function fill(slot, i) {
  if (slot.i === i && slot.dataset.k === '' + dbl) { over(slot); return; }
  slot.i = i; slot.dataset.k = '' + dbl;
  slot.style.visibility = i == null ? 'hidden' : 'visible';
  slot.classList.toggle('in', i > 0 && i < N - 1); slot.classList.toggle('cov', i != null && (i < 2 || i > N - 3));
  if (i == null) { slot.replaceChildren(); return; }
  slot.style.backgroundImage = `url(${file('thumbs/', i)})`;
  const o = el('div', 'over'); slot.replaceChildren(big(i).im, o); over(slot);
}
function over(slot) {                      // 차례 쪽 바로가기 + 검색 표시
  const i = slot.i, o = slot.querySelector('.over'); if (!o) return; o.replaceChildren();
  const box = (e, x, y, w, h) => { e.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`; o.append(e); };
  for (const [p, x, y, w, h] of B.links[P[i].id] || []) { const b = el('button'); b.dataset.p = p; b.title = p + '쪽으로'; b.setAttribute('aria-label', p + '쪽으로 이동'); box(b, x, y, w, h); }
  for (const r of rects(P[i].id)) box(el('i'), ...r);
}
function edges(s) {
  const f = s / last(), k = clamp(W * .022, 3, 13);
  $('.stack.l').style.width = dbl && s > 0 ? 1 + k * f + 'px' : 0; $('.stack.r').style.width = s < last() ? 1 + k * (1 - f) + 'px' : 0;
  $('.board.l').style.opacity = dbl && s > 1 && s < last() ? 1 : 0; $('.board.r').style.opacity = s > 0 && s < last() - (dbl ? 1 : 0) ? 1 : 0;
  $('.board.l').style.left = -(5 + k * f) + 'px'; $('.board.r').style.right = -(5 + k * (1 - f)) + 'px';
}
const slide = (a, b) => { book.style.transform = dbl ? `translateX(${(-.5 * (1 - a) + .5 * b) * W}px)` : ''; };
function rest(s) {
  A = null; cur = pageOf(s); fill(slotL, L(s)); fill(slotR, Rt(s)); edges(s); slide(s > 0 ? 1 : 0, s === last() ? 1 : 0);
  cv.style.visibility = 'hidden'; near(); tell();
  clearTimeout(rest.t); rest.t = setTimeout(() => { if (!A) for (const i of [...shown(clamp(s + 1, 0, last())), ...shown(s), ...shown(clamp(s - 1, 0, last()))]) if (big(i).ok) paint(i); }, 160);
}

// ── 책장 넘김 ──────────────────────────────────────────
// 책장 하나를 세로 띠로 잘라, 띠마다 기울기를 달리해 휘어진 종이처럼 그린다. t: 0 = 오른쪽에 누움, 1 = 왼쪽에 누움
let A = null;
const ease = u => u < .5 ? 4 * u * u * u * (1 - .25 * (1 - 2 * u)) + 0 : 1 - Math.pow(2 - 2 * u, 2.6) / 2;
const soft = u => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v) * .55 + ease(v) * .45; };
function sheet(lf, side) {
  const { t, hard } = lf, M = hard ? 24 : clamp(Math.ceil(W / 5), 40, 130), ds = W / M, D = W * 5.4;
  const k = hard ? 0 : 1.7 * Math.sin(2 * Math.PI * t) - .55 * A.dir * Math.sin(Math.PI * t), base = Math.PI * t;
  const f = paint(lf.f), b = lf.b == null ? null : paint(lf.b);
  const O = cv.ox + (dbl ? W : 0), snap = v => Math.round((v + O) * Q) / Q - O;   // 띠 경계를 화면 점에 맞춰 이음매가 안 보이게
  let x = 0, z = 0;
  for (let i = 0; i < M; i++) {
    const s = (i + .5) / M, a = clamp(base + k * (s - .45), 0, Math.PI), nx = x + Math.cos(a) * ds, nz = z + Math.sin(a) * ds;
    const p1 = D / (D - z), p2 = D / (D - nz), X1 = snap(x * p1), X2 = snap(nx * p2), w = Math.abs(X2 - X1), ps = (p1 + p2) / 2;
    if ((X1 + X2 >= 0) === (side > 0) && w > .04) {
      const front = X2 >= X1, im = front ? f : b, h = H * ps, X = Math.min(X1, X2), wd = w;
      if (im) cx.drawImage(im, (front ? i : M - 1 - i) / M * im.width, 0, im.width / M, im.height, X, -h / 2, wd, h);
      else { cx.fillStyle = '#f7f4f2'; cx.fillRect(X, -h / 2, wd, h); }
      const lit = front ? .34 * Math.sin(a) + .94 * Math.cos(a) : -.34 * Math.sin(a) - .94 * Math.cos(a), d = .94 - lit;
      if (d > .004) { cx.fillStyle = `rgba(48,36,30,${Math.min(.5, d * .42).toFixed(3)})`; cx.fillRect(X, -h / 2, wd, h); }
      else if (d < -.004) { cx.fillStyle = `rgba(255,255,255,${Math.min(.3, -d * 2.4).toFixed(3)})`; cx.fillRect(X, -h / 2, wd, h); }
    }
    x = nx; z = nz;
  }
  lf.x = x; lf.z = z;
}
function draw() {
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
  cx.setTransform(Q, 0, 0, Q, (cv.ox + (dbl ? W : 0)) * Q, (cv.oy + H / 2) * Q);
  for (const lf of A.leaves) {             // 아래 쪽에 드리우는 그림자
    const e = Math.sin(Math.PI * lf.t); if (e < .02) continue;
    const X = Math.cos(Math.PI * lf.t) * W, right = lf.t < .5, to = right ? Math.min(W, X + W * .28) : Math.max(-W, X - W * .28);
    if (!right && (!dbl || (lf.f === 0))) continue;
    const g = cx.createLinearGradient(0, 0, to, 0), a = .3 * e / Math.sqrt(A.leaves.length);
    g.addColorStop(0, `rgba(52,38,30,${a})`); g.addColorStop(.7, `rgba(52,38,30,${a * .7})`); g.addColorStop(1, 'rgba(52,38,30,0)');
    cx.fillStyle = g; cx.fillRect(Math.min(0, to), -H / 2, Math.abs(to), H);
  }
  const v = A.leaves;
  const one = (lf, side) => { cx.globalAlpha = dbl ? 1 : clamp((.95 - lf.t) / .3, 0, 1); sheet(lf, side); cx.globalAlpha = 1; };
  for (let j = v.length - 1; j >= 0; j--) one(v[j], 1);
  for (let j = 0; j < v.length; j++) one(v[j], -1);
  const c0 = v.find(l => l.f === 0), c1 = v.find(l => l.b === N - 1), lo = Math.min(A.from, A.to), hi = Math.max(A.from, A.to);
  slide(c0 ? soft(c0.t) : lo > 0 ? 1 : 0, c1 ? soft(c1.t) : hi === last() && lo === hi ? 1 : 0);
}
function frame(now) {
  if (!A) return;
  let busy = false;
  if (A.drag) { const l = A.leaves[0]; l.t += (A.want - l.t) * .38; busy = true; }
  else for (const l of A.leaves) {
    const u = clamp((now - l.at) / l.dur, 0, 1);
    l.t = A.hint ? .085 * Math.sin(Math.PI * u) ** 2 : l.t0 + (l.t1 - l.t0) * (l.free ? 1 - (1 - u) ** 2.4 : soft(u));
    if (u < 1) busy = true;
  }
  draw(); cv.style.visibility = 'visible';
  if (busy) requestAnimationFrame(frame); else finish();
}
function under() { const lo = Math.min(A.from, A.to), hi = Math.max(A.from, A.to); fill(slotL, L(lo)); fill(slotR, Rt(hi)); edges(A.dir > 0 ? A.to : A.from); ribbon.classList.remove('on'); }
function leafAt(a, b) { return { f: Rt(a), b: dbl ? L(b) : null, hard: dbl && (a === 0 || b === last()), t: 0 }; }  // a < b
function finish() { if (A) rest(A.hint || A.back ? A.from : A.to); }

function turn(to) {                        // to: 갈 step
  to = clamp(to, 0, last()); $('#toast').classList.remove('on');
  if (A && (A.hint || A.drag)) rest(A.from);
  const from = A ? A.to : stepOf(cur); if (to === from) return;
  const dir = Math.sign(to - from), dist = Math.abs(to - from);
  shown(to).forEach(i => { big(i); thumb(i); });
  if (calm.matches) { A = null; rest(to); return; }
  const now = performance.now();
  if (A && (A.dir !== dir || A.back || dist > 1 || A.leaves.length > 9)) finish();
  if (A) {                                 // 넘어가는 중에 또 누르면 책장을 이어 붙인다
    const lf = dir > 0 ? leafAt(from, to) : leafAt(to, from), prev = dir > 0 ? A.leaves.at(-1) : A.leaves[0];
    Object.assign(lf, { t: dir > 0 ? 0 : 1, t0: dir > 0 ? 0 : 1, t1: dir > 0 ? 1 : 0, at: Math.max(now, prev.at + 90), dur: 620 });
    dir > 0 ? A.leaves.push(lf) : A.leaves.unshift(lf); A.to = to; under(); swish(0, 1.15); label2(to); return;
  }
  const m = dist < 4 ? dist : Math.min(8, 3 + Math.round(Math.log2(dist))), cut = [];
  for (let j = 0; j <= m; j++) cut.push(Math.round(Math.min(from, to) + dist * j / m));
  A = { dir, from, to, leaves: [] };
  const dur = m > 1 ? 640 : 780, gap = 85;
  for (let j = 0; j < m; j++) {
    const lf = leafAt(cut[j], cut[j + 1]), k = dir > 0 ? j : m - 1 - j; big(lf.f); thumb(lf.f); if (lf.b != null) { big(lf.b); thumb(lf.b); }
    Object.assign(lf, { t: dir > 0 ? 0 : 1, t0: dir > 0 ? 0 : 1, t1: dir > 0 ? 1 : 0, at: now + k * gap, dur: lf.hard ? dur * 1.2 : dur });
    A.leaves.push(lf); swish(k * gap / 1000, m > 1 ? 1.1 + .05 * k : 1, m > 1 ? .75 : 1, lf.hard);
  }
  under(); label2(to); requestAnimationFrame(frame);
}
const next = () => turn((A && !A.hint ? A.to : stepOf(cur)) + 1), prev = () => turn((A && !A.hint ? A.to : stepOf(cur)) - 1);
function toPage(p) {
  const i = idx['#' + p];
  if (i != null) return turn(stepOf(i));
  if (gapAt > 0) { turn(stepOf(gapAt)); toast(`${p}쪽은 이 샘플에 없어요. 완성본이 오면 들어갑니다.`); }
}
function hint() {                          // 처음 열었을 때 표지가 살짝 들썩인다
  if (cur || A || calm.matches || Z > 1 || !dbl) return;
  A = { dir: 1, from: 0, to: 1, hint: true, leaves: [Object.assign(leafAt(0, 1), { at: performance.now(), dur: 1500 })] };
  fill(slotR, Rt(1)); requestAnimationFrame(frame);
}

// ── 넘기는 소리 (직접 만든 종이 소리) ─────────────────────
let ac = null, papers = [];
function swish(delay, rate = 1, vol = 1, hard) {
  if (!mem.sound) return;
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      for (let v = 0; v < 3; v++) {
        const sr = ac.sampleRate, n = sr * .46 | 0, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0);
        let lp = 0, hp = 0, was = 0, g = 1, top = 0;
        for (let i = 0; i < n; i++) {
          const u = i / n; if (i % 90 === 0) g = .55 + Math.random() * .9;           // 종이 결의 바스락거림
          const body = Math.sin(Math.PI * clamp(u / .7, 0, 1)) ** 1.5 * g, snap = u > .66 ? Math.exp(-(u - .66) * 34) * 1.25 : 0;
          lp += ((Math.random() * 2 - 1) - lp) * (.05 + .17 * Math.sin(Math.PI * clamp(u / .8, 0, 1)));
          hp = .94 * (hp + lp - was); was = lp; d[i] = hp * (body * .8 + snap); top = Math.max(top, Math.abs(d[i]));
        }
        for (let i = 0; i < n; i++) d[i] *= .8 / top;
        papers.push(b);
      }
    }
    if (ac.state === 'suspended') ac.resume();
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = papers[Math.random() * 3 | 0];
    s.playbackRate.value = rate * (hard ? .72 : 1) * (.94 + Math.random() * .12); g.gain.value = .3 * vol;
    s.connect(g).connect(ac.destination); s.start(ac.currentTime + .05 + delay);
  } catch { /* 소리를 못 내는 환경이면 그냥 넘긴다 */ }
}

// ── 화면 맞춤과 확대 ─────────────────────────────────────
let Z = 1, px = 0, py = 0;
function fit() {
  if (A) finish();
  const sw = stage.clientWidth, sh = stage.clientHeight; if (!sw || !sh) return;
  const mx = sw < 600 ? 10 : sw < 1000 ? 30 : 74, my = sw < 600 ? 12 : 22, aw = sw - 2 * mx, ah = sh - 2 * my;
  const h2 = Math.min(ah, aw / 2 / RATIO), h1 = Math.min(ah, aw / RATIO);
  dbl = mem.view && sw >= 600 ? mem.view === 2 : sw >= 600 && h2 >= .6 * h1;
  H = Math.floor(dbl ? h2 : h1); W = Math.round(H * RATIO);
  book.className = dbl ? '' : 'one'; const bw = dbl ? 2 * W : W;
  Object.assign(book.style, { width: bw + 'px', height: H + 'px', left: Math.round((sw - bw) / 2) + 'px', top: Math.round((sh - H) / 2) + 'px' });
  Q = Math.min(window.devicePixelRatio || 1, 1.75); cv.ox = Math.round(W * .3); cv.oy = Math.round(H * .15);
  cv.width = (bw + 2 * cv.ox) * Q; cv.height = (H + 2 * cv.oy) * Q;
  Object.assign(cv.style, { left: -cv.ox + 'px', top: -cv.oy + 'px', width: bw + 2 * cv.ox + 'px', height: H + 2 * cv.oy + 'px' });
  ribbon.style.left = dbl ? '50%' : 'calc(100% - 34px)'; ribbon.style.height = clamp(H * .13, 54, 100) + 'px';
  $('#bar').max = last(); tex.clear(); slotL.i = slotR.i = -1;
  const lk = $('#look'); lk.setAttribute('aria-label', dbl ? '한 쪽씩 보기' : '두 쪽씩 보기'); lk.querySelector('path').setAttribute('d', dbl ? 'M12 5v14M3.5 5h17v14h-17z' : 'M6.5 4h11v16h-11z');
  zoom(Z, 0, 0, true); rest(stepOf(cur));
}
function zoom(z, ox = 0, oy = 0, keep) {   // ox, oy: 화면 가운데서 잰 확대 중심
  z = clamp(z, 1, 4); if (Math.abs(z - 1) < .04) z = 1;
  if (!keep) { px = ox - (ox - px) * z / Z; py = oy - (oy - py) * z / Z; }
  Z = z; const mx = Math.max(0, (book.offsetWidth * z - stage.clientWidth) / 2 + 30), my = Math.max(0, (H * z - stage.clientHeight) / 2 + 30);
  px = z === 1 ? 0 : clamp(px, -mx, mx); py = z === 1 ? 0 : clamp(py, -my, my);
  view.style.transform = z === 1 ? '' : `translate(${px}px,${py}px) scale(${z})`; view.classList.toggle('zoomed', z > 1);
  $('#pct').textContent = Math.round(z * 100) + '%'; $('#out').disabled = z <= 1; $('#in').disabled = z >= 4;
}

// ── 손과 마우스 ────────────────────────────────────────
const fingers = new Map(); let grab = null, pinch = null;
const local = e => { const r = book.getBoundingClientRect(); return (e.clientX - r.left) / Z - (dbl ? W : 0); };
stage.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('.arrow,#toast')) return;
  fingers.set(e.pointerId, e);
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()]; if (A?.drag) rest(A.from);
    grab = null; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: Z }; return;
  }
  grab = { x: e.clientX, y: e.clientY, at: performance.now(), lx: local(e), link: e.target.closest('.over button'), px, py, inside: !!e.target.closest('#book'), trail: [[performance.now(), e.clientX]] };
});
addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, e);
  if (pinch && fingers.size === 2) {
    const [a, b] = [...fingers.values()], r = stage.getBoundingClientRect(), d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    zoom(pinch.z * d / pinch.d, (a.clientX + b.clientX) / 2 - r.left - r.width / 2, (a.clientY + b.clientY) / 2 - r.top - r.height / 2); return;
  }
  if (!grab) return;
  const dx = e.clientX - grab.x, dy = e.clientY - grab.y, now = performance.now();
  grab.trail.push([now, e.clientX]); while (grab.trail.length > 2 && now - grab.trail[1][0] > 110) grab.trail.shift();
  if (Z > 1) { if (Math.hypot(dx, dy) > 4) grab.moved = true; px = grab.px + dx; py = grab.py + dy; zoom(Z, 0, 0, true); view.classList.add('pan'); return; }
  if (!grab.moved && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy) * .7) {
    grab.moved = true; if (!grab.inside || calm.matches) return;
    if (A) finish(); const s = stepOf(cur);
    const dir = dbl && s > 0 && s < last() ? (grab.lx >= 0 ? 1 : -1) : dx < 0 ? 1 : -1, to = s + dir;
    if (to < 0 || to > last()) return;
    A = { dir, from: s, to, drag: true, want: dir > 0 ? 0 : 1, leaves: [dir > 0 ? leafAt(s, to) : leafAt(to, s)] }; A.leaves[0].t = A.want;
    grab.dir = dir; under(); requestAnimationFrame(frame);
  }
  if (A?.drag) {
    const reach = dbl ? Math.max(W * 1.2, Math.abs(grab.lx) + W * .92) : W * 1.05;
    A.want = clamp(grab.dir > 0 ? -dx / reach : 1 - dx / reach, 0, 1);
  }
});
function drop(e, cancel) {
  if (!fingers.delete(e.pointerId)) return; view.classList.remove('pan');
  if (pinch) { if (!fingers.size) pinch = null; return; }
  const g = grab; grab = null; if (!g) return;
  if (A?.drag) {
    const l = A.leaves[0], fwd = A.dir > 0, done = fwd ? l.t : 1 - l.t, [t0, x0] = g.trail[0], v = (e.clientX - x0) / Math.max(30, performance.now() - t0), push = fwd ? -v : v, go = !cancel && (push > .25 || (done > .42 && push > -.25));
    A.drag = false; A.back = !go; const end = go === fwd ? 1 : 0;
    Object.assign(l, { free: true, t0: l.t, t1: end, at: performance.now(), dur: 200 + 420 * Math.abs(end - l.t) });
    if (go) { swish(0, 1.1); label2(A.to); } return;
  }
  if (cancel || g.moved || !g.inside || performance.now() - g.at > 600) return;
  if (g.link) { toPage(+g.link.dataset.p); return; }
  if (Z > 1) return;
  const s = stepOf(cur); if (s === 0) next(); else if (s === last()) prev(); else (dbl ? g.lx >= 0 : g.lx > W * .33) ? next() : prev();
}
addEventListener('pointerup', e => drop(e)); addEventListener('pointercancel', e => drop(e, true));
book.addEventListener('click', e => { const b = e.target.closest('.over button'); if (b && e.detail === 0) toPage(+b.dataset.p); });
let wheelAt = 0, wheelTurn = 0;
stage.addEventListener('wheel', e => {
  e.preventDefault(); const r = stage.getBoundingClientRect(), now = performance.now();
  if (e.ctrlKey || e.metaKey) return zoom(Z * Math.exp(-e.deltaY * .01), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
  if (Z > 1) { px -= e.deltaX; py -= e.deltaY; return zoom(Z, 0, 0, true); }
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, quiet = now - wheelAt > 140; wheelAt = now;
  if (Math.abs(d) > 3 && (quiet || now - wheelTurn > 750)) { wheelTurn = now; d > 0 ? next() : prev(); }
}, { passive: false });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && document.body.classList.contains('open') && narrow()) return drawer(false);
  if (e.target.closest('input')) return;
  const k = e.key, on = e.target.closest('button,a');
  if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !on)) next(); else if (k === 'ArrowLeft' || k === 'PageUp') prev();
  else if (k === 'Home') turn(0); else if (k === 'End') turn(last());
  else if (k === '+' || k === '=') zoom(Z * 1.4); else if (k === '-') zoom(Z / 1.4); else return;
  e.preventDefault();
});

// ── 알림, 위치 표시 ─────────────────────────────────────
function toast(msg, act, fn) {
  const t = $('#toast'); t.replaceChildren(el('span', '', msg)); if (act) { const b = el('button', '', act); b.onclick = () => { t.classList.remove('on'); fn(); }; t.append(b); }
  t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), act ? 7000 : 3800);
}
const flat = []; B.toc.forEach((a, i) => { flat.push({ ...a, top: i }); (a.c || []).forEach((b, j) => flat.push({ ...b, top: i, sub: j })); });
const title = a => [a.n, a.t].filter(Boolean).join(' ');
function section(s) {                      // 지금 펼친 쪽이 속한 차례
  const p = shown(s).map(i => P[i].p || 0).reduce((a, b) => Math.max(a, b), 0); if (!p) return null;
  let hit = null; for (const a of flat) if (a.p <= p) hit = a; return hit;
}
function label2(s) {                       // 넘기는 순간 바로 바뀌는 숫자들
  if (document.activeElement !== $('#go')) $('#go').value = label(s);
  const b = $('#bar'); b.value = s; b.style.setProperty('--f', s / last() * 100 + '%'); b.setAttribute('aria-valuetext', unit(s));
  $('#prev').disabled = s === 0; $('#next').disabled = s === last();
}
function tell() {
  const s = stepOf(cur); label2(s); const a = section(s), top = a && B.toc[a.top];
  $('#where').textContent = a ? (a.sub != null ? title(top) + '  ›  ' : '') + title(a) : '';
  document.querySelectorAll('#toc .now').forEach(x => x.classList.remove('now'));
  if (a) {
    const li = document.querySelector(`#toc [data-k="${a.top}${a.sub != null ? '-' + a.sub : ''}"]`), up = document.querySelector(`#toc [data-k="${a.top}"]`);
    if (tell.top !== a.top) { document.querySelectorAll('#toc .top.on').forEach(x => fold(x, x === up)); if (up.querySelector('.fold')) fold(up, true); tell.top = a.top; }
    li.classList.add('now'); if (!$('#toc').hidden) into(li, $('#toc'));
  }
  marked(); if (!$('#grid').hidden) gridNow();
  mem.last = P[cur].id; save();
}
function into(e, box) { const a = e.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top + 10 || a.top + 44 > b.bottom - 10) box.scrollTop += a.top - b.top - b.height / 3; }

// ── 목차 ──────────────────────────────────────────────
const CHEV = '<svg class="i" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>';
function fold(li, on) { li.classList.toggle('on', on); li.querySelector('.fold')?.setAttribute('aria-expanded', on); }
function row(a, key) {
  const li = el('li', idx['#' + a.p] == null ? 'off' : ''), d = el('div'), g = el('button', 'go'); li.dataset.k = key;
  if (a.n) g.append(el('span', 'n', a.n)); g.append(el('span', 't', a.t || ''), el('span', 'p', a.p)); g.onclick = () => { toPage(a.p); leave(); };
  if (li.className) g.title = '샘플에 없는 쪽'; d.append(g); li.append(d); return li;
}
{
  const ul = el('ul');
  B.toc.forEach((a, i) => {
    const li = row(a, i); li.classList.add('top');
    if (a.c) {
      const f = el('button', 'fold'); f.innerHTML = CHEV; f.setAttribute('aria-label', title(a) + ' 펼치기'); f.setAttribute('aria-expanded', false); f.onclick = () => fold(li, !li.classList.contains('on')); li.firstChild.prepend(f);
      const u = el('ul'); a.c.forEach((b, j) => { const x = row(b, i + '-' + j); if (b.h) x.classList.add('h'); u.append(x); }); li.append(u);
    }
    ul.append(li);
  });
  $('#toc').append(ul); if (B.sample) $('#toc').append(el('p', 'note', '흐린 제목은 이 샘플에 없는 쪽입니다.'));
}

// ── 책갈피 ─────────────────────────────────────────────
const pair = s => { const d = el('span', 'pair'); for (const i of shown(s)) { const m = el('img'); m.loading = 'lazy'; m.alt = ''; m.src = file('thumbs/', i); d.append(m); } return d; };
const here = s => mem.marks.filter(m => shown(s).some(i => P[i].id === m.id));
function marked() {
  const s = stepOf(cur), on = here(s).length > 0, b = $('#mark');
  b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? '이 쪽 책갈피 빼기' : '이 쪽에 책갈피 끼우기'); ribbon.classList.toggle('on', on && !A);
  $('#cnt').textContent = mem.marks.length || '';
}
function listMarks() {
  const box = $('#marks'); box.replaceChildren();
  const all = mem.marks.filter(m => idx[m.id] != null).sort((a, b) => idx[a.id] - idx[b.id]);
  if (!all.length) box.append(el('p', 'note', '아직 끼운 책갈피가 없습니다. 읽던 쪽에서 오른쪽 위 ‘책갈피’를 눌러 보세요.'));
  for (const m of all) {
    const s = stepOf(idx[m.id]), d = el('div', 'm'), g = el('button', 'hit'), t = el('span'), a = section(s), x = el('button', 'del');
    t.append(el('strong', '', unit(s)), a ? title(a) : ''); g.append(pair(s), t); g.onclick = () => { turn(s); leave(); };
    x.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>'; x.setAttribute('aria-label', unit(s) + ' 책갈피 빼기');
    x.onclick = () => { mem.marks = mem.marks.filter(k => k !== m); save(); marked(); listMarks(); }; d.append(g, x); box.append(d);
  }
  box.append(el('p', 'note', keeps ? '책갈피는 지금 쓰는 기기의 브라우저에만 저장됩니다.' : '이 브라우저는 저장이 막혀 있어, 창을 닫으면 책갈피가 사라집니다.'));
}
$('#mark').onclick = () => {
  if (A) finish(); const s = stepOf(cur), had = here(s);
  if (had.length) mem.marks = mem.marks.filter(m => !had.includes(m)); else mem.marks.push({ id: P[cur].id, at: Date.now() });
  save(); marked(); if (!$('#marks').hidden) listMarks(); if (!$('#grid').hidden) gridNow();
  toast(had.length ? '책갈피를 뺐어요.' : `${unit(s)}에 책갈피를 끼웠어요.`);
};

// ── 미리보기 ────────────────────────────────────────────
function listGrid() {
  const box = $('#grid'); if (box.dataset.k !== '' + dbl) {
    box.dataset.k = '' + dbl; box.replaceChildren();
    for (let s = 0; s <= last(); s++) { const b = el('button'); b.append(pair(s), label(s)); b.setAttribute('aria-label', unit(s)); b.onclick = () => { turn(s); leave(); }; box.append(b); }
  } gridNow();
}
function gridNow() { const s = stepOf(cur); [...$('#grid').children].forEach((b, i) => { b.classList.toggle('now', i === s); b.classList.toggle('bm', here(i).length > 0); }); const n = $('#grid').children[s]; if (n) into(n, $('#grid')); }

// ── 검색 ──────────────────────────────────────────────
let T = null, word = '';
const tight = s => s.replace(/\s+/g, '').toLowerCase();
function text() {                          // 처음 검색할 때만 글자 자료를 읽는다
  return text.p ||= new Promise((ok, no) => { const s = el('script'); s.src = 'text.js?v=' + B.v; s.onload = ok; s.onerror = () => { text.p = null; no(); }; document.head.append(s); }).then(() => {
    T = {}; for (const [id, ws] of Object.entries(window.BOOK_TEXT)) { let str = ''; const at = []; ws.forEach((w, i) => { const c = tight(w[0]); for (let k = 0; k < c.length; k++) at.push([i, k, c.length]); str += c; }); T[id] = { ws, str, at }; }
  });
}
function spots(id) { const t = T?.[id], r = []; if (!t || word.length < 2) return r; for (let i = t.str.indexOf(word); i >= 0; i = t.str.indexOf(word, i + word.length)) r.push(i); return r; }
function rects(id) {
  const out = []; for (const i of spots(id)) { let c = null; for (let k = i; k < i + word.length; k++) { const [w, n, len] = T[id].at[k], [x, y, ww, h] = T[id].ws[w].slice(1).map(v => v / 1000), u = ww / len; if (c && c.w === w) c.r[2] += u; else out.push((c = { w, r: [x + n * u, y, u, h] }).r); } }
  return out;
}
async function search() {
  const raw = $('#q').value; const w = tight(raw), box = $('#hits'), say = $('#found');
  if (w.length < 2) { word = ''; box.replaceChildren(); say.textContent = '두 글자 이상 넣으면 본문에서 찾아 줍니다.'; over(slotL); over(slotR); return; }
  try { if (!T) { say.textContent = '본문을 읽는 중입니다.'; await text(); } } catch { say.textContent = '본문 자료를 불러오지 못했습니다. 잠시 뒤 다시 해 보세요.'; return; }
  if (tight($('#q').value) !== w) return;
  word = w; box.replaceChildren(); let n = 0;
  P.forEach((p, i) => { for (const at of spots(p.id)) {
    if (++n > 300) continue; const t = T[p.id], a = t.at[at][0], z = t.at[at + w.length - 1][0], g = el('button', 'hit'), s = el('span'); let run = '', on = false, c = at; for (let q = a, k = t.at[at][1]; q === a && k > 0; k--) c--;
    for (let q = a - 1; q >= Math.max(0, a - 6); q--) c -= tight(t.ws[q][0]).length;
    const push = () => { if (run) s.append(on ? el('mark', '', run) : run); run = ''; };
    for (let q = Math.max(0, a - 6); q <= Math.min(t.ws.length - 1, z + 9); q++) for (const ch of t.ws[q][0]) { const inn = /\s/.test(ch) ? on && c < at + w.length : c >= at && c < at + w.length; if (inn !== on) { push(); on = inn; } run += ch; if (!/\s/.test(ch)) c++; }
    push(); g.append(el('strong', '', p.p + '쪽'), s); g.onclick = () => { turn(stepOf(i)); leave(); }; box.append(g);
  } });
  say.textContent = n ? `${n}곳에서 찾았습니다.${n > 300 ? ' 앞의 300곳만 보여 줍니다.' : ''}` : `‘${raw.trim()}’이(가) 나오는 곳이 없습니다.`;
  over(slotL); over(slotR);
}
$('#q').addEventListener('input', () => { clearTimeout(search.t); search.t = setTimeout(search, 180); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) $('#hits button')?.click(); });

// ── 서랍과 단추 ─────────────────────────────────────────
const narrow = () => innerWidth < 900;
let tab = 'toc';
function show(t) { tab = t; for (const k of ['toc', 'marks', 'grid', 'search']) { $('#' + k).hidden = k !== t; $('#t-' + k).setAttribute('aria-selected', k === t); } if (t === 'marks') listMarks(); if (t === 'grid') listGrid(); if (t === 'toc') { const n = $('#toc .now'); if (n) into(n, $('#toc')); } }
function drawer(on) { document.body.classList.toggle('open', on); $('#menu').setAttribute('aria-expanded', on); if (!narrow()) { mem.open = on; save(); } if (on) show(tab); }
const leave = () => { if (narrow()) drawer(false); };
$('#menu').onclick = () => { const on = document.body.classList.contains('open'); if (!on) tab = 'toc'; drawer(!on); };
$('#shade').onclick = () => drawer(false);
for (const k of ['toc', 'marks', 'grid', 'search']) $('#t-' + k).onclick = () => { show(k); if (k === 'search') $('#q').focus(); };
$('#find').onclick = () => { tab = 'search'; drawer(true); $('#q').focus(); };
$('#prev').onclick = prev; $('#next').onclick = next; $('#in').onclick = () => zoom(Z * 1.4); $('#out').onclick = () => zoom(Z / 1.4);
$('#look').onclick = () => { mem.view = dbl ? 1 : 2; save(); zoom(1); fit(); if (!$('#grid').hidden) listGrid(); };
$('#snd').setAttribute('aria-pressed', mem.sound); $('#snd').onclick = () => { mem.sound = !mem.sound; save(); $('#snd').setAttribute('aria-pressed', mem.sound); if (mem.sound) swish(0); };
if (!document.fullscreenEnabled) $('#full').hidden = true;
$('#full').onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('이 화면에서는 전체 화면을 쓸 수 없어요.')); };
$('#tot').textContent = '/ ' + B.total + '쪽';
const go = $('#go'); go.onfocus = () => go.select(); go.onblur = () => label2(A ? A.to : stepOf(cur));
go.onkeydown = e => { if (e.key !== 'Enter') return; const p = parseInt(go.value); go.blur(); if (p >= 1 && p <= B.total) toPage(p); else toast(`1부터 ${B.total}까지 넣어 주세요.`); };
const bar = $('#bar'), peek = $('#peek');
bar.oninput = () => { const s = +bar.value, f = s / last(); bar.style.setProperty('--f', f * 100 + '%'); peek.hidden = false; peek.replaceChildren(pair(s), unit(s)); const w = bar.clientWidth; peek.style.left = clamp(10 + f * (w - 20) + bar.offsetLeft, 60, $('#track').clientWidth - 60) + 'px'; };
bar.onchange = () => { peek.hidden = true; turn(+bar.value); }; bar.onblur = () => { peek.hidden = true; };

// ── 시작 ──────────────────────────────────────────────
function start(was) {
  const back = was?.id ?? mem.last; cur = idx[back] ?? 0;
  document.body.classList.toggle('open', !narrow() && (mem.open ?? true)); $('#menu').setAttribute('aria-expanded', document.body.classList.contains('open'));
  fit(); cur = idx[back] ?? 0; rest(stepOf(cur));
  if (was?.q) { $('#q').value = was.q; search(); } if (was?.tab) show(was.tab);
  new ResizeObserver(() => { clearTimeout(fit.t); if (!fit.go) { fit.go = true; requestAnimationFrame(() => { fit.go = false; fit(); }); } }).observe(stage);
  if (stepOf(cur) > 0 && !was) toast(`지난번에 보던 ${unit(stepOf(cur))}입니다.`, '처음부터 보기', () => turn(0));
  else if (!was) setTimeout(hint, 1100);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ id: P[cur].id, q: $('#q').value, tab }));
if (hot?.ready) hot.ready(d => start(d && d.id ? d : null)); else start(hot?.data?.id ? hot.data : null);
}
