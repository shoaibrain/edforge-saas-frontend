import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { flattenFaces, compareStructure, landmarks, motionDone, readAgain, excusedFigure, figureGap, placeFigure } from './structure.mjs'
import calibration from './calibration.json'

// jsdom lays nothing out: every element gets a visible box, so what is under test is which element is read.
const box = Element.prototype.getBoundingClientRect
beforeAll(() => {
  // jsdom leaves opacity unset, which reads as 0.
  document.head.innerHTML = '<style>* { opacity: 1 }</style>'
  Element.prototype.getAnimations = () => []
  Element.prototype.getBoundingClientRect = () => ({ x: 10, y: 10, left: 10, top: 10, right: 210, bottom: 50, width: 200, height: 40, toJSON: () => ({}) })
})
afterAll(() => {
  Element.prototype.getBoundingClientRect = box
})

const STAGE = 'rgb(230, 225, 216)'
const GROUND = 'rgb(242, 239, 233)'
const content = '<header><h1>Receipt</h1></header><a href="#">Share</a>'
const sidebar = '<aside><a href="#">Home</a></aside>'

function read(html: string) {
  document.body.style.backgroundColor = STAGE
  document.body.innerHTML = html
  return landmarks([])
}

describe.each([
  ['a <main>', `<div style="background-color: rgb(1, 2, 3)">${sidebar}<main style="background-color: ${GROUND}">${content}</main></div>`],
  ['no <main>, only #main-content', `<div style="background-color: ${GROUND}">${sidebar}<div><div id="main-content">${content}</div></div></div>`],
])('landmarks on a page with %s', (_shape, html) => {
  it('reads the content, its title, its ground and the frame around it', () => {
    const marks = read(html)
    expect(marks.ground).toEqual([242, 239, 233])
    expect(marks.title).toBeTruthy()
    expect(marks.navLabels).toEqual(['home'])
  })

  it('reads a changed ground as changed', () => {
    expect(read(html.replace(GROUND, 'rgb(225, 235, 255)')).ground).toEqual([225, 235, 255])
  })
})

it('keeps a <main> page on <main>: a painted wrapper is not its ground, and #main-content does not replace it', () => {
  expect(read(`<div style="background-color: ${GROUND}"><main>${content}</main></div>`).ground).toEqual([230, 225, 216])
  expect(read(`<div id="main-content"><h1>Frame</h1><main></main></div>`).title).toBeFalsy()
})

describe('a reason box', () => {
  const failed = (design: string, app: string) => compareStructure(read(`<main>${design}</main>`), read(`<main>${app}</main>`), calibration.structure).failed.map((c: { name: string }) => c.name)
  const drawn = '<div style="font-size: 17px; letter-spacing: normal; line-height: 1.5; text-transform: none">Family trip</div>'
  const field = '<textarea style="font-size: 17px; letter-spacing: normal; line-height: 1.5; text-transform: none">Family trip</textarea>'

  it('may be a real textarea where the design draws plain text', () => {
    expect(failed(drawn, field).filter((name) => name.startsWith('text styles'))).toEqual([])
  })

  it('may not be plain text where the design draws a textarea', () => {
    expect(failed(field, drawn)).toContain('text styles')
  })

  it('still has to look as drawn', () => {
    expect(failed(drawn, field.replace('17px', '13px'))).toContain('text styles')
  })
})

const roles = (html: string) => Object.fromEntries((read(html).typeLooks as { role: string; size: number }[]).map((t) => [t.size, t.role]))
const sized = (size: number, word: string) => `<span style="font-size: ${size}px">${word}</span>`

describe('a place in the dock', () => {
  const design = `<main></main><nav class="dock"><div class="cap"><button class="tab">${sized(11, 'Today')}</button></div></nav>`
  const app = `<main></main><nav class="ef-dock"><a href="/today">${sized(11, 'Today')}</a></nav>`

  it('reads the same as the design button or the app link', () => {
    expect(roles(design)).toEqual({ 11: 'a' })
    expect(roles(app)).toEqual({ 11: 'a' })
  })

  it('keeps a button that does something a button, in the dock and outside it', () => {
    expect(roles(`<main><button class="tab">${sized(12, 'All')}</button></main><nav class="dock"><button class="circ">${sized(13, 'Search')}</button></nav>`)).toEqual({ 12: 'button', 13: 'button' })
  })
})

