import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import {
  ChangeDiff,
  CheckList,
  ChipMultiSelect,
  ErrorSummary,
  FormStep,
  GuidedFormLayout,
  OptionCardGroup,
  SummaryRail,
  SummaryRecord,
  type ChipOption,
  type OptionCard,
} from '../guided-form'
import { Input } from '../forms'

/** The text an element's aria-describedby points at, or '' without one. */
function description(el: HTMLElement): string {
  const ids = el.getAttribute('aria-describedby')
  return ids ? ids.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : ''
}

describe('FormStep', () => {
  it('is a section named by its title, with the state read after it', () => {
    const { rerender } = render(
      <FormStep number={2} title="Name and code" description="How the course appears." state="error">
        <Input aria-label="Name" />
      </FormStep>,
    )
    const section = screen.getByRole('region', { name: /Name and code, Needs a fix/ })
    expect(section.getAttribute('data-state')).toBe('error')
    expect(screen.getByText('2')).toBeTruthy()

    rerender(
      <FormStep number={2} title="Name and code" state="done" stateLabels={{ done: 'Done', error: 'Fix' }}>
        <Input aria-label="Name" />
      </FormStep>,
    )
    expect(screen.getByRole('region', { name: /Name and code, Done/ })).toBeTruthy()
    expect(screen.queryByText('2')).toBeNull()
  })

  it('shows the optional label and no state word when idle', () => {
    render(
      <FormStep number={4} title="Description" optionalLabel="optional">
        <p>body</p>
      </FormStep>,
    )
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Descriptionoptional')
  })
})

describe('CheckList', () => {
  it('gives every row a status word, not colour alone', () => {
    render(
      <CheckList
        label="Checks"
        items={[
          { id: 'a', status: 'ok', label: 'Code is free' },
          { id: 'b', status: 'warn', label: '2 courses look like this one' },
          { id: 'c', status: 'error', label: 'Credits above 12' },
          { id: 'd', status: 'pending', label: 'Pick grades' },
        ]}
      />,
    )
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual([
      'Passed: Code is free',
      'Warning: 2 courses look like this one',
      'Needs a fix: Credits above 12',
      'Not checked yet: Pick grades',
    ])
    expect(screen.getByRole('list', { name: 'Checks' })).toBeTruthy()
  })
})

