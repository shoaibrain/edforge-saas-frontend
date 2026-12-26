import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

const h = vi.hoisted(() => ({ create: vi.fn(() => new Promise(() => {})) }))
const promise = (id: string) => ({ id, kind: 'promise', promiseState: 'pending', createdAt: '2026-12-01T08:00:00Z', promisedDate: '2026-12-20', amount: 500 })

vi.mock('@edforge/finance-services', () => ({
  useCollectionNotes: () => ({ data: [promise('a'), promise('b')], isLoading: false, isError: false }),
  useCreateCollectionNote: () => ({ mutateAsync: h.create }),
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))

import { FollowUpHistory } from '../FollowUpHistory'

describe('FollowUpHistory cancel promise', () => {
  it('sends one cancel at a time', async () => {
    render(<FollowUpHistory schoolId="s" studentId="st" dayLabel={String} money={String} canEdit />)
    const [first, second] = screen.getAllByRole('button', { name: 'followUp.history.cancelPromise' })
    await act(async () => { fireEvent.click(first!) })
    expect(second).toBeDisabled()
    fireEvent.click(second!)
    expect(h.create).toHaveBeenCalledTimes(1)
  })
})
