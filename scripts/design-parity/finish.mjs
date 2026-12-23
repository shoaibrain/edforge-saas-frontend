/**
 * The browser-defaults finish check (G-13, rule L-7): what the browser draws by itself when a page
 * doesn't style it. Scroll bars, the focus ring, form controls and native pickers, text selection,
 * the tap highlight, overscroll, autofill and color-scheme. Each is read from a rendered page, the
 * approved frame and the React page alike, in Chromium and in WebKit, so a default the design
 * replaced and the build left in place fails, on Safari as well as Chrome.
 *
 * `finishProbe` runs in a page (self-contained, it is serialized); `compareFinish` runs in Node.
 * Values are computed styles, never the design's words.
 */

/** Reads the page's finish. Moves keyboard focus once (to the first focusable thing in the page). */
export const finishProbe = async () => {
  const cs = (el, pseudo) => getComputedStyle(el, pseudo ?? null)
  const html = document.documentElement
  const root = cs(html)
  const prop = (s, name) => s.getPropertyValue(name).trim()

  const scrollers = []
  for (const el of document.querySelectorAll('body *')) {
    const s = cs(el)
    const y = /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1
    const x = /(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1
    if (!y && !x) continue
    const r = el.getBoundingClientRect()
    if (r.width < 40 || r.height < 40) continue
    const borders = parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth)
    scrollers.push({
      thickness: y ? Math.round(el.offsetWidth - el.clientWidth - borders) : Math.round(el.offsetHeight - el.clientHeight - parseFloat(s.borderTopWidth) - parseFloat(s.borderBottomWidth)),
      width: prop(s, 'scrollbar-width') || 'auto',
      color: prop(s, 'scrollbar-color') || 'auto',
      overscroll: s.overscrollBehaviorY || 'auto',
    })
  }

  let autofill = false
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    const walk = (list) => {
      for (const rule of list) {
        if (rule.selectorText && /:(-webkit-)?autofill/.test(rule.selectorText)) autofill = true
        if (rule.cssRules) walk(rule.cssRules)
      }
    }
    walk(rules)
  }

  const kinds = { text: 'input:not([type]), input[type=text], input[type=search], input[type=email], input[type=tel], input[type=number], input[type=password]', checkbox: 'input[type=checkbox]', radio: 'input[type=radio]', select: 'select', textarea: 'textarea', range: 'input[type=range]' }
  const bodyFont = cs(document.body).fontFamily
  const controls = {}
  for (const [kind, sel] of Object.entries(kinds)) {
    const el = [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().width > 0)
    if (!el) continue
    const s = cs(el)
    controls[kind] = { appearance: s.appearance || prop(s, '-webkit-appearance') || 'auto', accent: s.accentColor, ownFont: s.fontFamily !== bodyFont }
  }
  const pickers = [...document.querySelectorAll('input[type=date], input[type=time], input[type=datetime-local], input[type=month], input[type=week], input[type=color]')].filter((e) => e.getBoundingClientRect().width > 0).length

  const sel = cs(document.body, '::selection')

  let focus = null
  const first = [...document.querySelectorAll('main a[href], main button, main input, main select, main textarea, main [tabindex]:not([tabindex="-1"]), a[href], button')].find((e) => e.getBoundingClientRect().width > 0 && !e.disabled)
  if (first) {
    first.focus({ focusVisible: true })
    if (document.activeElement === first) {
      const s = cs(first)
      focus = { outline: s.outlineStyle === 'none' || parseFloat(s.outlineWidth) === 0 ? 'none' : s.outlineStyle, outlineColor: s.outlineStyle === 'none' ? '' : s.outlineColor, ring: s.boxShadow !== 'none' }
    }
    first.blur()
  }

  return {
    colorScheme: root.colorScheme || 'normal',
    tapHighlight: prop(root, '-webkit-tap-highlight-color') || 'none',
    selection: `${sel.backgroundColor} / ${sel.color}`,
    rootBar: Math.max(0, window.innerWidth - html.clientWidth),
    rootOverscroll: root.overscrollBehaviorY || 'auto',
    scrollers,
    autofill,
    controls,
    pickers,
    focus,
  }
}

const looks = (list) => [...new Set(list.map((s) => `${s.thickness}px ${s.width} ${s.color}`))]

/** Every way React leaves a browser default the design replaced. Each item names one check. */
export function compareFinish(d, r) {
  const failed = []
  const check = (name, ok, design, react) => { if (!ok) failed.push({ name, design, react }) }
  check('color-scheme', d.colorScheme === r.colorScheme, d.colorScheme, r.colorScheme)
  check('tap highlight', d.tapHighlight === r.tapHighlight, d.tapHighlight, r.tapHighlight)
  check('text selection', d.selection === r.selection, d.selection, r.selection)
  check('page scroll bar', Math.abs(d.rootBar - r.rootBar) <= 1, d.rootBar, r.rootBar)
  check('page overscroll', d.rootOverscroll === r.rootOverscroll, d.rootOverscroll, r.rootOverscroll)
  const dl = looks(d.scrollers)
  const extra = looks(r.scrollers).filter((l) => !dl.includes(l) && !(d.scrollers.length === 0 && /^0px/.test(l)))
  check('scroll bars', !extra.length, dl.join('; ') || 'none drawn', extra.join('; '))
  check('autofill styled', !d.autofill || r.autofill, d.autofill, r.autofill)
  check('native pickers', r.pickers <= d.pickers, d.pickers, r.pickers)
  for (const [kind, rc] of Object.entries(r.controls)) {
    const dc = d.controls[kind]
    if (!dc) continue
    check(`${kind} control look`, dc.appearance === rc.appearance && dc.accent === rc.accent && dc.ownFont === rc.ownFont, JSON.stringify(dc), JSON.stringify(rc))
  }
  if (d.focus && r.focus) check('focus ring', d.focus.outline === r.focus.outline && d.focus.outlineColor === r.focus.outlineColor && d.focus.ring === r.focus.ring, JSON.stringify(d.focus), JSON.stringify(r.focus))
  else if (d.focus && !r.focus) check('focus ring', false, JSON.stringify(d.focus), 'nothing takes focus')
  return failed
}

/** Planted defaults for calibration: each puts back one thing the browser draws by itself. Each must fail. */
export const FINISH_DRIFTS = {
  'default-scroll-bars': '*, *:hover { scrollbar-width: auto !important; scrollbar-color: auto !important; } .d-phone, .d-phone *, .d-ipad, .d-ipad * { scrollbar-width: auto !important; }',
  'default-selection': '::selection { background: Highlight !important; color: HighlightText !important; }',
  'default-tap-highlight': 'html { -webkit-tap-highlight-color: rgba(0, 0, 0, 0.4) !important; }',
  'no-color-scheme': ':root, [data-theme], html { color-scheme: normal !important; }',
  'default-focus-ring': '*:focus, *:focus-visible { outline: auto !important; box-shadow: none !important; }',
}
