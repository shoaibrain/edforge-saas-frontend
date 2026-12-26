import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { VerifyPaperPage } from '../VerifyPaperPage'
import { documentTypeLabel } from '../paper-check'

function reply(status: number, body?: unknown) {
  return vi.fn().mockResolvedValue(new Response(body ? JSON.stringify(body) : null, { status }))
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => vi.unstubAllGlobals())

describe('VerifyPaperPage', () => {
  it('shows a genuine paper with school, kind, number and shortened name, and sends the token only in the path', async () => {
    const fetchMock = reply(200, {
      status: 'valid',
      schoolName: 'Scoggins Academy',
      documentType: 'transfer_certificate',
      paperNumber: 'TC-2026-0042',
      holderName: 'Aarav S.',
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<VerifyPaperPage token="abc/def" />)
    expect(await screen.findByRole('heading', { name: 'Genuine paper' })).toBeInTheDocument()
    expect(screen.getByText('Scoggins Academy')).toBeInTheDocument()
    expect(screen.getByText('Transfer certificate')).toBeInTheDocument()
    // once on the paper, once in the line to compare
    expect(screen.getAllByText('TC-2026-0042')).toHaveLength(2)
    expect(screen.getByText('Aarav S.')).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/tenants/verify/abc%2Fdef')
    expect(init.credentials).toBe('omit')
    expect(init.headers).toEqual({ Accept: 'application/json' })
  })

  it('never draws a copy number', async () => {
    vi.stubGlobal('fetch', reply(200, { status: 'valid', schoolName: 'S', documentType: 'id_card', duplicateNumber: 2 }))
    render(<VerifyPaperPage token="t" />)
    expect(await screen.findByRole('heading', { name: 'Genuine paper' })).toBeInTheDocument()
    expect(screen.queryByText(/copy 2|Copy 2/)).not.toBeInTheDocument()
  })

  it('says a revoked paper is no longer valid', async () => {
    vi.stubGlobal('fetch', reply(200, { status: 'revoked', schoolName: 'S', documentType: 'certificate' }))
    render(<VerifyPaperPage token="t" />)
    expect(await screen.findByRole('heading', { name: 'Withdrawn' })).toBeInTheDocument()
    expect(screen.getByText(/Don’t accept it/)).toBeInTheDocument()
    expect(screen.queryByText('Compare with the paper in your hand')).not.toBeInTheDocument()
  })

  it('answers 404 with one neutral state', async () => {
    vi.stubGlobal('fetch', reply(404, { message: 'x' }))
    render(<VerifyPaperPage token="t" />)
    expect(await screen.findByRole('heading', { name: 'This paper couldn’t be verified' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Check again' })).not.toBeInTheDocument()
  })

  it('never calls an outage a forgery, and retries', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'valid', schoolName: 'S', documentType: 'id_card' }), { status: 200 }),
      )
    vi.stubGlobal('fetch', fetchMock)
    render(<VerifyPaperPage token="t" />)
    expect(await screen.findByRole('heading', { name: 'The check didn’t run' })).toBeInTheDocument()
    expect(screen.getByText(/says nothing about the paper/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(await screen.findByRole('heading', { name: 'Genuine paper' })).toBeInTheDocument()
  })

  it('shows an offline state when the request cannot be made', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    render(<VerifyPaperPage token="t" />)
    expect(await screen.findByRole('heading', { name: 'The check didn’t run' })).toBeInTheDocument()
  })

  it('shows loading first and asks search engines to skip the page', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => undefined)))
    const { unmount } = render(<VerifyPaperPage token="t" />)
    expect(screen.getByText(/Checking with the school/)).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow'))
    unmount()
    expect(document.querySelector('meta[name="robots"]')).toBeNull()
  })

  it('writes a document type in words', () => {
    expect(documentTypeLabel('admit_card')).toBe('Admit card')
    expect(documentTypeLabel('TransferCertificate')).toBe('Transfer certificate')
    expect(documentTypeLabel('STUDENT_ID_CARD')).toBe('Student ID card')
  })
})

describe('VerifyPaperPage: only what the owner ruled', () => {
  it('draws no issue date, class, birth date or contact even when the response carries them', async () => {
    vi.stubGlobal(
      'fetch',
      reply(200, {
        status: 'valid',
        schoolName: 'S',
        documentType: 'id_card',
        issuedOn: '2026-12-01',
        fullName: 'Aarav Sharma',
        dateOfBirth: '2012-03-04',
        grade: '7',
        phone: '9800000000',
      }),
    )
    const { container } = render(<VerifyPaperPage token="t" />)
    await screen.findByRole('heading', { name: 'Genuine paper' })
    const text = container.textContent ?? ''
    for (const leaked of ['Aarav Sharma', '2012', '9800000000', 'December', 'Issued on']) expect(text).not.toContain(leaked)
  })

  it('leaves the number and name rows out until the response carries them', async () => {
    vi.stubGlobal('fetch', reply(200, { status: 'valid', schoolName: 'S', documentType: 'id_card' }))
    render(<VerifyPaperPage token="t" />)
    await screen.findByRole('heading', { name: 'Genuine paper' })
    expect(screen.queryByText('Paper number')).not.toBeInTheDocument()
    expect(screen.queryByText('Issued to')).not.toBeInTheDocument()
    expect(screen.getByText(/paper of this kind/)).toBeInTheDocument()
  })
})

describe('VerifyPaperPage: run out', () => {
  it('says a paper past its last valid day is run out and has no compare list', async () => {
    vi.stubGlobal('fetch', reply(200, { status: 'expired', schoolName: 'S', documentType: 'student_id_card' }))
    render(<VerifyPaperPage token="t" />)
    expect(await screen.findByRole('heading', { name: 'Run out' })).toBeInTheDocument()
    expect(screen.getByText(/the time it was good for is over/)).toBeInTheDocument()
    expect(screen.queryByText('Compare with the paper in your hand')).not.toBeInTheDocument()
  })
})

describe('VerifyPaperPage: compare list', () => {
  it('is the approved three lines, with the letters and the number in bold', async () => {
    vi.stubGlobal('fetch', reply(200, { status: 'valid', schoolName: 'S', documentType: 'transfer_certificate', paperNumber: 'TC-2026-0042', holderName: 'Ava S.' }))
    const { container } = render(<VerifyPaperPage token="t" />)
    await screen.findByRole('heading', { name: 'Genuine paper' })
    const items = container.querySelectorAll('ol li')
    expect(items).toHaveLength(3)
    expect(container.querySelectorAll('ol b')).toHaveLength(3)
    expect(items[0].textContent).toBe('The first name on it is Ava and the family name starts with S.')
    expect(container.textContent).not.toContain('S..')
  })
})
