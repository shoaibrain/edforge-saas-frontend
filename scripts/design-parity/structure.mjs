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
 * Counted landmarks hard-fail (G-5): the navigation entries and their names,
 * the breadcrumb, filled buttons, columns, presets, tabs and segments inside
 * main, open sheets and every card must match exactly, whatever the share of
 * other checks that pass. So do the screen's fixed words (G-10): headings,
 * buttons, tabs, presets, column headers and status text, with row contents
 * and numbers left out. So does the row pitch, and so does the style vocabulary:
 * every distinct look of text (role, family, size, weight, colour, case,
 * tracking), of painted surfaces and their ::before and ::after (fill, gradient,
 * radius, shadow, each border and its colour) and of icons (size, paint, stroke)
 * anywhere on the page, with no text or position in it, so a data swap leaves it
 * alone and a look the design never uses fails. Outside rows each look is also
 * counted: a chip turned to a look the page draws elsewhere fails too. Positions,
 * spacing and sizes are measured with the calibration.json tolerances and decide
 * through the pass mark.
 *
 * `landmarks` runs in a page (self-contained, it is serialized); `compareStructure`
 * runs in node on the two results.
 */

export const landmarks = (arg) => {
  // A golden capture (`kit`) draws a kit without the app's frame: the frame's own parts outside main (the
  // sidebar, the top bar, the dock) are left out on both sides. Everything else, a kit's save bar or a sheet
  // outside main included, is compared. The frame is scored on the pages that draw it.
  const { ignore, kit } = Array.isArray(arg) || !arg ? { ignore: arg, kit: false } : arg
  const FRAME = 'aside, nav, header, [role=banner], [role=navigation], [role=complementary], .dock, [data-dock]'
  const skip = []
  for (const sel of ignore ?? []) {
    try {
      skip.push(...document.querySelectorAll(sel))
    } catch {
      // A Playwright-only selector: the mask still paints it out of the picture.
    }
  }
  // The page's content: its <main>. A design page drawn without one (Finance) marks it #main-content instead.
  const mainEl = document.querySelector('main')
  const main = mainEl ?? document.querySelector('#main-content') ?? document.body
  const MAIN = mainEl ? 'main' : '#main-content'
  const paints = new Map()
  /** Any computed colour as [r, g, b, a]: rgb() as it is, the rest (color(srgb …), oklab …) through a canvas. */
  const rgb = (c) => {
    const s = String(c)
    if (/^rgba?\(/.test(s)) return (s.match(/[\d.]+/g) ?? []).map(Number)
    if (!paints.has(s)) {
      const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')
      ctx.fillStyle = s
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
      paints.set(s, [r, g, b, Math.round((a / 255) * 100) / 100])
    }
    return paints.get(s)
  }
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.right < 0 || r.left > innerWidth) return false
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false
    // A clear parent hides its words too (the phone bar's title until the large one scrolls under it).
    for (let n = el.parentElement; n; n = n.parentElement) if (+getComputedStyle(n).opacity === 0) return false
    // Text for screen readers only (a 1px clipped span, as the design's .sr) is not what the eye reads.
    if ((r.width <= 1 && r.height <= 1) || /^rect\(0(px)?[ ,]/.test(cs.clip) || cs.clipPath === 'inset(50%)') return false
    if (kit && !el.closest(MAIN) && el.closest(FRAME)) return false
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
  const chrome = (el) => !!el.closest('nav, aside, .dock, [data-dock], [role=navigation], header, [role=banner], [role=dialog]')
  const all = (root, sel) => [...root.querySelectorAll(sel)].filter(visible)
  const page = (sel) => all(main, sel).filter((el) => !chrome(el) || el.closest(`${MAIN} header`))

  const groundOf = () => {
    // Without a <main>, the ground is whatever paints under the content: the frame around it, not the stage behind it.
    const under = [main, document.body, document.documentElement]
    if (!mainEl) for (let up = main.parentElement, i = 1; up && up !== document.body; up = up.parentElement) under.splice(i++, 0, up)
    for (const el of under) {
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
    if (el.closest('nav, aside, .dock, [data-dock], [role=navigation]')) return false
    const c = rgb(getComputedStyle(el).backgroundColor)
    if (c.length < 3 || (c[3] ?? 1) < 0.9) return false
    const { s, l } = hsl(c)
    return s > 0.25 && l > 0.15 && l < 0.7 && el.getBoundingClientRect().height >= 24
  })

  const h1 = page('h1')[0]
  const search = page('input[type=search], input:not([type]), input[type=text]')
    .map((el) => el.closest('label, [role=search]') ?? el)
    .find((el) => el.getBoundingClientRect().height >= 28)
  // A segmented control is one thing in both forms: the design's `.ef-seg` of pressed buttons and the
  // build's radiogroup. Its choices are segments, never presets.
  const SEG = '.ef-seg, [role=radiogroup]'
  const presets = page('[aria-pressed]').filter((el) => !el.closest(SEG))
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
  const crumbNav = all(document.body, '[aria-label*=readcrumb i]')[0]
  // A level is a list item or, without a list, any element holding words: the design writes the page
  // you are on as a bare <b> or <span> after the links.
  const levels = (nav) => {
    const items = [...nav.querySelectorAll('li')].filter(visible)
    if (items.length) return items
    const worded = [...nav.querySelectorAll('*')].filter((el) => visible(el) && !el.closest('[aria-hidden=true], svg') && [...el.childNodes].some((n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.textContent)))
    return [...new Set(worded.map((el) => el.closest('a, [aria-current]') ?? el))]
  }
  const crumbLevels = crumbNav ? levels(crumbNav) : []
  const crumbs = crumbNav ? Math.max(1, crumbLevels.length) : 0
  const crumbIds = crumbLevels.map((el) => el.textContent.trim()).filter((t) => /\b[0-9a-f]{8}-[0-9a-f]{4}-|\b[a-z]{2,5}[- _]0\d{1,}\b/i.test(t))
  // The words of each level, numbers kept: "8 B" is another class than "5 A".
  const crumbWords = crumbLevels.map((el) => el.textContent.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).filter(Boolean).join(' > ')
  const navLinks = all(document.body, 'nav a, aside a, nav button, aside button, [role=navigation] a, [role=tablist] [role=tab], .dock a, .dock button, [data-dock] a, [data-dock] button').filter((el) => !el.closest('[aria-label*=readcrumb i]') && !el.closest(MAIN))
  // Text nodes joined with spaces, so "All" + "12" in two spans reads as one would say it.
  const spoken = (el) => {
    const parts = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent.trim()) parts.push(n.textContent.trim())
    return parts.join(' ')
  }
  const plain = (text) => text.toLowerCase().replace(/\d+([.,:]\d+)*/g, '#').replace(/[:,.;!?·•()]/g, ' ').replace(/\s+/g, ' ').trim()
  // What the eye reads in a control: no key cap, face or screen-reader-only text.
  const shown = (el) => {
    const parts = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.parentElement
      if (n.textContent.trim() && !at.closest('kbd, svg, [data-avatar="initials"], .ef-av') && (at === el || visible(at))) parts.push(n.textContent.trim())
    }
    return plain(parts.join(' '))
  }
  // A control's spoken name; where it has a name of its own and shows words too, both, as `name\n words`.
  const word = (el) => {
    const label = el.getAttribute('aria-label')
    if (!label) return plain(spoken(el))
    const seen = shown(el)
    return seen ? `${plain(label)}\n${seen}` : plain(label)
  }
  const tabs = page('[role=tab]').filter((el) => !el.closest('[role=dialog]'))
  const segments = page('[role=radiogroup] [role=radio], [role=radiogroup] [aria-checked], .ef-seg [aria-pressed]').filter((el) => !el.closest('[role=dialog]') && !el.closest('form, fieldset'))
  const sheets = all(document.body, '[role=dialog], [role=alertdialog], dialog[open]')
  // A calendar item is a row of school data too (G-10): the build marks every one [data-item]; the
  // design names them by view (month cell, event, Schedule row, own day, all-day chip, Day items, class wall).
  const inRow = (el) => !!el.closest('tbody tr, [role=row], [data-row-id], [role=listitem], li, [data-item], .cal-mc, .cal-ev, .cal-ag, .cal-orow, .cal-chip, .bd-ev, .bd-ad, .cal-exr, .cal-cc') && !el.closest('th, [role=columnheader]')
  const wordRoots = [main, ...sheets]
  // A link filled like a button ("Open full page") reads as the button the design draws: it goes to a
  // page, so the app writes it as a link.
  const buttonLink = (el) => {
    if (!el.matches('a[href]') || el.closest('nav, .dock, [data-dock], [role=navigation]') || el.querySelector('h1, h2, h3, p, div')) return false
    // A list row that opens its record is a row, however it is filled: the design lists it in a group, the app in a list.
    if (inRow(el) || el.matches('.ef-group > a, .ef-rowitem')) return false
    const c = rgb(getComputedStyle(el).backgroundColor)
    const { height } = el.getBoundingClientRect()
    return c.length >= 3 && (c[3] ?? 1) > 0.05 && height >= 28 && height <= 56
  }
  const fixed = wordRoots.flatMap((root) => all(root, 'h1, h2, h3, a, button, [role=button], [role=tab], [aria-pressed], th, [role=columnheader], [role=status], [role=alert]').filter((el) => !el.matches('a:not([role], [aria-pressed])') || buttonLink(el)))
    .filter((el, i, a) => a.indexOf(el) === i && !inRow(el) && !el.closest('nav, .dock, [data-dock], [role=navigation]'))
    .map(word)
    .filter((w) => w && w !== '#')

  const anchors = []
  if (h1) anchors.push({ id: 'title', ...box(h1) })
  if (search) anchors.push({ id: 'search', ...box(search) })
  for (const [i, h] of heads.entries()) anchors.push({ id: `heading ${i + 1}`, ...box(h) })
  if (ths[0]) anchors.push({ id: 'column header', ...box(ths[0]) })
  if (rowEls[0]) anchors.push({ id: 'first row', ...box(rowEls[0]) })
  anchors.sort((a, b) => a.y - b.y)

  const edges = [h1, search, table, ...heads].filter(Boolean).map(box)
  const ground = groundOf()
  // A card can be a link (the design's teacher cards are <a>); an inline link never passes the size test.
  const boxes = page('div, section, article, ul, a').filter((el) => {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    // By size, not area: an area cut-off counted a card in or out as its text wrapped.
    if (r.width < Math.min(240, innerWidth * 0.3) || r.height < 40 || parseFloat(cs.borderTopLeftRadius) < 8) return false
    const c = rgb(cs.backgroundColor)
    const painted = c.length >= 3 && (c[3] ?? 1) > 0.5 && Math.hypot(c[0] - ground[0], c[1] - ground[1], c[2] - ground[2]) > 6
    return painted || parseFloat(cs.borderTopWidth) > 0
  })
  const cards = boxes.filter((el) => !boxes.some((o) => o !== el && o.contains(el))).length

  const roleOf = (el) => {
    const r = el.closest('h1, h2, h3, h4, h5, h6, button, [role=button], [role=tab], a, th, [role=columnheader], label, input, select, textarea')
    // The design draws a dock place as a button; it goes to a place, so it reads as the link the app uses.
    // Only the dock's places: every other button, in the dock too, stays a button.
    if (r?.matches('.dock button.tab')) return 'a'
    // The kit's scrolled phone title is a span that opens the list's sheet on a tap; the app draws a button.
    if (!r && el.closest('.pbar.pl-sub.glassy .inl')) return 'button'
    if (r && buttonLink(r)) return 'button'
    return r ? (r.getAttribute('role') ?? r.tagName.toLowerCase()) : 'text'
  }
  // A person's circle, photo or initials, is a face: whose it is and how it is dimmed is data.
  // The design reuses .ef-av for loading circles (.ef-skel) and icon discs (an svg inside); those are not faces.
  const FACE = '[data-parity-face], [data-avatar="initials"], .ef-av:not(.ef-skel):not(:has(> svg))'
  const rgba = (c) => {
    const v = rgb(c)
    return v.length >= 3 ? [v[0], v[1], v[2], v[3] ?? 1] : [0, 0, 0, 0]
  }
  const px = (v) => Math.round(parseFloat(v) || 0)
  // What a person sees is faded by every ancestor's opacity, not only the element's own.
  const fade = (el) => {
    let o = 1
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity)
    return Math.round(o * 20) / 20
  }
  const typeLooks = new Map()
  const surfaceLooks = new Map()
  const iconLooks = new Map()
  // How often each look appears outside rows and navigation: a look the design draws twice there may not appear three times.
  const counted = new Map()
  const tally = (kind, look, el) => {
    if (inRow(el) || el.closest('nav, .dock, [data-dock], [role=navigation]')) return
    const key = `${kind} ${JSON.stringify(look)}`
    counted.set(key, { kind, look, n: (counted.get(key)?.n ?? 0) + 1 })
  }
  const SIDES = ['Top', 'Right', 'Bottom', 'Left']
  // The opaque colour an element is painted on.
  const behind = (el) => {
    for (let up = el.parentElement; up; up = up.parentElement) {
      const c = rgba(getComputedStyle(up).backgroundColor)
      if (c[3] > 0.99) return c
      // A tint in between changes what shows behind, so the fill is not the colour already there.
      if (c[3] >= 0.05) return null
    }
    return null
  }
  const surface = (cs, w, h, animated, opacity, on) => {
    let bg = rgba(cs.backgroundColor)
    // A gradient by its stops, so one gradient swapped for another is a new look; a picture is not a look.
    const image = /gradient/.test(cs.backgroundImage) ? cs.backgroundImage.replace(/url\([^)]*\)/g, 'url').replace(/\s+/g, ' ') : null
    // A running animation (a live dot's pulse) moves its shadow from frame to frame.
    // Layers that draw nothing (a clear colour, or all four lengths 0) are left out: a Tailwind ring or
    // shadow class computes to several such layers in front of the one that shows.
    const COLOR = /rgba?\([^)]*\)|color\([^)]*\)|ok\w+\([^)]*\)/g
    const layers = cs.boxShadow === 'none' || animated ? [] : cs.boxShadow.split(/,(?![^(]*\))/).filter((l) => {
      const c = l.match(COLOR)?.[0]
      const lengths = (l.replace(COLOR, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat)
      return !(c && rgba(c)[3] < 0.01) && lengths.some((v) => v !== 0)
    })
    const shadow = layers.length ? layers.join(',') : null
    const sides = SIDES.map((s) => (cs[`border${s}Style`] === 'none' ? 0 : px(cs[`border${s}Width`])))
    if (bg[3] < 0.05 && !image && !shadow && !sides.some(Boolean)) return null
    // A boxed control filled with the colour already behind it looks as one with no fill does.
    if (on && sides.some(Boolean) && String(bg) === String(on())) bg = [0, 0, 0, 0]
    const radius = parseFloat(cs.borderTopLeftRadius) || 0
    return {
      fill: bg[3] < 0.05 ? null : bg,
      image,
      radius: radius > 0 && w > 0 && h > 0 && radius >= Math.min(w, h) / 2 - 1 ? 'round' : Math.round(radius),
      shadow: shadow ? { px: (shadow.replace(/rgba?\([^)]*\)|color\([^)]*\)|ok\w+\([^)]*\)/g, '').match(/-?[\d.]+px/g) ?? []).map(px), colors: (shadow.match(/rgba?\([^)]*\)|color\([^)]*\)|ok\w+\([^)]*\)/g) ?? []).map(rgba) } : null,
      border: sides.join(' '),
      borderColors: SIDES.filter((_, i) => sides[i]).map((s) => rgba(cs[`border${s}Color`])),
      opacity,
    }
  }
  for (const el of document.body.querySelectorAll('svg')) {
    if (el.closest('[data-parity-face]') || el.parentElement?.closest('svg') || !visible(el)) continue
    const r = el.getBoundingClientRect()
    // Icons only: a chart's size follows its data and the width it is given.
    if (Math.max(r.width, r.height) > 48) continue
    const shapes = [el, ...el.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse, use, text')]
    const paint = new Set()
    let stroke = 0
    for (const s of shapes) {
      const cs = getComputedStyle(s)
      if (s !== el && (cs.display === 'none' || cs.visibility === 'hidden')) continue
      for (const v of [cs.fill, cs.stroke]) if (v && v !== 'none' && !/^url/.test(v) && rgba(v)[3] > 0.05) paint.add(JSON.stringify(rgba(v)))
      if (!stroke && s !== el && cs.stroke !== 'none') stroke = Math.round(parseFloat(cs.strokeWidth) * 4) / 4
    }
    const look = { w: Math.round(r.width), h: Math.round(r.height), paint: [...paint].sort().map((p) => JSON.parse(p)), stroke }
    iconLooks.set(JSON.stringify(look), look)
    tally('icon', look, el)
  }
  const generated = (el, content) => {
    const attr = /^attr\(([\w-]+)\)$/.exec(content)
    if (attr) return el.getAttribute(attr[1]) ?? ''
    return /^"(.*)"$/.exec(content)?.[1] ?? ''
  }
  // A shortcut is drawn as a key cap, or starts with a modifier key; either may be written by CSS.
  // Ctrl, Cmd and Alt need a "+" or a space before one key, so "Altman" and "Alt text" stay words.
  const SHORTCUT = /^\s*([⌘⌃⌥⇧]+\s*|(ctrl|cmd|alt)(\s*\+\s*|\s+))([^\s]|enter|return|esc|tab|space|delete|f\d{1,2})\s*$/i
  const keys = []
  const key = (el, text) => {
    const k = text.replace(/\s+/g, '').toLowerCase()
    if (k && (el.matches('kbd') || SHORTCUT.test(text))) keys.push(k)
  }
  // A face's circle and the letters in it, or the letters it would draw where it holds a picture
  // instead: the sample school may show either. Whose face it is stays data.
  // Initials drawn in a 100-unit square: paths of a 1000-unit font at `scale`.
  const initialsPicture = (img) => {
    const src = img.getAttribute?.('src') ?? ''
    if (!src.startsWith('data:image/svg+xml')) return 0
    const svg = decodeURIComponent(src.split('#')[0])
    return svg.includes('viewBox="0 0 100 100"') && svg.includes('<path') ? +(/scale\(([\d.]+)\)/.exec(svg)?.[1] ?? 0) * 10 : 0
  }
  const faces = new Map()
  const pictures = new Map()
  const faceLook = (into, face, el) => {
    const cs = getComputedStyle(el)
    const look = { disc: Math.round(face.getBoundingClientRect().width), size: Math.round(parseFloat(cs.fontSize) * 2) / 2, weight: +cs.fontWeight }
    into.set(JSON.stringify(look), look)
  }
  for (const face of all(document.body, FACE)) {
    if (face.matches('[data-parity-face]')) continue
    let lettered = false
    for (const el of [face, ...face.querySelectorAll('*')]) {
      const drawn = ['::before', '::after'].map((p) => getComputedStyle(el, p).content).map((c) => (c === 'none' ? '' : generated(el, c))).join('')
      const written = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('')
      if (!/\p{L}/u.test(written + drawn) || !visible(el)) continue
      lettered = true
      faceLook(faces, face, el)
    }
    if (!lettered && face.matches('img') && !initialsPicture(face) && visible(face)) faceLook(pictures, face, face)
  }
  // The design draws most initials into a picture, so its letters are read from the drawing.
  for (const img of all(document.body, 'img')) {
    const scale = initialsPicture(img)
    if (!scale) continue
    const disc = Math.round(img.getBoundingClientRect().width)
    const look = { disc, size: Math.round(disc * scale * 2) / 2, weight: 600 }
    faces.set(JSON.stringify(look), look)
  }
  // A heading over a group of rows: its whole row in a table, else the heading itself.
  const groupHeights = page('[scope=rowgroup], h3').map((el) => Math.round((el.closest('tr') ?? el).getBoundingClientRect().height))
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest(`script, style, template, svg, ${FACE}`) || !visible(el)) continue
    const cs = getComputedStyle(el)
    const running = el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect?.target === el).map((a) => a.effect.pseudoElement ?? null)
    const type = (style, opacity) => {
      const t = {
        role: roleOf(el),
        family: style.fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase(),
        size: Math.round(parseFloat(style.fontSize) * 2) / 2,
        weight: +style.fontWeight,
        color: rgba(style.color),
        transform: style.textTransform,
        spacing: style.letterSpacing === 'normal' ? 0 : Math.round(parseFloat(style.letterSpacing) * 10) / 10,
        italic: style.fontStyle !== 'normal',
        leading: style.lineHeight === 'normal' ? 'normal' : Math.round((parseFloat(style.lineHeight) / parseFloat(style.fontSize)) * 20) / 20,
        opacity,
      }
      typeLooks.set(JSON.stringify(t), t)
      tally('text', t, el)
    }
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo)
      if (ps.content === 'none' || ps.display === 'none' || ps.visibility === 'hidden') continue
      const opacity = Math.round(fade(el) * parseFloat(ps.opacity) * 20) / 20
      // Words drawn by CSS (a shortcut kept out of a button's text) are words on the screen.
      if (/[\p{L}\p{N}]/u.test(generated(el, ps.content))) {
        type(ps, opacity)
        if (!el.matches('kbd')) key(el, generated(el, ps.content))
      }
      const look = surface(ps, parseFloat(ps.width) || 0, parseFloat(ps.height) || 0, running.includes(pseudo), opacity)
      if (!look) continue
      surfaceLooks.set(JSON.stringify(look), look)
      tally('surface', look, el)
    }
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) type(cs, fade(el))
    if (el.matches('kbd')) key(el, el.textContent.trim() || ['::before', '::after'].map((p) => generated(el, getComputedStyle(el, p).content)).join(''))
    else if (!el.closest('kbd')) key(el, [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''))
    const r = el.getBoundingClientRect()
    const look = surface(cs, r.width, r.height, running.includes(null), fade(el), () => behind(el))
    if (!look) continue
    surfaceLooks.set(JSON.stringify(look), look)
    tally('surface', look, el)
  }

  return {
    viewport: { w: innerWidth, h: innerHeight },
    ground,
    title: h1 ? { ...box(h1), ...font(h1) } : null,
    crumbs,
    crumbWords,
    keys: keys.sort(),
    faces: [...faces.values()],
    pictureFaces: [...pictures.values()],
    groupHeights,
    crumbIds: [...new Set(crumbIds)],
    nav: navLinks.length,
    navLabels: navLinks.map(word).sort(),
    filled: filled.length,
    filledLabels: filled.filter((el) => !inRow(el)).map(word).sort(),
    tabs: tabs.map(word),
    segments: segments.map(word),
    sheets: sheets.length,
    words: fixed.sort(),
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
    typeLooks: [...typeLooks.values()],
    surfaceLooks: [...surfaceLooks.values()],
    iconLooks: [...iconLooks.values()],
    lookCounts: [...counted.values()],
  }
}

