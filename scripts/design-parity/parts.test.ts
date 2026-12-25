// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compareParts, partsReport, sampleNames } from './parts.mjs'

const side = (parts: { kind: string; name: string; row?: boolean; unseen?: boolean }[], text: string[] = []) => ({ parts: parts.map((p) => ({ row: false, ...p })), text })

describe('the parts check', () => {
  it('names a drawn part the page lacks, and one built as another control', () => {
    const drawn = side([{ kind: 'button', name: 'Export the list' }, { kind: 'tab', name: 'Results' }, { kind: 'heading', name: 'Closing note' }])
    const app = side([{ kind: 'segment', name: 'Results' }], ['Closing note'])
    const c = compareParts(drawn, app)
    expect(c.missing).toEqual([{ kind: 'button', name: 'export the list' }])
    expect(c.other).toEqual([{ kind: 'tab', name: 'results', as: 'segment' }, { kind: 'heading', name: 'closing note', as: 'plain text' }])
  })

  it('does not count sample data: people, numbers, and words inside rows', () => {
    const names = sampleNames({ students: [{ name: 'Jane Sample' }], staff: [{ name: 'Alex Example' }] })
    const drawn = side([{ kind: 'button', name: 'Add Jane' }, { kind: 'heading', name: 'Jane Sample' }, { kind: 'heading', name: 'Overdue', row: true }, { kind: 'button', name: 'Review 1 item' }, { kind: 'link', name: 'Alex Example card 9:14 $40' }])
    const app = side([{ kind: 'button', name: 'Add Alex' }, { kind: 'button', name: 'Review 4 item' }])
    expect(compareParts(drawn, app, names)).toMatchObject({ missing: [], other: [], extra: [] })
  })

  it('reads a filled link as a button, and matches unworded controls by kind', () => {
    const drawn = side([{ kind: 'button', name: 'Open full page' }, { kind: 'checkbox or switch', name: 'Select all shown', unseen: true }])
    const app = side([{ kind: 'link', name: 'Open full page' }, { kind: 'checkbox or switch', name: 'Select all', unseen: true }])
    expect(compareParts(drawn, app)).toMatchObject({ drawn: 1, missing: [], extra: [] })
  })

  it('says when the page could not read its data', () => {
    const c = compareParts(side([{ kind: 'heading', name: 'Closing note' }]), side([{ kind: 'button', name: 'Try again' }]))
    expect(partsReport([{ id: 'leave', device: 'phone', parts: c }])).toContain('failed read')
  })

  it('sets apart a part absent for a known reason', () => {
    const c = compareParts(side([{ kind: 'button', name: 'Export the list' }]), side([]))
    const text = partsReport([{ id: 'marks', device: 'phone', parts: c }], { marks: { 'export the list': 'waits in #1' } })
    expect(text).toContain('nothing unexplained')
    expect(text).toContain('"export the list" (waits in #1)')
  })
})
