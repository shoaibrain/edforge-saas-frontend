/**
 * The design team's per-page checks, ported so they run against the React app
 * (design-review/tools/matrix-sweep/sweep.js and wide.js,
 * design-review/tools/glass-probe/probe.js and analyze.py). The rules,
 * thresholds and selectors are theirs; only how a page is loaded changes,
 * plus three adaptations that keep the rules meaning the same on React:
 *
 * - sweepProbe takes the case's device instead of reading it from
 *   data-device or the query string (the React URL carries neither).
 * - Colours the sweep cannot parse as rgb, hex or color(srgb) (Tailwind's
 *   oklch, for one) are read back from a 1x1 canvas instead of misparsed.
 * - The chrome the glass probe and wide.js measure or skip is found with the
 *   design kit's classes plus the React chrome (CHROME_REACT); the design
 *   classes alone match nothing in the React app.
 *
 * Every function passed to page.evaluate is self-contained (it is serialized).
 */

/** The React chrome that plays the design kit's .dock / .topbar / .pbar / .ihead. */
export const CHROME_REACT = process.env.DESIGN_SWEEP_REACT_CHROME ?? '[data-dock], [data-compact-bar], header'
export const CHROME_DESIGN = '.dock, .topbar, .pbar, .ihead'

/** sweep.js `probe`, with the device passed in. Returns [[check, detail], ...]. */
export const sweepProbe = (DEVICE) => {
  const F = []; const add = (k, el, x) => F.push([k, (el && (el.id || el.className && String(el.className).slice(0, 40) || el.tagName) || '') + (x ? ' ' + x : '')]);
  const W = innerWidth, H = innerHeight;
  const txt = document.body.innerText.trim(); if (txt.length < 20) add('blank');
  const se = document.scrollingElement; if (se.scrollWidth > W + 1) add('page-scrolls-sideways', null, se.scrollWidth + '>' + W);
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const readBack = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return `rgba(${d[0]},${d[1]},${d[2]},${d[3] / 255})`; };
  const norm = c => { if (/^rgba?\(/.test(c)) return c; const m = c.match(/color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/); if (m) return `rgba(${m[1]*255},${m[2]*255},${m[3]*255},${m[4] === undefined ? 1 : m[4]})`; cv.fillStyle = '#000'; cv.fillStyle = c; const f = cv.fillStyle; return /^#|^rgba?\(/.test(f) ? f : readBack(c); };
  const lum = c0 => { const c = norm(c0); if (/^#/.test(c)) { const h = c.slice(1); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0) * 1 === 0 ? [0, 1] : [[0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0), 1]; } const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return [0.2126 * r + 0.7152 * g + 0.0722 * b, m[3] === undefined ? 1 : +m[3]]; };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' || /blur/.test(cs.backdropFilter || '')) return null; const l = lum(cs.backgroundColor); if (l && l[1] >= 0.98) return l[0]; if (l && l[1] > 0.05) return null; } return lum(getComputedStyle(document.body).backgroundColor)[0]; };
  const isAnek = ff => /^\s*"?Anek/.test(ff);
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n; while ((n = walker.nextNode())) { const t = n.nodeValue.trim(); if (!t) continue; const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    if (el.closest('[inert],[aria-hidden="true"],script,style,svg,template')) continue;
    if (el.closest('.ef-sr,.sr-only,.visually-hidden')) continue;
    const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    let hid = false; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || +c.opacity === 0) { hid = true; break; } } if (hid) continue;
    const fs_ = parseFloat(cs.fontSize); if (fs_ < 11) add('text-under-11px', el, fs_ + 'px "' + t.slice(0, 24) + '"');
    if (cs.textTransform === 'uppercase' && /[a-z]/i.test(t)) add('uppercase', el, '"' + t.slice(0, 24) + '"');
    if (/monospace|Menlo|Consolas|SF Mono/.test(cs.fontFamily.split(',')[0])) add('monospace', el, '"' + t.slice(0, 24) + '"');
    if (isAnek(cs.fontFamily) && el.closest('tr,li,[role=row],[role=gridcell],button,input,select,textarea,form,.ef-btn,.dock,.tbl')) add('display-font-in-row-or-control', el, '"' + t.slice(0, 24) + '"');
    if ((el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(cs.overflowX) && el.clientWidth > 0) || cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1 || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1)) add('label-truncated', el, '"' + t.slice(0, 24) + '"');
    if (r.right > W + 1 && cs.position !== 'fixed' && !el.closest('[style*="overflow"],.presets,.ef-scroll,.hscroll') ) { let sc = false; for (let e = el.parentElement; e; e = e.parentElement) { const ox = getComputedStyle(e).overflowX; if (/auto|scroll|hidden|clip/.test(ox) && e !== document.body && e !== document.documentElement) { sc = true; break; } } if (!sc) add('text-off-screen', el, '"' + t.slice(0, 24) + '"'); }
    if (/\bRolls?\b|\bRoll (call|no|number)/.test(t) && !/Enroll|Payroll|scroll/i.test(t)) add('word-roll', el, '"' + t.slice(0, 30) + '"');
    const bg = bgOf(el); const fg = lum(cs.color); if (bg !== null && fg && fg[1] > 0.9) { const c = (Math.max(bg, fg[0]) + 0.05) / (Math.min(bg, fg[0]) + 0.05); const large = fs_ >= 24 || (fs_ >= 18.66 && +cs.fontWeight >= 700); const need = el.closest('[disabled],[aria-disabled="true"]') ? 0 : large ? 3 : 4.5; if (c < need - 0.05) add('contrast', el, c.toFixed(2) + ' "' + t.slice(0, 24) + '"'); }
  }
  const filled = [...document.querySelectorAll('.ef-btn.filled,.ef-btn.danger-fill')].filter(b => { if (b.closest('[inert],[aria-hidden="true"],.ihead,dialog:not([open])')) return false; const r = b.getBoundingClientRect(); const c = getComputedStyle(b); return r.width > 0 && r.bottom > 0 && r.top < H && c.visibility !== 'hidden'; });
  const scrim = document.querySelector('.scrim,.ef-scrim,[role=dialog][aria-modal=true],.sheet.open');
  if (!scrim && filled.length > 1) add('more-than-one-filled-button', null, filled.map(b => b.innerText.trim()).join(' | ').slice(0, 80));
  if (/phone|ipad/.test(DEVICE)) {
    for (const b of document.querySelectorAll('button,a[href],[role=button],input[type=checkbox],select')) { if (b.closest('[inert],[aria-hidden="true"],p')) continue; const r = b.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > H) continue; const c = getComputedStyle(b); if (c.visibility === 'hidden') continue; if (r.width < 24 || r.height < 24) add('target-under-24px', b, Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 20) + '"'); }
  }
  for (const b of document.querySelectorAll('button,[role=button],a[href]')) { const r = b.getBoundingClientRect(); if (r.width < 1) continue; if (b.closest('[inert],[aria-hidden="true"]')) continue; const name = (b.innerText || '').trim() || b.getAttribute('aria-label') || b.getAttribute('title') || (b.querySelector('[aria-label]') && b.querySelector('[aria-label]').getAttribute('aria-label')); if (!name) add('control-without-name', b); }
  return F;
};

