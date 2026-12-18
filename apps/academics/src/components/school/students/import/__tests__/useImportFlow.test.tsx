/**
 * Add never writes rows the check has not passed: the dry run (or the
 * register's preview) must have checked exactly the rows and answers Add would
 * send, and a pending or failed check blocks it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { GenericImportResult } from '../../../../../types/wave1'
import type { IemisImportResult } from '../../../../students/iemis/iemis-import.types'

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void }
const m = vi.hoisted(() => ({
  dry: [] as { body: { students: Record<string, string>[] }; d: Deferred<unknown> }[],
  preview: [] as { body: { students: Record<string, unknown>[] }; d: Deferred<unknown> }[],
  start: vi.fn(async (_body: unknown) => ({ jobId: 'job-1' })),
  registerStart: vi.fn(async (_body: unknown) => ({ jobId: 'reg-1' })),
  jobs: { items: [] } as unknown,
}))

vi.mock('../../../../../hooks/useStudents', () => {
  const later = <T,>(list: { body: T; d: Deferred<unknown> }[]) => ({
    isPending: false,
    mutateAsync: (body: T) => {
      let resolve!: (v: unknown) => void
      let reject!: (e: unknown) => void
      const promise = new Promise<unknown>((res, rej) => {
        resolve = res
        reject = rej
      })
      list.push({ body, d: { promise, resolve, reject } })
      return promise
    },
  })
  return {
    useImportMappings: () => ({ data: { items: [] }, isLoading: false, isError: false, refetch: () => undefined }),
    useSaveImportMapping: () => ({ mutate: () => undefined }),
    usePreviewStudentImport: () => later(m.dry),
    useStartStudentImport: () => ({ isPending: false, mutateAsync: m.start }),
    useUndoStudentImport: () => ({ reset: () => undefined }),
    useStudentImportJobs: () => ({ data: m.jobs }),
    useStudentImportJob: () => ({}),
    usePreviewIemisImport: () => later(m.preview),
    useStartIemisImport: () => ({ isPending: false, mutateAsync: m.registerStart }),
    useIemisImportJob: () => ({}),
  }
})

import { useImportFlow, type FlowContext } from '../useImportFlow'

const CTX: FlowContext = {
  schoolId: 'school-1',
  yearId: 'year-1',
  grades: ['7'],
  classes: [{ sectionId: 's-7a', grade: '7', sectionName: '7 A', letter: 'A' }],
  today: '2026-12-16',
  fieldLabels: { fullName: 'Name' } as FlowContext['fieldLabels'],
  registerOn: false,
  online: true,
  enabled: true,
}
const LIST = ['Student Name\tDOB\tGender\tClass', 'Aayusha Rai\t2014-07-28\tF\t7 A', 'Sita Gurung\t2014-08-01\tF\t7 A'].join('\n')
const REGISTER = ['Student Id\tFullName\tGender\tCurrentClass\tDOB', '101\tAayusha Rai\tFemale\t7\t2071-04-12', '102\tSita Gurung\tFemale\t7\t2071-05-01'].join('\n')

const dryResult = (students: unknown[]): GenericImportResult => ({
  dryRun: true,
  imported: 0,
  enrolled: 0,
  skipped: 0,
  errors: [],
  rows: students.map((_, i) => ({ row: i + 1, outcome: 'new' as const, reasons: [] })),
  counts: { new: students.length, update: 0, fix: 0, skip: 0 },
})
const preview = (n: number): IemisImportResult => ({ succeeded: n, failed: 0, skipped: 0, findings: [], duplicates: [] })

async function settle(p: { d: Deferred<unknown> }, value: unknown) {
  await act(async () => {
    p.d.resolve(value)
    await p.d.promise
  })
}

beforeEach(() => {
  m.dry.length = 0
  m.preview.length = 0
  m.start.mockClear()
  m.registerStart.mockClear()
  m.jobs = { items: [] }
})
afterEach(() => vi.useRealTimers())

describe('useImportFlow: Add waits for the check of the current rows', () => {
  async function atCheck() {
    const view = renderHook(() => useImportFlow(CTX))
    act(() => view.result.current.bringPasted(LIST, 'Pasted cells'))
    expect(view.result.current.stage).toBe('match')
    act(() => view.result.current.goCheck())
    await waitFor(() => expect(m.dry).toHaveLength(1))
    expect(view.result.current.checked).toBe(false)
    await settle(m.dry[0], dryResult(m.dry[0].body.students))
    expect(view.result.current.checked).toBe(true)
    return view
  }

  it('blocks Add right after a fix until the re-check of the fixed rows passes, then sends those rows', async () => {
    const view = await atCheck()
    act(() => view.result.current.fix(2, 'name', 'Aayusha Rai Sharma'))
    expect(view.result.current.checked).toBe(false)
    expect(view.result.current.checking).toBe(true)
    await act(async () => void (await view.result.current.add()))
    expect(m.start).not.toHaveBeenCalled()

    await waitFor(() => expect(m.dry).toHaveLength(2))
    expect(view.result.current.checked).toBe(false)
    await settle(m.dry[1], dryResult(m.dry[1].body.students))
    expect(view.result.current.checked).toBe(true)
    await act(async () => void (await view.result.current.add()))
    expect(m.start).toHaveBeenCalledTimes(1)
    const sent = (m.start.mock.calls[0][0] as { students: unknown[] }).students
    expect(sent).toEqual(m.dry[1].body.students)
    expect(JSON.stringify(sent)).toContain('Sharma')
  })

  it('blocks Add after an answer until it is checked', async () => {
    const view = await atCheck()
    act(() => view.result.current.leaveOut(3))
    expect(view.result.current.checked).toBe(false)
    await act(async () => void (await view.result.current.add()))
    expect(m.start).not.toHaveBeenCalled()
  })

  it('blocks Add when the re-check fails, and sends nothing', async () => {
    const view = await atCheck()
    act(() => view.result.current.leaveOut(3))
    await waitFor(() => expect(m.dry).toHaveLength(2))
    await act(async () => {
      m.dry[1].d.reject(new Error('offline'))
      await m.dry[1].d.promise.catch(() => undefined)
    })
    await waitFor(() => expect(view.result.current.checkError).not.toBeNull())
    expect(view.result.current.checked).toBe(false)
    await act(async () => void (await view.result.current.add()))
    expect(m.start).not.toHaveBeenCalled()
  })
})

describe('useImportFlow: the register path', () => {
  async function atRegisterCheck() {
    const view = renderHook(() => useImportFlow({ ...CTX, registerOn: true }))
    act(() => view.result.current.bringPasted(REGISTER, 'register.xlsx'))
    expect(view.result.current.stage).toBe('check')
    expect(view.result.current.register).not.toBeNull()
    await waitFor(() => expect(m.preview).toHaveLength(1))
    return view
  }

  it('blocks Add while the preview is pending, and sends nothing', async () => {
    const view = await atRegisterCheck()
    expect(view.result.current.checked).toBe(false)
    expect(view.result.current.checking).toBe(true)
    await act(async () => void (await view.result.current.add()))
    expect(m.registerStart).not.toHaveBeenCalled()
    await settle(m.preview[0], preview(2))
    expect(view.result.current.checked).toBe(true)
    await act(async () => void (await view.result.current.add()))
    expect(m.registerStart).toHaveBeenCalledTimes(1)
    expect((m.registerStart.mock.calls[0][0] as { students: unknown[] }).students).toEqual(m.preview[0].body.students)
  })

  it('blocks Add when the preview of the changed rows fails, even with an older preview passed', async () => {
    const view = await atRegisterCheck()
    await settle(m.preview[0], preview(2))
    expect(view.result.current.checked).toBe(true)
    act(() => view.result.current.leaveOut(3))
    expect(view.result.current.checked).toBe(false)
    await waitFor(() => expect(m.preview).toHaveLength(2))
    await act(async () => {
      m.preview[1].d.reject(new Error('server'))
      await m.preview[1].d.promise.catch(() => undefined)
    })
    await waitFor(() => expect(view.result.current.register?.error).toBeTruthy())
    expect(view.result.current.checked).toBe(false)
    await act(async () => void (await view.result.current.add()))
    expect(m.registerStart).not.toHaveBeenCalled()

    act(() => view.result.current.retryCheck())
    await waitFor(() => expect(m.preview).toHaveLength(3))
    await settle(m.preview[2], preview(1))
    expect(view.result.current.checked).toBe(true)
    await act(async () => void (await view.result.current.add()))
    expect((m.registerStart.mock.calls[0][0] as { students: unknown[] }).students).toHaveLength(1)
  })
})

describe('useImportFlow: coming back', () => {
  it('does not crash when the jobs answer has no items', () => {
    m.jobs = {}
    const view = renderHook(() => useImportFlow(CTX))
    expect(view.result.current.stage).toBe('bring')
  })

  it('stays on Bring with an empty jobs list', () => {
    m.jobs = { items: [] }
    const view = renderHook(() => useImportFlow(CTX))
    expect(view.result.current.stage).toBe('bring')
  })
})
