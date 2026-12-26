/**
 * The parts check (report only): which parts of the approved drawing the built page lacks, or draws as
 * another control, by name. Spacing, colour and type are the structure check's business, not this one's.
 *
 * It reads the one state the capture reaches, so a part that only shows with certain data (a refund
 * waiting) or after a step the map entry doesn't take is listed too.
 *
 * `pageParts` runs in a page (self-contained, it is serialized); `compareParts` runs in node.
 */

export const pageParts = () => {
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width <= 1 || r.height <= 1 || r.right < 0 || r.left > innerWidth) return false
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n)
      if (cs.display === 'none' || +cs.opacity === 0 || (n === el && cs.visibility === 'hidden')) return false
    }
    return true
  }
  // The frame (sidebar, dock places, breadcrumb) is scored on its own: not a page's part.
  // A dock's buttons are the page's actions on a phone, though the dock itself is frame.
  const action = (el) => el.matches('button:not(.tab):not([role=tab])') && !!el.closest('.dock, .ef-dock, [data-dock]')
  const frame = (el) => !action(el) && !!el.closest('nav, aside[aria-label], .side, .sidebar, [data-sidebar], [role=navigation], .dock, .ef-dock, [aria-label*=readcrumb i]') && !el.closest('main aside')
  const words = (el) => {
    const out = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.parentElement
      if (n.textContent.trim() && !at.closest('kbd, svg, script, style, [data-avatar="initials"], .ef-av') && visible(at)) out.push(n.textContent.trim())
    }
    return out.join(' ').replace(/\s+/g, ' ')
  }
  const labelled = (el) =>
    (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim() || el.getAttribute('aria-label') || ''
  const fieldName = (el) =>
    labelled(el) || [...(el.labels ?? [])].map(words).join(' ') || (el.closest('label') ? words(el.closest('label')) : '') || el.getAttribute('placeholder') || el.getAttribute('title') || ''
  const inRow = (el) => !!el.closest('tbody tr, [role=row], li, [role=listitem], [data-row-id], [data-item], .ef-rowitem, .ef-group > *')
  const parts = []
  const seen = new Set()
  const add = (kind, el, name) => {
    if (seen.has(el)) return
    seen.add(el)
    // A name nobody sees (a row's tick box, an icon button) is worded however its builder liked.
    const read = [...(el.labels ?? []), el.closest('label') ?? el].some((l) => words(l))
    const unseen = !read && !el.getAttribute('placeholder') && kind !== 'list'
    parts.push({ kind, name: (name ?? '').trim(), row: inRow(el), ...(unseen ? { unseen } : {}) })
  }
  const each = (sel, fn) => {
    // A tick box is often an invisible input over the box its parent draws.
    for (const el of document.body.querySelectorAll(sel)) if (visible(el.matches('input[type=checkbox], input[type=radio]') ? el.parentElement : el) && !frame(el)) fn(el)
  }
  each('[role=tab]', (el) => add('tab', el, words(el) || labelled(el)))
  each('[role=radiogroup] [role=radio], [role=radiogroup] [aria-checked], .ef-seg [aria-pressed]', (el) => add('segment', el, words(el) || labelled(el)))
  each('[aria-pressed]', (el) => add('toggle', el, words(el) || labelled(el)))
  each('input[type=checkbox], input[type=radio], [role=switch], [role=checkbox]', (el) => add('checkbox or switch', el, fieldName(el) || words(el)))
  each('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [role=combobox], [role=searchbox]', (el) => add('field', el, fieldName(el)))
  each('h1, h2, h3, h4, [role=heading]', (el) => add('heading', el, words(el)))
  each('th, [role=columnheader]', (el) => add('column', el, words(el)))
  each('button, [role=button], summary, a[href]', (el) => {
    // A row that opens its record holds that record's words: its name is data.
    if (el.querySelector('p, div div, h2, h3, li')) return
    const name = words(el) || labelled(el)
    const row = el.closest('tbody tr, [role=row], li, [role=listitem], .ef-group > *')
    if (row && name.split(' ').length > 3 && el.getBoundingClientRect().width >= row.getBoundingClientRect().width * 0.85) return
    const link = el.matches('a[href]') && !el.matches('[role=button]') && getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)'
    add(link ? 'link' : 'button', el, name)
  })
  each('.ef-pill, .ef-badge, [data-badge], [role=status], [role=alert]', (el) => add('status word', el, words(el)))
  // A list is named by the heading before it.
  const heads = [...document.body.querySelectorAll('h1, h2, h3, h4, [role=heading]')].filter((el) => visible(el) && !frame(el))
  const lists = []
  each('table, ul, ol, [role=list], [role=grid], [role=table], .ef-group', (el) => {
    if (lists.some((o) => o.contains(el))) return
    const rows = el.matches('table, [role=grid], [role=table]') ? el.querySelectorAll('tr, [role=row]') : el.children
    if ([...rows].filter(visible).length < 2) return
    lists.push(el)
    const before = heads.filter((h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop()
    add('list', el, labelled(el) || (before ? words(before) : ''))
  })
  const text = []
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('script, style, svg') || frame(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !visible(el)) continue
    text.push(words(el))
  }
  return { parts, text }
}

