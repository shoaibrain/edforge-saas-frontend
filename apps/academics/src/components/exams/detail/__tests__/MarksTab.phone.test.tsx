/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { MarksTab } from '../MarksTab'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../../hooks/useExamDetail'
import type { ExamAbilities } from '../../../../lib/exams/abilities'
import { initI18n } from '@edforge/i18n'

const save = vi.fn(async (): Promise<Record<string, unknown>> => ({ created: 1, patched: 0, cleared: 0, failed: 0, errored: false, refusal: null }))
const enrollments = [
  { enrollmentId: 'e1', studentId: 's1', studentName: 'Aarav Sharma', gradeLevel: '5', status: 'enrolled' },
  { enrollmentId: 'e2', studentId: 's2', studentName: 'Bina Rai', gradeLevel: '5', status: 'enrolled' },
  { enrollmentId: 'e3', studentId: 's3', studentName: 'Chandra Thapa', gradeLevel: '5', status: 'enrolled' },
]

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), usePermission: () => true }))
vi.mock('../../../../hooks/useExamRosterPage', () => ({ useExamRosterPage: () => ({ isLoading: false, data: { items: enrollments, next: undefined } }) }))
vi.mock('../../../../hooks/useExamScores', () => ({ useSaveMarks: () => ({ save, saving: false }) }))
vi.mock('../../../../hooks/useSections', () => ({
  useSections: () => ({ data: undefined }),
  flattenSectionPages: () => [],
  useBulkSectionRosters: () => [],
}))

