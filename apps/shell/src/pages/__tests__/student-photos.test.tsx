import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { PERSONAS, SCHOOLS } from '@/test/personas'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import { tenantService } from '@/services/tenant.service'
import StudentPhotosPage from '../StudentPhotosPage'

vi.mock('@edforge/config/dock-place', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFramePage: () => {}, useDockPlace: () => {} }))
vi.mock('../v2/PageTitle', () => ({ PageTitle: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('@/services/tenant.service', () => ({
  tenantService: { getSchoolConfiguration: vi.fn(), updateSchoolConfiguration: vi.fn() },
}))

const show = (user: (typeof PERSONAS)[keyof typeof PERSONAS]) => {
  useAuthStore.setState({ user })
  useAppStore.setState({ activeSchoolId: SCHOOLS.scoggins.id })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StudentPhotosPage />
    </QueryClientProvider>,
  )
}
const toggle = () => screen.findByRole('switch', { name: 'Students 13 to 18 add their own photo' })

describe('student photos setting', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.mocked(tenantService.getSchoolConfiguration).mockReset().mockResolvedValue({ features: {} } as never)
    vi.mocked(tenantService.updateSchoolConfiguration).mockReset().mockResolvedValue({} as never)
  })

  it('an organization admin switches it on, and only that flag is written', async () => {
    show(PERSONAS.orgAdmin)
    const sw = await toggle()
    expect(sw).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sw)
    await waitFor(() => expect(tenantService.updateSchoolConfiguration).toHaveBeenCalledWith(SCHOOLS.scoggins.id, { features: { studentSelfPhotoUpload: true } }))
  })

  it('a failed save leaves it off and says so', async () => {
    vi.mocked(tenantService.updateSchoolConfiguration).mockRejectedValue(new Error('no'))
    show(PERSONAS.orgAdmin)
    fireEvent.click(await toggle())
    expect(await screen.findByRole('alert')).toHaveTextContent('still off')
    expect(await toggle()).toHaveAttribute('aria-checked', 'false')
  })

  it('a principal reads it and cannot change it', async () => {
    show(PERSONAS.principal)
    expect(await toggle()).toBeDisabled()
    expect(screen.getByText('Only an organization admin can change this.')).toBeInTheDocument()
  })

  it('a teacher does not open it, and nothing is read', async () => {
    show(PERSONAS.teacher)
    expect(await screen.findByText('Student photos are set by the school’s leaders')).toBeInTheDocument()
    expect(tenantService.getSchoolConfiguration).not.toHaveBeenCalled()
  })
})