/** The sample school's people, classes and own name: what a part is called must not depend on them. */
export const sampleNames = (school) => {
  const names = new Set([school.school?.name, school.school?.short])
  for (const list of [school.students, school.staff, school.families, school.classes, school.personas, school.outside, school.otherSchools]) {
    for (const x of list ?? []) {
      for (const n of [x.name, x.fullName, x.first, x.last, x.firstName, x.lastName, x.short]) if (typeof n === 'string' && n.length > 2) names.add(n)
      for (const word of String(x.name ?? x.fullName ?? '').split(' ')) if (word.length > 2) names.add(word)
    }
  }
  return [...names].filter(Boolean).sort((a, b) => b.length - a.length)
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const namer = (names) => {
  // Whole words only, and a name's own capital: "Art" the class never eats "art" in "Start".
  const rx = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null
  return (text) =>
    (rx ? String(text).replace(rx, '«name»') : String(text))
      .toLowerCase()
      .replace(/\d+([.,:/]\d+)*/g, '#')
      .replace(/[:,.;!?·•()<>‹›←→…"“”'’]/g, ' ')
      .replace(/«name»(\s+«name»)+/g, '«name»')
      .replace(/\s+/g, ' ')
      .trim()
}

/** A name that is only data (a person, a number) says nothing about which part it is. */
const isData = (key) => !key.replace(/«name»|#/g, '').replace(/[^\p{L}]/gu, '')
const ACTION = new Set(['button', 'link'])
const family = (kind) => (ACTION.has(kind) ? 'action' : kind)
/** Inside a list's rows only controls are parts: headings and status words there follow the data. */
const ROW_CONTROLS = new Set(['button', 'segment', 'toggle', 'checkbox or switch', 'field', 'tab'])

export function compareParts(design, app, names = []) {
  const name = namer(names)
  const keyed = (side) =>
    side.parts
      .filter((p) => !p.row || ROW_CONTROLS.has(p.kind))
      .map((p) => ({ ...p, key: name(p.name) }))
      // A link naming a person and a figure is one record's line, whatever the list around it.
      .filter((p) => p.name.length <= 48 && !isData(p.key) && !(p.kind === 'link' && p.key.includes('«name»') && p.key.includes('#')))
  const unique = (parts) => [...new Map(parts.map((p) => [`${family(p.kind)} ${p.key}`, p])).values()]
  let want = unique(keyed(design))
  let have = unique(keyed(app))
  // Controls with no words on screen (a tick box, an icon button): one of the same kind answers for one drawn.
  const spare = have.filter((q) => q.unseen && !want.some((p) => p.key === q.key && family(p.kind) === family(q.kind)))
  want = want.filter((p) => {
    if (!p.unseen || have.some((q) => q.key === p.key)) return true
    const i = spare.findIndex((q) => family(q.kind) === family(p.kind))
    if (i < 0) return true
    have = have.filter((q) => q !== spare[i])
    spare.splice(i, 1)
    return false
  })
  const text = new Set(app.text.map(name))
  const matched = new Set()
  const missing = []
  const other = []
  const worded = []
  for (const p of want) {
    const same = have.find((q) => q.key === p.key && family(q.kind) === family(p.kind))
    if (same) {
      matched.add(same)
      continue
    }
    // A status word only has to be said: how it is dressed is the look checks' business.
    if (p.kind === 'status word' && text.has(p.key)) continue
    const as = have.find((q) => q.key === p.key && q.kind !== 'list' && p.kind !== 'list')
    if (as) {
      matched.add(as)
      other.push({ kind: p.kind, name: p.key, as: as.kind })
      continue
    }
    const close = have.find((q) => !matched.has(q) && family(q.kind) === family(p.kind) && p.key.length > 3 && q.key.length > 3 && (` ${q.key} `.includes(` ${p.key} `) || ` ${p.key} `.includes(` ${q.key} `)))
    if (close) {
      matched.add(close)
      worded.push({ kind: p.kind, name: p.key, as: close.key })
    } else if (text.has(p.key) && p.kind !== 'list') other.push({ kind: p.kind, name: p.key, as: 'plain text' })
    else missing.push({ kind: p.kind, name: p.key })
  }
  const extra = have.filter((q) => !matched.has(q) && !want.some((p) => p.key === q.key)).map((q) => ({ kind: q.kind, name: q.key }))
  const failedRead = extra.some((p) => p.name === 'try again')
  return { drawn: want.length, missing, other, worded, extra, ...(failedRead ? { failedRead } : {}) }
}

/** `known` (parts-known.json): screen id -> part name -> why it is absent, so only an unexplained part stands out. */
export function partsReport(rows, known = {}) {
  const line = (label, list, say) => (list.length ? [`  ${label}: ${list.map(say).join('; ')}`] : [])
  return rows
    .flatMap((r) => {
      if (r.error) return [`${r.id} (${r.device}): not checked, ${r.error}`]
      const why = known[r.id.split('@')[0]] ?? {}
      const absent = [...r.parts.missing, ...r.parts.other]
      const explained = absent.filter((p) => why[p.name])
      const c = { ...r.parts, missing: r.parts.missing.filter((p) => !why[p.name]), other: r.parts.other.filter((p) => !why[p.name]) }
      const n = c.missing.length + c.other.length
      return [
        `${r.id} (${r.device}): ${n ? `${n} of ${c.drawn} drawn parts absent or built as something else, with no known reason` : explained.length ? 'nothing unexplained' : `all ${c.drawn} drawn parts are there`}`,
        ...(c.failedRead ? ['  The page showed a failed read ("Try again"): give it its sample data before trusting the lines below.'] : []),
        ...line('Missing', c.missing, (p) => `${p.kind} "${p.name}"`),
        ...line('Built as another control', c.other, (p) => `${p.kind} "${p.name}" is ${p.as}`),
        ...line('Worded differently', c.worded, (p) => `${p.kind} "${p.name}" reads "${p.as}"`),
        ...line('Absent for a known reason', explained, (p) => `"${p.name}" (${why[p.name]})`),
        ...line('Not in the drawing', c.extra, (p) => `${p.kind} "${p.name}"`),
      ]
    })
    .join('\n')
}