function setPhone() {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const paper = { examCourseId: 'p1', courseId: 'c1', courseName: 'Science', maxMarks: 100, passingMarks: 40, components: [] }
const exam = { examId: 'x1', schoolId: 'school-1', examName: 'Second term exam', status: 'in_progress', academicYearId: 'y1', gradeLevels: ['5'] } as unknown as ExamResponseDto
const ctx = { schoolId: 'school-1', gradeLabel: (g: string) => `Grade ${g}` } as unknown as ExamsContext
const abilities = { enterMarks: () => true } as unknown as ExamAbilities
const scores = (saved: Map<string, unknown> = new Map()) => ({
  data: { byPaper: new Map([['p1', saved]]) },
  isComplete: true,
  isError: false,
  refetch: vi.fn(async () => ({ data: { byPaper: new Map([['p1', saved]]) } })),
})
const splitPaper = {
  ...paper,
  components: [
    { code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27 },
    { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 10 },
  ],
}
const data = (saved?: Map<string, unknown>, p: typeof paper = paper) => ({ papers: [p], courses: [{ courseId: 'c1', gradeLevels: ['5'] }], scores: scores(saved) }) as unknown as ExamDetailData

function Harness({ saved, split = false }: { saved?: Map<string, unknown>; split?: boolean }) {
  return <MarksTab ctx={ctx} exam={exam} data={data(saved, split ? (splitPaper as unknown as typeof paper) : paper)} abilities={abilities} mine={null} search={{}} set={vi.fn()} onBack={vi.fn()} />
}

const field = (name: string) => screen.getByRole('textbox', { name: new RegExp(`Mark for ${name}`, 'i') })

describe('Exam mark entry on a phone', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setPhone()
  })
  afterEach(() => localStorage.clear())

  it('shows one number field per student, with the paper as a row, and no table', () => {
    render(<Harness />)
    // One heading per section (L-18, S11-06): "{subject} marks", the exam, class and full marks below.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Science marks' })).toBeInTheDocument()
    expect(screen.getByText('Second term exam · Grade 5 · out of 100')).toBeInTheDocument()
    // QA P2: the field reads "Mark for …", never "Mark mark for …".
    expect(screen.getByRole('textbox', { name: 'Mark for Bina Rai, out of 100' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /Mark mark/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Grade 5')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Second term exam/ })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    for (const name of ['Aarav Sharma', 'Bina Rai', 'Chandra Thapa']) {
      const input = field(name)
      expect(input).toHaveAttribute('inputmode', 'numeric')
      expect(input).toHaveAttribute('enterkeyhint', 'next')
    }
    expect(screen.getByRole('radio', { name: 'To do 3' })).toHaveAttribute('aria-checked', 'true')
  })

  it('says the limit in plain words, moves on with Next, and keeps rows put while typing', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(field('Aarav Sharma'))
    await user.keyboard('78')
    expect(screen.getByText('1 of 3 entered')).toBeInTheDocument()
    expect(field('Aarav Sharma')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(field('Bina Rai')).toHaveFocus()
    await user.keyboard('112')
    expect(screen.getByText('Up to 100')).toBeInTheDocument()
    expect(screen.getByText('Fix the marks in red')).toBeInTheDocument()
  })

  it('keeps unsaved marks on the phone and brings them back', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Harness />)
    await user.type(field('Aarav Sharma'), '78')
    expect(JSON.parse(localStorage.getItem('exam-marks:x1:p1:5') ?? '{}').edits).toEqual({ e1: { text: '78', over: 0 } })
    unmount()
    render(<Harness />)
    expect(screen.getByRole('radio', { name: 'Done 1' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Done 1' }))
    expect(field('Aarav Sharma')).toHaveValue('78')
  })

  it('saves the entered marks in one bulk save and clears the kept draft', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(field('Aarav Sharma'), '78')
    await user.click(document.body)
    expect(screen.getByText('1 entered · 2 to do')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save 1 mark' }))
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [expect.objectContaining({ enrollmentId: 'e1', rawScore: 78 })], patches: [], deletes: [] })
    expect(localStorage.getItem('exam-marks:x1:p1:5')).toBeNull()
  })

  it('reads only outside In progress, with no save bar', () => {
    const closed = { ...exam, status: 'published' } as ExamResponseDto
    render(<MarksTab ctx={ctx} exam={closed} data={data()} abilities={{ enterMarks: () => false } as unknown as ExamAbilities} mine={null} search={{}} set={vi.fn()} />)
    expect(field('Aarav Sharma')).toHaveAttribute('readonly')
    expect(screen.queryByRole('button', { name: /Save/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Students' })).getAllByRole('listitem')).toHaveLength(3)
  })
})

describe('Exam marks on a desktop', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('min-width: 1024px'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
  })

  it('keeps the table, saves typed marks and keeps no draft on the device', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByRole('table')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Mark for Bina Rai, out of 100' }), '55')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [expect.objectContaining({ enrollmentId: 'e2', rawScore: 55 })], patches: [], deletes: [] })
    expect(localStorage.getItem('exam-marks:x1:p1:5')).toBeNull()
  })

  it('marks a student Not taking (EXM-3): no mark field, counted as entered, saved with notTaking and no rawScore', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByRole('columnheader', { name: 'Not taking' })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Bina Rai does not take Science' }))
    expect(screen.getByRole('textbox', { name: 'Mark for Bina Rai, out of 100' })).toBeDisabled()
    expect(within(screen.getByRole('textbox', { name: 'Mark for Bina Rai, out of 100' }).closest('tr') as HTMLElement).getByText('Not taking', { selector: 'span' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [{ enrollmentId: 'e2', notTaking: true }], patches: [], deletes: [] })
  })

  it('shows a saved Not taking score as ticked', () => {
    render(<Harness saved={new Map([['e3', { examScoreId: 's3', examCourseId: 'p1', enrollmentId: 'e3', rawScore: 0, notTaking: true, version: 1 }]])} />)
    expect(screen.getByRole('checkbox', { name: 'Chandra Thapa does not take Science' })).toBeChecked()
    expect(screen.getByText('1 student has a saved mark on this paper.')).toBeInTheDocument()
  })

  it('asks for a mark when a saved Not taking is unticked, and replaces it with one PATCH', async () => {
    const user = userEvent.setup()
    render(<Harness saved={new Map([['e3', { examScoreId: 's3', examCourseId: 'p1', enrollmentId: 'e3', rawScore: 0, notTaking: true, version: 1 }]])} />)
    await user.click(screen.getByRole('checkbox', { name: 'Chandra Thapa does not take Science' }))
    expect(screen.queryByText(/waiting on EdForge/)).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Mark for Chandra Thapa, out of 100' }), '64')
    expect(screen.queryByText(/is saved as Not taking/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [], patches: [{ scoreId: 's3', enrollmentId: 'e3', rawScore: 64, notTaking: false }], deletes: [] })
  })

  it('clears a wrong saved mark: emptied and saved, it is deleted (A2)', async () => {
    const user = userEvent.setup()
    render(<Harness saved={new Map([['e1', { examScoreId: 's1', examCourseId: 'p1', enrollmentId: 'e1', rawScore: 78, version: 1 }]])} />)
    const input = screen.getByRole('textbox', { name: 'Mark for Aarav Sharma, out of 100' })
    await user.clear(input)
    expect(screen.queryByText(/waiting on EdForge/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [], patches: [], deletes: [{ scoreId: 's1', enrollmentId: 'e1' }] })
  })

  it('corrects a saved Theory/Practical mark with one PATCH of its parts and their total (A2)', async () => {
    const user = userEvent.setup()
    render(<Harness split saved={new Map([['e1', { examScoreId: 's1', examCourseId: 'p1', enrollmentId: 'e1', rawScore: 80, componentScores: { TH: 60, PR: 20 }, version: 1 }]])} />)
    const theory = screen.getByRole('textbox', { name: 'Theory mark for Aarav Sharma, out of 75' })
    await user.clear(theory)
    await user.type(theory, '61')
    expect(screen.queryByText(/waiting on EdForge/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [], patches: [{ scoreId: 's1', enrollmentId: 'e1', rawScore: 81, componentScores: { TH: 61, PR: 20 } }], deletes: [] })
  })

  it('holds Save until every part is in, so the parts always add up to the total', async () => {
    const user = userEvent.setup()
    render(<Harness split saved={new Map([['e1', { examScoreId: 's1', examCourseId: 'p1', enrollmentId: 'e1', rawScore: 80, componentScores: { TH: 60, PR: 20 }, version: 1 }]])} />)
    await user.clear(screen.getByRole('textbox', { name: 'Practical mark for Aarav Sharma, out of 25' }))
    await user.type(screen.getByRole('textbox', { name: 'Theory mark for Aarav Sharma, out of 75' }), '{Backspace}')
    expect(screen.getByRole('button', { name: 'Save marks' })).toBeDisabled()
    expect(save).not.toHaveBeenCalled()
  })

  it.each([
    ['a named 409', 'EXAM_LOCKED', /Marks can't change once the exam is closed\./],
    ['an unnamed 422', null, /^0 saved, 1 not saved\. The sheet was read again: check the marks and save again\.$/],
  ])('shows %s inline when a part correction is refused, keeping the row', async (_label, refusal, text) => {
    save.mockResolvedValueOnce({ created: 0, patched: 0, cleared: 0, failed: 1, errored: true, refusal })
    const user = userEvent.setup()
    render(<Harness split saved={new Map([['e1', { examScoreId: 's1', examCourseId: 'p1', enrollmentId: 'e1', rawScore: 80, componentScores: { TH: 60, PR: 20 }, version: 1 }]])} />)
    const practical = screen.getByRole('textbox', { name: 'Practical mark for Aarav Sharma, out of 25' })
    await user.clear(practical)
    await user.type(practical, '22')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(practical).toHaveValue('22')
  })

  it('keeps a save that did not go through on the sheet until the next edit or discard', async () => {
    save.mockResolvedValueOnce({ created: 0, patched: 0, cleared: 0, failed: 1, errored: true, refusal: null })
    const user = userEvent.setup()
    render(<Harness saved={new Map([['e3', { examScoreId: 's3', examCourseId: 'p1', enrollmentId: 'e3', rawScore: 0, notTaking: true, version: 1 }]])} />)
    await user.click(screen.getByRole('checkbox', { name: 'Chandra Thapa does not take Science' }))
    await user.type(screen.getByRole('textbox', { name: 'Mark for Chandra Thapa, out of 100' }), '64')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    const note = '0 saved, 1 not saved. The sheet was read again: check the marks and save again.'
    expect(await screen.findByText(note)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Discard/ }))
    expect(screen.queryByText(note)).not.toBeInTheDocument()
  })
})

