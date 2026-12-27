/**
 * The sheet's limits (DT-6): a lead column and four more, three phone fields,
 * one inline action. The types hold the limits, so these checks compile a
 * sheet in memory and read the errors; `sheetProblems` holds the rest.
 */
import { describe, expect, it } from 'vitest'
import path from 'node:path'
import ts from 'typescript'
import { sheetFilterKeys, sheetProblems, sheetSortKeys } from '../sheet'
import { pupilSheet } from './harness'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const VIRTUAL = path.join(HERE, '__limits__.ts')

const col = (id: string) => `{ id: '${id}', label: '${id}', cell: () => null }`

function sheetSource({ columns = 4, fifth = '', fifthAt = columns, phone = '', action = `{ id: 'call', label: 'Call', cell: () => null }` } = {}): string {
  return `
import type { TableSheet } from '../sheet'
type Row = { id: string }
export const sheet: TableSheet<Row> = {
  id: 'limits', job: { brings: '', decides: '', next: '' }, label: 'Rows', noun: 'rows',
  rowId: (r) => r.id,
  lead: { id: 'lead', label: 'Lead', name: (r) => r.id, cell: () => null },
  columns: [${Array.from({ length: columns }, (_, i) => col(`c${i}`)).toSpliced(fifthAt, 0, ...(fifth ? [fifth] : [])).join(', ')}],
  phone: { title: (r) => r.id, sub: () => null, value: () => null${phone} },
  search: false,
  action: ${action},
  rowTap: 'none',
}
`
}

function errors(source: string): string[] {
  const options: ts.CompilerOptions = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, skipLibCheck: true, types: [] }
  const host = ts.createCompilerHost(options)
  const read = host.getSourceFile
  host.getSourceFile = (name, lang, ...rest) => (path.resolve(name) === VIRTUAL ? ts.createSourceFile(name, source, lang) : read(name, lang, ...rest))
  const exists = host.fileExists
  host.fileExists = (name) => path.resolve(name) === VIRTUAL || exists(name)
  const program = ts.createProgram([VIRTUAL], options, host)
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file && path.resolve(d.file.fileName) === VIRTUAL)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
}

describe('the sheet types hold the DT-6 limits', { timeout: 30_000 }, () => {
  it('a lead and four columns, three phone fields and one action compile', () => {
    expect(errors(sheetSource())).toEqual([])
  })

  it('a fifth column after the lead does not compile', () => {
    expect(errors(sheetSource({ columns: 5 })).join('\n')).toMatch(/SheetColumns<Row>|wideOnly/)
  })

  it('a fifth column compiles only when it is wideOnly', () => {
    expect(errors(sheetSource({ fifth: `{ id: 'c4', label: 'c4', cell: () => null, wideOnly: true }` }))).toEqual([])
    expect(errors(sheetSource({ fifth: `{ id: 'in', label: 'In', cell: () => null, wideOnly: true }`, fifthAt: 1 }))).toEqual([])
    expect(errors(sheetSource({ fifth: col('c4'), fifthAt: 1 })).join('\n')).toMatch(/SheetColumns<Row>|wideOnly/)
    expect(errors(sheetSource({ columns: 5, fifth: `{ id: 'c5', label: 'c5', cell: () => null, wideOnly: true }` })).join('\n')).toMatch(/SheetColumns<Row>|wideOnly/)
  })

  it('a fourth phone field does not compile', () => {
    expect(errors(sheetSource({ phone: ', extra: () => null' })).join('\n')).toMatch(/extra/)
  })

  it('a second inline action does not compile', () => {
    expect(errors(sheetSource({ action: `[{ id: 'a', label: 'A', cell: () => null }, { id: 'b', label: 'B', cell: () => null }]` })).join('\n')).toMatch(/SheetAction<Row>/)
  })
})

describe('sheetProblems', () => {
  it('a sound sheet has none', () => {
    expect(sheetProblems(pupilSheet)).toEqual([])
    expect(sheetFilterKeys(pupilSheet)).toEqual(['status', 'grade'])
    expect(sheetSortKeys(pupilSheet)).toEqual(['name', 'grade'])
  })

  it('names two columns with one id, two filled actions, a reused or reserved key and too many presets', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ value: `v${i}`, label: `V${i}` }))
    const problems = sheetProblems({
      ...pupilSheet,
      columns: [pupilSheet.columns[0]!, { ...pupilSheet.columns[1]!, id: 'grade' }],
      bulk: pupilSheet.bulk!.map((b) => ({ ...b, primary: true })),
      presets: { key: 'grade', all: 'All', choices: many, alert: { value: 'late', label: 'Late' } },
      filters: [{ key: 'q', label: 'Q', all: 'All', choices: [] }, ...pupilSheet.filters!],
    })
    expect(problems).toEqual([
      'test.pupils: two columns are called "grade"',
      'test.pupils: 2 bulk actions are filled; one at most',
      'test.pupils: the address key "grade" is used twice',
      'test.pupils: "q" is kept for the list itself',
      'test.pupils: more than seven presets',
    ])
  })
})