describe('ErrorSummary', () => {
  function Form({ errors }: { errors: Array<{ fieldId: string; message: string }> }) {
    return (
      <div>
        <ErrorSummary title="Fix 2 things" errors={errors} />
        <Input id="credits" aria-label="Credits" />
        <div id="grades" role="group" aria-label="Grades">
          <button type="button">6</button>
          <button type="button">7</button>
        </div>
      </div>
    )
  }

  it('renders nothing without errors', () => {
    const { container } = render(<ErrorSummary title="Fix" errors={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('is announced and takes focus when errors appear', () => {
    const { rerender } = render(<Form errors={[]} />)
    expect(screen.queryByRole('alert')).toBeNull()
    rerender(<Form errors={[{ fieldId: 'credits', message: 'Credits must be 0–12' }]} />)
    const alert = screen.getByRole('alert', { name: 'Fix 2 things' })
    expect(document.activeElement).toBe(alert)
  })

  it('moves focus to the field, or a group’s first control', () => {
    render(
      <Form
        errors={[
          { fieldId: 'credits', message: 'Credits must be 0–12' },
          { fieldId: 'grades', message: 'Pick at least one grade' },
        ]}
      />,
    )
    fireEvent.click(screen.getByRole('link', { name: 'Credits must be 0–12' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Credits'))
    fireEvent.click(screen.getByRole('link', { name: 'Pick at least one grade' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '6' }))
  })

  it('links to the field by id for a field it cannot find', () => {
    render(<ErrorSummary title="Fix" errors={[{ fieldId: 'missing', message: 'Gone' }]} />)
    expect(screen.getByRole('link', { name: 'Gone' }).getAttribute('href')).toBe('#missing')
  })
})

describe('OptionCardGroup', () => {
  const options: OptionCard[] = [
    { value: 'required', title: 'Required', hint: 'Every student in these grades' },
    { value: 'elective', title: 'Elective', hint: 'Students choose it' },
    { value: 'ap', title: 'AP', disabled: true },
    { value: 'honors', title: 'Honors', hint: 'Advanced level' },
  ]

  function Harness({ initial }: { initial?: string }) {
    const [value, setValue] = useState(initial)
    return <OptionCardGroup label="Course type" options={options} value={value} onChange={setValue} accent="violet" />
  }

  it('is one tab stop: the chosen card, else the first enabled', () => {
    const { unmount } = render(<Harness />)
    expect(screen.getAllByRole('radio').map((r) => r.tabIndex)).toEqual([0, -1, -1, -1])
    unmount()
    render(<Harness initial="honors" />)
    expect(screen.getAllByRole('radio').map((r) => r.tabIndex)).toEqual([-1, -1, -1, 0])
  })

  it('moves the choice with arrow keys, Home and End, skipping disabled cards', () => {
    render(<Harness initial="required" />)
    const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) })
    fireEvent.keyDown(radio('Required'), { key: 'ArrowRight' })
    expect(radio('Elective').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('Elective'))
    fireEvent.keyDown(radio('Elective'), { key: 'ArrowDown' })
    expect(radio('Honors').getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radio('Honors'), { key: 'ArrowRight' })
    expect(radio('Required').getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radio('Required'), { key: 'End' })
    expect(radio('Honors').getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radio('Honors'), { key: 'Home' })
    expect(radio('Required').getAttribute('aria-checked')).toBe('true')
  })

  it('selects on click and ignores a disabled card', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('radio', { name: /^AP/ }))
    expect(screen.getAllByRole('radio').some((r) => r.getAttribute('aria-checked') === 'true')).toBe(false)
    fireEvent.click(screen.getByRole('radio', { name: /^Elective/ }))
    expect(screen.getByRole('radio', { name: /^Elective/ }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('ChipMultiSelect', () => {
  const grades: ChipOption[] = [
    { value: '6', label: '6' },
    { value: '7', label: '7', lockedReason: 'Grade 7 has 2 active sections' },
    { value: '8', label: '8' },
    { value: '9', label: '9', warning: 'Outside the subject’s band' },
  ]

  function Harness({ initial }: { initial: string[] }) {
    const [value, setValue] = useState(initial)
    return (
      <>
        <ChipMultiSelect label="Grades" options={grades} value={value} onChange={setValue} accent="violet" />
        <output>{value.join(',')}</output>
      </>
    )
  }

  it('toggles chips and keeps the options’ order', () => {
    render(<Harness initial={['8']} />)
    fireEvent.click(screen.getByRole('button', { name: '6' }))
    expect(screen.getByRole('status').textContent).toBe('6,8')
    fireEvent.click(screen.getByRole('button', { name: '8' }))
    expect(screen.getByRole('status').textContent).toBe('6')
  })

  it('keeps a locked chip chosen and says why', async () => {
    render(<Harness initial={['7']} />)
    const locked = screen.getByRole('button', { name: '7' })
    expect(locked.getAttribute('aria-pressed')).toBe('true')
    expect(locked.getAttribute('aria-disabled')).toBe('true')
    expect(description(locked)).toBe('Grade 7 has 2 active sections')
    fireEvent.click(locked)
    expect(screen.getByRole('status').textContent).toBe('7')
    fireEvent.focus(locked)
    await waitFor(() => expect(screen.getAllByText('Grade 7 has 2 active sections').length).toBeGreaterThan(1))
  })

  it('flags a chosen warning chip only while it is chosen', () => {
    const { rerender } = render(<ChipMultiSelect label="Grades" options={grades} value={[]} onChange={() => {}} />)
    expect(description(screen.getByRole('button', { name: '9' }))).toBe('')
    rerender(<ChipMultiSelect label="Grades" options={grades} value={['9']} onChange={() => {}} />)
    expect(description(screen.getByRole('button', { name: '9' }))).toBe('Outside the subject’s band')
  })
})

describe('ChangeDiff', () => {
  it('reads each change as was / now', () => {
    render(<ChangeDiff emptyLabel="No changes yet" rows={[{ field: 'periods', label: 'Periods a week', before: '5', after: '6' }]} />)
    expect(screen.getByText('Periods a week').nextElementSibling?.textContent).toBe('was 5now 6')
  })

  it('says so when nothing has changed', () => {
    render(<ChangeDiff emptyLabel="No changes yet" rows={[]} />)
    expect(screen.getByText('No changes yet')).toBeTruthy()
  })
})

describe('SummaryRail and GuidedFormLayout', () => {
  it('renders only the blocks it is given, in order', () => {
    render(
      <GuidedFormLayout
        rail={
          <SummaryRail
            label="Summary"
            eyebrow="New course"
            title="Computer Science"
            checksTitle="Checks"
            checks={<CheckList label="Checks" items={[{ id: 'a', status: 'ok', label: 'Code is free' }]} />}
            recordTitle="Ed-Fi record"
            record={<SummaryRecord rows={[{ term: 'CourseCode', value: 'NCF-OCS-G68' }]} />}
            actions={<button type="button">Create course</button>}
            footnote="Opens the new course next."
          />
        }
      >
        <FormStep number={1} title="Subject and grades">
          <p>fields</p>
        </FormStep>
      </GuidedFormLayout>,
    )
    const rail = screen.getByRole('complementary', { name: 'Summary' })
    expect(rail.textContent).toMatch(/New course.*Computer Science.*Checks.*Code is free.*Ed-Fi record.*CourseCode.*NCF-OCS-G68.*Create course.*Opens the new course next\./)
    expect(screen.queryByText('Changes')).toBeNull()
    expect(screen.getByRole('region', { name: 'Subject and grades' })).toBeTruthy()
  })
})