describe('A mark someone else saved while this page was open', () => {
  const mark = (rawScore: number, version: number) => new Map([['e1', { examScoreId: 's1', examCourseId: 'p1', enrollmentId: 'e1', rawScore, version }]])
  const aarav = 'Mark for Aarav Sharma, out of 100'

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('min-width: 1024px'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
  })

  it('takes their mark on a row nobody typed in, and never saves the old one back', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Harness saved={mark(50, 1)} />)
    await user.type(screen.getByRole('textbox', { name: 'Mark for Bina Rai, out of 100' }), '55')
    rerender(<Harness saved={mark(70, 2)} />)
    expect(screen.getByRole('textbox', { name: aarav })).toHaveValue('70')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [expect.objectContaining({ enrollmentId: 'e2' })], patches: [], deletes: [] })
  })

  it('leaves a typed row out and keeps it; saving again replaces theirs', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Harness saved={mark(50, 1)} />)
    const input = screen.getByRole('textbox', { name: aarav })
    await user.clear(input)
    await user.type(input, '65')
    rerender(<Harness saved={mark(70, 2)} />)
    expect(input).toHaveValue('65')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('saved by someone else')
    expect(input).toHaveValue('65')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [], patches: [{ scoreId: 's1', enrollmentId: 'e1', rawScore: 65 }], deletes: [] })
  })

  it('holds back a mark kept on the phone when a newer one was saved since', async () => {
    setPhone()
    const user = userEvent.setup()
    const first = render(<Harness saved={mark(50, 1)} />)
    await user.click(screen.getByRole('radio', { name: 'Done 1' }))
    await user.clear(field('Aarav Sharma'))
    await user.type(field('Aarav Sharma'), '65')
    first.unmount()
    render(<Harness saved={mark(70, 2)} />)
    await user.click(screen.getByRole('button', { name: 'Save 1 mark' }))
    expect(save).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('saved by someone else')
  })
})