describe('a face', () => {
  const dim = 'opacity: 0.5; background-color: rgb(9, 9, 9)'
  const looks = (html: string) => (read(`<main>${html}</main>`).surfaceLooks as { fill: number[] | null }[]).filter((l) => l.fill?.[0] === 9)

  it('is no surface of its own, as initials in the app or the design', () => {
    expect(looks(`<span data-avatar="initials" style="${dim}">AB</span><span class="ef-av" style="${dim}">AB</span>`)).toEqual([])
  })

  it('still reads a loading circle and an icon disc that borrow the face class', () => {
    expect(looks(`<span class="ef-av ef-skel" style="${dim}"></span>`)).not.toEqual([])
    expect(looks(`<span class="ef-av" style="${dim}"><svg></svg></span>`)).not.toEqual([])
  })

  it('leaves any other dimmed circle a surface', () => {
    expect(looks(`<span style="${dim}">AB</span>`)).not.toEqual([])
  })
})

describe('a backdrop that is still fading in', () => {
  /** A .32 backdrop read 100ms into its fade: the alpha is .10 until the animation ends. */
  function fading(iterations = 1) {
    document.body.innerHTML = '<main></main><div id="scrim" style="opacity: 0.31; background-color: rgba(0, 0, 0, 0.32)"></div>'
    const scrim = document.getElementById('scrim')!
    let over = () => {}
    const finished = new Promise<void>((done) => { over = done })
    const animation = {
      playState: 'running',
      effect: { getComputedTiming: () => ({ endTime: 320 * iterations }) },
      finished,
      finish() { this.playState = 'finished'; scrim.style.opacity = '1'; over() },
    }
    Document.prototype.getAnimations = () => [animation] as unknown as Animation[]
    return { animation, scrim, alpha: () => 0.32 * Number(getComputedStyle(scrim).opacity) }
  }
  afterAll(() => { delete (Document.prototype as { getAnimations?: unknown }).getAnimations })

  it('is read at its settled alpha, not mid-fade', async () => {
    const { animation, alpha } = fading()
    expect(alpha()).toBeCloseTo(0.1, 2)
    setTimeout(() => animation.finish(), 40)
    await motionDone()
    expect(alpha()).toBeCloseTo(0.32, 2)
  })

  it('is jumped to its end when it outlasts the limit', async () => {
    const { alpha } = fading()
    await motionDone({ waitMs: 20 })
    expect(alpha()).toBeCloseTo(0.32, 2)
  })

  it('does not wait for motion that never ends', async () => {
    const { animation } = fading(Infinity)
    await motionDone()
    expect(animation.playState).toBe('running')
  })
})

describe('a spinner still turning at the capture', () => {
  afterAll(() => { delete (Document.prototype as { getAnimations?: unknown }).getAnimations })

  it('goes back to its start before its disc is placed; motion that ends is left alone', () => {
    document.body.innerHTML = '<svg></svg>'
    const svg = document.querySelector('svg')!
    svg.style.borderTopLeftRadius = '20px'
    let turned = true
    const measured: string[] = []
    svg.getBoundingClientRect = () => { measured.push(turned ? 'turning' : 'still'); return new DOMRect(10, 10, 20, 20) }
    let ended = 0
    Document.prototype.getAnimations = () => [
      { effect: { getTiming: () => ({ iterations: Infinity }) }, cancel: () => { turned = false } },
      { effect: { getTiming: () => ({ iterations: 1 }) }, cancel: () => { ended += 1 } },
    ] as unknown as Animation[]
    flattenFaces()
    expect(document.querySelector('[data-parity-face]')).not.toBeNull()
    expect(measured).toEqual(['still'])
    expect(ended).toBe(0)
  })
})

describe('a design dock that read its look too early', () => {
  const look = (el: Element) => (el.classList.contains('ef-look-light') ? 'light' : 'theme')

  it('reads again before the capture, once, so it takes the look of what is under it now', async () => {
    document.body.innerHTML = '<nav class="dock"></nav>'
    const dock = document.querySelector('.dock')!
    let paper = false
    let reads = 0
    const read = () => { reads += 1; dock.classList.toggle('ef-look-light', paper) }
    window.addEventListener('resize', read)
    read()
    paper = true // drawn after the dock first read
    expect(look(dock)).toBe('theme')
    await readAgain()
    window.removeEventListener('resize', read)
    expect(look(dock)).toBe('light')
    expect(reads).toBe(2)
  })
})

