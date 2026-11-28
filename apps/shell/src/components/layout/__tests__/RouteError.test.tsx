import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type * as ChunkErrors from '@/lib/chunk-error-handler'

const reload = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ invalidate: vi.fn() }) }))
vi.mock('@/lib/chunk-error-handler', async (importOriginal) => {
  const real = await importOriginal<typeof ChunkErrors>()
  return { ...real, handleChunkLoadError: (err: unknown) => (real.isChunkLoadError(err) ? reload() : false) }
})

import { RouteError } from '../RouteError'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => reload.mockReset())

const chunk = Object.assign(new Error('Loading chunk 412 failed.'), { name: 'ChunkLoadError' })

describe('RouteError (W1)', () => {
  it('reloads once for a stale chunk and says the new version is loading', () => {
    reload.mockReturnValue(true)
    render(<RouteError error={chunk} reset={vi.fn()} info={undefined as never} />)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('EdForge was updated. Loading the new version…')
    expect(screen.queryByText(/Something went wrong!/)).not.toBeInTheDocument()
  })

  it('offers Reload, in words, when a reload already happened moments ago', () => {
    reload.mockReturnValue(false)
    render(<RouteError error={chunk} reset={vi.fn()} info={undefined as never} />)
    expect(screen.getByRole('heading', { name: 'A new version of EdForge is ready' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.queryByText(/Loading chunk/)).not.toBeInTheDocument()
  })

  it('shows a real error page for any other error, in Nepali too', async () => {
    const { unmount } = render(<RouteError error={new Error('boom')} reset={vi.fn()} info={undefined as never} />)
    expect(reload).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.queryByText('boom')).not.toBeInTheDocument()
    unmount()
    const { i18n } = await import('@edforge/i18n')
    await i18n.changeLanguage('ne')
    render(<RouteError error={new Error('boom')} reset={vi.fn()} info={undefined as never} />)
    expect(screen.getByRole('heading', { name: 'केही गलत भयो' })).toBeInTheDocument()
    await i18n.changeLanguage('en')
  })
})
