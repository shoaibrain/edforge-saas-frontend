/**
 * The context dock against the prototype (design 2.0.2, 740b894): each case
 * is a screen whose dock kit contextDock drew, read from the prototype on a
 * phone and an iPad. 2.0.2: a page with Back never keeps the places, and with
 * no job and no More it shows Back and Search alone.
 */
import { describe, expect, it } from 'vitest'
import { contextDock, type ContextBase, type ContextPiece } from '../phone-context-dock'

const go = () => undefined
const kinds = (pieces: ContextPiece[] | undefined) => pieces?.map((p) => p.kind)
const module = (activeId: string | null): ContextBase => ({
  kind: 'module',
  activeId,
  first: 'academics-overview',
})
const root = (activeId: string | null): ContextBase => ({
  kind: 'root',
  activeId,
  first: 'today',
})
const none: ContextBase = { kind: 'none', activeId: null, first: null }

describe('a list with a job (principal, Students)', () => {
  const place = {
    shape: 'list',
    jobs: { 'Admit a student': { onPress: go } },
  } as const

  const add = { kind: 'round', job: 'Admit a student', tint: true, glyph: 'plus', raised: true }

  it("phone: the places stay, and the job is the small raised + beside Search", () => {
    const dock = contextDock('phone', module('students'), place)
    expect(dock?.pieces).toEqual([{ kind: 'today' }, { kind: 'tabs' }, add, { kind: 'search' }])
    expect(dock?.ends).toBe(false)
  })

  it('phone: a job that adds nothing keeps its words', () => {
    const sends = { shape: 'list', jobs: { 'Send 2 receipts': { onPress: go, words: true } } } as const
    expect(kinds(contextDock('phone', module('payments'), sends)?.pieces)).toEqual(['today', 'pill', 'search'])
  })

  it("iPad: Today, the area's places, the pill, Search, then you, who gives way on an upright iPad", () => {
    expect(contextDock('ipad', module('students'), place)?.pieces).toEqual([
      { kind: 'today' },
      { kind: 'tabs' },
      { kind: 'pill', job: 'Admit a student', quiet: false },
      { kind: 'search' },
      { kind: 'me', roomy: true },
    ])
  })

  it('the + goes quiet while the page itself asks for something (P-2)', () => {
    expect(contextDock('phone', module('students'), { ...place, asks: true })?.pieces[2]).toEqual({ ...add, tint: false })
  })
})

describe('your places, but this list is not one of them (accountant, Payments)', () => {
  const place = {
    shape: 'list',
    jobs: { 'Take payment': { onPress: go } },
  } as const

  it('phone: your places stay, with the small + beside Search; you go', () => {
    expect(kinds(contextDock('phone', root(null), place)?.pieces)).toEqual(['tabs', 'round', 'search'])
  })

  it('iPad: your places, the pill, Search, you', () => {
    expect(kinds(contextDock('ipad', root(null), place)?.pieces)).toEqual(['tabs', 'pill', 'search', 'me'])
  })
})

describe('a list that is one of your own places', () => {
  it('with no job it keeps the places dock as it is (teacher, Classes)', () => {
    expect(contextDock('phone', root('classes'), { shape: 'list' })).toBeNull()
    expect(contextDock('ipad', root('classes'), { shape: 'list' })).toBeNull()
  })

  it('with a job: the places stay, the job is a round tinted button before Search, and on a phone you give way', () => {
    const place = {
      shape: 'list',
      jobs: { 'Ask for leave': { onPress: go } },
    } as const
    expect(contextDock('phone', root('leave'), place)?.pieces).toEqual([
      { kind: 'tabs' },
      { kind: 'round', job: 'Ask for leave', tint: true, glyph: 'plus' },
      { kind: 'search' },
    ])
    expect(kinds(contextDock('ipad', root('leave'), place)?.pieces)).toEqual(['tabs', 'round', 'search', 'me'])
  })

  it('Back to Today beside the Today place says it twice, so it goes', () => {
    expect(
      contextDock('phone', root('leave'), {
        shape: 'list',
        back: { label: 'Today' },
        places: true,
      }),
    ).toBeNull()
  })
})