describe('a control whose spoken name is not the design’s', () => {
  const page = (name: string, words: string) => `<main><button aria-label="${name}">${words}<kbd>K</kbd></button></main>`
  const failed = (design: string, app: string) => compareStructure(read(design), read(app), calibration.structure).failed.map((c: { name: string }) => c.name)
  const design = page('Search for a student or class', 'Search for a name')

  it('passes when the name says the words it shows, and they are the design’s', () => {
    expect(failed(design, page('Search for a name: student or class', 'Search for a name'))).not.toContain('fixed words')
  })

  it('fails when the words it shows differ, whatever the name says', () => {
    expect(failed(design, page('Search for a class: student or class', 'Search for a class'))).toContain('fixed words')
  })

  it('fails when the name does not say the words it shows', () => {
    expect(failed(design, page('Find anything', 'Search for a name'))).toContain('fixed words')
  })
})

describe('the scrolled phone title that opens a sheet', () => {
  const title = `<span class="pl-t">${sized(15, 'Students')}</span>`
  const design = (bar: string) => `<main></main><div class="${bar}"><span class="inl">${title}</span></div>`

  it('reads the same as the design span or the app button', () => {
    expect(roles(design('pbar pl-sub glassy'))).toEqual({ 15: 'button' })
    expect(roles(`<main></main><button>${title}</button>`)).toEqual({ 15: 'button' })
  })

  it('leaves a title nobody can tap as text', () => {
    expect(roles(design('pbar pl-sub'))).toEqual({ 15: 'text' })
    expect(roles(design('pbar glassy'))).toEqual({ 15: 'text' })
  })
})

describe('the figures the frame has no count for yet (edforge#2555)', () => {
  const place = (word: string, figure?: number) =>
    `<a href="#"${figure ? ` aria-label="${word}, ${figure} need you"` : ''}><span>${word}</span>${figure ? `<span class="sbcount">${figure}</span>` : ''}</a>`
  // jsdom gives no computed type, and two looks of NaN never match.
  const TYPE = '<style>a, span { font-family: Inter; font-size: 14px; font-weight: 400; font-style: normal; line-height: 18px; letter-spacing: 0px; color: rgb(0, 0, 0) }</style>'
  const page = (people?: number, classes?: number) => `${TYPE}<main></main><aside>${place('People', people)}${place('Classes', classes)}</aside>`
  const marks = (html: string, place = 'People') => {
    const full = read(html)
    return { ...full, figure: placeFigure({ place }) }
  }
  const bare = (html: string, place: string) => {
    read(html)
    placeFigure({ place, mode: 'hide' })
    const out = landmarks([])
    placeFigure({ place, mode: 'restore' })
    return out
  }
  const failed = (design: object, app: object) => compareStructure(design, app, calibration.structure).failed.map((c: { name: string }) => c.name)
  /** What parity.spec does. */
  const judge = (persona: string, designPage: string, appPage: string) => {
    const place = figureGap(persona)?.place ?? 'People'
    const app = marks(appPage, place)
    const full = marks(designPage, place)
    return failed(excusedFigure(persona, full.figure, app.figure) ? bare(designPage, place) : full, app)
  }

  it('is excused when a leader’s app page has none on People', () => {
    for (const persona of ['admin', 'principal', 'vp']) expect(judge(persona, page(3), page())).toEqual([])
  })

  it('is excused when a teacher’s app page has none on Classes', () => {
    expect(judge('teacher', page(undefined, 1), page())).toEqual([])
  })

  it('still fails when the figure is wrong', () => {
    expect(judge('admin', page(3), page(2))).toEqual(['place figure'])
    expect(judge('teacher', page(undefined, 1), page(undefined, 2))).toEqual(['place figure'])
  })

  it('excuses no one else and no other figure', () => {
    expect(judge('nurse', page(3), page())).toContain('navigation names')
    expect(judge('teacher', page(3), page())).toContain('navigation names')
    expect(judge('admin', page(undefined, 1), page())).toContain('navigation names')
    expect(judge('admin', page(3, 1), page())).toContain('navigation names')
    expect(judge('admin', page(), page(3))).toContain('navigation names')
  })

  it('leaves the design page as it was', () => {
    read(page(3))
    const before = document.body.innerHTML
    placeFigure({ place: 'People', mode: 'hide' })
    expect(placeFigure({ place: 'People' })).toBeNull()
    placeFigure({ place: 'People', mode: 'restore' })
    expect(document.body.innerHTML).toBe(before)
  })
})

describe('the phone bar’s title', () => {
  // jsdom gives no computed type, and two looks of NaN never match.
  const TYPE = '<style>span, p { font-family: Inter; font-size: 14px; font-weight: 400; font-style: normal; line-height: 18px; letter-spacing: 0px; color: rgb(0, 0, 0) }</style>'
  const page = (bar: string) => `${TYPE}<main><p>Body</p>${bar}</main>`
  const title = (opacity: number) => `<div style="opacity: ${opacity}"><span style="font-size: 17px">Students</span></div>`
  const failed = (design: string, app: string) => compareStructure(read(design), read(app), calibration.structure).failed.map((c: { name: string }) => c.name)

  it('is not counted while nobody can see it', () => {
    expect(failed(page(''), page(title(0)))).toEqual([])
    expect(failed(page(title(0)), page(''))).toEqual([])
  })

  it('counts once it is on screen', () => {
    expect(failed(page(''), page(title(1)))).toContain('text styles')
  })
})