/** wide.js `probe` (R-57 "Use the width"); EXTRA_SKIP adds the React chrome to its skip list. */
export const wideProbe = (args) => {
  const [MINH, FRAC, EXTRA_SKIP] = args;
  const main = document.getElementById('main-content') || document.body;
  const mr = main.getBoundingClientRect(); const L = mr.left, Wm = mr.width; if (Wm < 600) return null;
  const sy = main.scrollTop || 0; const boxes = [];
  const vis = el => { for (let e = el; e && e !== main; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; };
  const SKIP = '.dock,.sidebar,.topbar,.pbar,.ihead,[inert],.scrim,.ef-sr,.sr-only,.toast,dialog:not([open])' + (EXTRA_SKIP ? ',' + EXTRA_SKIP : '');
  const skip = el => el.closest(SKIP);
  const ground = getComputedStyle(main).backgroundColor;
  const push = r => { if (r.width >= 2 && r.height >= 2) boxes.push([r.left, r.right, r.top + sy, r.bottom + sy]); };
  for (const el of main.querySelectorAll('*')) {
    if (skip(el)) continue; const cs = getComputedStyle(el);
    const media = /^(IMG|SVG|CANVAS|INPUT|SELECT|TEXTAREA|BUTTON|VIDEO|svg)$/.test(el.tagName);
    const card = (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== ground) || parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderLeftWidth) > 0;
    if ((media || card) && vis(el)) push(el.getBoundingClientRect());
  }
  // A sticky panel stays beside the content as it scrolls, so it fills its column for the whole of its parent's height.
  for (const el of main.querySelectorAll('*')) { if (skip(el) || getComputedStyle(el).position !== 'sticky' || !el.parentElement) continue;
    const r = el.getBoundingClientRect(), pr = el.parentElement.getBoundingClientRect(); if (r.width < 40 || r.height < 40) continue;
    boxes.push([r.left, r.right, pr.top + sy, pr.bottom + sy]); }
  const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { if (!n.nodeValue.trim() || !n.parentElement || skip(n.parentElement) || !vis(n.parentElement)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) push(r); }
  if (!boxes.length) return null;
  const top = Math.min(...boxes.map(b => b[2])), bot = Math.max(...boxes.map(b => b[3])); const B = 40, runs = []; let run = null;
  for (let y = top; y < bot; y += B) {
    const iv = boxes.filter(b => b[2] < y + B && b[3] > y).map(b => [Math.max(L, b[0]), Math.min(L + Wm, b[1])]).filter(v => v[1] > v[0]).sort((a, b) => a[0] - b[0]);
    let cov = 0, cs = -1, ce = -1; for (const [s, e] of iv) { if (s > ce) { if (ce > cs) cov += ce - cs; cs = s; ce = e; } else ce = Math.max(ce, e); } if (ce > cs) cov += ce - cs;
    const f = cov / Wm;
    if (f < FRAC) { if (!run) run = { y, h: 0, f: 0, n: 0 }; run.h += B; run.f += f; run.n++; } else { if (run) runs.push(run); run = null; }
  }
  if (run) runs.push(run);
  return runs.filter(r => r.h >= MINH).map(r => ({ y: Math.round(r.y - top), h: r.h, used: Math.round(100 * r.f / r.n) }));
};

