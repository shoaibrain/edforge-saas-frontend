/**
 * Bring, Match, Check, Add (SK-4): the step header, the questions asked once,
 * the one-off row fixes in their three shapes, and an undo shown only when the
 * page says the server keeps one.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { Camera } from 'lucide-react'
import {
  AddOutcome,
  AddProgress,
  AddResult,
  BringDropZone,
  BringSourceList,
  CheckCounts,
  CheckQuestions,
  ImportCommitNote,
  ImportFileFacts,
  ImportNumberFormat,
  ImportSteps,
  MatchColumns,
  NotBroughtIn,
  RowFixes,
  type CheckQuestionData,
  type RowFix,
} from '..'
import { axeViolations } from '../../../__tests__/axe'

const reduced = vi.hoisted(() => ({ value: false }))
vi.mock('framer-motion', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useReducedMotion: () => reduced.value }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(async () => {
  cleanup()
  reduced.value = false
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const QUESTIONS: CheckQuestionData[] = [
  { id: 'q1', title: '23 rows say "7C". Which class is that?', detail: 'There is no 7 C this year.', options: [{ id: '7B', label: '7 B' }, { id: '7A', label: '7 A' }] },
  { id: 'q2', title: '412 birthdays like 2071/04/12. Are they in BS?', options: [{ id: 'bs', label: 'Yes, BS' }, { id: 'ad', label: 'No, AD' }] },
]
const COLUMNS = [
  { id: 'name', label: 'Name' },
  { id: 'class', label: 'Class' },
  { id: 'birthDate', label: 'Date of birth' },
]
const ROWS: RowFix[] = [
  { rowNumber: 52, cells: { name: 'Ujjwal Khadka', class: '7 B', birthDate: '2071/13/02' }, problem: { columnId: 'birthDate', message: 'No month 13' } },
  { rowNumber: 301, cells: { name: 'Anjali', class: '1 B', birthDate: '2077/08/21' }, problem: { columnId: 'name', message: 'Family name missing' } },
]
const rowFixProps = () => ({ rows: ROWS, columns: COLUMNS, onFix: vi.fn(), onLeaveOut: vi.fn(), onLeaveAllOut: vi.fn(), onSelectRow: vi.fn() })

describe('ImportSteps', () => {
  it('marks done steps, the current step and later ones', () => {
    render(<ImportSteps current="check" variant="row" />)
    const list = screen.getByRole('list', { name: 'Stage' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((li) => li.dataset.state)).toEqual(['done', 'done', 'current', 'later'])
    expect(items[2]).toHaveAttribute('aria-current', 'step')
    expect(items[0]).toHaveTextContent('Bring, done')
  })

  it('shows every step done once added', () => {
    render(<ImportSteps current={null} variant="row" />)
    expect(screen.getAllByRole('listitem').every((li) => li.dataset.state === 'done')).toBe(true)
  })

  it('reads "Check · step 3 of 4" on the phone, and takes a renamed step', () => {
    const { rerender } = render(<ImportSteps current="check" variant="compact" />)
    expect(screen.getByRole('group', { name: 'Stage' })).toHaveTextContent('Check · step 3 of 4')
    rerender(<ImportSteps current="read" variant="compact" steps={[{ id: 'bring', label: 'Bring' }, { id: 'read', label: 'Read' }]} />)
    expect(screen.getByRole('group')).toHaveTextContent('Read · step 2 of 2')
  })

  it('speaks Nepali with Nepali digits', async () => {
    await i18n.changeLanguage('ne')
    render(<ImportSteps current="check" variant="compact" />)
    expect(screen.getByRole('group', { name: 'चरण' })).toHaveTextContent('जाँच · चरण ३ / ४')
  })
})

describe('Bring', () => {
  it('hands chosen files over untouched and never reads them', () => {
    const onFiles = vi.fn()
    const { container } = render(<BringDropZone title="Bring your list" description="An Excel or CSV file." onFiles={onFiles} accept=".csv" />)
    const file = new File(['a,b'], 'students.csv', { type: 'text/csv' })
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } })
    expect(onFiles).toHaveBeenCalledWith([file])
    expect(screen.queryByRole('button', { name: 'Paste cells' })).toBeNull()
  })

  it('takes a dropped file and offers Paste cells when the page reads the clipboard', async () => {
    const onFiles = vi.fn()
    const onPaste = vi.fn()
    render(<BringDropZone title="Bring your list" description="An Excel or CSV file." onFiles={onFiles} onPaste={onPaste} />)
    const zone = screen.getByRole('region', { name: 'Bring your list' })
    const file = new File(['x'], 'a.xlsx')
    fireEvent.dragOver(zone)
    expect(zone).toHaveAttribute('data-over')
    fireEvent.drop(zone, { dataTransfer: { files: [file] } })
    expect(onFiles).toHaveBeenCalledWith([file])
    await userEvent.click(screen.getByRole('button', { name: 'Paste cells' }))
    expect(onPaste).toHaveBeenCalled()
  })

  it('lists the ways in as buttons named by their title', async () => {
    const onSelect = vi.fn()
    render(<BringSourceList sources={[{ id: 'photo', icon: Camera, title: 'Take a photo of the mark slip', description: 'Several pages is fine.', onSelect }]} />)
    await userEvent.click(screen.getByRole('button', { name: /Take a photo of the mark slip/ }))
    expect(onSelect).toHaveBeenCalled()
  })
})

describe('Match', () => {
  it('names each column, its field or Not used, and a Change per column', async () => {
    const onChange = vi.fn()
    render(<MatchColumns columns={[{ sourceColumn: 'DOB', samples: '2071/04/12', field: 'Date of birth', onChange }, { sourceColumn: 'Remarks', samples: 'Bus', field: null, onChange }]} />)
    expect(screen.getByText('Not used')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change DOB' }))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

describe('Check', () => {
  it('counts what will happen, in the tenant number format', () => {
    render(
      <ImportNumberFormat format={(n) => n.toLocaleString('en-IN')}>
        <ImportFileFacts fileName="students-2083.xlsx" rowCount={241200} />
        <CheckCounts ready={239800} total={241200} questions={3} rowsToFix={4} alreadyHere={5} />
      </ImportNumberFormat>,
    )
    expect(screen.getByText(/students-2083\.xlsx/).closest('p')).toHaveTextContent('students-2083.xlsx · 2,41,200 rows')
    expect(screen.getByText('2,39,800').closest('p')).toHaveTextContent('2,39,800 of 2,41,200 ready3 questions, then 4 rows5 already here, skipped')
  })

  it('asks every question once and reports the answer', async () => {
    const onAnswer = vi.fn()
    const { container } = render(<CheckQuestions layout="all" questions={[{ ...QUESTIONS[0], answer: '7A' }, QUESTIONS[1]]} onAnswer={onAnswer} />)
    expect(screen.getByRole('heading', { name: 'Answer once for every row' })).toBeInTheDocument()
    const q1 = screen.getByRole('group', { name: /Which class is that/ })
    expect(within(q1).getByRole('button', { name: '7 A' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, BS' }))
    expect(onAnswer).toHaveBeenCalledWith('q2', 'bs')
    expect(await axeViolations(container)).toEqual([])
  })

  it('asks one at a time on the phone, the first unanswered', () => {
    render(<CheckQuestions layout="one" questions={[{ ...QUESTIONS[0], answer: '7B' }, QUESTIONS[1]]} onAnswer={vi.fn()} />)
    expect(screen.getByText('Question 2 of 2')).toBeInTheDocument()
    expect(screen.queryByText(/Which class is that/)).toBeNull()
  })

  it('lists the columns not brought in', () => {
    render(<NotBroughtIn columns={['Blood group', 'Bus no.']} />)
    expect(screen.getByText('Not brought in: Blood group, Bus no.')).toBeInTheDocument()
  })
})

describe('RowFixes', () => {
  it('desktop: types over the problem cell and commits on Enter', async () => {
    const props = rowFixProps()
    const { container } = render(<RowFixes {...props} layout="sheet" />)
    const cell = screen.getByRole('textbox', { name: 'Date of birth, row 52' })
    expect(cell).toHaveAccessibleDescription('No month 13')
    await userEvent.clear(cell)
    await userEvent.type(cell, '2071/12/02{Enter}')
    expect(props.onFix).toHaveBeenCalledWith(52, 'birthDate', '2071/12/02')
    await userEvent.click(screen.getByRole('button', { name: 'Leave row 301 out' }))
    expect(props.onLeaveOut).toHaveBeenCalledWith(301)
    await userEvent.click(screen.getByRole('button', { name: 'Leave all 2 out' }))
    expect(props.onLeaveAllOut).toHaveBeenCalled()
    expect(await axeViolations(container)).toEqual([])
  })

  it('iPad: the chosen row beside the list, saved as one fix', async () => {
    const props = rowFixProps()
    render(<RowFixes {...props} layout="split" selectedRow={301} />)
    expect(screen.getByRole('button', { name: /Row 301/ })).toHaveAttribute('aria-current', 'true')
    const name = screen.getByRole('textbox', { name: 'Name' })
    expect(name).toHaveAttribute('aria-invalid', 'true')
    await userEvent.type(name, ' Poudel')
    await userEvent.click(screen.getByRole('button', { name: 'Save the fix' }))
    expect(props.onFix).toHaveBeenCalledWith(301, 'name', 'Anjali Poudel')
    expect(screen.getByRole('textbox', { name: 'Class' })).toHaveAttribute('readonly')
  })

  it('phone: a list that opens a row', async () => {
    const props = rowFixProps()
    render(<RowFixes {...props} layout="list" />)
    expect(screen.queryByRole('table')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Row 52.*Ujjwal Khadka/ }))
    expect(props.onSelectRow).toHaveBeenCalledWith(52)
  })
})

describe('Add', () => {
  it('shows progress as a progressbar, and resumes when stopped', async () => {
    const onSelect = vi.fn()
    render(<AddProgress title="Adding stopped at 212 of 398." done={212} total={398} stopped note="The connection dropped." resume={{ label: 'Carry on from row 213', onSelect }} />)
    expect(screen.getByRole('progressbar', { name: 'Added so far' })).toHaveAttribute('aria-valuenow', '212')
    await userEvent.click(screen.getByRole('button', { name: 'Carry on from row 213' }))
    expect(onSelect).toHaveBeenCalled()
  })

  it('spins while adding, and holds still under Reduce Motion', () => {
    const { container, unmount } = render(<AddProgress title="Adding 398 students" done={212} total={398} note="" />)
    expect(container.querySelector('.animate-spin')).not.toBeNull()
    unmount()
    reduced.value = true
    const again = render(<AddProgress title="Adding 398 students" done={212} total={398} note="" />)
    expect(again.container.querySelector('.animate-spin')).toBeNull()
  })

  it('offers undo only when the caller says the server can undo this import', async () => {
    const onUndo = vi.fn()
    const { rerender } = render(<AddResult title="398 students added" body="5 were skipped." actions={[{ label: 'See the students', onSelect: vi.fn() }]} />)
    expect(screen.queryByRole('button', { name: 'Undo this import' })).toBeNull()
    rerender(<AddResult title="398 students added" body="5 were skipped." onUndo={onUndo} />)
    expect(screen.queryByRole('button', { name: 'Undo this import' })).toBeNull()
    rerender(<AddResult title="398 students added" body="5 were skipped." canUndo />)
    expect(screen.queryByRole('button', { name: 'Undo this import' })).toBeNull()
    rerender(<AddResult title="398 students added" body="5 were skipped." canUndo onUndo={onUndo} />)
    await userEvent.click(screen.getByRole('button', { name: 'Undo this import' }))
    expect(onUndo).toHaveBeenCalledTimes(1)

    const note = render(<ImportCommitNote leftOut={4} />)
    expect(note.container).toHaveTextContent('4 rows left out if you add now')
    expect(note.container).not.toHaveTextContent('Undo')
    note.rerender(<ImportCommitNote leftOut={4} undoDays={7} />)
    expect(note.container).toHaveTextContent('4 rows left out if you add now · Undo for 7 days')
  })

  it('says where the records went, a word with every warning', () => {
    render(<AddOutcome title="Where they went" groups={[{ id: 'g10', label: 'Grade 10', sections: [{ id: 'a', count: 5, note: '8 not saved', tone: 'warning' }] }]} />)
    const tile = screen.getByRole('listitem')
    expect(tile).toHaveTextContent('Grade 10')
    expect(within(tile).getByText('8 not saved')).toBeInTheDocument()
  })
})

describe('strings', () => {
  it('every importKit key exists in English and Nepali', () => {
    const keys = (node: unknown, prefix = ''): string[] =>
      node && typeof node === 'object' ? Object.entries(node).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k)) : [prefix]
    const en = keys((I18N_RESOURCES.en.common as Record<string, unknown>).importKit)
    const ne = keys((I18N_RESOURCES.ne.common as Record<string, unknown>).importKit)
    expect(en.length).toBeGreaterThan(20)
    expect(ne.sort()).toEqual(en.sort())
  })
})