/**
 * Hard fails: a wrong font or ground, and every counted landmark. Each fails a screen on its own,
 * whatever the share of other checks that pass.
 */
const CRITICAL = new Set([
  'title font', 'section heading font', 'column header font', 'row text font', 'page ground',
  'filled buttons', 'filled button names', 'breadcrumb', 'breadcrumb words', 'breadcrumb shows an id', 'key hints', 'face initials', 'group headings', 'navigation entries', 'navigation names',
  'columns', 'presets', 'tabs in the page', 'segments', 'sheets', 'cards on the page', 'section headings', 'fixed words',
  'text styles', 'surface styles', 'icon styles', 'looks outside rows', 'row pitch', 'People figure',
])

/** What one multiset has that the other lacks, both ways, for a readable finding. */
const delta = (a, b) => {
  const left = [...a], right = [...b]
  const take = (same) => {
    for (const w of [...left]) {
      const i = right.findIndex((o) => same(w, o))
      if (i >= 0) {
        right.splice(i, 1)
        left.splice(left.indexOf(w), 1)
      }
    }
  }
  const name = (w) => w.split('\n')[0]
  take((design, app) => name(design) === name(app))
  // A spoken name may differ from the design's when it says the words on the control, and those are the design's.
  take((design, app) => {
    const [, seen] = design.split('\n')
    const [spokenName, appSeen] = app.split('\n')
    return !!seen && seen === appSeen && ` ${spokenName} `.includes(` ${appSeen} `)
  })
  return { missing: left, extra: right }
}
const say = (list) => (list.length ? list.slice(0, 8).map((w) => `"${w.replace('\n', '" showing "')}"`).join(', ') + (list.length > 8 ? ` and ${list.length - 8} more` : '') : 'none')