/** glass-probe probe.js: the CSS that hides the chrome's words and glyphs before the screenshot. */
export const glassHideCss = (chrome) => `.gp-hide :is(${chrome}) * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; transition: none !important }
.gp-hide :is(${chrome}) svg { visibility: hidden !important }`;

/** glass-probe probe.js `probe`: every name and glyph on the chrome, with the contrast it needs. */
export const glassCollect = (CHROME) => {
  const out = [];
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { if (/^rgba?\(/.test(c)) return c; cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return `rgba(${d[0]}, ${d[1]}, ${d[2]}, ${d[3] / 255})`; };
  for (const c of document.querySelectorAll(CHROME)) {
    const walk = el => {
      for (const k of el.children) walk(k);
      const isIco = el.tagName.toLowerCase() === 'svg';
      const ownText = !isIco && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (!isIco && !ownText) return;
      if (isIco && el.closest('svg') !== el) return;
      let r = el.getBoundingClientRect();
      if (!isIco) { const rg = document.createRange(); const tn = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()); rg.setStartBefore(tn[0]); rg.setEndAfter(tn[tn.length - 1]); const rr = rg.getBoundingClientRect(); r = { left: Math.max(r.left, rr.left), top: Math.max(r.top, rr.top), right: Math.min(r.right, rr.right), bottom: Math.min(r.bottom, rr.bottom) }; r.width = r.right - r.left; r.height = r.bottom - r.top; }
      if (r.width < 2 || r.height < 2) return;
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return;
      let op = 1, solid = false, x = el;
      while (x && x !== c.parentElement) {
        const cs = getComputedStyle(x);
        if (cs.visibility === 'hidden' || cs.display === 'none') return;
        op *= +cs.opacity;
        if (x !== c) {
          const m = rgba(cs.backgroundColor).match(/rgba?\(([^)]+)\)/); const v = m ? m[1].split(',').map(Number) : [0, 0, 0, 0];
          const a = v.length > 3 ? v[3] : 1, bf = cs.backdropFilter && cs.backdropFilter !== 'none';
          if (a >= 0.9 && !bf) { solid = true; break; }
        }
        x = x.parentElement;
      }
      if (solid || op < 0.5) return;
      if (el.closest('img')) return;
      const cs = getComputedStyle(el);
      const fs = parseFloat(cs.fontSize), fw = +cs.fontWeight || 400;
      const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
      out.push({ k: String(c.className).split(' ')[0] || c.tagName.toLowerCase(), ico: isIco, t: isIco ? '' : el.textContent.trim().slice(0, 24), cls: (el.getAttribute('class') || '').slice(0, 30), color: rgba(cs.color), need: isIco || large ? 3 : 4.5, x: r.left, y: r.top, w: r.width, h: r.height });
    };
    walk(c);
  }
  return out;
};

/** glass-probe probe.js: is a sheet or scrim open (the chrome is inert under it, so the shot is skipped). */
export const glassModalOpen = () => [...document.querySelectorAll('[aria-modal="true"], .scrim, .k-scrim, .f-scrim')].some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.1; });

/**
 * analyze.py, per shot, run in a page: the 10th-percentile contrast of each
 * element's colour against the pixels behind it (red tick pixels dropped).
 * Returns [{ ...el, p10 }].
 */