describe('Not taking on a phone (EXM-3)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setPhone()
  })
  afterEach(() => localStorage.clear())

  it('toggles a row to Not taking, counts it entered and saves it without a mark', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const toggle = screen.getByRole('button', { name: 'Not taking: Bina Rai' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await user.click(toggle)
    expect(screen.getByRole('button', { name: 'Not taking: Bina Rai' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('textbox', { name: /Mark for Bina Rai/i })).not.toBeInTheDocument()
    expect(screen.getByText('1 entered · 2 to do')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save 1 mark' }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [{ enrollmentId: 'e2', notTaking: true }], patches: [], deletes: [] })
  })

  it('clears a wrong saved Not taking: unticked and saved blank, it is deleted (A2)', async () => {
    const user = userEvent.setup()
    render(<Harness saved={new Map([['e2', { examScoreId: 's2', examCourseId: 'p1', enrollmentId: 'e2', rawScore: 0, notTaking: true, version: 1 }]])} />)
    await user.click(screen.getByRole('radio', { name: 'Done 1' }))
    await user.click(screen.getByRole('button', { name: 'Not taking: Bina Rai' }))
    expect(field('Bina Rai')).toHaveValue('')
    expect(screen.queryByText(/waiting on EdForge/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Save 1/ }))
    expect(save).toHaveBeenCalledWith({ examCourseId: 'p1', creates: [], patches: [], deletes: [{ scoreId: 's2', enrollmentId: 'e2' }] })
  })
  it('unticking an unsaved Not taking brings back the saved mark, with nothing to save', async () => {
    const user = userEvent.setup()
    render(<Harness saved={new Map([['e2', { examScoreId: 's2', examCourseId: 'p1', enrollmentId: 'e2', rawScore: 88, version: 1 }]])} />)
    await user.click(screen.getByRole('radio', { name: 'Done 1' }))
    await user.click(screen.getByRole('button', { name: 'Not taking: Bina Rai' }))
    await user.click(screen.getByRole('button', { name: 'Not taking: Bina Rai' }))
    expect(field('Bina Rai')).toHaveValue('88')
    expect(screen.getByText('1 entered · 2 to do')).toBeInTheDocument()
    expect(screen.queryByText(/waiting on EdForge/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Save \d/ })).not.toBeInTheDocument()
  })

  it('keeps a clear that was refused on the sheet, says why, in Nepali digits under ne (A2, N3)', async () => {
    const i18n = initI18n()
    save.mockResolvedValueOnce({ created: 0, patched: 0, cleared: 0, failed: 1, errored: true, refusal: 'EXAM_LOCKED' })
    try {
      const user = userEvent.setup()
      render(<Harness saved={new Map([['e2', { examScoreId: 's2', examCourseId: 'p1', enrollmentId: 'e2', rawScore: 0, notTaking: true, version: 1 }]])} />)
      await user.click(screen.getByRole('radio', { name: 'Done 1' }))
      await user.click(screen.getByRole('button', { name: 'Not taking: Bina Rai' }))
      await user.click(screen.getByRole('button', { name: /^Save 1/ }))
      expect(await screen.findByText(/Marks can't change once the exam is closed\./)).toBeInTheDocument()
      expect(field('Bina Rai')).toHaveValue('')
      await act(async () => {
        await i18n.changeLanguage('ne')
      })
      expect(screen.getByText(/^० सुरक्षित भए, १ भएनन्।.*परीक्षा बन्द भएपछि अंक बदल्न मिल्दैन।/)).toBeInTheDocument()
    } finally {
      cleanup()
      await i18n.changeLanguage('en')
    }
  })
})