const near = (a, b, tol) => Math.abs(a - b) <= tol
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** rgba distance with alpha on the same 0-255 scale; two clear colours are the same whatever their rgb. */
const tint = (a, b) => {
  if (!a || !b) return a === b ? 0 : Infinity
  if (a[3] < 0.05 && b[3] < 0.05) return 0
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], (a[3] - b[3]) * 255)
}
const showColour = (c) => (c ? `rgba(${c.map((v, i) => (i === 3 ? +v.toFixed(2) : v)).join(',')})` : 'none')
const showType = (t) => `${t.role} ${t.family} ${t.size}/${t.weight} ${showColour(t.color)}${t.transform !== 'none' ? ` ${t.transform}` : ''}${t.spacing ? ` tracking ${t.spacing}` : ''}${t.italic ? ' italic' : ''}${t.leading !== undefined && t.leading !== 'normal' ? ` leading ${t.leading}` : ''}${(t.opacity ?? 1) < 1 ? ` opacity ${t.opacity}` : ''}`
const showSurface = (s) => [s.fill && `fill ${showColour(s.fill)}`, s.image && 'gradient', `radius ${s.radius}`, s.shadow && `shadow ${s.shadow.px.join(' ')}`, s.border !== '0 0 0 0' && `border ${s.border} ${(s.borderColors ?? []).map(showColour).join(' ')}`, (s.opacity ?? 1) < 1 && `opacity ${s.opacity}`].filter(Boolean).join(', ')
const showIcon = (i) => `icon ${i.w}x${i.h} ${i.paint.map(showColour).join(' ') || 'unpainted'}${i.stroke ? ` stroke ${i.stroke}` : ''}`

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
  const counted = (name, a, b) => {
    const { missing, extra } = delta(a, b)
    check(name, !missing.length && !extra.length, missing.length || extra.length ? `has ${say(missing)}` : a.length, missing.length || extra.length ? `has ${say(extra)}` : b.length)
  }
  check('breadcrumb', d.crumbs === r.crumbs, d.crumbs ? `${d.crumbs} levels` : 'none', r.crumbs ? `${r.crumbs} levels` : 'none')
  if (d.crumbs === r.crumbs) check('breadcrumb words', d.crumbWords === r.crumbWords, d.crumbWords, r.crumbWords)
  if (d.keys?.length || r.keys?.length) counted('key hints', d.keys ?? [], r.keys ?? [])
  const DF = d.faces ?? [], RF = r.faces ?? []
  if (DF.length || RF.length) {
    const sameFace = (a, b) => near(a.disc, b.disc, 1) && near(a.size, b.size, T.fontSize) && a.weight === b.weight
    const only = (xs, ys) => xs.filter((x) => !ys.some((y) => sameFace(x, y))).map((f) => `${f.size}/${f.weight} in a ${f.disc}px circle`)
    const missing = only(DF, [...RF, ...(r.pictureFaces ?? [])]), extra = only(RF, [...DF, ...(d.pictureFaces ?? [])])
    check('face initials', !missing.length && !extra.length, missing.length ? say(missing) : `${DF.length} sizes`, extra.length ? say(extra) : `${RF.length} sizes`)
  }
  if (d.groupHeights?.length || r.groupHeights?.length) {
    const a = d.groupHeights ?? [], b = r.groupHeights ?? []
    check('group headings', a.length === b.length && a.every((h, i) => near(h, b[i], T.height)), a.join(' '), b.join(' '))
  }
  if (r.crumbIds.length) check('breadcrumb shows an id', false, 'names', say(r.crumbIds))
  check('navigation entries', d.nav === r.nav, d.nav, r.nav)
  counted('navigation names', d.navLabels, r.navLabels)
  // Numbers in names are data, so the one figure a leader acts on is compared by itself.
  if (d.peopleFigure != null && r.peopleFigure != null) check('People figure', d.peopleFigure === r.peopleFigure, d.peopleFigure, r.peopleFigure)
  check('filled buttons', d.filled === r.filled, d.filled, r.filled)
  if (d.filled === r.filled) counted('filled button names', d.filledLabels, r.filledLabels)
  if (d.tabs.length || r.tabs.length) counted('tabs in the page', d.tabs, r.tabs)
  if (d.segments.length || r.segments.length) counted('segments', d.segments, r.segments)
  check('sheets', d.sheets === r.sheets, d.sheets, r.sheets)
  counted('fixed words', d.words, r.words)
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
  check('cards on the page', d.cards === r.cards, d.cards, r.cards)

  const sameType = (a, b) => a.role === b.role && a.family === b.family && near(a.size, b.size, T.fontSize) && near(a.weight, b.weight, T.fontWeight) && tint(a.color, b.color) <= T.colour && a.transform === b.transform && near(a.spacing, b.spacing, 0.3) && a.italic === b.italic && (a.leading === b.leading || (typeof a.leading === 'number' && typeof b.leading === 'number' && near(a.leading, b.leading, 0.05))) && near(a.opacity ?? 1, b.opacity ?? 1, 0.05)
  const sameShadow = (a, b) => (!a || !b ? a === b : a.px.length === b.px.length && a.px.every((v, i) => near(v, b.px[i], 1)) && a.colors.length === b.colors.length && a.colors.every((c, i) => tint(c, b.colors[i]) <= T.colour))
  const sameColours = (a = [], b = []) => a.length === b.length && a.every((c, i) => tint(c, b[i]) <= T.colour)
  const sameSurface = (a, b) => tint(a.fill, b.fill) <= T.colour && a.image === b.image && (a.radius === b.radius || (typeof a.radius === 'number' && typeof b.radius === 'number' && near(a.radius, b.radius, 1))) && sameShadow(a.shadow, b.shadow) && a.border === b.border && sameColours(a.borderColors, b.borderColors) && near(a.opacity ?? 1, b.opacity ?? 1, 0.05)
  const sameIcon = (a, b) => near(a.w, b.w, 1) && near(a.h, b.h, 1) && sameColours(a.paint, b.paint) && near(a.stroke, b.stroke, 0.25)
  const vocabulary = (name, A, B, same, show) => {
    const extra = B.filter((b) => !A.some((a) => same(a, b)))
    const missing = A.filter((a) => !B.some((b) => same(a, b)))
    const list = (xs) => xs.slice(0, 6).map(show).join('; ') + (xs.length > 6 ? ` and ${xs.length - 6} more` : '')
    check(name, !extra.length, `${A.length} looks`, extra.length ? `adds ${list(extra)}` : `${B.length} looks`)
    check(`${name} the design uses`, !missing.length, missing.length ? list(missing) : `${A.length} looks`, missing.length ? 'not drawn' : `${B.length} looks`)
  }
  vocabulary('text styles', d.typeLooks ?? [], r.typeLooks ?? [], sameType, showType)
  vocabulary('surface styles', d.surfaceLooks ?? [], r.surfaceLooks ?? [], sameSurface, showSurface)
  vocabulary('icon styles', d.iconLooks ?? [], r.iconLooks ?? [], sameIcon, showIcon)
  // Outside rows a look is counted too: a status chip turned to another look the page already draws elsewhere.
  const SAME = { text: sameType, surface: sameSurface, icon: sameIcon }
  const SHOW = { text: showType, surface: showSurface, icon: showIcon }
  const DL = d.lookCounts ?? []
  const seen = new Map(DL.map((dl) => [dl, 0]))
  const over = []
  for (const rl of r.lookCounts ?? []) {
    const twin = DL.find((dl) => dl.kind === rl.kind && JSON.stringify(dl.look) === JSON.stringify(rl.look)) ?? DL.find((dl) => dl.kind === rl.kind && SAME[rl.kind](dl.look, rl.look))
    if (twin) seen.set(twin, seen.get(twin) + rl.n)
    else over.push(`${SHOW[rl.kind](rl.look)} ${rl.n} times, not outside rows in the design`)
  }
  over.push(...DL.filter((dl) => seen.get(dl) > dl.n).map((dl) => `${SHOW[dl.kind](dl.look)} ${seen.get(dl)} times, not ${dl.n}`))
  check('looks outside rows', !over.length, `${(d.lookCounts ?? []).length} looks`, over.length ? over.slice(0, 6).join('; ') + (over.length > 6 ? ` and ${over.length - 6} more` : '') : 'as counted')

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
/**
 * The one known gap the judge excuses: the leave figure on a leader's People.
 * The app draws it only once the frame can get it from a combined count
 * (edforge#2555), so a page opened directly has none. Excused only when it is
 * absent; a figure that differs, and every other missing one, still fails.
 */
