import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { scrubAddress } from '../../../lib/scrub-address'
import InquiryPage from '../InquiryPage'

vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ token: 'tok' }) }))

const answer = (status: number, body: unknown = {}, headers?: Record<string, string>) => new Response(JSON.stringify(body), { status, headers })
const open = () => answer(200, { schoolName: 'Alder Ridge School', grades: ['4', '5'] })

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InquiryPage />
    </QueryClientProvider>,
  )

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Given name'), 'Jasmine')
  await user.type(screen.getByLabelText('Family name'), 'Bennett')
  await user.click(screen.getByRole('radio', { name: 'Grade 5' }))
  await user.type(screen.getByLabelText('Your name'), 'Susanna Bennett')
  await user.type(screen.getByLabelText('Mobile'), '(970) 555-0110')
}

afterEach(() => vi.unstubAllGlobals())

describe('public inquiry form', () => {
  it('says the link is dead only on a 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(404)))
    show()
    expect(await screen.findByText('This link no longer works')).toBeTruthy()
  })

  it('offers a retry when the form cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(503)))
    show()
    expect(await screen.findByText('Couldn’t open the form', {}, { timeout: 4000 })).toBeTruthy()
    expect(screen.queryByText('This link no longer works')).toBeNull()
  })

  it('marks what is missing and sends nothing', async () => {
    const fetch = vi.fn(async () => open())
    vi.stubGlobal('fetch', fetch)
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Send to the school office' }))
    expect(screen.getByText('Write your child’s given name.')).toBeTruthy()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps every word when the send fails, then shows the slip', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(open()).mockResolvedValueOnce(answer(503)).mockResolvedValueOnce(answer(202, { received: true }))
    vi.stubGlobal('fetch', fetch)
    const user = userEvent.setup()
    show()
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Send to the school office' }))
    expect((screen.getByLabelText('Given name') as HTMLInputElement).value).toBe('Jasmine')
    await user.click(await screen.findByRole('button', { name: 'Try sending again' }))
    expect(await screen.findByText('Sent to Alder Ridge School')).toBeTruthy()
    const body = JSON.parse(fetch.mock.calls[2][1].body)
    expect(body).toMatchObject({ gradeSought: '5', guardian: { name: 'Susanna Bennett', phone: '(970) 555-0110' }, website: '' })
    expect(fetch.mock.calls[2][1].credentials).toBe('omit')
  })

  it('keeps the token out of analytics', () => {
    expect(scrubAddress({ url: 'https://x.test/public-inquiries/abc_123?a=1' }).url).toBe('https://x.test/public-inquiries/[token]?a=1')
  })
})
