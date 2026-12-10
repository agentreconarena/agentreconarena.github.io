/* AgentReconArena project page: stat line, aspect cards, leaderboard, harness charts, metric validity. Reads data.json only. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const txt = (parent, x, y, s, attrs = {}) => { const t = el('text', Object.assign({ x, y }, attrs), parent); t.textContent = s; return t; };
  const tip = $('#tip');
  const showTip = (ev, html) => {
    tip.innerHTML = html; tip.style.display = 'block';
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  };
  const hideTip = () => { tip.style.display = 'none'; };
  const f3 = v => v == null ? '–' : v.toFixed(3);
  const ASP = [['geo', 'Geometry', 'Geo.'], ['obj', 'Object matching', 'Obj.'], ['lay', 'Layout', 'Lay.'], ['vis', 'Visual fidelity', 'Vis.'], ['phys', 'Physical stability', 'Phys.']];
  const segBind = (id, cb) => {
    const s = $(id);
    s.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v);
    });
    return () => s.querySelector('button.on').dataset.v;
  };
  const width = node => Math.max(300, node.clientWidth || 600);
  const nice = (lo, hi, n) => { const out = []; const st = (hi - lo) / n; for (let i = 0; i <= n; i++) out.push(lo + st * i); return out; };

  fetch('data.json').then(r => r.json()).then(D => {
    stats(D); teaser(D);
    // load time (2026-11-24): the teaser loop (1.1 MB) and the supp video poster load only after the first charts are drawn, so
    // they do not compete with app.js / data.json on a slow link; the poster image shows until then
    requestAnimationFrame(() => { const v = $('#teaser'); if (v && v.dataset.src && !v.getAttribute('src')) { v.src = v.dataset.src; v.play && v.play().catch(() => {}); }
      const sv = $('video.vid[data-poster]'); if (sv) new IntersectionObserver((es, io) => { if (es.some(e => e.isIntersecting)) { sv.poster = sv.dataset.poster; io.disconnect(); } }, { rootMargin: '400px' }).observe(sv); });
    pipeline(); lbTable(D); agentic(D); harness(D); density(D); generalization(D); metricTest(D); userStudy(D);
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { pipeline(); teaser(D); agentic(D); harness(D); density.redraw && density.redraw(); generalization(D); userStudy.redraw && userStudy.redraw(); }, 150); });
  });

  /* ------------------------------------------------------------ teaser charts (below the turntable strip) */
  const LOGO = m => 'img/logos/' + (m.startsWith('GPT') ? 'openai' : m.startsWith('Claude') ? 'claude' : m.startsWith('Gemini') ? 'gemini' :
    m.startsWith('Gemma') ? 'gemma' : m.startsWith('Kimi') ? 'kimi' : m.startsWith('Qwen') ? 'qwen' : m.startsWith('DeepSeek') ? 'deepseek' : 'zai') + '.png';
  /* ------------------------------------------------------------ AA scatter label placement (port)
     Faithful port of artificialanalysis.ai's scatter label solver (bundle chunk 69483, module 337637, export W; called from the
     scatter label layer, module 776960). De-minified; names are ours, constants and logic are AA's.
     Input: points [{id, anchorX, anchorY, radius, labelWidth, labelHeight}] in plot-area coordinates; bounds {width, height};
     reservedAreas [{x, y, width, height}]; lineObstacles [{points: [{x, y}], strokeWidth}] (Pareto line, connected lines).
     Output: {placed: [{id, textX, textY (top-left; text drawn with dominant-baseline hanging), lineX1, lineY1, lineX2, lineY2}]}. */
  const AA_RAYS = (n => Array.from({ length: n }, (_, i) => {
    const deg = 360 * i / n, rad = deg * Math.PI / 180, e = ((deg % 360) + 360) % 360;
    const oct = e < 22.5 || e >= 337.5 ? 'e' : e < 67.5 ? 'ne' : e < 112.5 ? 'n' : e < 157.5 ? 'nw' : e < 202.5 ? 'w' : e < 247.5 ? 'sw' : e < 292.5 ? 's' : 'se';
    return { angle: deg, cos: Math.cos(rad), sin: Math.sin(rad), octant: oct };
  }))(64);
  const AA_MAXR = 64, EPS = 1e-6;
  function aaPlaceLabels({ points, bounds, reservedAreas = [], lineObstacles = [] }) {
    // label rectangle as a linear function of the distance r along a ray: side = a + b * r; anchor corner depends on the octant
    const sides = (p, ray) => {
      const x = p.anchorX, y = p.anchorY, dx = ray.cos, dy = -ray.sin, w = p.labelWidth, h = p.labelHeight, hw = w / 2, hh = h / 2;
      switch (ray.octant) {
        case 'e': return { left: { a: x, b: dx }, right: { a: x + w, b: dx }, top: { a: y - hh, b: dy }, bottom: { a: y + hh, b: dy } };
        case 'ne': return { left: { a: x, b: dx }, right: { a: x + w, b: dx }, top: { a: y - h, b: dy }, bottom: { a: y, b: dy } };
        case 'n': return { left: { a: x - hw, b: dx }, right: { a: x + hw, b: dx }, top: { a: y - h, b: dy }, bottom: { a: y, b: dy } };
        case 'nw': return { left: { a: x - w, b: dx }, right: { a: x, b: dx }, top: { a: y - h, b: dy }, bottom: { a: y, b: dy } };
        case 'w': return { left: { a: x - w, b: dx }, right: { a: x, b: dx }, top: { a: y - hh, b: dy }, bottom: { a: y + hh, b: dy } };
        case 'sw': return { left: { a: x - w, b: dx }, right: { a: x, b: dx }, top: { a: y, b: dy }, bottom: { a: y + h, b: dy } };
        case 's': return { left: { a: x - hw, b: dx }, right: { a: x + hw, b: dx }, top: { a: y, b: dy }, bottom: { a: y + h, b: dy } };
        default: return { left: { a: x, b: dx }, right: { a: x + w, b: dx }, top: { a: y, b: dy }, bottom: { a: y + h, b: dy } };   // se
      }
    };
    const rectAt = (p, ray, r) => { const s = sides(p, ray); return { left: s.left.a + s.left.b * r, right: s.right.a + s.right.b * r, top: s.top.a + s.top.b * r, bottom: s.bottom.a + s.bottom.b * r }; };
    const inter = (iv, o) => { if (!iv) return null; const s = Math.max(iv.start, o.start), e = Math.min(iv.end, o.end); return e - s <= EPS ? null : { start: s, end: e }; };
    // restrict interval of r so that a + b*r (op) c
    const clip = (iv, a, b, c, op) => {
      if (!iv) return null;
      const le = op === '<' || op === '<=', lim = le ? c - EPS : c + EPS;
      if (Math.abs(b) <= EPS) return (le ? a <= lim : a >= lim) ? iv : null;
      const r = (lim - a) / b;
      return le ? (b > 0 ? inter(iv, { start: -Infinity, end: r }) : inter(iv, { start: r, end: Infinity }))
                : (b > 0 ? inter(iv, { start: r, end: Infinity }) : inter(iv, { start: -Infinity, end: r }));
    };
    const weight = iv => (Math.exp(-0.02 * iv.start) - Math.exp(-0.02 * iv.end)) / 0.02;   // free ray length, near distances count more
    const overlap = (a, b) => { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); if (w <= 0) return 0; const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return h <= 0 ? 0 : w * h; };
    // line obstacles: each segment cut into pieces of <= 8 px, padded by half the stroke + 1
    const segs = lineObstacles.flatMap(L => { const pad = L.strokeWidth / 2 + 1, out = [];
      for (let i = 0; i + 1 < L.points.length; i++) { const p = L.points[i], q = L.points[i + 1], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 8));
        for (let t = 0; t < n; t++) { const x1 = p.x + (q.x - p.x) * t / n, y1 = p.y + (q.y - p.y) * t / n, x2 = p.x + (q.x - p.x) * (t + 1) / n, y2 = p.y + (q.y - p.y) * (t + 1) / n;
          const rect = { left: Math.min(x1, x2) - pad, right: Math.max(x1, x2) + pad, top: Math.min(y1, y2) - pad, bottom: Math.max(y1, y2) + pad };
          const cx = (rect.left + rect.right) / 2, cy = (rect.top + rect.bottom) / 2; out.push({ rect, cx, cy, radius: Math.hypot(rect.right - cx, rect.bottom - cy) }); } }
      return out; });
    const reserved = reservedAreas.map(r => ({ left: r.x, right: r.x + r.width, top: r.y, bottom: r.y + r.height }));
    // per point: for each ray the free interval of distances r in [radius + 2, 64] that keeps the label inside the bounds
    const states = points.map(p => {
      const r0 = p.radius + 2, coef = AA_RAYS.map(ray => sides(p, ray));
      return { point: p, coef, totalScore: 0, enclosingRadius: Math.hypot(p.labelWidth, p.labelHeight),
        rays: coef.map(s => { let iv = { start: r0, end: AA_MAXR };
          iv = clip(iv, s.left.a, s.left.b, 0, '>='); iv = clip(iv, s.right.a, s.right.b, bounds.width, '<=');
          iv = clip(iv, s.top.a, s.top.b, 0, '>='); iv = clip(iv, s.bottom.a, s.bottom.b, bounds.height, '<=');
          iv = iv && iv.end - iv.start > EPS ? iv : null; return { intervals: iv ? [iv] : [], score: iv ? weight(iv) : 0 }; }) };
    });
    const near = (st, cx, cy, r) => Math.hypot(cx - st.point.anchorX, cy - st.point.anchorY) <= r + st.enclosingRadius + AA_MAXR + 1;
    // remove from every ray the distances at which the label would hit rect (optionally also where the ray itself crosses it)
    const block = (st, rect, rayCross, cx, cy, cr) => {
      let lo = 0, hi = 360, cone = false;
      if (cx != null && cy != null && cr != null) {
        const dx = cx - st.point.anchorX, dy = cy - st.point.anchorY, d = Math.hypot(dx, dy), R = cr + st.enclosingRadius;
        if (d > R + EPS) { const half = 180 * Math.asin(Math.min(1, R / d)) / Math.PI, mid = (180 * Math.atan2(-dy, dx) / Math.PI + 360) % 360; lo = mid - half; hi = mid + half; cone = true; }
      }
      const r0 = st.point.radius + 2;
      st.rays.forEach((ray, i) => {
        const R = AA_RAYS[i], s = st.coef[i];
        if (cone) { const a = R.angle; const inCone = lo < 0 ? (a >= lo + 360 || a <= hi) : hi > 360 ? (a >= lo || a <= hi - 360) : (a >= lo && a <= hi); if (!inCone) return; }
        if (!ray.intervals.length) return;
        let iv = { start: r0, end: AA_MAXR };
        iv = clip(iv, s.left.a, s.left.b, rect.right, '<'); iv = clip(iv, s.right.a, s.right.b, rect.left, '>');
        iv = clip(iv, s.top.a, s.top.b, rect.bottom, '<'); iv = clip(iv, s.bottom.a, s.bottom.b, rect.top, '>');
        let bad = iv && iv.end - iv.start > EPS ? iv : null;
        if (rayCross) {   // the leader line along the ray would cross rect: block from the entry distance on
          const p = st.point, ux = R.cos, uy = -R.sin; let t0 = 0, t1 = AA_MAXR, ok = true;
          if (Math.abs(ux) <= EPS) { if (p.anchorX < rect.left - EPS || p.anchorX > rect.right + EPS) ok = false; }
          else { const a = (rect.left - p.anchorX) / ux, b = (rect.right - p.anchorX) / ux; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) ok = false; }
          if (ok) { if (Math.abs(uy) <= EPS) { if (p.anchorY < rect.top - EPS || p.anchorY > rect.bottom + EPS) ok = false; }
            else { const a = (rect.top - p.anchorY) / uy, b = (rect.bottom - p.anchorY) / uy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) ok = false; } }
          if (ok) { const st0 = bad ? Math.min(bad.start, Math.max(r0, t0)) : Math.max(r0, t0); if (st0 < AA_MAXR - EPS) bad = { start: st0, end: AA_MAXR }; }
        }
        if (!bad) return;
        const out = [];
        for (const f of ray.intervals) {
          if (bad.end <= f.start + EPS || bad.start >= f.end - EPS) { out.push(f); continue; }
          if (bad.start > f.start + EPS) out.push({ start: f.start, end: bad.start });
          if (bad.end < f.end - EPS) out.push({ start: bad.end, end: f.end });
        }
        ray.intervals = out; ray.score = out.reduce((a, f) => a + weight(f), 0);
      });
    };
    const total = st => { st.totalScore = st.rays.reduce((a, r) => a + r.score, 0); };
    const dots = states.map(st => { const p = st.point; return { rect: { left: p.anchorX - p.radius - 1, right: p.anchorX + p.radius + 1, top: p.anchorY - p.radius - 1, bottom: p.anchorY + p.radius + 1 }, cx: p.anchorX, cy: p.anchorY, radius: (p.radius + 1) * Math.SQRT2 }; });
    states.forEach((st, i) => {
      dots.forEach((d, j) => { if (j !== i && near(st, d.cx, d.cy, d.radius)) block(st, d.rect, true, d.cx, d.cy, d.radius); });
      reserved.forEach(r => block(st, r, true));
      const own = (() => { const e = st.point.radius + 3; return { left: st.point.anchorX - e, right: st.point.anchorX + e, top: st.point.anchorY - e, bottom: st.point.anchorY + e }; })();
      segs.forEach(sg => { const touches = sg.rect.left < own.right && sg.rect.right > own.left && sg.rect.top < own.bottom && sg.rect.bottom > own.top;
        if (touches || near(st, sg.cx, sg.cy, sg.radius)) block(st, sg.rect, !touches, sg.cx, sg.cy, sg.radius); });
      total(st);
    });
    const placed = [], boxes = [], fallback = [], open = new Set(states.map(s => s.point.id)), byId = new Map(states.map(s => [s.point.id, s]));
    const put = (p, ray, r, rect) => { const ex = p.anchorX + ray.cos * r, ey = p.anchorY - ray.sin * r;
      placed.push({ id: p.id, textX: rect.left, textY: rect.top, textWidth: p.labelWidth, lineX1: p.anchorX + ray.cos * p.radius, lineY1: p.anchorY - ray.sin * p.radius, lineX2: ex, lineY2: ey }); boxes.push(rect); };
    // greedy: the most constrained point (smallest remaining free score) first, at the nearest free distance over all rays
    while (open.size) {
      let st = null;
      for (const id of open) { const s = byId.get(id); if (s && s.totalScore > EPS && (!st || s.totalScore < st.totalScore - EPS)) st = s; }
      if (!st) break;
      let bi = -1, br = Infinity;
      st.rays.forEach((ray, i) => { const f = ray.intervals[0]; if (f && f.start < br - EPS) { br = f.start; bi = i; } });
      if (bi < 0) { fallback.push(st.point.id); open.delete(st.point.id); continue; }
      const rect = rectAt(st.point, AA_RAYS[bi], br);
      put(st.point, AA_RAYS[bi], br, rect); open.delete(st.point.id);
      const g = { left: rect.left - 1, right: rect.right + 1, top: rect.top - 1, bottom: rect.bottom + 1 }, cx = (g.left + g.right) / 2, cy = (g.top + g.bottom) / 2, cr = Math.hypot(g.right - cx, g.bottom - cy);
      for (const id of open) { const s = byId.get(id); if (s && near(s, cx, cy, cr)) { block(s, g, true, cx, cy, cr); total(s); if (s.totalScore <= EPS) { fallback.push(id); open.delete(id); } } }
    }
    open.forEach(id => fallback.push(id));
    // no free position: least-bad of 64 rays x 3 distances (overlap with labels x10, with lines / reserved x5, out-of-bounds x5, + distance)
    fallback.forEach(id => {
      const st = byId.get(id); if (!st) return; const p = st.point, r0 = p.radius + 2, stepR = (128 - r0) / 2, reach = 128 + Math.hypot(p.labelWidth, p.labelHeight);
      const lines = segs.filter(sg => Math.hypot(sg.cx - p.anchorX, sg.cy - p.anchorY) <= reach + sg.radius).map(sg => sg.rect);
      let best = null, bc = Infinity;
      AA_RAYS.forEach(ray => { for (let k = 0; k < 3; k++) { const r = r0 + stepR * k, rect = rectAt(p, ray, r);
        const lab = boxes.reduce((a, b) => a + overlap(rect, b), 0), obs = lines.reduce((a, b) => a + overlap(rect, b), 0) + reserved.reduce((a, b) => a + overlap(rect, b), 0);
        const cost = 10 * lab + 5 * obs + 5 * (Math.max(0, -rect.left) + Math.max(0, -rect.top) + Math.max(0, rect.right - bounds.width) + Math.max(0, rect.bottom - bounds.height)) + r;
        if (!best || cost < bc) { bc = cost; best = { ray, r, rect }; } } });
      put(p, best.ray, best.r, best.rect);
    });
    return { placed };
  }
  // text width with the page font (AA measures with canvas measureText, weight 400, the label font size)
  const aaMeasure = (() => { const cache = new Map(); let ctx = null;
    return (text, size, weight = 400) => { const ff = getComputedStyle(document.body).fontFamily || 'sans-serif', key = `${weight}:${size}:${ff}:${text}`;
      if (cache.has(key)) return cache.get(key); ctx = ctx || document.createElement('canvas').getContext('2d');
      let w = text.length * size * 0.6; if (ctx) { ctx.font = `${weight} ${size}px ${ff}`; w = ctx.measureText(text).width; }
      cache.set(key, w); return w; }; })();

  /* ------------------------------------------------------------ teaser panel transitions (user 2026-11-24)
     every transition 0.25 s, ease power2.inOut; a new switch finishes the running ones; skipped for prefers-reduced-motion. */
  const TP_DUR = 250, TP_EASE = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const tpReduced = () => false;   // animations always on (user 2026-11-24: Windows 'animation effects off' set prefers-reduced-motion and hid them)
  let tpAnims = [];
  let clipSeq = 0;   // unique clipPath ids of the Cost charts
  function tpAnimate(step) {   // step(e) with eased progress e in [0, 1]; returns nothing; finished by tpFinish()
    if (tpReduced()) { step(1); return; }
    const a = { step, t0: performance.now(), done: false }; tpAnims.push(a);
    const tick = now => { if (a.done) return; const t = Math.min(1, (now - a.t0) / TP_DUR); a.step(TP_EASE(t));
      if (t < 1) requestAnimationFrame(tick); else { a.done = true; tpAnims = tpAnims.filter(x => x !== a); } };
    requestAnimationFrame(tick);
  }
  function tpFinish() { const as = tpAnims; tpAnims = []; as.forEach(a => { if (!a.done) { a.done = true; a.step(1); } }); }
  const lerp = (a, b, e) => a + (b - a) * e;

  // AA-style chart panel as a factory (user 2026-11-24): the teaser panel (#t-panel, ids tp-*) and the Base-models Cost chart of the
  // "Agentic vs. non-agentic" section (#an-panel, ids an-*) are two instances of the same code. cfg: p = id prefix, card = card id,
  // aspects = y-axis keys (null: Overall + five aspects), asp0 = default aspect, views / modes = tabs offered, xms = x metrics offered,
  // note = tab-row note override, refs = non-agentic reference rows drawn as horizontal lines ({name, geo, lay, vis}, null = n/a).
  // base-model release dates for the "Release date" x axis (user 2026-12-07); public release / GA dates, looked up 2026-12-07
  const RELDATE = { 'GPT-6 Astra': '2026-09-03', 'Claude Opus 5.5': '2026-09-22', 'Gemini 4 Argon': '2026-10-13', 'GLM 5.3 Flash': '2026-08-26',
    'Kimi K3.1 Pro': '2026-10-23', 'DeepSeek V4.1 Flash 1017': '2026-10-17', 'Qwen3.8 Flash': '2026-08-26', 'Qwen3.8 27B': '2026-08-14',
    'Gemma 4 31B': '2026-04-02', 'Gemini 4 Neon': '2026-11-18', 'GPT-6.2 Astra': '2026-11-17', 'GPT-6.2 Sol': '2026-11-17', 'Claude Fable 5.2': '2026-11-09' };
  function aaPanel(cfg) {
    const S = {}, P_ = cfg.p, $i = id => $('#' + P_ + '-' + id);
    function render(D) {
    tpFinish();   // a new switch finishes any running transition
    // Teaser chart panel, styled after artificialanalysis.ai (user request 2026-11-24; this panel only):
    // provider colours and logos as markers, "most attractive quadrant" shading, dotted Pareto line, horizontal dashed grid,
    // underline tabs + small toggle group, white tooltip card. Data and interactions as before.
    const AA = { grid: '#cccccc', tick: '#6B7280', quad: 'rgba(144,238,144,0.25)', quadEdge: 'rgba(144,238,144,0.4)',
      prov: { openai: '#1f1f1f', claude: '#cc785c', gemini: '#34A853', gemma: '#34A853', kimi: '#047AFE', qwen: '#ff7018', zai: '#1c7ff8', deepseek: '#2243e6' },
      cat: { Default: '#1f1f1f', Compute: '#7F4BF3', Organization: '#ff7018', Instructions: '#047AFE', Tools: '#34A853', Combination: '#cc785c' },
      pick: ['#0b57d0', '#ff7018', '#047AFE', '#34A853', '#cc785c', '#7F4BF3', '#1f1f1f', '#2243e6', '#e11d48', '#0891b2'] };  // radar fallback palette, cycled (no pick cap, user 2026-11-24)
    const provOf = m => LOGO(m).replace(/.*\/(\w+)\.png$/, '$1');
    const st = S.st || (S.st = { view: cfg.views[0], mode: cfg.modes[0], asp: cfg.asp0 || 'ov', xm: cfg.xm0 || cfg.xms[0],
      sel: { base: ['GPT-6.2 Astra (max)', 'Claude Fable 5.2 (xhigh)', 'Gemini 4 Argon (high)', 'Kimi K3.1 Pro (max)', 'Qwen3.8 27B (xhigh)'], harness: ['Default harness', 'Augmented harness'] } });
    const SEL0 = { base: ['GPT-6.2 Astra (max)', 'Claude Fable 5.2 (xhigh)', 'Gemini 4 Argon (high)', 'Kimi K3.1 Pro (max)', 'Qwen3.8 27B (xhigh)'], harness: ['Default harness', 'Augmented harness'] };   // best levels of the two strip models
    // the list does not distinguish thinking levels: one row per base model (its thinking levels are one connected line)
    st.show = st.show || {}; st.q = st.q || '';
    const AOPT = cfg.aspects ? ASP.filter(a => cfg.aspects.includes(a[0])) : [['ov', 'Overall', 'Overall'], ...ASP];
    const STRIP = ['Claude Opus 5.5 (xhigh)', 'GPT-6 Astra (high)'];
    const AUG = 'Ref. geo. + obj. builders + geo. check';
    const base = D.models.map(m => Object.assign({}, m, { id: `${m.model} (${m.effort})`, fam: m.model, logo: LOGO(m.model), color: AA.prov[provOf(m.model)],
      date: RELDATE[m.model] ? Date.parse(RELDATE[m.model]) : null }));
    // company (creator) of each vendor as AA names it in its selector, with AA's logo (src/img/logos/company/README.md)
    const COMPANY = { OpenAI: ['OpenAI', 'openai.svg'], Anthropic: ['Anthropic', 'anthropic.svg'], Google: ['Google', 'google.svg'],
      Moonshot: ['Kimi', 'kimi.jpg'], Alibaba: ['Alibaba', 'alibaba.svg'], DeepSeek: ['DeepSeek', 'deepseek.svg'], 'Z.ai': ['Z AI', 'zai.svg'] };
    const FAMS = [...new Map(base.map(r => [r.fam, { id: r.fam, vendor: r.vendor, logo: r.logo, color: r.color }])).values()];
    const hrows = D.components.filter(c => c.category !== 'Reference').map(c => Object.assign({}, c, {
      id: c.name.startsWith(AUG) ? 'Augmented harness' : c.name.startsWith('Keep improving') ? 'Keep improving' : c.name.startsWith('Best-of') ? 'Best-of-N' : c.name, cat: c.category, logo: LOGO('GPT'), color: AA.cat[c.category] }));
    const extra = [];
    D.teaser_radar.filter(r => !r.model.startsWith('GPT-6 Astra')).forEach(r => {
      const col = AA.prov[provOf(r.model)];
      extra.push(Object.assign({ id: `${r.model}, default`, ov: r.ov_default, logo: LOGO(r.model), color: col }, r.default));
      extra.push(Object.assign({ id: `${r.model}, augmented`, ov: r.ov_augmented, logo: LOGO(r.model), color: col }, r.augmented));
    });
    const card = $('#' + cfg.card);
    if (!card.dataset.built) {
      card.dataset.built = 1; card.classList.add('aa');
      card.innerHTML = `<div class="aa-tabs" id="${P_}-view"></div>
        <div class="aa-head"><div><h3 id="${P_}-title"></h3><div class="aa-sub" id="${P_}-cap"></div></div></div>
        <div class="aa-legend" id="${P_}-key"></div><div class="aa-chips" id="${P_}-chips"></div>
        <div class="tp-body"><div class="tp-main"><div class="tp-plot"><div class="aa-yax"><span class="aa-tg aa-tgv" id="${P_}-asp" role="group" aria-label="y axis">${AOPT.map(a => `<button data-v="${a[0]}">${a[2]}</button>`).join('')}</span></div><div class="chart" id="${P_}-chart"></div></div>
          <div class="aa-xax"><span class="aa-tg" id="${P_}-x" role="group" aria-label="x axis">${cfg.xms.map(v => `<button data-v="${v}">${{ usd: 'Cost', tok_m: 'Tokens', min: 'Time', date: 'Release date' }[v]}</button>`).join('')}</span></div><div id="${P_}-legend"></div></div><div class="aa-sel" id="${P_}-list"></div></div>`;
      { // legend + chips move into the chart column, so the selection list spans the whole card body below the tabs (user 2026-11-24)
        const m = card.querySelector('.tp-main'); m.prepend($i('chips')); m.prepend($i('key')); }
      const bind = (id, k) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st[k] = b.dataset.v; render(D); } });
      // view tabs with the Cost | Radar sub-control inline right after the active tab; each view keeps its own last mode
      $i('view').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.m) st.modes[st.view] = b.dataset.m; else st.view = b.dataset.v; render(D); });
      bind('#' + P_ + '-asp', 'asp'); bind('#' + P_ + '-x', 'xm');
    }
    st.xm = st.xm || cfg.xm0 || 'usd';
    // release date only for base models (harness setups share one model; user 2026-12-07): hidden in the Harnesses view
    if (st.view !== 'base' && st.xm === 'date') st.xm = 'usd';
    $('#' + P_ + '-x').querySelectorAll('button[data-v="date"]').forEach(b => (b.hidden = st.view !== 'base')); st.modes = st.modes || { base: st.mode || 'cost', harness: st.mode || 'cost' }; st.mode = st.modes[st.view];
    // transitions: which kind of change is this render?
    const prevVM = S.vm, viewChanged = !!prevVM && prevVM.view !== st.view, modeChanged = !!prevVM && !viewChanged && prevVM.mode !== st.mode;
    S.vm = { view: st.view, mode: st.mode }; S.xfade = viewChanged || modeChanged;
    const oldSub = viewChanged ? $('#' + P_ + '-view .aa-tab-sub') : null, oldSubW = oldSub ? oldSub.getBoundingClientRect().width : 0, oldSubClone = oldSub ? oldSub.cloneNode(true) : null;
    let ghost = null;
    if (S.xfade && !tpReduced()) {   // keep the old chart view in a layer on top and fade it out over the new one
      const main = card.querySelector('.tp-main'), bodyEl = card.querySelector('.tp-body');
      if (main && bodyEl) { const rb = bodyEl.getBoundingClientRect(), rm = main.getBoundingClientRect();
        ghost = main.cloneNode(true); ghost.removeAttribute('id'); ghost.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
        // freeze the copy before the re-render: same pixel boxes for every child and every svg, independent of the body's classes
        [...main.children].forEach((c, i) => { const cc = ghost.children[i], r = c.getBoundingClientRect(); if (!cc) return;
          Object.assign(cc.style, { position: 'absolute', left: (r.left - rm.left) + 'px', top: (r.top - rm.top) + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, display: r.width && r.height ? getComputedStyle(c).display : 'none' }); });
        const os = main.querySelectorAll('svg'), gs = ghost.querySelectorAll('svg');
        os.forEach((o, i) => { const r = o.getBoundingClientRect(), g = gs[i]; if (g) { g.setAttribute('width', r.width); g.setAttribute('height', r.height); g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; g.style.maxWidth = 'none'; } });
        ghost.classList.remove('tp-main');
        Object.assign(ghost.style, { position: 'absolute', left: (rm.left - rb.left) + 'px', top: (rm.top - rb.top) + 'px', width: rm.width + 'px', height: rm.height + 'px',
          margin: 0, pointerEvents: 'none', zIndex: 2, background: '#fff', overflow: 'hidden' });
        ghost.classList.add('tp-ghost'); bodyEl.appendChild(ghost); } }
    const noTabs = cfg.views.length < 2 && cfg.modes.length < 2;   // no tabs: no tab row, the note sits above the legend (user 2026-11-24)
    const oneView = cfg.views.length < 2;   // one view: no view tabs; with several modes the modes are the tabs (harness-study panel)
    $i('view').style.display = noTabs ? 'none' : '';
    if (oneView && !noTabs) $i('view').innerHTML = cfg.modes.map(m => `<span class="aa-tabgrp"><button data-m="${m}" class="aa-tab${m === st.mode ? ' on' : ''}" aria-current="${m === st.mode}">${{ cost: 'Cost', radar: 'Radar' }[m]}</button></span>`).join('');
    else $i('view').innerHTML = (cfg.views.length < 2 && cfg.modes.length < 2 ? [] : [['base', 'Base models'], ['harness', 'Harnesses']].filter(v => cfg.views.includes(v[0]))).map(([v, l]) =>
      `<span class="aa-tabgrp"><button data-v="${v}" class="aa-tab${v === st.view ? ' on' : ''}" aria-current="${v === st.view}">${l}</button>` + (v === st.view
        ? `<span class="aa-tg aa-tab-sub" role="group" aria-label="chart">${[['cost', 'Cost'], ['radar', 'Radar']].map(([m, ml]) =>
            `<button data-m="${m}" class="${m === st.mode ? 'on' : ''}">${ml}</button>`).join('')}</span>` : '') + '</span>').join('') +
      // setting note at the right end of the tab row; replaces the card title and subtitle (user 2026-11-24)
      `<span class="aa-tabnote">${cfg.note ? cfg.note : st.view === 'base' ? '20 scenes · default Codex harness' : '8 scenes · GPT-6 Astra (high)'}</span>`;
    if (viewChanged && !tpReduced()) {   // Cost | Radar collapses behind the old tab and expands behind the new one; the tabs slide with it
      const newSub = $('#' + P_ + '-view .aa-tab-sub'), oldBtn = $(`#${P_}-view .aa-tab[data-v="${prevVM.view}"]`);
      if (newSub) { const w = newSub.getBoundingClientRect().width; newSub.style.overflow = 'hidden';
        tpAnimate(e => { newSub.style.width = e >= 1 ? '' : lerp(0, w, e) + 'px'; newSub.style.opacity = e >= 1 ? '' : e; if (e >= 1) newSub.style.overflow = ''; }); }
      if (oldBtn && oldSubClone) { oldSubClone.classList.add('tp-sub-ghost'); Object.assign(oldSubClone.style, { overflow: 'hidden', pointerEvents: 'none', width: oldSubW + 'px' });
        oldBtn.after(oldSubClone);
        tpAnimate(e => { oldSubClone.style.width = lerp(oldSubW, 0, e) + 'px'; oldSubClone.style.opacity = 1 - e; if (e >= 1) oldSubClone.remove(); }); }
    }
    [['#' + P_ + '-asp', st.asp], ['#' + P_ + '-x', st.xm]].forEach(([id, v]) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)));
    card.querySelector('.aa-yax').style.display = st.mode === 'cost' ? '' : 'none';
    card.querySelector('.aa-xax').style.display = st.mode === 'cost' && cfg.xms.length > 1 ? '' : 'none';   // a single x metric: no selector, the axis title names it
    // x metrics: cost (USD) / tokens (millions) / wall-clock minutes per scene; log scale for all three (minutes span 1 to 303)
    const XM = { usd: { n: 'Cost', t: 'Cost per Scene (USD, Log Scale)', c: 'Cost (USD, API list price) per scene', f: v => '$' + (v < 1 ? v.toFixed(1) : v), tt: v => '$' + v.toFixed(v < 10 ? 2 : 1) },
      tok_m: { n: 'Tokens', t: 'Tokens per Scene (Millions, Log Scale)', c: 'Tokens (input + output, millions) per scene', f: v => (v < 1 ? v.toFixed(1) : v) + 'M', tt: v => v.toFixed(v < 10 ? 2 : 1) + 'M' },
      min: { n: 'Time', t: 'Wall-Clock Time per Scene (Minutes, Log Scale)', c: 'Wall-clock minutes per scene', f: v => (v < 1 ? v.toFixed(1) : v) + ' min', tt: v => v.toFixed(v < 10 ? 1 : 0) + ' min' },
      // model release date (user 2026-12-07, Agentic vs. non-agentic): linear time axis, month ticks
      date: { n: 'Release date', t: 'Model Release Date', c: 'Release date of the base model', lin: true,
        f: v => new Date(v).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
        tt: v => new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) } };
    const xmd = XM[st.xm];
    const chart = $i('chart'), legend = $i('legend'), chips = $i('chips'), key = $i('key');
    chart.innerHTML = ''; legend.innerHTML = ''; chips.innerHTML = ''; key.innerHTML = '';
    const body = card.querySelector('.tp-body'); body.classList.toggle('radar', st.mode === 'radar'); S.hover = () => {};
    const asp = AOPT.find(a => a[0] === st.asp);
    const dot = (c, t) => `<span class="aa-k"><svg width="8" height="8" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="${c}"/></svg>${t}</span>`;
    const REFC = '#5f6368';   // non-agentic reference lines: neutral dark grey, dashed (Pareto line is black dotted)
    const quadKey = `<span class="aa-k"><svg width="20" height="8" viewBox="0 0 20 8"><line x1="1.25" y1="4" x2="18.75" y2="4" stroke="black" stroke-width="2.5" stroke-dasharray="0.1 5.6" stroke-linecap="round"/></svg>Pareto line</span>`;
    if (st.mode === 'cost') {
      const sc = st.view === 'base' ? '20 real scenes, default harness' : 'GPT-6 Astra (high), 8 real scenes';
      $i('title').textContent = `${asp[1]} vs. ${xmd.lin ? xmd.n : (xmd.n === 'Time' ? 'Time' : xmd.n) + ' per Scene'}, by ${st.view === 'base' ? 'Base Model' : 'Harness'}`;
      $i('cap').textContent = (st.view === 'base' ? 'All thinking levels of each base model' : 'Default harness, 21 components and 3 combinations') + ` · ${asp[1]} score · ${xmd.c} · ${sc}`;
      // legend as in AA's GraphContentCard: quadrant + Pareto line, then one entry per creator (here: provider / harness category)
      const groups = st.view === 'base' ? [...new Map(base.map(b => [b.vendor, b.color])).entries()] : Object.entries(AA.cat);
      const refKey = cfg.refs ? `<span class="aa-k"><svg width="20" height="8" viewBox="0 0 20 8"><line x1="0" y1="4" x2="20" y2="4" stroke="${REFC}" stroke-width="1.5" stroke-dasharray="5 3"/></svg>Non-agentic</span>` : '';
      key.innerHTML = (oneView && cfg.note ? `<div class="aa-keynote">${cfg.note}</div>` : '') + `<div class="aa-legend-row">${cfg.noPareto ? '' : quadKey}${refKey}${groups.map(([n, c]) => `<span class="aa-li2" data-g="${n}">${dot(c, st.view === 'base' && COMPANY[n] ? COMPANY[n][0] : n)}</span>`).join('')}</div>`;
      const all = st.view === 'base' ? base : hrows, rowsL = st.view === 'base' ? FAMS : hrows;
      // Base models: the shown set holds thinking-level setups (config ids); Harnesses: setup ids. Default: everything shown.
      if (!st.show[st.view]) st.show[st.view] = st.view === 'base' ? show0() : new Set(hrows.map(r => r.id));
      if (!st.refHide) st.refHide = refHide0();
      const shown = st.show[st.view];
      // harness scaling lines (keep improving rounds, best-of-N): intermediate steps from the supplement figure data; the last step
      // is the Tab. 4 row, step 1 sits on the default harness. Tokens / time per step: run-log data (see build_data.py).
      let cpts = [];
      if (st.view === 'harness') {   // cost, tokens and time per step (tokens / time: run-log data, see build_data.py)
        D.harness_curves.forEach(c => { const end = hrows.find(h => h.name === c.name); if (!end) return;
          end.line = c.label; end.stepTxt = `${c.step} ${c.points[c.points.length - 1].step}`;
          c.points.slice(0, -1).forEach(q => cpts.push(Object.assign({}, q, { id: `${c.label}, ${c.step.toLowerCase()} ${q.step}`, line: c.label, endId: end.id,
            stepTxt: `${c.step} ${q.step}`, small: true, color: end.color, cat: end.cat }))); });
      } else hrows.forEach(h => { delete h.line; delete h.stepTxt; });
      scatter(all.filter(r => shown.has(r.id)).concat(cpts.filter(q => shown.has(q.endId))), all.concat(cpts));   // Pareto line and axes from ALL setups of the view
      list(rowsL, 'cost');
    } else {
      const pool = st.view === 'base' ? base : hrows;  // Harnesses radar: GPT-6 Astra (high) setups only, no other base models (user 2026-11-24)
      $i('title').textContent = st.view === 'base' ? 'Five Aspects by Base Model' : 'Five Aspects by Harness';
      $i('cap').textContent = (st.view === 'base' ? 'Default harness, 20 real scenes' : 'GPT-6 Astra (high) unless named, 8 real scenes') + '';
      // base models: the selection holds exact thinking-level setups; clicking a model picks its best-Overall level
      radar(st.sel[st.view].map(id => pool.find(r => r.id === id)).filter(Boolean));
      if (oneView && cfg.note) legend.insertAdjacentHTML('afterbegin', `<div class="aa-keynote">${cfg.note}</div>`);
      list(st.view === 'base' ? FAMS : pool, 'radar');
    }
    if (ghost) {   // cross-fade: old view out, new view in
      const main = card.querySelector('.tp-main');
      tpAnimate(e => { ghost.style.opacity = 1 - e; if (main) main.style.opacity = e >= 1 ? '' : e; if (e >= 1) ghost.remove(); });
    }

    // non-agentic reference lines in the selection list (user 2026-12-07): two groups, point cloud and 3DGS; default all shown
    // per-panel defaults (user 2026-12-07, Agentic vs. non-agentic): cfg.show0 = base-model families shown at first / on Reset,
    // cfg.refs0 = reference lines shown at first / on Reset; without them everything is shown
    function show0() {   // cfg.show0: family names, or 'closed-top' = closed models at their highest thinking level (last row of a family)
      if (cfg.show0 === 'closed-top') return new Set([...new Map(base.filter(r => r.tier === 'closed').map(r => [r.fam, r.id])).values()]);
      return new Set(base.filter(r => !cfg.show0 || cfg.show0.includes(r.fam)).map(r => r.id)); }
    function refHide0() { return new Set((cfg.refs || []).filter(r => cfg.refs0 && !cfg.refs0.includes(r.name)).map(r => r.name)); }
    function refOn(n) { return !st.refHide || !st.refHide.has(n); }
    function refGroup(r) { return /point cloud|π³X/.test(r.name) ? 'Non-agentic · point cloud' : 'Non-agentic · 3DGS'; }   // a declaration: list() runs before this line
    function list(pool, mode) {
      // AA "N of M" selector (bundle modules 908653 / 544573 / 148579): search field (h 32, #f1f2f4, 12 px, search icon,
      // "Search..."), rows "py-1 px-2 rounded 14 px" with a 16 px logo, selected rows medium weight and a purple dot on the right,
      // nested rows under a group with a 1 px #f5f5f5 guide line, footer "Clear" / "Select all" / "Reset (to default)" (h 32).
      // Here it is an always-open column on desktop and a collapsed dropdown on phones; rows carry checkbox semantics.
      const host = $i('list'); const radarMode = mode === 'radar';
      const on = radarMode ? new Set(st.sel[st.view]) : st.show[st.view];
      const isBase = st.view === 'base';
      const levels = fam => base.filter(r => r.fam === fam);                 // thinking levels of a model, table order
      const bestLevel = fam => levels(fam).reduce((a, b) => (b.ov > a.ov ? b : a));
      const nOn = r => r.ref ? (refOn(r.id) ? 1 : 0) : isBase ? levels(r.id).filter(l => on.has(l.id)).length : (on.has(r.id) ? 1 : 0);
      const nAll = r => r.ref ? 1 : isBase ? levels(r.id).length : 1;
      const gname = r => r.ref ? refGroup({ name: r.id }) : st.view === 'base' ? r.vendor : (r.cat || 'Other base models, augmented harness');
      const gshow = g => st.view === 'base' ? (COMPANY[g] || [g])[0] : g;   // AA's creator name for the group header
      const groups = []; pool.forEach(r => { let g = groups.find(x => x[0] === gname(r)); if (!g) groups.push(g = [gname(r), []]); g[1].push(r); });
      const withRefs = !!cfg.refs && !radarMode && isBase; st.refHide = st.refHide || refHide0();
      if (withRefs) cfg.refs.forEach(r => { const gn = refGroup(r); let g = groups.find(x => x[0] === gn); if (!g) groups.push(g = [gn, []]); g[1].push({ id: r.name, ref: true }); });
      const isRefG = g => withRefs && g.startsWith('Non-agentic');
      const q = st.q.trim().toLowerCase(), match = r => !q || (r.id + ' ' + gname(r) + ' ' + gshow(gname(r))).toLowerCase().includes(q);
      const unit = st.view === 'base' ? 'models' : 'setups';
      const label = radarMode ? `${on.size} of ${pool.reduce((n, r) => n + nAll(r), 0)} selected` : isBase ? `${pool.filter(r => nOn(r) > 0).length} of ${pool.length} ${unit}` : `${on.size} of ${pool.length} ${unit}`;
      const open = host.classList.contains('open');
      // keep the list's scroll position across re-renders, separately per view and mode (user 2026-11-24)
      st.scroll = st.scroll || {}; const skey = `${st.view}:${mode}`, oldList = host.querySelector('.aa-sel-list');
      if (oldList && host.dataset.skey) st.scroll[host.dataset.skey] = oldList.scrollTop;
      const hadFocus = document.activeElement && document.activeElement.matches && document.activeElement.matches('#' + P_ + '-list input');
      // transitions (user 2026-11-24): a different list (view / mode) cross-fades from a frozen copy of the old one; a toggle in
      // the same list only transitions the colours of the rows / dots that changed
      const sameList = host.dataset.skey === skey, oldPop = host.querySelector('.aa-sel-pop');
      const oldCol = new Map();
      if (sameList && oldPop) host.querySelectorAll('[data-id], [data-g], [data-cfg]').forEach(n => {
        const key = (n.dataset.id ? 'i:' + n.dataset.id : n.dataset.g ? 'g:' + n.dataset.g : 'c:' + n.dataset.cfg), dotEl = n.matches('[data-cfg]') ? n.querySelector('.aa-lvd') : n.querySelector(':scope > i');
        oldCol.set(key, { color: getComputedStyle(n).color, dot: dotEl ? getComputedStyle(dotEl).backgroundColor : null, dotOut: dotEl ? getComputedStyle(dotEl).outlineColor : null }); });
      let listGhost = null;
      if (!sameList && oldPop && host.dataset.skey) {
        const bodyEl = host.closest('.tp-body'), rb = bodyEl.getBoundingClientRect(), rh = host.getBoundingClientRect();
        listGhost = host.cloneNode(true); listGhost.removeAttribute('id');
        Object.assign(listGhost.style, { position: 'absolute', left: (rh.left - rb.left) + 'px', top: (rh.top - rb.top) + 'px', width: rh.width + 'px', height: rh.height + 'px',
          margin: 0, pointerEvents: 'none', zIndex: 3, background: '#fff', overflow: 'hidden' });
        const ol = oldPop.querySelector('.aa-sel-list'), gl = listGhost.querySelector('.aa-sel-list'), op = listGhost.querySelector('.aa-sel-pop');
        if (op) { op.style.height = oldPop.getBoundingClientRect().height + 'px'; }
        bodyEl.appendChild(listGhost); if (ol && gl) gl.scrollTop = ol.scrollTop;
      }
      host.innerHTML = `<button class="aa-sel-btn" type="button" aria-expanded="${open}">${label}<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="aa-sel-pop">
          <div class="aa-sel-head"><b>${label}</b>${radarMode ? `` : ''}</div>
          <div class="aa-sel-search"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><input type="search" placeholder="Search..." value="${st.q.replace(/"/g, '&quot;')}" aria-label="Search setups"></div>
          <div class="aa-sel-list" role="listbox" aria-multiselectable="true">${groups.map(([g, rs]) => {
            const vis = rs.filter(match); if (!vis.length) return '';
            const n = rs.filter(r => nOn(r) > 0).length;
            return `<div class="aa-sel-g" role="checkbox" aria-checked="${n === rs.length ? 'true' : n ? 'mixed' : 'false'}" data-g="${g}">${st.view === 'base' && COMPANY[g] ? `<img src="img/logos/company/${COMPANY[g][1]}" alt="">` : ''}<span class="aa-nm${n === rs.length ? ' all' : ''}">${gshow(g)}</span><em>${n}/${rs.length}</em>${radarMode ? '' : `<i class="${n === rs.length ? 'all' : n ? 'some' : ''}"></i>`}</div>` +
              vis.map(r => { const k2 = nOn(r), all2 = nAll(r), dotc = k2 === all2 ? 'all' : k2 ? 'some' : '';
                const lv = isBase && !r.ref ? `<div class="aa-lv">${levels(r.id).map(l => `<button type="button" class="aa-lvb${on.has(l.id) ? ' on' : ''}" data-cfg="${l.id}" aria-pressed="${on.has(l.id)}">${l.effort}<i class="aa-lvd" aria-hidden="true"></i></button>`).join('')}</div>` : '';
                return `<div class="aa-sel-i${k2 ? ' on' : ''}${isBase ? ' aa-sel-m' : ''}" role="checkbox" aria-checked="${k2 === all2 ? 'true' : k2 ? 'mixed' : 'false'}" tabindex="0" data-id="${r.id}"${r.ref ? ' data-ref="1"' : ''}>${isBase && !r.ref ? `<img src="${r.logo}" alt="">` : ''}<span><span class="aa-nm">${r.id}</span>${lv}</span><i class="${dotc}"></i></div>`; }).join('');
          }).join('') || '<div class="aa-sel-empty">No setups found.</div>'}</div>
          <div class="aa-sel-foot"><div><button type="button" data-a="clear">Clear ✕</button><button type="button" data-a="all">Select all ✓</button></div><button type="button" data-a="reset">Reset (to default)</button></div>
        </div>`;
      host.dataset.skey = skey;
      if (listGhost) { const lg = listGhost;
        tpAnimate(e => { lg.style.opacity = 1 - e; host.style.opacity = e >= 1 ? '' : e; if (e >= 1) lg.remove(); }); }
      else if (oldCol.size && !tpReduced()) host.querySelectorAll('[data-id], [data-g], [data-cfg]').forEach(n => {
        const key = (n.dataset.id ? 'i:' + n.dataset.id : n.dataset.g ? 'g:' + n.dataset.g : 'c:' + n.dataset.cfg), o = oldCol.get(key); if (!o) return;
        const dotEl = n.matches('[data-cfg]') ? n.querySelector('.aa-lvd') : n.querySelector(':scope > i');
        const c = getComputedStyle(n).color; if (c !== o.color) n.animate([{ color: o.color }, { color: c }], { duration: TP_DUR, easing: 'ease-in-out' });
        if (dotEl && o.dot) { const cs = getComputedStyle(dotEl);
          if (cs.backgroundColor !== o.dot || cs.outlineColor !== o.dotOut) dotEl.animate([{ backgroundColor: o.dot, outlineColor: o.dotOut }, { backgroundColor: cs.backgroundColor, outlineColor: cs.outlineColor }], { duration: TP_DUR, easing: 'ease-in-out' }); } });
      const newList = host.querySelector('.aa-sel-list');
      newList.scrollTop = st.scroll[skey] || 0;
      newList.addEventListener('scroll', () => { st.scroll[skey] = newList.scrollTop; }, { passive: true });
      if (hadFocus) { const i2 = host.querySelector('input'); i2.focus(); i2.setSelectionRange(i2.value.length, i2.value.length); }
      const redraw = () => render(D);
      host.querySelector('.aa-sel-btn').onclick = () => { host.classList.toggle('open'); host.querySelector('.aa-sel-btn').setAttribute('aria-expanded', host.classList.contains('open')); };
      const inp = host.querySelector('input');
      inp.oninput = () => { st.q = inp.value; redraw(); const i2 = $('#' + P_ + '-list input'); i2.focus(); i2.setSelectionRange(i2.value.length, i2.value.length); };
      const pick = id => { const a = st.sel[st.view]; if (a.includes(id)) a.splice(a.indexOf(id), 1); else a.push(id); };  // radar: no cap (user 2026-11-24)
      const toggle = id => {   // a list row: a harness setup, or a whole base model
        if (withRefs && cfg.refs.some(r => r.name === id)) { st.refHide.has(id) ? st.refHide.delete(id) : st.refHide.add(id); redraw(); return; }
        if (isBase) {
          if (radarMode) { const a = st.sel.base, lv = levels(id), allOn = lv.every(l => a.includes(l.id));   // same as cost: toggle all levels (user 2026-11-24)
            lv.forEach(l => { const i = a.indexOf(l.id); if (allOn) { if (i >= 0) a.splice(i, 1); } else if (i < 0) a.push(l.id); }); }
          else { const lv = levels(id), allOn = lv.every(l => on.has(l.id)); lv.forEach(l => allOn ? on.delete(l.id) : on.add(l.id)); }
        } else if (radarMode) pick(id); else { if (on.has(id)) on.delete(id); else on.add(id); }
        redraw();
      };
      const toggleLevel = id => { if (radarMode) pick(id); else { if (on.has(id)) on.delete(id); else on.add(id); } redraw(); };
      host.querySelectorAll('.aa-sel-i').forEach(it => {
        it.onclick = () => toggle(it.dataset.id);
        it.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(it.dataset.id); } };
        if (!it.dataset.ref) { it.onmouseenter = () => S.hover(it.dataset.id); it.onmouseleave = () => S.hover(null); }
      });
      host.querySelectorAll('.aa-lvb').forEach(b => {   // a single thinking level
        b.onclick = e => { e.stopPropagation(); toggleLevel(b.dataset.cfg); };
        b.onmouseenter = e => { e.stopPropagation(); S.hover(b.dataset.cfg, true); };
        b.onmouseleave = () => S.hover(b.closest('.aa-sel-i').dataset.id);
      });
      host.querySelectorAll('.aa-sel-g').forEach(gh => gh.onclick = () => {   // group: select all / clear all
        const rs = groups.find(x => x[0] === gh.dataset.g)[1];
        if (isRefG(gh.dataset.g)) { const allOn = rs.every(r => refOn(r.id)); rs.forEach(r => allOn ? st.refHide.add(r.id) : st.refHide.delete(r.id)); redraw(); return; }
        if (isBase) { const ids = rs.flatMap(r => levels(r.id).map(l => l.id));   // radar = cost: a company toggles all levels
          const allOn = ids.every(i => on.has(i));
          if (radarMode) { const a = st.sel.base; if (allOn) ids.forEach(i => a.splice(a.indexOf(i), 1)); else ids.filter(i => !a.includes(i)).forEach(pick); }
          else ids.forEach(i => allOn ? on.delete(i) : on.add(i));
          redraw(); return; }
        const allOn = rs.every(r => on.has(r.id));
        if (radarMode) { const a = st.sel[st.view]; rs.forEach(r => { const i = a.indexOf(r.id); if (allOn && i >= 0) a.splice(i, 1); });
          if (!allOn) rs.filter(r => !a.includes(r.id)).forEach(r => { a.push(r.id); }); }
        else rs.forEach(r => allOn ? on.delete(r.id) : on.add(r.id));
        redraw();
      });
      host.querySelector('[data-a="clear"]').onclick = () => { if (radarMode) st.sel[st.view].length = 0; else on.clear(); if (withRefs) cfg.refs.forEach(r => st.refHide.add(r.name)); redraw(); };
      const sa = host.querySelector('[data-a="all"]'); if (sa) sa.onclick = () => { const ids = (isBase ? base : pool).map(r => r.id);
        if (radarMode) { const a = st.sel[st.view]; ids.filter(i => !a.includes(i)).forEach(i => a.push(i)); } else ids.forEach(i => on.add(i)); if (withRefs) st.refHide.clear(); redraw(); };
      host.querySelector('[data-a="reset"]').onclick = () => { st.q = '';
        if (radarMode) st.sel[st.view] = SEL0[st.view].slice(); else st.show[st.view] = isBase ? show0() : new Set(pool.map(r => r.id)); if (withRefs) st.refHide = refHide0(); redraw(); };
    }

    function scatter(rows, allRows) {
      const xm = st.xm;
      // AA HomeIntelligenceVsCostPerTaskByReleaseScatterChart / ScatterChart (bundle modules 228560, 565631, 776960, 545476):
      // circles r 4.5 in the creator colour, no stroke; variants of one release joined by a 1.5 px line in the creator colour;
      // only the best variant of a release is labelled (release name), 11 px weight 400 rgba(0,0,0,.75) with a white halo and a
      // leader line rgba(0,0,0,.2) when moved; hover = nearest point within 40 px, its release group stays, the rest at opacity .25;
      // quadrants = halves of the plot area (top-left rgb(144,238,144) / bottom-right rgb(235,235,235), opacity .25);
      // Pareto line rgba(0,0,0,.75) 2.5 dash 0.1 6; no grid; no axis line; ticks 11 px with 4 px tick marks; axis titles 13 px black.
      const k = st.asp, W = width(chart), small = W < 560, H = availH() || 468, P = { l: 62, r: 12, t: 8, b: 48 };
      const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'aa-svg' }, chart);
      // axes follow what is shown (user 2026-12-07, all Cost charts): the setups ticked in the list and the shown reference lines;
      // nothing ticked -> all setups. The Pareto line is still computed from all setups and clipped to the plot area.
      const dom = rows.length ? rows : allRows;
      const xs = dom.map(r => r[xm]).filter(v => v != null), lin = !!xmd.lin;
      const lx0 = lin ? 0 : Math.floor(Math.log10(Math.min(...xs))), lx1 = lin ? 1 : Math.max(lx0 + 1, Math.ceil(Math.log10(Math.max(...xs))));
      // linear (release date): range = shown dates padded by 8% (at least 15 days) on each side
      const DAY = 864e5, xpad = lin ? Math.max(15 * DAY, (Math.max(...xs) - Math.min(...xs)) * 0.08) : 0;
      const xa = lin ? Math.min(...xs) - xpad : 0, xb = lin ? Math.max(...xs) + xpad : 1;
      const X = lin ? v => P.l + (v - xa) / (xb - xa) * (W - P.l - P.r) : v => P.l + (Math.log10(v) - lx0) / (lx1 - lx0) * (W - P.l - P.r);
      const refs = (cfg.refs || []).filter(r => r[k] != null && refOn(r.name)), ys = (rows.length || !refs.length ? dom : []).map(r => r[k]).concat(refs.map(r => r[k])); const y0 = Math.max(0, Math.floor(Math.min(...ys) * 20 - 0.5) / 20), y1 = Math.min(1, Math.ceil(Math.max(...ys) * 20 + 0.5) / 20);
      const Y = v => P.t + (1 - (v - y0) / (y1 - y0)) * (H - P.t - P.b);
      const pw = W - P.l - P.r, ph = H - P.t - P.b;
      // transition from the previous Cost chart of the same view: every element starts where the previous scales put the same data
      const prev = S.sc && S.sc.view === st.view && !S.xfade ? S.sc : null;
      S.sc = { view: st.view, xm, k, X, Y, ids: new Set(rows.map(r => r.id)), yt: [], xt: [] };
      const oldXY = r => prev ? [prev.X(r[prev.xm]), prev.Y(r[prev.k])] : [X(r[xm]), Y(r[k])];
      const moving = !!prev && (prev.xm !== xm || prev.k !== k || prev.X(1) !== X(1) || prev.Y(0.5) !== Y(0.5));   // incl. axes rescaled by the list (user 2026-12-07)
      const tickGroup = (axis, v, isNew) => {   // a tick (grid line, tick mark, label) in a group that moves along its axis
        const g = el('g', {}, svg); const nowP = axis === 'y' ? Y(v) : X(v); const was = prev ? (axis === 'y' ? prev.Y(v) : prev.X(v)) : nowP;
        const inOld = prev && (axis === 'y' ? prev.yt : prev.xt).some(u => Math.abs(u - v) < 1e-9);
        if (moving && isFinite(was)) { const d0 = was - nowP;
          tpAnimate(e => { const dd = lerp(d0, 0, e); g.setAttribute('transform', axis === 'y' ? `translate(0 ${dd})` : `translate(${dd} 0)`);
            g.setAttribute('opacity', isNew ? (inOld ? 1 : e) : 1 - e); if (!isNew && e >= 1) g.remove(); }); }
        return g;
      };
      { // centre the axis selectors on the plot area (user 2026-11-24): x toggle under the plot span, y toggle beside the plot height
        const card = chart.closest('.tp-main'), xax = card && card.querySelector('.aa-xax'), yax = card && card.querySelector('.aa-yax');
        if (xax) { const off = chart.getBoundingClientRect().left - card.getBoundingClientRect().left; xax.style.paddingLeft = Math.max(0, off + P.l - P.r) + 'px'; }
        // legend row centred on the plot area's x span like the x selector (user 2026-11-24); phones: centred on the chart width
        const lrow = key.querySelector('.aa-legend-row');
        if (lrow) { const off = chart.getBoundingClientRect().left - card.getBoundingClientRect().left;
          lrow.style.justifyContent = 'center'; lrow.style.paddingLeft = innerWidth <= 760 ? '0px' : Math.max(0, off + P.l - P.r) + 'px'; }
        if (yax) { yax.style.paddingTop = P.t + 'px'; yax.style.paddingBottom = P.b + 'px'; }
      }
      // (quadrant shading removed, user 2026-11-24) 
      // (quadrant shading removed, user 2026-11-24) 
      const step = (y1 - y0) > 0.45 ? 0.1 : 0.05;
      const yTick = (v, isNew, fmt) => { const g = tickGroup('y', v, isNew); const yy = isNew ? Y(v) : Y(v);
        el('line', { x1: P.l, x2: W - P.r, y1: yy, y2: yy, stroke: '#e5e5e5', 'stroke-dasharray': '2 4' }, g);
        el('line', { x1: P.l - 4, x2: P.l, y1: yy, y2: yy, stroke: '#666' }, g);
        txt(g, P.l - 10, yy + 4, fmt, { 'text-anchor': 'end', class: 'aa-tick' }); };
      const xTick = (v, isNew, fmt) => { const g = tickGroup('x', v, isNew);
        el('line', { x1: X(v), x2: X(v), y1: P.t, y2: H - P.b, stroke: '#e5e5e5', 'stroke-dasharray': '2 4' }, g);
        el('line', { x1: X(v), x2: X(v), y1: H - P.b, y2: H - P.b + 4, stroke: '#666' }, g);
        txt(g, X(v), H - P.b + 18, fmt, { 'text-anchor': 'middle', class: 'aa-tick' }); };
      for (let v = Math.ceil(y0 / step - 1e-9) * step; v <= y1 + 1e-9; v += step) { yTick(v, true, v.toFixed(step < 0.1 ? 2 : 1)); S.sc.yt.push(v); }
      if (lin) {   // month ticks (1st of the month, UTC), every 1, 2 or 3 months so that at most ~7 labels fit
        const d0 = new Date(xa), m0 = d0.getUTCFullYear() * 12 + d0.getUTCMonth() + 1, d1 = new Date(xb), m1 = d1.getUTCFullYear() * 12 + d1.getUTCMonth();
        const mstep = [1, 2, 3, 6].find(s => (m1 - m0) / s <= (small ? 4 : 7)) || 12;
        for (let m = Math.ceil(m0 / mstep) * mstep; m <= m1; m += mstep) { const v = Date.UTC(Math.floor(m / 12), m % 12, 1); xTick(v, true, xmd.f(v)); S.sc.xt.push(v); }
      } else for (let e = lx0; e <= lx1; e++) { const v = Math.pow(10, e); xTick(v, true, xmd.f(v)); S.sc.xt.push(v); }
      if (moving) {   // the previous ticks that are not in the new set move with the scale change and fade out
        prev.yt.filter(u => !S.sc.yt.some(v => Math.abs(u - v) < 1e-9)).forEach(u => yTick(u, false, u.toFixed(prev.ys < 0.1 ? 2 : 1)));
        if (prev.xm === xm) prev.xt.filter(u => !S.sc.xt.some(v => Math.abs(u - v) < 1e-9)).forEach(u => xTick(u, false, xmd.f(u)));
      }
      S.sc.ys = step;
      const xTitle = txt(svg, P.l + pw / 2, H - 6, xmd.t, { 'text-anchor': 'middle', class: 'aa-axis' });
      // y-axis title (user 2026-11-24): rotated, between the aspect buttons and the tick numbers, follows the selected aspect
      const yTitle = txt(svg, 14, P.t + ph / 2, `${asp[1]} score`, { 'text-anchor': 'middle', class: 'aa-axis', transform: `rotate(-90 14 ${P.t + ph / 2})` });
      S.sc.xTitle = xmd.t; S.sc.yTitle = `${asp[1]} score`;
      if (moving) [[xTitle, prev.xTitle], [yTitle, prev.yTitle]].forEach(([node, oldT]) => {   // titles cross-fade old -> new
        if (!oldT || oldT === node.textContent) return;
        const o = node.cloneNode(false); o.textContent = oldT; node.after(o);
        tpAnimate(e => { o.setAttribute('opacity', 1 - e); node.setAttribute('opacity', e >= 1 ? '' : e); if (e >= 1) o.remove(); }); });
      if (!rows.length) txt(svg, W - P.r - 4, P.t + 12, 'No setups selected in the list', { 'text-anchor': 'end', class: 'aa-tick' });
      el('line', { x1: P.l, x2: W - P.r, y1: H - P.b, y2: H - P.b, stroke: '#ccc' }, svg);
      el('line', { x1: P.l, x2: P.l, y1: P.t, y2: H - P.b, stroke: '#ccc' }, svg);
      // fixed Pareto line: computed from all setups of the view for this aspect; hiding setups in the list does not move it
      // same x: highest first, so no vertical step up (user 2026-12-07)
      const pts = allRows.slice().sort((a, b) => a[xm] - b[xm] || b[k] - a[k]); const front = []; let best = -1;
      for (const r of pts) if (r[k] > best) { front.push(r); best = r[k]; }
      const refG = el('g', { 'pointer-events': 'none' }, svg), lines = el('g', {}, svg), dots = el('g', {}, svg), labs = el('g', { 'pointer-events': 'none' }, svg);
      const refObs = [], refRes = [], refEls = [];
      S.sc.refY = new Map();
      refs.forEach(r => {   // a horizontal line at the reference's score for this aspect; moves with the aspect change, new ones fade in
        const y = Y(r[k]), g = el('g', {}, refG); S.sc.refY.set(r.name, y);
        el('line', { x1: P.l, x2: W - P.r, y1: y, y2: y, stroke: REFC, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }, g);
        const rfs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--f-cap')) || 14, lw = aaMeasure(r.name, rfs);
        // label at the left end (user 2026-11-24); with all non-agentic methods (user 2026-12-07) a label whose line is too close
        // to an earlier label's line moves right, past that label
        let lx = P.l + 4;
        for (let moved = true; moved;) { moved = false;
          for (const o of refEls) if (Math.abs(o.y - y) < rfs + 2 && lx < o.x1 + 14 && lx + lw > o.x0 - 14) { lx = o.x1 + 18; moved = true; } }
        txt(g, lx, y - 5, r.name, { class: 'aa-lbl aa-ref', 'text-anchor': 'start', fill: REFC });
        refObs.push({ points: [{ x: 0, y: y - P.t }, { x: pw, y: y - P.t }], strokeWidth: 1.5 });
        refRes.push({ x: lx - P.l, y: y - P.t - 5 - rfs, width: lw, height: rfs + 1 });
        refEls.push({ r, g, y, x0: lx, x1: lx + lw, ly0: y - 5 - rfs, ly1: y - 3 });
        const was = prev && prev.refY && prev.refY.get(r.name);
        if (moving && was != null) { const d0 = was - y; tpAnimate(e => g.setAttribute('transform', `translate(0 ${lerp(d0, 0, e)})`)); }
        else if (prev) tpAnimate(e => g.setAttribute('opacity', e >= 1 ? '' : e)); });
      const na = (cfg.refs || []).filter(r => r[k] == null);   // aspects a reference has no output for: a note instead of a line
      // references without a score for this aspect are simply hidden, no note (user 2026-11-24)
      // Pareto line: the old drawn shape morphs into the new one; both polylines resampled to N points by arc length (user 2026-11-24)
      const resample = (pts, N) => { if (pts.length < 2) return Array(N).fill(pts[0] || [0, 0]);
        const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const T = L[L.length - 1] || 1, out = []; let j = 0;
        for (let n = 0; n < N; n++) { const d = T * n / (N - 1); while (j < pts.length - 2 && L[j + 1] < d) j++;
          const u = (d - L[j]) / ((L[j + 1] - L[j]) || 1); out.push([lerp(pts[j][0], pts[j + 1][0], u), lerp(pts[j][1], pts[j + 1][1], u)]); }
        return out; };
      const paretoMorph = (node, rs) => {
        const now = rs.map(r => [X(r[xm]), Y(r[k])]); S.sc.frontPx = now;
        const was = prev && prev.frontPx; if (!was || was.length < 2) return;
        if (was.length === now.length && was.every((p, i) => Math.abs(p[0] - now[i][0]) < 0.01 && Math.abs(p[1] - now[i][1]) < 0.01)) return;
        const N = 96, a = resample(was, N), b = resample(now, N);
        tpAnimate(e => node.setAttribute('d', e >= 1 ? 'M' + now.map(p => p.join(',')).join('L') : 'M' + a.map((p, i) => `${lerp(p[0], b[i][0], e)},${lerp(p[1], b[i][1], e)}`).join('L'))); };
      const morph = (node, rs) => { if (!moving) return; const a = rs.map(oldXY), b = rs.map(r => [X(r[xm]), Y(r[k])]);
        tpAnimate(e => node.setAttribute('d', 'M' + a.map((p, i) => `${lerp(p[0], b[i][0], e)},${lerp(p[1], b[i][1], e)}`).join('L'))); };
      const clipId = `${P_}-clip-${++clipSeq}`;
      el('rect', { x: P.l, y: P.t, width: pw, height: ph }, el('clipPath', { id: clipId }, el('defs', {}, svg)));
      if (front.length > 1 && !cfg.noPareto) paretoMorph(el('path', { 'clip-path': `url(#${clipId})`, d: 'M' + front.map(r => `${X(r[xm])},${Y(r[k])}`).join('L'), fill: 'none', stroke: 'rgba(0,0,0,0.75)', 'stroke-width': 2.5, 'stroke-dasharray': '0.1 6', 'stroke-linecap': 'round' }, lines), front);
      // release = base model family (thinking levels are its variants); harness setups are single-point releases
      const grp = r => st.view === 'base' ? r.fam : (r.line || r.id);
      const rel = {}; rows.forEach(r => (rel[grp(r)] = rel[grp(r)] || []).push(r));
      const relLines = [];
      Object.values(rel).forEach(ms => { if (ms.length > 1 && !xmd.lin) {   // release-date axis: no lines (user 2026-12-07)
          // base models: thinking levels joined low -> high (table order, user 2026-12-07), not by x
        const v = st.view === 'base' ? ms.slice() : ms.slice().sort((a, b) => a[xm] - b[xm]);
        const n = el('path', { d: 'M' + v.map(m => `${X(m[xm])},${Y(m[k])}`).join('L'), fill: 'none', stroke: ms[0].color, 'stroke-width': 1.5 }, lines);
        if (moving) morph(n, v); else if (prev && !v.every(m => prev.ids.has(m.id))) tpAnimate(e => n.setAttribute('opacity', e >= 1 ? 1 : e));
        relLines.push({ g: grp(ms[0]), n }); } });
      const bestOf = ms => ms.reduce((a, b) => (b[k] !== a[k] ? (b[k] > a[k] ? b : a) : (b[xm] < a[xm] ? b : a)));
      // labels only on the Pareto line of the current aspect / x metric (user 2026-11-24): per release, its best point among those on
      // the front; intermediate curve steps never get a label (user 2026-11-24)
      const onFront = new Set(front.map(r => r.id));
      const labelled = st.view === 'base'
        ? new Set(Object.values(rel).map(bestOf).map(r => r.id))   // Base models: one label per model at its best point (unchanged)
        : new Set(Object.values(rel).map(ms => ms.filter(r => onFront.has(r.id) && !r.small)).filter(ms => ms.length).map(bestOf).map(r => r.id)
            .concat(rows.filter(r => ['Augmented harness', 'Keep improving', 'Best-of-N'].includes(r.id)).map(r => r.id)));  // Harnesses: Pareto line + always these three (user 2026-11-24)
      const order = r => r.small ? 0 : 1;   // small curve dots under the setup points  // one label per model at its best point (user 2026-11-24: no forced strip labels)
      const P2 = rows.slice().sort((a, b) => order(a) - order(b)).map(r => ({ r, x: X(r[xm]), y: Y(r[k]) }));
      P2.forEach(p => { p.n = el('circle', { cx: p.x, cy: p.y, r: p.r.small ? 2.5 : 4.5, fill: p.r.color }, dots);
        if (moving) { const [ox, oy] = oldXY(p.r); tpAnimate(e => { p.n.setAttribute('cx', lerp(ox, p.x, e)); p.n.setAttribute('cy', lerp(oy, p.y, e)); }); }
        else if (prev && !prev.ids.has(p.r.id)) tpAnimate(e => p.n.setAttribute('opacity', e)); });
      if (prev) allRows.filter(r => prev.ids.has(r.id) && !S.sc.ids.has(r.id)).forEach(r => {   // just hidden in the list: fade out
        const [ox, oy] = oldXY(r), c = el('circle', { cx: ox, cy: oy, r: r.small ? 2.5 : 4.5, fill: r.color, 'pointer-events': 'none' }, dots);
        tpAnimate(e => { c.setAttribute('cx', lerp(ox, X(r[xm]), e)); c.setAttribute('cy', lerp(oy, Y(r[k]), e)); c.setAttribute('opacity', 1 - e); if (e >= 1) c.remove(); }); });
      // labels: AA's solver (aaPlaceLabels, ported above) on the plot area; obstacles = the other labelled points, the Pareto line
      // (2.5 px) and the connected lines (1.5 px). Labelled = best point per release; hovering adds the hovered group's points.
      const fs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--f-cap')) || 14, lineObs = [];  // label size = caption size (user 2026-11-24)
      lineObs.push(...refObs);
      if (front.length > 1 && !cfg.noPareto) lineObs.push({ points: front.map(r => ({ x: X(r[xm]) - P.l, y: Y(r[k]) - P.t })), strokeWidth: 2.5 });
      Object.values(rel).forEach(ms => { if (ms.length > 1) lineObs.push({ points: ms.slice().sort((a, b) => a[xm] - b[xm]).map(m => ({ x: X(m[xm]) - P.l, y: Y(m[k]) - P.t })), strokeWidth: 1.5 }); });
      const text = (p, best) => best ? (st.view === 'base' ? p.r.fam : (p.r.line || p.r.id)) : (p.r.small ? `${p.r.line}, ${p.r.stepTxt}` : p.r.id);
      const placedNow = new Map();   // id -> {text node, line node, record} of the last layout
      const layout = (extra, activeId) => {
        labs.innerHTML = ''; P2.forEach(p => { p.g = null; }); placedNow.clear();
        const ids = new Set([...labelled, ...(extra || [])]);
        P2.forEach(p => { if (p.r.small) ids.delete(p.r.id); });  // no labels on intermediate curve steps (user 2026-11-24)
        const hov = new Set(extra || []);   // Base models: while a model is hovered (plot or list) its labels name the thinking level (user 2026-11-24)
        const items = P2.filter(p => ids.has(p.r.id)).map(p => { const t = text(p, labelled.has(p.r.id) && !(st.view === 'base' && hov.has(p.r.id)));
          return { p, t, pt: { id: p.r.id, anchorX: p.x - P.l, anchorY: p.y - P.t, radius: p.r.small ? 2.5 : 4.5, labelWidth: aaMeasure(t, fs), labelHeight: fs } }; });
        const res = aaPlaceLabels({ points: items.map(i => i.pt), bounds: { width: pw, height: ph }, reservedAreas: refRes, lineObstacles: lineObs });
        const byId = new Map(items.map(i => [i.pt.id, i]));
        // drawing order as AA: active label on top, then hovered, then the rest
        res.placed.sort((a, b) => (a.id === activeId) - (b.id === activeId)).forEach(pl => {
          const it = byId.get(pl.id), active = pl.id === activeId, g = el('g', { transform: `translate(${P.l},${P.t})` }, labs);
          const ln = el('line', { x1: pl.lineX1, y1: pl.lineY1, x2: pl.lineX2, y2: pl.lineY2, stroke: `rgba(0,0,0,${active ? 0.75 : 0.2})`, 'stroke-width': 1,
            opacity: Math.hypot(pl.lineX2 - pl.lineX1, pl.lineY2 - pl.lineY1) > 2 ? 1 : 0 }, g);
          const tn = txt(g, pl.textX, pl.textY, it.t, { class: 'aa-lbl', 'dominant-baseline': 'hanging', fill: `rgba(0,0,0,${active ? 1 : 0.75})`, 'stroke-width': (active ? 4 : 2) + (lineObs.length ? 1 : 0) });
          it.p.g = g; placedNow.set(pl.id, { g, tn, ln, pl, t: it.t });
        });
      };
      layout();
      S.sc.labs = new Map([...placedNow].map(([id, v]) => [id, Object.assign({ t: v.t }, v.pl)]));
      if (moving) {   // labels move with their points (text and leader line tween by setup id); new ones fade in, gone ones fade out
        const old = prev.labs || new Map();
        placedNow.forEach((v, id) => { const o = old.get(id);
          if (!o) { tpAnimate(e => v.g.setAttribute('opacity', e >= 1 ? '' : e)); return; }
          const a = { x: o.textX, y: o.textY, x1: o.lineX1, y1: o.lineY1, x2: o.lineX2, y2: o.lineY2 }, b = { x: v.pl.textX, y: v.pl.textY, x1: v.pl.lineX1, y1: v.pl.lineY1, x2: v.pl.lineX2, y2: v.pl.lineY2 };
          const showOld = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) > 2, showNew = Math.hypot(b.x2 - b.x1, b.y2 - b.y1) > 2;
          tpAnimate(e => { v.tn.setAttribute('x', lerp(a.x, b.x, e)); v.tn.setAttribute('y', lerp(a.y, b.y, e));
            ['x1', 'y1', 'x2', 'y2'].forEach(kk => v.ln.setAttribute(kk, lerp(a[kk], b[kk], e)));
            v.ln.setAttribute('opacity', lerp(showOld ? 1 : 0, showNew ? 1 : 0, e)); }); });
        old.forEach((o, id) => { if (placedNow.has(id)) return;   // label no longer shown: fade out where it was
          const g = el('g', { transform: `translate(${P.l},${P.t})`, 'pointer-events': 'none' }, labs);
          txt(g, o.textX, o.textY, o.t, { class: 'aa-lbl', 'dominant-baseline': 'hanging', fill: 'rgba(0,0,0,0.75)', 'stroke-width': 2 + (lineObs.length ? 1 : 0) });
          tpAnimate(e => { g.setAttribute('opacity', 1 - e); if (e >= 1) g.remove(); }); });
      }
      // hover: nearest point within 40 px; its release group stays opaque, everything else at .25 (AA k3 / ur = .25)
      const hit = el('rect', { x: P.l, y: P.t, width: pw, height: ph, fill: 'transparent', style: 'cursor:default' }, svg);
      let cur = null, tmp = null, curRef = null;
      const setRef = (re, ev) => {   // a non-agentic reference line: it stays, everything else at .25
        [lines, dots, labs].forEach(n => n.setAttribute('opacity', re ? 0.25 : 1));
        refEls.forEach(o => o.g.setAttribute('opacity', !re || o === re ? 1 : 0.25));
        if (!re) { hideTip(); return; }
        showTip(ev, `<div class="aa-tt"><div class="h"><i style="background:${REFC}"></i>${re.r.name}</div>` +
          `<div class="row"><span>${asp[1]}</span><b>${f3(re.r[k])}</b></div><div class="f">non-agentic, no cost reported</div></div>`); };
      const setHover = (p, ev, single) => {
        const g = p ? grp(p.r) : null;
        layout(p ? P2.filter(q => grp(q.r) === g).map(q => q.r.id) : [], p ? p.r.id : null);
        P2.forEach(q => { const on = !p || (single ? q === p : grp(q.r) === g); q.n.setAttribute('opacity', on ? 1 : 0.25); if (q.g) q.g.setAttribute('opacity', on ? 1 : 0.25); });
        relLines.forEach(l => l.n.setAttribute('opacity', !p || (!single && l.g === g) ? 1 : 0.25));
        if (!p) { hideTip(); return; }
        if (!ev) return;
        const xl = xmd.lin ? xmd.n : xmd.n === 'Time' ? 'Time per Scene' : `${xmd.n} per Scene`, xv = xmd.tt(p.r[xm]);
        showTip(ev, `<div class="aa-tt"><div class="h"><i style="background:${p.r.color}"></i>${p.r.small ? p.r.line : p.r.id}</div>` +
          (p.r.stepTxt ? `<div class="row"><span>${p.r.line}</span><b>${p.r.stepTxt}</b></div>` : '') +
          `<div class="row"><span>${asp[1]}</span><b>${f3(p.r[k])}</b></div><div class="row"><span>${xl}</span><b>${xv}</b></div>` +
          (p.r.cat ? `<div class="f">${p.r.cat}${p.r.desc ? ': ' + p.r.desc : ''}</div>` : '') + '</div>');
      };
      hit.addEventListener('mousemove', ev => {
        const b = svg.getBoundingClientRect(), sx = W / b.width, mx = (ev.clientX - b.left) * sx, my = (ev.clientY - b.top) * sx;
        let best = null, bd = 40 * 40; P2.forEach(q => { const d = (q.x - mx) ** 2 + (q.y - my) ** 2; if (d < bd) { bd = d; best = q; } });
        // a reference line wins when the mouse is on it (within 6 px) or on its label; points otherwise as before
        const re = refEls.find(o => Math.abs(my - o.y) <= 6 || (mx >= o.x0 && mx <= o.x1 && my >= o.ly0 && my <= o.ly1)) || null;
        if (re) { if (cur) { cur = null; setHover(null); } if (re !== curRef) curRef = re; setRef(re, ev); return; }
        if (curRef) { curRef = null; setRef(null); }
        if (best !== cur) { cur = best; setHover(best, ev); } else if (best) showTip(ev, tip.innerHTML);
      });
      hit.addEventListener('mouseleave', () => { cur = null; setHover(null); if (curRef) { curRef = null; setRef(null); } });
      S.hover = (id, single) => { const p = id ? P2.find(q => q.r.id === id) || P2.find(q => st.view === 'base' && q.r.fam === id) : null; if (id && !p) return; cur = p || null; setHover(p || null, null, single); };
      // legend hover (creator) dims the other creators, as AA's legend
      key.querySelectorAll('.aa-li2').forEach(li => {
        li.addEventListener('mouseenter', () => { const gname = li.dataset.g;
          key.querySelectorAll('.aa-li2').forEach(o => o.style.opacity = o === li ? 1 : 0.5);
          const on = q => (st.view === 'base' ? q.r.vendor : q.r.cat) === gname;
          P2.forEach(q => { q.n.setAttribute('opacity', on(q) ? 1 : 0.25); if (q.g) q.g.setAttribute('opacity', on(q) ? 1 : 0.25); });
          relLines.forEach(l => l.n.setAttribute('opacity', P2.some(q => grp(q.r) === l.g && on(q)) ? 1 : 0.25)); });
        li.addEventListener('mouseleave', () => { key.querySelectorAll('.aa-li2').forEach(o => o.style.opacity = 1); setHover(null); });
      });
    }

    // the chart fills what the fixed-height panel column leaves after its other rows (legend, chips, x selector) (user 2026-11-24)
    function availH() {   // function declaration: hoisted, scatter()/radar() run before this line (a const here was in its TDZ)
      const main = chart.closest('.tp-main'); if (!main || innerWidth <= 760) return null;
      const rad = !!main.closest('.tp-body.radar');   // radar: the legend is a side column, not a row
      let used = 0; [...main.children].forEach(ch => { if (ch.contains(chart) || (rad && ch.id === P_ + '-legend')) return; const cs = getComputedStyle(ch);
        used += ch.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom); });
      return Math.max(260, Math.floor(main.clientHeight - used - 4));
    }
    function radar(sel) {
      // pixel-true radar (user 2026-11-24): viewBox in CSS px so text keeps the caption size; the radar fills the panel height from
      // the top label to the bottom labels; two-word aspect names on two lines
      // aspect names at the list's row size (14 px, unscaled); the radar is as tall as the selection list (the whole panel body) and
      // only shrinks if the chart column is too narrow to keep a 250 px legend next to it (user 2026-11-24)
      const fs = 14, lh = Math.round(fs * 1.25), gap = 8, main = chart.closest('.tp-main'), desk = main && innerWidth > 760;
      const labW = Math.max(...ASP.flatMap(a => a[1].split(' ')).map(w => aaMeasure(w, fs))) + 4;
      const Hh = desk ? main.clientHeight - 2 : 440;
      const Rh = (Hh - 3 * gap - fs - 2 * lh) / (1 + Math.cos(Math.PI / 5));
      const Rw = desk ? ((main.clientWidth - 16 - 250) / 2 - gap - labW) / 0.951 : Infinity;
      const R = Math.min(Rh, Rw), side = 0.951 * R + gap + labW, Wv = 2 * side, c = Wv / 2;
      const cy = (Hh - (R * (1 + Math.cos(Math.PI / 5)) + 3 * gap + fs + 2 * lh)) / 2 + gap / 2 + fs + gap + R;   // centred if width-limited
      const svg = el('svg', { viewBox: `0 0 ${Wv} ${Hh}`, width: Wv, height: Hh, style: desk ? 'display:block' : 'max-width:100%;height:auto;margin:0 auto;display:block', class: 'aa-svg' }, chart);
      const ang = i => -Math.PI / 2 + i * 2 * Math.PI / 5, pt = (i, v) => [c + Math.cos(ang(i)) * R * v, cy + Math.sin(ang(i)) * R * v];
      [0.25, 0.5, 0.75, 1].forEach(v => el('path', { d: 'M' + ASP.map((a, i) => pt(i, v).join(',')).join('L') + 'Z', fill: v === 1 ? 'rgb(235,235,235)' : 'none', 'fill-opacity': 0.25, stroke: v === 1 ? '#ccc' : '#d9d9d9', 'stroke-dasharray': v === 1 ? '' : '2 4' }, svg));
      ASP.forEach((a, i) => { el('line', { x1: c, y1: cy, x2: pt(i, 1)[0], y2: pt(i, 1)[1], stroke: '#ccc' }, svg);
        const [x, y] = pt(i, 1), words = a[1].split(' '), n = words.length;
        const top = i === 0, bottom = Math.sin(ang(i)) > 0.5, xa = top ? x : x + Math.sign(x - c) * gap;
        const y0 = top ? y - gap - (n - 1) * lh : bottom ? y + gap + fs : y - (n - 1) * lh / 2 + fs * 0.35;
        const t = txt(svg, xa, y0, '', { class: 'aa-axis', style: `font-size:${fs}px`, 'text-anchor': top || Math.abs(x - c) < 5 ? 'middle' : x > c ? 'start' : 'end' });
        words.forEach((w, j) => el('tspan', { x: xa, dy: j ? lh : 0 }, t).textContent = w); });
      // colours: provider colour, unless two picks share it (then the AA brand palette)
      const cols = sel.map(r => r.color); const dup = new Set(cols).size < cols.length;
      const col = sel.map((r, j) => dup ? AA.pick[j % AA.pick.length] : r.color);
      const polys = [];
      sel.forEach((r, j) => {
        const pg = el('g', {}, svg); polys.push([r.id, r.fam, pg]);
        el('path', { d: 'M' + ASP.map((a, i) => pt(i, r[a[0]]).join(',')).join('L') + 'Z', fill: col[j], 'fill-opacity': 0.06, stroke: col[j], 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'pointer-events': 'none' }, pg);
        ASP.forEach((a, i) => { const [x, y] = pt(i, r[a[0]]); el('circle', { cx: x, cy: y, r: 4.5, fill: col[j] }, pg); });
      });
      S.hover = id => { const m = ([i, f]) => i === id || f === id, hit = polys.some(m); polys.forEach(pp => pp[2].setAttribute('opacity', !id || !hit || m(pp) ? 1 : 0.25));
        legend.querySelectorAll('.aa-li[data-id]').forEach(li => { const r = sel.find(x => x.id === li.dataset.id); li.style.opacity = !id || !hit || (r && (r.id === id || r.fam === id)) ? 1 : 0.4; }); };
      // legend in descending Overall order (user 2026-11-24)
      const ord = sel.map((r, j) => [r, j]).sort((A, B) => B[0].ov - A[0].ov);
      legend.innerHTML = ord.map(([r, j]) => `<div class="aa-li" data-id="${r.id}"><div class="aa-k">${`<svg width="8" height="8" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="${col[j]}"/></svg>`}${r.id}<b>${f3(r.ov)}</b></div></div>`).join('') || '<div class="aa-sub">Pick setups in the list.</div>';
      // tooltip with the five aspects (plot and legend hover), AA tooltip style
      const tipFor = (ev, id) => { const j = sel.findIndex(x => x.id === id); if (j < 0) return; const r = sel[j];
        showTip(ev, `<div class="aa-tt"><div class="h"><i style="background:${col[j]}"></i>${r.id}</div>` +
          `<div class="row"><span>Overall</span><b>${f3(r.ov)}</b></div>` + ASP.map(a => `<div class="row"><span>${a[1]}</span><b>${f3(r[a[0]])}</b></div>`).join('') + '</div>'); };
      // plot hover: the polygon whose outline is nearest to the mouse, within 14 px (user 2026-11-24)
      const segD = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L));
        return Math.hypot(px - x1 - t * dx, py - y1 - t * dy); };
      const outl = sel.map(r => ASP.map((a, i) => pt(i, r[a[0]])));
      let curR = null;
      svg.addEventListener('mousemove', ev => {
        const b = svg.getBoundingClientRect(), k = Wv / b.width, px = (ev.clientX - b.left) * k, py = (ev.clientY - b.top) * k;
        let best = null, bd = 14 * k;
        outl.forEach((o, j) => o.forEach((p0, i) => { const p1 = o[(i + 1) % o.length], d = segD(px, py, p0[0], p0[1], p1[0], p1[1]); if (d < bd) { bd = d; best = sel[j].id; } }));
        if (best !== curR) { curR = best; S.hover(best); }
        if (best) tipFor(ev, best); else hideTip();
      });
      svg.addEventListener('mouseleave', () => { curR = null; S.hover(null); hideTip(); });
      legend.querySelectorAll('.aa-li[data-id]').forEach(li => {
        li.addEventListener('mouseenter', ev => { S.hover(li.dataset.id); tipFor(ev, li.dataset.id); });
        li.addEventListener('mousemove', ev => tipFor(ev, li.dataset.id));
        li.addEventListener('mouseleave', () => { S.hover(null); hideTip(); }); });
    }
  }
    return render;
  }
  const teaser = aaPanel({ p: 'tp', card: 't-panel', aspects: null, views: ['base', 'harness'], modes: ['cost', 'radar'], xms: ['usd', 'tok_m', 'min', 'date'] });   // + release date (user 2026-12-07)

  /* ------------------------------------------------------------ stat line */
  function stats(D) {
    const s = D.stats;
    // scenes · objects · models · harnesses · runs, all computed in build_data.py (definitions in data.json stats.definitions)
    $('#stats').innerHTML = [[s.scenes_real, 'real scenes'], [s.objects.toLocaleString('en-US'), 'objects'],
      [s.base_models, 'models'], [s.harnesses, 'harnesses'], [s.runs.toLocaleString('en-US'), 'runs']]
      .map(([n, l]) => `<div><b>${n}</b>${l}</div>`).join('');
  }

  /* ------------------------------------------------------------ pipeline graphic */
  function pipeline() {
    if (!$('#pipeline')) return;   // the pipeline graphic was dropped from the page (user 2026-11-24)
    const host = $('#pipeline'); host.innerHTML = '';
    const boxes = [
      ['Posed photos', 'sparse ScanNet++ DSLR views', 'with intrinsics and poses'],
      ['Agent in Blender', 'Codex CLI, shell, Python', 'Blender MCP + harness'],
      ['Structured scene', 'named objects with parts,', 'materials and lights'],
      ['Evaluation', 'held-out photos, laser scan,', 'object annotations']];
    const vert = host.clientWidth < 560;
    const bw = vert ? 300 : 200, bh = 96, gap = vert ? 36 : (920 - 4 * 200) / 3;
    const W = vert ? 300 : 920, H = vert ? 4 * bh + 3 * gap : bh + 2;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Posed photos, agent in Blender, structured scene, evaluation', style: vert ? 'max-width:320px;margin:0 auto' : '' }, host);
    boxes.forEach((b, i) => {
      const x = vert ? 0 : i * (bw + gap), y = vert ? i * (bh + gap) : 1;
      el('rect', { x: x + 0.5, y: y + 0.5, width: bw - 1, height: bh - 1, rx: 8, fill: i === 1 ? '#d3e3fd' : '#ffffff', stroke: i === 1 ? '#0b57d0' : '#b4b4b4' }, svg);
      txt(svg, x + bw / 2, y + 34, b[0], { 'text-anchor': 'middle', style: 'font: 700 18px Roboto; fill: ' + (i === 1 ? '#0b57d0' : '#000') });
      txt(svg, x + bw / 2, y + 58, b[1], { 'text-anchor': 'middle', style: 'font: 400 14px Roboto; fill: #444746' });
      txt(svg, x + bw / 2, y + 78, b[2], { 'text-anchor': 'middle', style: 'font: 400 14px Roboto; fill: #444746' });
      if (i < 3) {
        const d = vert ? (() => { const cx = bw / 2, a = y + bh + 6, z = y + bh + gap - 6; return `M${cx} ${a} L${cx} ${z} M${cx - 5} ${z - 7} L${cx} ${z} L${cx + 5} ${z - 7}`; })()
                       : (() => { const a = x + bw + 6, z = x + bw + gap - 6, yy = bh / 2 + 1; return `M${a} ${yy} L${z} ${yy} M${z - 7} ${yy - 5} L${z} ${yy} L${z - 7} ${yy + 5}`; })();
        el('path', { d, stroke: '#444746', 'stroke-width': 1.5, fill: 'none' }, svg);
      }
    });
    pipeline.redraw = pipeline;
  }

  /* ------------------------------------------------------------ leaderboard table (user 2026-11-24) */
  // Modelled on 4dcodebench.com's leaderboard (release.js / release.css): rank with medals for the top three, model cell with logo,
  // name and [effort], numbers right-aligned in tabular figures with a thin rule under each score scaled to the column maximum,
  // sticky header, sortable columns (click again to flip; missing values last), group separators, row hover, a "how computed" note.
  // Ours: paper numbers of Tab. 3 + Tab. A.7 (data.json models), page tokens, best value per column in accent, filters as toggles.
  function lbTable(D) {
    const t = $('#lbt'); if (!t) return;
    const R = D.models.map(m => Object.assign({}, m, { id: `${m.model} (${m.effort})`, eloV: m.vlm_pool != null ? m.vlm_pool : null,   /* pooled fit, all 27 (build_data.py, judge_elo_v4.json) */ eloH: m.human ? m.human.ov : null }));
    const COLS = [
      { k: 'rank', l: '#', cls: 'c-rank', sort: false },
      { k: 'model', l: 'Model', cls: 'c-model', text: true },
      { k: 'ov', l: 'Overall', dp: 3, bar: true, sep: true, strong: true },
      ...ASP.map(a => ({ k: a[0], l: a[2], title: a[1], dp: 3, bar: true })),
      { k: 'eloV', l: 'VLM Elo', dp: 0, sep: true, title: 'VLM-judge Elo, overall' },
      { k: 'eloH', l: 'Human Elo', dp: 0, title: 'Human-study Elo, overall' },
      { k: 'usd', l: '$ / scene', dp: 2, sep: true, low: true, title: 'API list price per scene (USD)' },
      { k: 'tok_m', l: 'Tok. / scene', dp: 1, low: true, suf: 'M', title: 'tokens per scene (millions)' },
      { k: 'min', l: 'Min. / scene', dp: 0, low: true, title: 'wall-clock minutes per scene' }];
    const st = lbTable.st || (lbTable.st = { key: 'ov', dir: -1, closed: true, open: true, best: false });
    const bar = t.closest('.card').querySelector('.lbt-bar');   // filters removed (user 2026-11-24); kept null-safe
    if (bar && !bar.dataset.bound) { bar.dataset.bound = 1;
      bar.addEventListener('click', e => { const b = e.target.closest('.lbt-f'); if (!b) return; st[b.dataset.f] = !st[b.dataset.f]; lbTable(D); }); }
    if (bar) bar.querySelectorAll('.lbt-f').forEach(b => b.setAttribute('aria-pressed', !!st[b.dataset.f]));
    let rows = R.filter(r => r.open ? st.open : st.closed);
    if (st.best) rows = [...new Map(rows.map(r => [r.model, rows.filter(x => x.model === r.model).reduce((a, b) => b.ov > a.ov ? b : a)])).values()];
    const rank = new Map(rows.slice().sort((a, b) => b.ov - a.ov).map((r, i) => [r.id, i + 1]));   // rank by Overall within the shown rows
    const col = COLS.find(c => c.k === st.key);
    rows.sort((a, b) => { if (col.text) return a.id.localeCompare(b.id) * st.dir;
      const x = a[st.key], y = b[st.key]; if (x == null) return 1; if (y == null) return -1; return (x - y) * st.dir; });
    const max = {}, best = {}, lo = {};
    COLS.forEach(c => { if (c.text || c.sort === false) return; const vs = rows.map(r => r[c.k]).filter(v => v != null);
      max[c.k] = vs.length ? Math.max(...vs) : 1; best[c.k] = !vs.length ? null : c.low ? Math.min(...vs) : Math.max(...vs);
      lo[c.k] = vs.length ? Math.min(...vs) : 0; });
    // paper colour coding (analysis/base_model_tex.py shade): red to green over [column min, column best], white at the midpoint,
    // BrickRed below, ForestGreen above, up to 31 %; |t| < 3 stays white. Metrics and Elo only; cost columns are not coded (user 2026-11-24)
    const shade = (v, a, b) => { const t = b > a ? Math.round(31 * (2 * (v - a) / (b - a) - 1)) : 0;
      return Math.abs(t) < 3 ? '' : `background:rgba(${t > 0 ? '20,224,27' : '184,20,11'},${(Math.abs(t) / 100).toFixed(2)})`; };
    t.tHead.innerHTML = '<tr>' + COLS.map(c => `<th class="${c.cls || 'num'}${c.sort === false ? '' : ' sortable'}${c.sep ? ' sep' : ''}" data-k="${c.k}"` +
      (c.title ? ` title="${c.title}"` : '') + (c.k === st.key ? ` aria-sort="${st.dir < 0 ? 'descending' : 'ascending'}"` : '') +
      `>${c.l}<span class="arr">${st.dir < 0 ? '▾' : '▴'}</span></th>`).join('') + '</tr>';
    t.tBodies[0].innerHTML = rows.map(r => { const rk = rank.get(r.id);
      return `<tr class="${rk <= 3 ? 'r' + rk : ''}">` + COLS.map(c => {
        if (c.k === 'rank') return `<td class="c-rank">${rk <= 3 ? `<span class="medal m${rk}">${rk}</span>` : rk}</td>`;
        if (c.k === 'model') return `<td class="c-model"><span class="mname"><img src="${LOGO(r.model)}" alt="">${r.model} <span class="eff">(${r.effort})</span>${r.release === 'new' ? '<span class="lbt-new" title="Released after the main experiments">new</span>' : ''}</span></td>`;
        const v = r[c.k]; if (v == null) return `<td class="num dash${c.sep ? ' sep' : ''}">–</td>`;
        const isBest = !c.low && v === best[c.k] && rows.length > 1, txt0 = v.toFixed(c.dp) + (c.suf || '');   // no bold best for cost columns
        const sty = c.low ? '' : shade(v, lo[c.k], best[c.k]);
        return `<td class="num${c.sep ? ' sep' : ''}${isBest ? ' best' : ''}${c.strong ? ' strong' : ''}"${sty ? ` style="${sty}"` : ''}>${txt0}</td>`; }).join('') + '</tr>'; }).join('');
    // non-agentic references (user 2026-11-24): the Tab. 3 reference rows (data.json references, 20 real scenes), below the ranked
    // rows under their own header; not ranked, no medals, outside the best-value bold and the shading; sorted by the same column
    // within their block; only the aspects they are scored on (geometry, layout, visual fidelity), '–' elsewhere
    // all non-agentic methods on the 20 scenes (data.json nonag, build_data.py: Tab. 3 rows + page-only rows), with their runtime
    const REF = (D.nonag || D.references || []).map(r => ({ id: r.name, name: r.name === 'π³X' ? 'π³X (point cloud)' : r.name,   // π³X outputs a point cloud; labelled like the other point-cloud rows (user 2026-11-24; paper Tab. 3 calls it π³X)
      geo: r.geo, lay: r.lay, vis: r.vis, min: r.min != null ? r.min : null }));
    // default order (user 2026-11-24): methods with visual fidelity (appearance) first, then without; within each group best to
    // worst by the mean of the aspects they have. A column the references have values in (Geo., Lay., Vis., Min.) sorts as before.
    const refMean = r => { const v = [r.geo, r.lay, r.vis].filter(x => x != null); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : -1; };
    const refDef = (a, b) => ((b.vis != null) - (a.vis != null)) || (refMean(b) - refMean(a));
    const refKey = !col.text && REF.some(r => r[st.key] != null);
    REF.sort((a, b) => { if (!refKey) return refDef(a, b);
      const x = a[st.key], y = b[st.key]; if (x == null && y == null) return refDef(a, b); if (x == null) return 1; if (y == null) return -1; return (x - y) * st.dir; });
    if (REF.length) t.tBodies[0].insertAdjacentHTML('beforeend', `<tr class="lbt-group"><td colspan="${COLS.length}">Non-agentic references (not ranked)</td></tr>` +
      REF.map(r => '<tr class="lbt-ref">' + COLS.map(c => {
        if (c.k === 'rank') return '<td class="c-rank">–</td>';
        if (c.k === 'model') return `<td class="c-model"><span class="mname">${r.name}</span></td>`;
        const v = r[c.k]; return v == null ? `<td class="num dash${c.sep ? ' sep' : ''}">–</td>` : `<td class="num${c.sep ? ' sep' : ''}">${c.k === 'min' && v < 1 ? '<1' : v.toFixed(c.dp)}${c.suf || ''}</td>`; }).join('') + '</tr>').join(''));
    { const n = $("#lbt-n"); if (n) n.textContent = `${rows.length} of ${R.length} setups`; }
    t.tHead.querySelectorAll('th.sortable').forEach(th => th.addEventListener('click', () => {
      const k = th.dataset.k, c = COLS.find(x => x.k === k);
      if (k === st.key) st.dir = -st.dir; else { st.key = k; st.dir = c.text || c.low ? 1 : -1; }
      lbTable(D); }));
  }

  /* ------------------------------------------------------------ agentic vs. non-agentic (user 2026-11-24) */
  // Base-models Cost chart (second instance of the teaser panel) with the non-agentic references of Tab. 3 as horizontal lines;
  // the paper gives no cost, tokens or time for them, so the x axis is Cost only
  // user 2026-12-07: shown at first: GPT-6.2 Astra, GPT-6.2 Sol, Claude Fable 5.2 and five non-agentic methods
  const AN_CFG = { p: 'an', card: 'an-panel', refs: null, xm0: 'date', show0: 'closed-top',   // user 2026-12-07: Pareto line back on; release-date axis, closed models at highest thinking
    // user 2026-12-07: pi3X and MapAnything hidden at first (refs0)
   
    refs0: ['BLASt3R + HY-World 2.0', 'BLASt3R + 3DGS', 'BLASt3R (point cloud)'], aspects: ['geo', 'lay', 'vis'], asp0: 'geo', views: ['base'], modes: ['cost'], xms: ['usd', 'date'],
    note: '20 scenes · default Codex harness' };
  const agenticPanel = aaPanel(AN_CFG);
  function agentic(D) {
    // all non-agentic methods on the 20 scenes (data.json nonag: Tab. 3 rows + page-only rows; user 2026-12-07, was 2 Tab. 3 rows);
    // pi3X labelled like the other point-cloud rows, as in the leaderboard
    const refs = (D.nonag || []).map(r => (r.name === 'π³X' ? { ...r, name: 'π³X (point cloud)' } : r));
    AN_CFG.refs = refs;
    agenticPanel(D);
  }

  /* ------------------------------------------------------------ harness study (user 2026-11-24) */
  // third instance of the panel: the teaser's Harnesses view on its own (Cost | Radar, axis selectors, list, keep / best-of-N lines)
  const harness = aaPanel({ p: 'h', card: 'h-panel', aspects: null, views: ['harness'], modes: ['cost', 'radar'], xms: ['usd', 'tok_m', 'min'], note: '8 scenes · GPT-6 Astra (high)' });

  /* ------------------------------------------------------------ density lines */
  // View-density study (user 2026-11-24): every method a dashed line in its group colour (agentic = accent, non-agentic = the
  // scatter's reference grey), a solid line per group through the group's best score at each density, filled points; hovering a
  // line or its name highlights it and shows an AA tooltip with one row per density. The Geometry / Visual fidelity toggle morphs
  // lines, points, best lines and labels from the old values to the new ones.
  function density(D) {
    const V = D.density.views; let met = 'geo', prev = null;
    const COL = { ag: '#0b57d0', na: '#d93025' };   // non-agentic: red (user 2026-11-24: vivid, contrasts with the accent blue)
    segBind('#d-m', v => { met = v; draw(); });
    const host = $('#d-lines');
    const ok = v => v != null && isFinite(v);
    function draw() {
      tpFinish();
      host.innerHTML = '';
      const W = width(host), small = W < 560, H = small ? 320 : 440, P = { l: 62, r: small ? 10 : 190, t: 10, b: 36 };
      const leg = document.createElement('div'); leg.className = 'aa-legend-row d-legend'; host.appendChild(leg);
      const lk = (c, dash, w, t) => `<span class="aa-k"><svg width="24" height="8" viewBox="0 0 24 8"><line x1="0" y1="4" x2="24" y2="4" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/></svg>${t}</span>`;
      leg.innerHTML = lk(COL.ag, '5 3', 1.5, 'Agentic') + lk(COL.na, '5 3', 1.5, 'Non-agentic') + lk(COL.ag, '', 2.5, 'Best agentic') + lk(COL.na, '', 2.5, 'Best non-agentic');
      const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'aa-svg' }, host);
      const X = i => P.l + i / (V.length - 1) * (W - P.l - P.r);
      const y0 = 0.3, y1 = 1.0, Y = v => P.t + (1 - (v - y0) / (y1 - y0)) * (H - P.t - P.b);
      [0.4, 0.6, 0.8, 1.0].forEach(v => { el('line', { x1: P.l, x2: W - P.r, y1: Y(v), y2: Y(v), stroke: '#e5e5e5', 'stroke-dasharray': '2 4' }, svg); txt(svg, P.l - 6, Y(v) + 5, v.toFixed(1), { 'text-anchor': 'end', class: 'aa-tick' }); });
      V.forEach((v, i) => txt(svg, X(i), H - P.b + 18, v, { 'text-anchor': 'middle', class: 'aa-tick' }));
      txt(svg, (P.l + W - P.r) / 2, H - 4, 'Input views', { 'text-anchor': 'middle', class: 'aa-axis' });
      { // y-axis title; on a toggle the old title fades out while the new one fades in, 0.25 s (user 2026-11-24)
        const cy = (P.t + H - P.b) / 2, at = { 'text-anchor': 'middle', class: 'aa-axis', transform: `rotate(-90 14 ${cy})` };
        const t1 = met === 'geo' ? 'Geometry score' : 'Visual fidelity score', nt = txt(svg, 14, cy, t1, at);
        if (density.yt && density.yt !== t1) { const ot = txt(svg, 14, cy, density.yt, at);
          tpAnimate(e => { nt.setAttribute('opacity', e); ot.setAttribute('opacity', 1 - e); if (e >= 1) ot.remove(); }); }
        density.yt = t1; }
      const pathD = vals => { let d = '', pen = false; vals.forEach((v, i) => { if (!ok(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i) + ',' + Y(v); pen = true; }); return d; };
      const rows = D.density.rows.filter(r => r[met]).map(r => ({ id: r.method, grp: r.agentic ? 'ag' : 'na', vals: r[met] }));
      const best = ['ag', 'na'].map(gk => { const rs = rows.filter(r => r.grp === gk); if (!rs.length) return null;
        return { id: 'best:' + gk, grp: gk, best: true, vals: V.map((_, i) => { const vs = rs.map(r => r.vals[i]).filter(ok); return vs.length ? Math.max(...vs) : null; }) }; }).filter(Boolean);
      const old = prev && prev.met !== met ? prev.vals : null;   // values of the previous toggle state, by id
      prev = { met, vals: new Map([...rows, ...best].map(r => [r.id, r.vals])) };
      const anim = (r, apply) => {   // apply(vals) draws with the given values; morph from the old values when they exist
        const o = old && old.get(r.id);
        if (o && !tpReduced()) tpAnimate(e => apply(r.vals.map((v, i) => ok(v) && ok(o[i]) ? lerp(o[i], v, e) : v)));
        else { apply(r.vals); if (old && !o) { const g = r.g; tpAnimate(e => g.setAttribute('opacity', e >= 1 ? '' : e)); } } };
      const lineG = el('g', {}, svg), bestG = el('g', { 'pointer-events': 'none' }, svg), labG = el('g', {}, svg);
      rows.forEach(r => { r.g = el('g', { class: 'd-m' }, lineG);
        r.path = el('path', { fill: 'none', stroke: COL[r.grp], 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, r.g);
        r.dots = r.vals.map(v => ok(v) ? el('circle', { r: 3.5, fill: COL[r.grp] }, r.g) : null);
        r.hit = el('path', { fill: 'none', stroke: 'transparent', 'stroke-width': 14 }, r.g); });
      best.forEach(b => { b.g = el('g', {}, bestG); b.path = el('path', { fill: 'none', stroke: COL[b.grp], 'stroke-width': 2.5 }, b.g); });
      // direct labels at the right end of each line, spaced so they do not overlap (desktop width)
      if (!small) { const ls = rows.map(r => ({ r, y: Y(r.vals[V.length - 1]) })).filter(l => isFinite(l.y)).sort((a, b) => a.y - b.y); let last = -1e9;
        ls.forEach(l => { l.ly = Math.max(l.y, last + 15); last = l.ly;
          l.r.lab = txt(labG, X(V.length - 1) + 10, l.ly + 4, l.r.id, { style: 'font-size:13px;cursor:default', fill: COL[l.r.grp] }); l.r.labY = l.ly; }); }
      rows.forEach(r => anim(r, vals => { const d = pathD(vals); r.path.setAttribute('d', d); r.hit.setAttribute('d', d);
        vals.forEach((v, i) => { if (r.dots[i]) { r.dots[i].setAttribute('cx', X(i)); r.dots[i].setAttribute('cy', Y(v)); } }); }));
      best.forEach(b => anim(b, vals => b.path.setAttribute('d', pathD(vals))));
      // labels move from their previous spaced positions
      const labY = new Map(rows.filter(r => r.lab).map(r => [r.id, r.labY]));
      if (density.labY && old && !tpReduced()) rows.forEach(r => { const a = density.labY.get(r.id); if (r.lab && a != null) tpAnimate(e => r.lab.setAttribute('y', lerp(a, r.labY, e) + 4)); });
      density.labY = labY;
      // methods that the new aspect does not have (point clouds: no visual fidelity) fade out where they were
      if (old) old.forEach((vals, id) => { if (prev.vals.has(id) || tpReduced()) return; const r0 = D.density.rows.find(x => x.method === id);
        const g = el('g', { 'pointer-events': 'none' }, lineG), c = COL[r0 && r0.agentic ? 'ag' : 'na'];
        el('path', { d: pathD(vals), fill: 'none', stroke: c, 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, g);
        vals.forEach((v, i) => { if (ok(v)) el('circle', { cx: X(i), cy: Y(v), r: 3.5, fill: c }, g); });
        tpAnimate(e => { g.setAttribute('opacity', 1 - e); if (e >= 1) g.remove(); }); });
      // hover: line or name -> that method opaque (thicker), the others and the best lines at .25, AA tooltip per density
      const tipHtml = r => `<div class="aa-tt"><div class="h"><i style="background:${COL[r.grp]}"></i>${r.id}</div>` +
        V.map((v, i) => `<div class="row"><span>${v} view${v > 1 ? 's' : ''}</span><b>${ok(r.vals[i]) ? f3(r.vals[i]) : '—'}</b></div>`).join('') + '</div>';
      const setH = r => { rows.forEach(q => { const on = !r || q === r; q.g.setAttribute('opacity', on ? 1 : 0.25); q.path.setAttribute('stroke-width', r && on ? 2.5 : 1.5);
          if (q.lab) q.lab.setAttribute('opacity', on ? 1 : 0.25); });
        best.forEach(b => b.g.setAttribute('opacity', r ? 0.25 : 1)); };
      rows.forEach(r => [r.hit, r.lab].filter(Boolean).forEach(n => {
        n.addEventListener('mouseenter', ev => { setH(r); showTip(ev, tipHtml(r)); });
        n.addEventListener('mousemove', ev => showTip(ev, tipHtml(r)));
        n.addEventListener('mouseleave', () => { setH(null); hideTip(); }); }));
    }
    density.redraw = () => { draw(); };
    draw();
  }

  /* ------------------------------------------------------------ other settings: small radars (user 2026-11-24) */
  // The five settings of Tab. 6 (generalization.tex): default (dashed grey) vs augmented harness (solid accent). Per-aspect values
  // from paper_tables: radar_8scenes.json (Opus, Qwen) and generalization_aspects_20261124.json (synthetic, single, dense).
  function generalization(D) {
    const host = $('#g-radars'); if (!host) return; host.innerHTML = '';
    const C = { d: '#5f6368', a: '#0b57d0' };
    const pairs = []; for (let i = 0; i < D.generalization.length; i += 2) pairs.push([D.generalization[i], D.generalization[i + 1]]);
    const rad = m => D.teaser_radar.find(r => r.model === m);
    pairs.forEach(([d, a]) => {
      const title = d.scenes === 'synthetic' ? 'Synthetic scenes' : d.views === 1 ? 'Single view' : d.views === 50 ? 'Dense, 50 views' : d.model;
      const sub = `8 ${d.scenes} scenes${d.scenes === 'synthetic' || d.views !== 8 ? ' · ' + d.model : ''}`;
      const GA = D.gen_aspects || {}, gk = d.scenes === 'synthetic' ? 'synthetic' : d.views === 1 ? 'single' : d.views === 50 ? 'dense' : null;
      const R0 = gk ? GA[gk] : rad(d.model);   // radar_8scenes.json (other base models) / generalization_aspects (synthetic, single, dense)
      const tile = document.createElement('div'); tile.className = 'os-tile'; host.appendChild(tile);
      tile.innerHTML = `<div class="os-h">${title}</div><div class="os-s">${sub}</div>`;
      const S = 252, c = S / 2, R = 82, cy = 106;   // larger radars, filling the tile width (user 2026-11-24)
      const svg = el('svg', { viewBox: `0 0 ${S} 212`, class: 'aa-svg' }, tile);
      const ang = i => -Math.PI / 2 + i * 2 * Math.PI / 5, pt = (i, v) => [c + Math.cos(ang(i)) * R * v, cy + Math.sin(ang(i)) * R * v];
      [0.25, 0.5, 0.75, 1].forEach(v => el('path', { d: 'M' + ASP.map((x, i) => pt(i, v).join(',')).join('L') + 'Z', fill: v === 1 ? 'rgb(235,235,235)' : 'none', 'fill-opacity': 0.25, stroke: v === 1 ? '#ccc' : '#d9d9d9', 'stroke-dasharray': v === 1 ? '' : '2 4' }, svg));
      ASP.forEach((x, i) => { const [px, py] = pt(i, 1); el('line', { x1: c, y1: cy, x2: px, y2: py, stroke: '#ccc' }, svg);
        const [lx, ly] = pt(i, 1.2); txt(svg, lx, ly + 4, x[2], { 'text-anchor': Math.abs(lx - c) < 5 ? 'middle' : lx > c ? 'start' : 'end', class: 'aa-tick' }); });
      if (R0) {
        [['default', C.d, '5 3'], ['augmented', C.a, '']].forEach(([h, col, dash]) => {
          el('path', { d: 'M' + ASP.map((x, i) => pt(i, R0[h][x[0]]).join(',')).join('L') + 'Z', fill: col, 'fill-opacity': 0.06, stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': dash, 'stroke-linejoin': 'round' }, svg);
          ASP.forEach((x, i) => { const [px, py] = pt(i, R0[h][x[0]]); el('circle', { cx: px, cy: py, r: 3, fill: col }, svg); }); });
        const tt = `<div class="aa-tt"><div class="h">${title} · ${sub}</div><div class="row"><span></span><b><i style="color:${C.d}">default</i> → <i style="color:${C.a}">augmented</i></b></div>` +
          ASP.map(x => `<div class="row"><span>${x[1]}</span><b>${f3(R0.default[x[0]])} → ${f3(R0.augmented[x[0]])}</b></div>`).join('') +
          `<div class="row"><span>Overall</span><b>${f3(d.ov)} → ${f3(a.ov)}</b></div></div>`;
        svg.addEventListener('mousemove', ev => showTip(ev, tt)); svg.addEventListener('mouseleave', hideTip);
      }
      tile.insertAdjacentHTML('beforeend', `<div class="os-ov">Overall <span>${f3(d.ov)}</span> → <b>${f3(a.ov)}</b></div>`);
    });
  }

  /* ------------------------------------------------------------ controlled metric tests */
  function metricTest(D) {
    const draw = s => {
      const T = D.metric_test[s]; const E = [['move', 'Move'], ['hide', 'Hide'], ['distort', 'Distort']]; const A = [['obj', 'Obj.'], ['lay', 'Lay.'], ['vis', 'Vis.']];
      const maxd = 0.55;
      // every cell is a change from the unedited scene (edit - none), hence the Δ headers (user 2026-11-24)
      $('#mt-table').innerHTML = `<p class="cap" style="margin:4px 0 8px">Source: ${T.label.replace(/\.$/, '')}<br>Unedited scores: ${A.map(([k, l]) => `${l} ${f3(T.none[k])}`).join(' · ')}</p>` +
        '<table class="delta"><thead><tr><th>Edit</th>' + A.map(a => `<th>Δ ${a[1]}</th>`).join('') + '</tr></thead><tbody>' +
        E.map(([e, l]) => {
          const d = A.map(([k]) => T[e][k] - T.none[k]); const mi = d.indexOf(Math.min(...d));
          return `<tr><td>${l}</td>` + d.map((v, j) => `<td><div class="cell"><div class="b${j === mi ? ' hl' : ''}" style="width:${Math.round(Math.abs(v) / maxd * 70)}px"></div><span${j === mi ? ' style="color:#000;font-weight:700"' : ''}>${v.toFixed(3).replace('-', '−')}</span></div></td>`).join('') + '</tr>';
        }).join('') + '</tbody></table>';
    };
    segBind('#mt-s', draw); draw('real');
  }

  /* ------------------------------------------------------------ user study */
  // Spearman's rho with average ranks for ties
  function spearman(a, b) {
    const rk = v => { const o = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = Array(v.length);
      for (let i = 0; i < o.length;) { let k = i; while (k + 1 < o.length && o[k + 1][0] === o[i][0]) k++; for (let t = i; t <= k; t++) r[o[t][1]] = (i + k) / 2 + 1; i = k + 1; } return r; };
    const x = rk(a), y = rk(b), n = x.length, mx = x.reduce((p, q) => p + q) / n, my = y.reduce((p, q) => p + q) / n;
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
    return sxy / Math.sqrt(sxx * syy);
  }
  function userStudy(D) {
    // Human and VLM judgments vs the overall score (user 2026-11-24): one series at a time, Human / VLM toggle.
    //   Human: the 15 Tab. 3 configurations of the human study (paper Tab. 3 human Elo, overall question);
    //   VLM:   all 27 configurations (2026-12-09: + Gemini 4 Neon), pooled VLM-judge fit (judge_elo_v4.json elo_old15_gauge.overall, build_data.py vlm_pool),
    //          against the same overall scores as the leaderboard (Tab. 3 + Tab. A.7).
    // An exponential fit (below) and its Spearman rho beside it (clear of the points and the line, no leader line). The switch animates
    // (0.25 s): configurations in both series move, VLM-only ones fade, the line morphs, ticks and label cross-fade.
    const C = '#0b57d0';
    const SER = {
      human: { name: 'Human', rows: D.models.filter(m => m.human).map(m => ({ id: `${m.model} (${m.effort})`, m, x: m.ov, y: m.human.ov })) },
      vlm: { name: 'VLM', rows: D.models.filter(m => m.vlm_pool != null).map(m => ({ id: `${m.model} (${m.effort})`, m, x: m.ov, y: m.vlm_pool })) } };
    // Fitted curve: Elo = a + b * exp(c * score) (user 2026-11-24). Elo is a log-odds scale, so equal steps in quality at the top
    // of the score range open up larger Elo gaps than at the bottom (the points spread upwards); an exponential follows that
    // better than a line. Least squares: for each c, a and b in closed form (a line in exp(c * score)); a grid over c with b*c > 0
    // (monotone increasing; small c = nearly straight), then a golden-section refine. Fitted (data.json of 2026-11-24):
    //   Human (15 configs): a = -95.7, b = 538.8, c = 1.509 (RMSE 60 Elo)
    //   VLM   (24 configs): a = -198.6, b = 304.1, c = 2.820 (RMSE 103 Elo)
    const fitC = (xs, ys, c) => { const u = xs.map(x => Math.exp(c * x)), n = u.length, mu = u.reduce((p, q) => p + q) / n, my = ys.reduce((p, q) => p + q) / n;
      const suu = u.reduce((p, q) => p + (q - mu) ** 2, 0); if (suu < 1e-18) return null;
      const b = u.reduce((p, q, i) => p + (q - mu) * (ys[i] - my), 0) / suu, a = my - b * mu;
      return { a, b, c, sse: u.reduce((p, q, i) => p + (a + b * q - ys[i]) ** 2, 0) }; };
    const expFit = (xs, ys) => { let best = null;
      for (let i = 1; i <= 2000; i++) for (const c of [i * 0.01, -i * 0.01]) { const r = fitC(xs, ys, c); if (r && r.b * c > 0 && (!best || r.sse < best.sse)) best = r; }
      let lo = best.c - 0.01, hi = best.c + 0.01;
      for (let t = 0; t < 60; t++) { const m1 = lo + (hi - lo) * 0.382, m2 = lo + (hi - lo) * 0.618; if (fitC(xs, ys, m1).sse < fitC(xs, ys, m2).sse) hi = m2; else lo = m1; }
      return fitC(xs, ys, (lo + hi) / 2); };
    Object.values(SER).forEach(S => { const xs = S.rows.map(r => r.x), ys = S.rows.map(r => r.y);
      S.fit = expFit(xs, ys); S.f = x => S.fit.a + S.fit.b * Math.exp(S.fit.c * x);
      S.rho = spearman(xs, ys); S.xa = Math.min(...xs); S.xb = Math.max(...xs); });
    userStudy.fit = { human: SER.human.fit, vlm: SER.vlm.fit };
    userStudy.rho = { human: SER.human.rho, vlm: SER.vlm.rho };
    let j = 'human', prev = null;
    segBind('#us-j', v => { j = v; draw(true); });
    const host = $('#us-scatter');
    function draw(anim) {
      tpFinish();
      const S = SER[j], old = anim && !tpReduced() ? prev : null;
      host.innerHTML = '';
      // height (user 2026-11-24): side by side, the chart takes exactly what makes this card's content as tall as the sibling card's
      // (Controlled edits), measured at render time (redrawn on resize); stacked on phones: a fixed 300 px
      const natH = card => { const cs = getComputedStyle(card); let h = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        [...card.children].forEach(ch => { const c2 = getComputedStyle(ch); h += ch.offsetHeight + parseFloat(c2.marginTop) + parseFloat(c2.marginBottom); }); return h; };
      const myCard = host.closest('.card'), sib = myCard && [...myCard.parentElement.children].find(c => c !== myCard && c.classList.contains('card'));
      const side = sib && innerWidth > 760 && Math.abs(sib.getBoundingClientRect().top - myCard.getBoundingClientRect().top) < 2;
      const W = width(host), H = side ? Math.max(220, Math.round(natH(sib) - natH(myCard))) : 300, P = { l: 64, r: 10, t: 12, b: 36 };
      const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'aa-svg' }, host);
      const yt = txt(svg, 14, P.t + (H - P.t - P.b) / 2, `${S.name} Elo`, { 'text-anchor': 'middle', class: 'aa-axis', transform: `rotate(-90 14 ${P.t + (H - P.t - P.b) / 2})` });
      const ys = S.rows.map(r => r.y), e0 = Math.floor(Math.min(...ys) / 400) * 400, e1 = Math.ceil(Math.max(...ys) / 400) * 400;
      const x0 = 0.1, x1 = 0.85, X = v => P.l + (v - x0) / (x1 - x0) * (W - P.l - P.r), Y = v => P.t + (1 - (v - e0) / (e1 - e0)) * (H - P.t - P.b);
      const tickG = el('g', {}, svg);
      for (let v = e0; v <= e1; v += 400) { el('line', { x1: P.l, x2: W - P.r, y1: Y(v), y2: Y(v), stroke: '#e0e0e0' }, tickG); txt(tickG, P.l - 6, Y(v) + 5, v, { 'text-anchor': 'end', class: 'aa-tick' }); }
      [0.2, 0.4, 0.6, 0.8].forEach(v => txt(svg, X(v), H - P.b + 18, v.toFixed(1), { 'text-anchor': 'middle', class: 'aa-tick' }));
      txt(svg, (P.l + W - P.r) / 2, H - 4, 'Overall score', { 'text-anchor': 'middle', class: 'aa-axis' });
      // the curve as a smooth path of 60 samples over the series' score range
      const L = Array.from({ length: 60 }, (_, i) => { const xv = S.xa + (S.xb - S.xa) * i / 59; return [X(xv), Y(S.f(xv))]; });
      const dOf = q => 'M' + q.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
      const line = el('path', { d: dOf(L), fill: 'none', stroke: C, 'stroke-width': 1.5 }, svg);
      // rho label beside the line: candidate spots along it from the upper end down, above or below; clear of points and line
      const fs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--f-cap')) || 14, lab = `Spearman ρ = ${S.rho.toFixed(2)}`;
      const lw = aaMeasure(lab, fs), lh = fs, pts = S.rows.map(r => [X(r.x), Y(r.y)]);
      const lineS = Array.from({ length: 241 }, (_, i) => { const xv = S.xa + (S.xb - S.xa) * i / 240; return [X(xv), Y(S.f(xv))]; });
      const clear = (bx, by) => bx >= P.l && bx + lw <= W - P.r && by >= P.t && by + lh <= H - P.b &&
        pts.every(([px, py]) => px < bx - 7 || px > bx + lw + 7 || py < by - 7 || py > by + lh + 7) &&
        lineS.every(([px, py]) => px < bx - 4 || px > bx + lw + 4 || py < by - 4 || py > by + lh + 4);
      let at = null;
      for (let k = 0; k <= 30 && !at; k++) { const xv = S.xb - (S.xb - S.xa) * k / 30, lx = X(xv), ly = Y(S.f(xv));
        for (const [bx, by] of [[lx - lw, ly - lh - 8], [lx + 4, ly + 8], [lx - lw - 4, ly + 8], [lx + 4, ly - lh - 8], [lx - lw / 2, ly - lh - 10], [lx - lw / 2, ly + 10]])
          if (!at && clear(bx, by)) at = [bx, by]; }
      if (!at) at = [L[59][0] - lw, L[59][1] - lh - 8];
      const label = txt(svg, at[0], at[1], lab, { 'dominant-baseline': 'hanging', class: 'rho-lbl', style: `font-size:${fs}px` });
      const dots = new Map();
      S.rows.forEach(r => {
        const c = el('circle', { cx: X(r.x), cy: Y(r.y), r: 5, fill: C, style: 'cursor:pointer' }, svg); dots.set(r.id, [c, X(r.x), Y(r.y)]);
        c.addEventListener('mouseenter', ev => { c.setAttribute('r', 7); showTip(ev, `<b>${r.id}</b><br>Overall ${f3(r.x)} · ${S.name} Elo ${Math.round(r.y)}`); });
        c.addEventListener('mouseleave', () => { c.setAttribute('r', 5); hideTip(); });
      });
      if (old) {
        // points: shared configurations move from their old place, new ones fade in, gone ones fade out where they were
        dots.forEach(([c, nx, ny], id) => { const o = old.dots.get(id);
          if (o) tpAnimate(e => { c.setAttribute('cx', lerp(o[0], nx, e)); c.setAttribute('cy', lerp(o[1], ny, e)); });
          else tpAnimate(e => c.setAttribute('opacity', e >= 1 ? '' : e)); });
        old.dots.forEach((o, id) => { if (dots.has(id)) return; const g = el('circle', { cx: o[0], cy: o[1], r: 5, fill: C, 'pointer-events': 'none' }, svg);
          tpAnimate(e => { g.setAttribute('opacity', 1 - e); if (e >= 1) g.remove(); }); });
        // line morphs; ticks, axis title and the rho label cross-fade
        tpAnimate(e => line.setAttribute('d', dOf(L.map((p, i) => [lerp(old.L[i][0], p[0], e), lerp(old.L[i][1], p[1], e)]))));   // curve morph (60 samples each)
        const fadeIn = n => tpAnimate(e => n.setAttribute('opacity', e >= 1 ? '' : e));
        [tickG, label, yt].forEach(fadeIn);
        const ghost = el('g', { 'pointer-events': 'none' }, svg); ghost.innerHTML = old.ticks + old.label + old.yt;
        tpAnimate(e => { ghost.setAttribute('opacity', 1 - e); if (e >= 1) ghost.remove(); });
      }
      prev = { dots: new Map([...dots].map(([id, v]) => [id, [v[1], v[2]]])), L, ticks: tickG.outerHTML, label: label.outerHTML, yt: yt.outerHTML };
    }
    userStudy.redraw = () => draw(false); draw(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw(false));   // card heights settle once the web font is in
  }

  /* ------------------------------------------------------------ section jump nav (user 2026-11-24) */
  // After 4dcodebench.com's rail: fixed beside the content column (right edge = column's left edge - 24 px), vertically centred.
  // Shown only when it fits in the left margin (column left - 24 - nav width >= 12 px), i.e. from about 1280 + 2 x (nav + 24 + 12)
  // px viewport width; narrower: hidden, never over the content. Scroll-spy: the current section is the last one whose top is above
  // 30 % of the window (the last one once the page bottom is reached; 'Top' = the header, current above the first section); click scrolls smoothly with a 24 px offset above the heading.
  (function sideNav() {
    const nav = $('#snav'); if (!nav) return;
    const links = [...nav.querySelectorAll('a')], secs = links.map(a => document.getElementById(a.dataset.sec));
    const GAP = 64, MIN = 12;   // 64 px from the content column (user 2026-11-24: not so close to the text)
    let pinned = -1, q = false;
    function place() {
      nav.classList.add('show'); nav.style.visibility = 'hidden';
      // right of the content column (user 2026-11-24: try the right side); SIDE = 'left' restores the left placement
      const SIDE = 'right', col = $('#leaderboard').getBoundingClientRect(), w = nav.getBoundingClientRect().width;   // a full-width section (Abstract / Video are 960 px)
      nav.classList.toggle('right', SIDE === 'right');
      const left = SIDE === 'right' ? col.right + GAP : col.left - GAP - w, fits = SIDE === 'right' ? left + w <= innerWidth - MIN : left >= MIN;
      if (fits) { nav.style.left = left + 'px'; nav.style.visibility = ''; } else { nav.classList.remove('show'); nav.style.visibility = ''; }
      spy();
    }
    function spy() {
      q = false; if (!nav.classList.contains('show')) return;
      let on = 0; const line = innerHeight * 0.3;
      secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= line) on = i; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) on = secs.length - 1;
      if (pinned >= 0) on = pinned;
      links.forEach((a, i) => { a.classList.toggle('on', i === on); a.setAttribute('aria-current', i === on ? 'true' : 'false'); });
    }
    links.forEach((a, i) => a.addEventListener('click', e => {
      const s = secs[i]; if (!s) return; e.preventDefault();
      pinned = i; spy();
      scrollTo({ top: s.dataset.sec === 'top' || s.id === 'top' ? 0 : s.getBoundingClientRect().top + scrollY - 24 - ((document.querySelector('.topnav') || {}).offsetHeight || 0), behavior: 'smooth' });   // Top: the page top; clears the fixed top bar (2026-12-09)
      history.replaceState(null, '', a.getAttribute('href')); }));
    ['wheel', 'touchmove', 'keydown'].forEach(t => addEventListener(t, () => { if (pinned >= 0) { pinned = -1; spy(); } }, { passive: true }));
    addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(spy); } }, { passive: true });
    addEventListener('resize', place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    place();
  })();

  /* ------------------------------------------------------------ BibTeX copy */
  $('#copy-bib').addEventListener('click', () => {
    const s = $('#bib').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(() => { $('#copy-bib').textContent = 'Copied'; setTimeout(() => $('#copy-bib').textContent = 'Copy', 1500); })
      .catch(() => { const r = document.createRange(); r.selectNodeContents($('#bib')); getSelection().removeAllRanges(); getSelection().addRange(r); });
  });
})();