export const PEOPLE_GAP = "the leave figure on a leader's People (edforge#2555)"
const LEADERS = ['admin', 'principal', 'vice-principal', 'vp']
export const peopleGap = (persona, design, app) => LEADERS.includes(persona) && design != null && app == null

/**
 * The figure on the People place, or null. `hide` takes it and the name that says
 * it off the page so the rest can be compared without it; `restore` puts both
 * back. Self-contained (it is serialized).
 */
export const peopleFigure = (mode) => {
  if (mode === 'restore') {
    for (const undo of window.__peopleGap ?? []) undo()
    window.__peopleGap = []
    return null
  }
  const BADGE = '.sbcount, .dbadge, [data-sidebar-badge], [data-dock-badge]'
  const found = [...document.querySelectorAll(BADGE)].flatMap((badge) => {
    const entry = badge.closest('a, button')
    const rest = entry?.cloneNode(true)
    rest?.querySelectorAll(BADGE).forEach((b) => b.remove())
    return rest?.textContent.trim() === 'People' && badge.getBoundingClientRect().width > 0 ? [{ entry, badge }] : []
  })
  const figure = found[0]?.badge.textContent.trim() ?? null
  if (mode === 'hide') {
    window.__peopleGap = found.map(({ entry, badge }) => {
      const name = entry.getAttribute('aria-label')
      const next = badge.nextSibling
      const parent = badge.parentNode
      entry.removeAttribute('aria-label')
      badge.remove()
      return () => {
        parent.insertBefore(badge, next)
        if (name !== null) entry.setAttribute('aria-label', name)
      }
    })
  }
  return figure
}

/**
 * Wait out the motion on screen before anything is read: a backdrop read while it
 * fades in has the wrong alpha, and a sheet still sliding the wrong place.
 * Infinite motion (a live dot's pulse) is left running; what outlasts `waitMs` is
 * jumped to its end. The page's clock is pinned for captures, so the limit is a
 * timer, not Date. Self-contained (it is serialized).
 */
export const motionDone = async ({ waitMs = 3000 } = {}) => {
  const running = () => document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))
  // Two frames: a transition only exists once the style that starts it has been computed.
  const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  let late = false
  const limit = new Promise((done) => setTimeout(() => { late = true; done() }, waitMs))
  await frames()
  let left = running()
  while (left.length && !late) {
    // One motion may start the next; look again once these have ended (a cancelled one rejects).
    await Promise.race([Promise.allSettled(left.map((a) => a.finished)), limit])
    await frames()
    left = running()
  }
  for (const a of left) a.finish()
}

