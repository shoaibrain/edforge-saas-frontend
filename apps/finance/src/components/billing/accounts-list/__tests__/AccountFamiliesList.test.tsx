import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key.split('.').pop() }) }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children, params }: { children: React.ReactNode; params: { studentId: string } }) => <a href={`/accounts/${params.studentId}`}>{children}</a> }))

const { AccountFamiliesList } = await import('../AccountFamiliesList')

const base = { loading: false, hasMore: false, loadingMore: false, partial: false, money: (n: number) => `Rs ${n}`, gradeLabel: (g: string) => `Class ${g}`, onLoadMore: vi.fn() }
const family = { familyId: 'f1', name: 'Thapa family', owed: 3000, members: [{ studentId: 's1', name: 'Asha', gradeLevel: '4', owed: 1000 }, { studentId: 's2', name: 'Bikash', owed: 2000 }] }

describe('AccountFamiliesList', () => {
  it('one row per family with each child linked to their account and what the family owes', () => {
    render(<AccountFamiliesList {...base} families={[family]} />)
    expect(screen.getByText('Thapa family')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Asha/ }).getAttribute('href')).toBe('/accounts/s1')
    expect(screen.getByText('Class 4')).toBeTruthy()
    expect(screen.getByText('Rs 3000')).toBeTruthy()
  })

  it('says when the list is partial and loads more on request', () => {
    const onLoadMore = vi.fn()
    render(<AccountFamiliesList {...base} families={[family]} partial hasMore onLoadMore={onLoadMore} />)
    expect(screen.getByRole('status')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'loadMore' }))
    expect(onLoadMore).toHaveBeenCalled()
  })

  it('has an empty line', () => {
    render(<AccountFamiliesList {...base} families={[]} />)
    expect(screen.getByText('empty')).toBeTruthy()
  })
})