export const glassMeasure = async (args) => {
  const [png, els] = args;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + png; });
  const W = img.width, H = img.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
  const pct = (arr, p) => { const s = [...arr].sort((a, b) => a - b); const k = (s.length - 1) * p / 100; const f = Math.floor(k), cl = Math.ceil(k); return f === cl ? s[f] : s[f] + (s[cl] - s[f]) * (k - f); };
  const res = [];
  for (const e of els) {
    const x0 = Math.max(0, Math.trunc(e.x)), y0 = Math.max(0, Math.trunc(e.y)), x1 = Math.min(W, Math.trunc(e.x + e.w)), y1 = Math.min(H, Math.trunc(e.y + e.h));
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
    let bg = []; for (let i = 0; i < d.length; i += 4) bg.push([d[i], d[i + 1], d[i + 2]]);
    const kept = bg.filter(p => !((p[0] - p[1] > 60) && (p[0] > 120) && (p[0] - p[2] > 60)));
    if (kept.length > 8) bg = kept;
    const v = (e.color.match(/[\d.]+/g) || []).map(Number); const fg = v.slice(0, 3); const a = v.length > 3 ? v[3] : 1;
    const cr = bg.map(p => { const eff = [0, 1, 2].map(i => a * fg[i] + (1 - a) * p[i]); const lf = L(eff[0], eff[1], eff[2]), lb = L(p[0], p[1], p[2]); return (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05); });
    res.push({ ...e, p10: pct(cr, 10) });
  }
  return res;
};

/** voice.py (W-12), applied to the page's rendered words instead of the screen source. */
export const VOICE = /\bnamaste\b|\bnamaskar\b|\bsir\b|\bma'?am\b|\bmadam\b|\b(?:ramesh|asha|[A-Z][a-z]+)[ -]ji\b|\bdai\b|\bdidi\b|\bdear (?:valued|parents?|guardians?|sir|madam|teacher)\b|\brespected\b|this is to inform|\bkindly\b|नमस्ते|नमस्कार|आदरणीय|ज्यू|हजुर(?![\u0900-\u097F])|(?<![\u0900-\u097F])(?:सर|म्याम|मिस|दाइ|दिदी|मेडम)(?![\u0900-\u097F])|महोदय/gi

/** The R-57 thresholds (wide.js reads them from the same env names). */
export const WIDE = { MINH: +(process.env.MINH || 320), FRAC: +(process.env.FRAC || 0.55) }

/** Pixel diff + side-by-side, run in a page: design | React | diff, one PNG. */
export const composeDiff = async (args) => {
  const [a, b, labels, threshold] = args;
  const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + src; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const W = Math.max(ia.width, ib.width), H = Math.max(ia.height, ib.height);
  const pixels = (img) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return { c, d: g.getImageData(0, 0, W, H).data, w: img.width, h: img.height }; };
  const A = pixels(ia), B = pixels(ib);
  const dc = document.createElement('canvas'); dc.width = W; dc.height = H; const dg = dc.getContext('2d'); const out = dg.createImageData(W, H);
  // pixelmatch's YIQ colour distance; 35215 is the largest possible delta.
  const maxDelta = 35215 * threshold * threshold; let bad = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const inA = x < A.w && y < A.h, inB = x < B.w && y < B.h;
    let differs = !(inA && inB);
    if (!differs) {
      const r1 = A.d[i], g1 = A.d[i + 1], b1 = A.d[i + 2], r2 = B.d[i], g2 = B.d[i + 1], b2 = B.d[i + 2];
      const yy = (r1 - r2) * 0.29889531 + (g1 - g2) * 0.58662247 + (b1 - b2) * 0.11448223;
      const ii = (r1 - r2) * 0.59597799 - (g1 - g2) * 0.2741761 - (b1 - b2) * 0.32180189;
      const qq = (r1 - r2) * 0.21147017 - (g1 - g2) * 0.52261711 + (b1 - b2) * 0.31114694;
      differs = 0.5053 * yy * yy + 0.299 * ii * ii + 0.1957 * qq * qq > maxDelta;
    }
    if (differs) { bad++; out.data[i] = 230; out.data[i + 1] = 40; out.data[i + 2] = 40; out.data[i + 3] = 255; }
    else { const l = 0.299 * A.d[i] + 0.587 * A.d[i + 1] + 0.114 * A.d[i + 2]; const v = 255 - (255 - l) * 0.15; out.data[i] = v; out.data[i + 1] = v; out.data[i + 2] = v; out.data[i + 3] = 255; }
  }
  dg.putImageData(out, 0, 0);
  const GAP = 16, HEAD = 32;
  const s = document.createElement('canvas'); s.width = W * 3 + GAP * 2; s.height = H + HEAD; const sg = s.getContext('2d');
  sg.fillStyle = '#fff'; sg.fillRect(0, 0, s.width, s.height);
  sg.fillStyle = '#111'; sg.font = '600 16px sans-serif';
  [ia, ib, dc].forEach((img, k) => { sg.fillText(labels[k], k * (W + GAP) + 4, 22); sg.drawImage(img, k * (W + GAP), HEAD); });
  const diffRatio = bad / (W * H);
  return { width: W, height: H, diffRatio, score: Math.round((1 - diffRatio) * 10000) / 100, sideBySide: s.toDataURL('image/png').split(',')[1], diff: dc.toDataURL('image/png').split(',')[1] };
};