it('still fails a dock label whose line height differs', () => {
  const dock = (leading: number) => `<style>a span { font-family: Inter; font-size: 14px; font-weight: 600; font-style: normal; line-height: ${leading}px; letter-spacing: 0px; color: rgb(0, 0, 0) }</style><main></main><nav class="dock"><a href="#"><span>Today</span></a></nav>`
  expect(compareStructure(read(dock(14)), read(dock(14)), calibration.structure).failed).toEqual([])
  expect(compareStructure(read(dock(14)), read(dock(20)), calibration.structure).failed.map((c: { name: string }) => c.name)).toContain('text styles')
})

describe('a breadcrumb', () => {
  const nav = (inner: string) => `<main></main><nav aria-label="Breadcrumb">${inner}</nav>`
  const design = nav('<a href="#">Classes</a><span aria-hidden="true">›</span><a href="#">Grade 8 B</a><span aria-hidden="true">›</span><b>Attendance</b>')
  const list = (words: string[]) => nav(`<ol>${words.map((w) => `<li><a href="#">${w}</a></li>`).join('')}</ol>`)
  const failed = (app: string) => compareStructure(read(design), read(app), calibration.structure).failed.map((c: { name: string }) => c.name)

  it('counts the page you are on when it is written as bare words', () => {
    expect(read(design).crumbs).toBe(3)
    expect(failed(list(['Classes', 'Grade 8 B', 'Attendance']))).not.toContain('breadcrumb')
  })

  it('still fails a level short', () => {
    expect(failed(list(['Classes', 'Attendance']))).toContain('breadcrumb')
  })
})

