/**
 * The shared change lines: a set field has no arrow, a changed link says
 * "changed" without showing ids, and a long list folds.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { ChangeLines } from '../ChangeLines'

const t = (key: string, values?: Record<string, unknown>) => i18n.t(`settings:${key}`, values)
const ID_A = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'
const ID_B = '3f2504e0-4f89-41d3-9a0c-0305e82c3302'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(cleanup)

describe('ChangeLines', () => {
  it('shows a set field as its value and a changed one as before → after', () => {
    render(<ChangeLines t={t} language="en" changes={[{ field: 'role', after: 'Teacher' }, { field: 'isActive', before: true, after: false }]} />)
    const [set, changed] = screen.getAllByRole('listitem')
    expect(set).toHaveTextContent(/^Role: Teacher$/)
    expect(changed).toHaveTextContent('Active: Yes → changed to No')
  })

  it('never shows an internal id', () => {
    render(<ChangeLines t={t} language="en" changes={[{ field: 'departmentId', before: ID_A, after: ID_B }, { field: 'staffId', after: ID_A }]} />)
    const [changed, linked] = screen.getAllByRole('listitem')
    expect(changed).toHaveTextContent(/^Department: changed$/)
    expect(linked).toHaveTextContent(/^Staff record: linked$/)
    expect(document.body.textContent).not.toMatch(/3f2504e0/)
  })

  it('folds a long list and opens it on request', () => {
    const changes = Array.from({ length: 8 }, (_, i) => ({ field: `field${i}`, before: `old ${i}`, after: `new ${i}` }))
    render(<ChangeLines t={t} language="en" changes={changes} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    fireEvent.click(screen.getByRole('button', { name: 'Show 2 more changes' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
  })

  it('renders nothing without changes', () => {
    const { container } = render(<ChangeLines t={t} language="en" changes={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
