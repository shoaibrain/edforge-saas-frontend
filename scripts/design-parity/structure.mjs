/**
 * Structural parity: the gate's pass/fail (calibration.json `structure`).
 *
 * The pixel score (probes.mjs composeDiff) measures registration: an approved
 * screen moved down 20 px scores about 55, so it cannot tell a shifted page
 * from slop (frontend-build/golden/gate-calibration.md). This compares what a
 * person sees instead: the landmarks of each page, read from its DOM, each
 * check measured inside its own section so one extra row above a section is
 * one finding, not a cascade. Row texts and pictures are never compared, so
 * fixture names and photos don't count.
 *
 * `landmarks` runs in a page (self-contained, it is serialized); `compareStructure`
 * runs in node on the two results.
 */

export const landmarks = (ignore) => {
  const skip = []
  for (const sel of ignore ?? []) {
    try {
      skip.push(...document.querySelectorAll(sel))
    } catch {
      // A Playwright-only selector: the mask still paints it out of the picture.
    }
  }
  const rgb = (c) => (String(c).match(/[\d.]+/g) ?? []).map(Number)
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.right < 0 || r.left > innerWidth) return false
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false
    return !skip.some((s) => s === el || s.contains(el))
  }
  const box = (el) => {
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }
  }
  const font = (el) => {
    const cs = getComputedStyle(el)
    return { family: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase(), size: parseFloat(cs.fontSize), weight: +cs.fontWeight, color: rgb(cs.color).slice(0, 3) }
  }
  const chrome = (el) => !!el.closest('nav, aside, [role=navigation], header, [role=banner], [role=dialog]')
  const main = document.querySelector('main') ?? document.body
  const all = (root, sel) => [...root.querySelectorAll(sel)].filter(visible)
  const page = (sel) => all(main, sel).filter((el) => !chrome(el) || el.closest('main header'))

  const groundOf = () => {
    for (const el of [main, document.body, document.documentElement]) {
      const c = rgb(getComputedStyle(el).backgroundColor)
      if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c.slice(0, 3)
    }
    return [255, 255, 255]
  }
  const hsl = ([r, g, b]) => {
    const [R, G, B] = [r / 255, g / 255, b / 255]
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2
    return { s: mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)), l }
  }
  const filled = all(document.body, 'button, a, [role=button]').filter((el) => {
    if (el.closest('nav, aside, [role=navigation]')) return false
    const c = rgb(getComputedStyle(el).backgroundColor)
    if (c.length < 3 || (c[3] ?? 1) < 0.9) return false
    const { s, l } = hsl(c)
    return s > 0.25 && l > 0.15 && l < 0.7 && el.getBoundingClientRect().height >= 24
  })

  const h1 = page('h1')[0]
  const search = page('input[type=search], input:not([type]), input[type=text]')
    .map((el) => el.closest('label, [role=search]') ?? el)
    .find((el) => el.getBoundingClientRect().height >= 28)
  const presets = page('[aria-pressed]').filter((el) => !el.closest('[role=radiogroup]'))
  const heads = page('h2')
  const ths = page('th, [role=columnheader]').filter((el) => el.textContent.trim())
  const table = ths[0]?.closest('table, [role=table], [role=grid]')
  const tb = table ? box(table) : null
  const rowEls = table
    ? [...table.querySelectorAll('tbody tr, [role=row]')].filter(visible).filter((r) => !r.querySelector('th, [role=columnheader]'))
    : page('li, [data-row-id], [role=listitem], .ef-group > *').filter((el) => el.getBoundingClientRect().height >= 40)
  const ys = rowEls.map((r) => r.getBoundingClientRect().top).sort((a, b) => a - b)
  const gaps = ys.slice(1).map((y, i) => y - ys[i]).filter((g) => g >= 20)
  const pitch = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : null

  const cell = rowEls[0] && [...rowEls[0].querySelectorAll('*')].find((el) => !el.children.length && el.textContent.trim() && visible(el))
  const crumb = all(document.body, '[aria-label*=readcrumb i]').length > 0
  const navLinks = all(document.body, 'nav a, aside a, nav button, aside button, [role=navigation] a, [role=tablist][aria-label=Main] [role=tab]').filter((el) => !el.closest('[aria-label*=readcrumb i]') && !el.closest('main'))

  const anchors = []
  if (h1) anchors.push({ id: 'title', ...box(h1) })
  if (search) anchors.push({ id: 'search', ...box(search) })
  for (const [i, h] of heads.entries()) anchors.push({ id: `heading ${i + 1}`, ...box(h) })
  if (ths[0]) anchors.push({ id: 'column header', ...box(ths[0]) })
  if (rowEls[0]) anchors.push({ id: 'first row', ...box(rowEls[0]) })
  anchors.sort((a, b) => a.y - b.y)

  const edges = [h1, search, table, ...heads].filter(Boolean).map(box)
  const ground = groundOf()
  const boxes = page('div, section, article, ul').filter((el) => {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    if (r.width * r.height < innerWidth * innerHeight * 0.03 || parseFloat(cs.borderTopLeftRadius) < 8) return false
    const c = rgb(cs.backgroundColor)
    const painted = c.length >= 3 && (c[3] ?? 1) > 0.5 && Math.hypot(c[0] - ground[0], c[1] - ground[1], c[2] - ground[2]) > 6
    return painted || parseFloat(cs.borderTopWidth) > 0
  })
  const cards = boxes.filter((el) => !boxes.some((o) => o !== el && o.contains(el))).length

  return {
    viewport: { w: innerWidth, h: innerHeight },
    ground,
    title: h1 ? { ...box(h1), ...font(h1) } : null,
    crumb,
    nav: navLinks.length,
    filled: filled.length,
    search: search ? box(search) : null,
    presets: presets.length,
    headings: heads.map((h) => ({ ...box(h), ...font(h) })),
    columns: ths.map((th) => ({ label: th.textContent.trim().toLowerCase().replace(/\s+/g, ' '), x: tb ? (th.getBoundingClientRect().left - tb.x) / tb.w : 0 })),
    headerFont: ths[0] ? font(ths[0]) : null,
    bodyFont: cell ? font(cell) : null,
    headerH: ths[0] ? Math.round(ths[0].closest('tr, [role=row]')?.getBoundingClientRect().height ?? ths[0].getBoundingClientRect().height) : null,
    pitch,
    anchors,
    left: edges.length ? Math.min(...edges.map((e) => e.x)) : null,
    right: edges.length ? Math.max(...edges.map((e) => e.x + e.w)) : null,
    cards,
    split: all(main, 'aside, [role=complementary]').length > 0,
  }
}