describe('words drawn by CSS', () => {
  const font = (family: string) => ({ content: 'attr(data-keys)', display: 'inline', visibility: 'visible', opacity: '1', width: 'auto', height: 'auto', fontFamily: family, fontSize: '11px', fontWeight: '600', color: 'rgb(9, 9, 9)', textTransform: 'none', letterSpacing: 'normal', fontStyle: 'normal', lineHeight: 'normal', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none', borderTopWidth: '0px', borderRightWidth: '0px', borderBottomWidth: '0px', borderLeftWidth: '0px' })
  const real = window.getComputedStyle
  beforeAll(() => {
    window.getComputedStyle = ((el: Element, pseudo?: string) => {
      if (!pseudo) return real(el)
      const family = pseudo === '::before' ? el.getAttribute('data-font') : null
      return (family ? font(family) : { content: 'none' }) as unknown as CSSStyleDeclaration
    }) as typeof window.getComputedStyle
  })
  afterAll(() => {
    window.getComputedStyle = real
  })
  const types = (html: string) => (read(`<main>${html}</main>`).typeLooks as { family: string }[]).map((t) => t.family)

  it('are read as text, in the style they are drawn in', () => {
    expect(types('<kbd data-keys="⌘K" data-font="monospace"></kbd>')).toEqual(['monospace'])
    expect(types('<kbd data-keys="⌘K" data-font="inter"></kbd>')).toEqual(['inter'])
  })

  it('a mark with no letters or figures is not text', () => {
    expect(types('<span data-keys="›" data-font="monospace"></span>')).toEqual([])
  })
})

describe('a box filled with the colour behind it', () => {
  // jsdom answers a pseudo-element with the element's own style: here no box has one.
  const real = window.getComputedStyle
  beforeAll(() => {
    window.getComputedStyle = ((el: Element, pseudo?: string) => (pseudo ? ({ content: 'none' } as CSSStyleDeclaration) : real(el))) as typeof window.getComputedStyle
  })
  afterAll(() => {
    window.getComputedStyle = real
  })
  const box = (ground: string, fill: string) => `<main><div style="background-color: ${ground}"><p>Body</p><span style="background-color: ${fill}; border: 1px solid rgb(9, 9, 9); border-radius: 6px"></span></div></main>`
  const failed = (design: string, app: string) => compareStructure(read(design), read(app), calibration.structure).failed.map((c: { name: string }) => c.name)
  const WHITE = 'rgb(255, 255, 255)'

  it('is the same box as one with no fill', () => {
    expect(failed(box(WHITE, 'rgba(0, 0, 0, 0)'), box(WHITE, WHITE))).not.toContain('surface styles')
  })

  it('still differs on a tinted row', () => {
    const tinted = (fill: string) => box(WHITE, fill).replace('<p>Body</p>', '<p>Body</p><div style="background-color: rgba(31, 79, 86, 0.1)">').replace('</span>', '</span></div>')
    expect(failed(tinted('rgba(0, 0, 0, 0)'), tinted(WHITE))).toContain('surface styles')
  })

  it('still differs where the fill shows', () => {
    const grey = 'rgb(230, 225, 216)'
    expect(failed(box(grey, 'rgba(0, 0, 0, 0)'), box(grey, WHITE))).toContain('surface styles')
  })
})

describe('a link drawn as a button', () => {
  const page = (control: string) => `<main><h1>Staff</h1>${control}</main>`
  const button = page('<button style="background-color: rgb(230, 225, 216)">Open full page</button>')
  const link = (fill: string) => page(`<a href="/p" style="background-color: ${fill}">Open full page</a>`)

  it('has the words the design’s button has', () => {
    expect(read(link('rgb(230, 225, 216)')).words).toContain('open full page')
  })

  it('is still not a button when nothing is drawn around it', () => {
    expect(read(link('rgba(0, 0, 0, 0)')).words).not.toContain('open full page')
    expect(read(button).words).toContain('open full page')
  })
})

describe('a linked phone row', () => {
  const white = 'background-color: rgb(255, 255, 255)'
  const rows = {
    design: `<div class="ef-group"><a class="ef-rowitem" href="#" style="${white}">Ethan Carter</a></div>`,
    'app list': `<ul><li data-row-id="1"><a href="/s/1" style="${white}">Ethan Carter</a></li></ul>`,
    'app virtual list': `<div role="list"><div role="listitem"><a href="/s/1" style="${white}">Ethan Carter</a></div></div>`,
  }

  it.each(Object.entries(rows))('is a row, not a button: %s', (_side, html) => {
    const marks = read(`<main><h1>Students</h1>${html}</main>`)
    expect(marks.words).toEqual(['students'])
    expect((marks.typeLooks as { role: string }[]).map((t) => t.role)).not.toContain('button')
  })
})

describe('the school’s name the Finance drawing writes as plain words', () => {
  const drawn = '<h1>Finance</h1><p>Winter term</p><div>Alder Ridge School</div>'
  const line = (kind: string) => `<h1>Finance</h1><p>Winter term</p><div data-page-school-line="${kind}"><button type="button"><span>Alder Ridge School</span></button></div>`
  const seen = (html: string) => {
    const marks = read(`<main>${html}</main>`)
    return { words: marks.words, roles: (marks.typeLooks as { role: string }[]).map((t) => t.role) }
  }

  it('reads the app’s plain line, which also opens the list of schools, as those words', () => {
    expect(seen(line('plain'))).toEqual(seen(drawn))
  })

  it('still reads the line with a chevron as a button', () => {
    expect(seen(line('')).words).toContain('alder ridge school')
    expect(seen(line('')).roles).toContain('button')
  })
})

describe('a search box', () => {
  const page = (inner: string) => read(`<main>${inner}</main>`).search

  it('is read on both sides', () => {
    expect(page('<label><input type="search" /></label>')).toBeTruthy()
    expect(page('<div role="search"><input /></div>')).toBeTruthy()
    expect(page('<label class="ef-search"><input placeholder="Search" /></label>')).toBeTruthy()
  })

  it('is not the first text field of a form', () => {
    expect(page('<form><label>Section <input type="text" /></label><input /></form>')).toBeFalsy()
  })
})

describe('the rows of a grouped list', () => {
  const pitch = (html: string) => {
    // Each row stands 56px under the last, so the pitch is read from real places.
    const flat = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function () {
      const i = this.matches('.li, li') ? [...document.querySelectorAll('.li, li')].indexOf(this) : 0
      return { x: 10, y: i * 56, left: 10, top: i * 56, right: 210, bottom: i * 56 + 50, width: 200, height: 50, toJSON: () => ({}) } as DOMRect
    }
    try {
      return read(`<main>${html}</main>`).pitch
    } finally {
      Element.prototype.getBoundingClientRect = flat
    }
  }

  it('are the design kit’s rows as well as the app’s list items', () => {
    const app = pitch('<ul><li>Rent</li><li>Lunch</li><li>Bus</li></ul>')
    expect(app).toBe(56)
    expect(pitch('<div class="lgrp"><a class="li">Rent</a><a class="li">Lunch</a><a class="li">Bus</a></div>')).toBe(app)
  })
})