describe('a record', () => {
  it('Back and More, the ends apart (principal, student record)', () => {
    const dock = contextDock('phone', none, {
      shape: 'record',
      back: { label: 'Students' },
      more: [{ label: 'Print report card', onPress: go }],
    })
    expect(dock?.pieces).toEqual([{ kind: 'back', back: { label: 'Students' }, close: false }, { kind: 'more' }])
    expect(dock?.ends).toBe(true)
  })

  it("Back, the page's pair (quiet first, then filled), More (accountant, invoice)", () => {
    const dock = contextDock('phone', none, {
      shape: 'record',
      back: { label: 'Invoices' },
      jobs: {
        Remind: { onPress: go, style: 'quiet' },
        'Take {amount}': { onPress: go },
      },
      more: [{ label: 'Print invoice', onPress: go }],
    })
    expect(dock?.pieces).toEqual([
      { kind: 'back', back: { label: 'Invoices' }, close: false },
      {
        kind: 'group',
        jobs: [
          { job: 'Remind', filled: false },
          { job: 'Take {amount}', filled: true },
        ],
      },
      { kind: 'more' },
    ])
    expect(dock?.ends).toBe(false)
  })

  it('a group and no More: no Search beside it (teacher, own staff profile)', () => {
    const dock = contextDock('phone', none, {
      shape: 'record',
      back: { label: 'Staff' },
      jobs: { 'Ask for leave': { onPress: go } },
    })
    expect(kinds(dock?.pieces)).toEqual(['back', 'group'])
  })

  it('a quiet job alone (teacher, a class on the iPad)', () => {
    const dock = contextDock('ipad', none, {
      shape: 'record',
      back: { label: 'Classes' },
      jobs: { 'Take attendance': { onPress: go, style: 'quiet' } },
    })
    expect(dock?.pieces[1]).toEqual({
      kind: 'group',
      jobs: [{ job: 'Take attendance', filled: false }],
    })
    expect(dock?.pieces).toHaveLength(2)
  })

  it("nothing to offer: Back and Search, nothing between them; the shell's Back when the page names none", () => {
    for (const device of ['phone', 'ipad'] as const) {
      const dock = contextDock(device, none, { shape: 'record' })
      expect(dock?.pieces).toEqual([{ kind: 'back', back: null, close: false }, { kind: 'search' }])
      expect(dock?.ends).toBe(true)
    }
  })

  it('Back to Today with nothing else: Back and Search, no second Today', () => {
    expect(
      kinds(
        contextDock('phone', none, {
          shape: 'record',
          back: { label: 'Today' },
        })?.pieces,
      ),
    ).toEqual(['back', 'search'])
  })

  it('Cancel, Close and Leave for now lead with an ✕ and say their words alone', () => {
    expect(contextDock('phone', none, { shape: 'record', back: { label: 'Close' } })?.pieces[0]).toEqual({
      kind: 'back',
      back: { label: 'Close' },
      close: true,
    })
  })

  it("a page with Back never keeps its places, even when it asks to (a route on a driver's dock)", () => {
    // Back to Today beside Today goes, which leaves the places dock as it is.
    expect(
      contextDock('phone', root('route'), {
        shape: 'record',
        back: { label: 'Today' },
        places: true,
      }),
    ).toBeNull()
    expect(
      kinds(
        contextDock('phone', module('route'), {
          shape: 'record',
          back: { label: 'Routes' },
          places: true,
        })?.pieces,
      ),
    ).toEqual(['back', 'search'])
  })

  it('iPad: a list reached by Back with a job lays no places beside its pill', () => {
    expect(
      kinds(
        contextDock('ipad', module('students'), {
          shape: 'list',
          back: { label: 'Overview' },
          places: true,
          jobs: { 'Admit a student': { onPress: go } },
        })?.pieces,
      ),
    ).toEqual(['back', 'pill', 'search'])
  })
})

describe('pages reached by Back trade the places (kit pushed)', () => {
  it('a list reached by Back with a quiet aside only: Back and the round aside, ends apart (counselor, Messages)', () => {
    const dock = contextDock('phone', root(null), {
      shape: 'list',
      back: { label: 'Today' },
      jobs: { 'Notification settings': { onPress: go } },
    })
    expect(dock?.pieces).toEqual([
      { kind: 'back', back: { label: 'Today' }, close: false },
      {
        kind: 'round',
        job: 'Notification settings',
        tint: false,
        glyph: 'pencil',
      },
    ])
    expect(dock?.ends).toBe(true)
  })

  it('a list reached by Back with no job: Back and Search (Staff, for a teacher)', () => {
    expect(
      kinds(
        contextDock('phone', root(null), {
          shape: 'list',
          back: { label: 'Today' },
        })?.pieces,
      ),
    ).toEqual(['back', 'search'])
  })

  it('Edit is never the job: it sits at the end as the quiet one', () => {
    const dock = contextDock('phone', module('exams'), {
      shape: 'list',
      jobs: { Edit: { onPress: go } },
    })
    expect(dock?.pieces).toEqual([{ kind: 'today' }, { kind: 'tabs' }, { kind: 'round', job: 'Edit', tint: false, glyph: 'pencil' }])
  })
})