/** A wrong font, ground or second filled button fails a screen on its own, whatever the share. */
const CRITICAL = new Set(['title font', 'section heading font', 'column header font', 'row text font', 'page ground', 'filled buttons'])

const near = (a, b, tol) => Math.abs(a - b) <= tol
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Checks the two landmark sets; score = share passed. `opt` is calibration.json `structure`. */
export function compareStructure(d, r, opt) {
  const checks = []
  const check = (name, ok, design, react) => checks.push({ name, ok: !!ok, design, react, critical: CRITICAL.has(name) })
  const sameFont = (name, a, b) => check(name, a.family === b.family && near(a.size, b.size, T.fontSize) && near(a.weight, b.weight, T.fontWeight), `${a.family} ${a.size}/${a.weight}`, `${b.family} ${b.size}/${b.weight}`)
  const both = (name, a, b, fn) => {
    if (a == null && b == null) return
    if (a == null || b == null) return check(name, false, a == null ? 'none' : 'present', b == null ? 'none' : 'present')
    fn(a, b)
  }
  const T = opt.tolerance

  both('title', d.title, r.title, (a, b) => {
    check('title left edge', near(a.x, b.x, T.px), a.x, b.x)
    sameFont('title font', a, b)
    check('title colour', dist(a.color, b.color) <= T.colour, a.color.join(','), b.color.join(','))
  })
  check('breadcrumb', d.crumb === r.crumb, d.crumb ? 'shown' : 'none', r.crumb ? 'shown' : 'none')
  check('navigation entries', d.nav === r.nav, d.nav, r.nav)
  check('filled buttons', d.filled === r.filled, d.filled, r.filled)
  both('search', d.search, r.search, (a, b) => {
    check('search left edge', near(a.x, b.x, T.px), a.x, b.x)
    check('search height', near(a.h, b.h, T.height), a.h, b.h)
    check('search width', near(a.w / d.viewport.w, b.w / r.viewport.w, T.share), a.w, b.w)
  })
  if (d.presets || r.presets) check('presets', d.presets === r.presets, d.presets, r.presets)
  if (d.headings.length || r.headings.length) {
    check('section headings', d.headings.length === r.headings.length, d.headings.length, r.headings.length)
    both('section heading font', d.headings[0], r.headings[0], (a, b) => sameFont('section heading font', a, b))
  }
  if (d.columns.length || r.columns.length) {
    const dl = d.columns.map((c) => c.label).join(' | '), rl = r.columns.map((c) => c.label).join(' | ')
    check('columns', dl === rl, dl, rl)
    if (d.columns.length === r.columns.length && d.columns.length) {
      const worst = Math.max(...d.columns.map((c, i) => Math.abs(c.x - r.columns[i].x)))
      check('column positions', worst <= T.columns, 'design', `${Math.round(worst * 100)}% off`)
    }
    both('column header font', d.headerFont, r.headerFont, (a, b) => sameFont('column header font', a, b))
    both('header row height', d.headerH, r.headerH, (a, b) => check('header row height', near(a, b, T.height), a, b))
  }
  both('row text font', d.bodyFont, r.bodyFont, (a, b) => sameFont('row text font', a, b))
  both('row pitch', d.pitch, r.pitch, (a, b) => check('row pitch', near(a, b, T.pitch), a, b))
  const rIds = new Map(r.anchors.map((a) => [a.id, a]))
  const shared = d.anchors.filter((a) => rIds.has(a.id))
  for (let i = 1; i < shared.length; i++) {
    const [a0, a1] = [shared[i - 1], shared[i]]
    const [b0, b1] = [rIds.get(a0.id), rIds.get(a1.id)]
    const ga = a1.y - (a0.y + a0.h), gb = b1.y - (b0.y + b0.h)
    check(`space from ${a0.id} to ${a1.id}`, near(ga, gb, T.gap), ga, gb)
  }
  both('content left edge', d.left, r.left, (a, b) => check('content left edge', near(a, b, T.px), a, b))
  if (!d.split && !r.split) both('content right edge', d.right, r.right, (a, b) => check('content right edge', near(a, b, T.px), a, b))
  check('page ground', dist(d.ground, r.ground) <= T.colour, d.ground.join(','), r.ground.join(','))
  check('cards on the page', near(d.cards, r.cards, T.cards), d.cards, r.cards)

  const passed = checks.filter((c) => c.ok).length
  const failed = checks.filter((c) => !c.ok)
  return { score: checks.length ? Math.round((passed / checks.length) * 10000) / 100 : 100, total: checks.length, failed, critical: failed.filter((c) => c.critical).length }
}

/**
 * Every face, photo or avatar drawn the same on both sides: a flat disc where
 * each round picture is. The frame draws generated faces and the review school
 * serves photos, which are the same design. Run in a page before its screenshot.
 */
export const flattenFaces = () => {
  for (const el of document.querySelectorAll('img, svg, canvas, [style*="background-image"]')) {
    const r = el.getBoundingClientRect()
    if (r.width < 16 || r.width > 96 || Math.abs(r.width - r.height) > 2) continue
    const round = [el, el.parentElement].some((e) => e && parseFloat(getComputedStyle(e).borderTopLeftRadius) >= r.width / 2 - 2)
    if (!round || el.closest('button[aria-label], [role=img][aria-label*=icon i]')) continue
    const disc = document.createElement('div')
    disc.setAttribute('data-parity-face', '')
    disc.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:50%;background:#9a958c;z-index:2147483647;pointer-events:none`
    document.body.appendChild(disc)
  }
}
