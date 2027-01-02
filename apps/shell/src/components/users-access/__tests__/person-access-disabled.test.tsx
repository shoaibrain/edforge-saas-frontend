/** A disabled account's global role can be lowered from the quick look, never raised. */
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { UserResponseDto } from '@aibrains/shared-types'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(() => new Promise(() => {})), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { PersonAccess } from '../PersonAccess'

initI18n()

function changeButton(globalRole: 'TenantAdmin' | 'TenantUser', disabled: boolean) {
  const person = { userId: 'user-a', firstName: 'Avery', lastName: 'Example', globalRole } as UserResponseDto
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonAccess person={person} name="Avery Example" isSelf={false} disabled={disabled} schools={[]} schoolName={() => undefined} t={(key: string) => key} language="en" />
    </QueryClientProvider>,
  )
  return screen.getByRole('button', { name: 'usersAccess.drawer.changeGlobalRole' }) as HTMLButtonElement
}

describe('global role on a disabled account', () => {
  it('can be lowered from organization admin', () => {
    expect(changeButton('TenantAdmin', true).disabled).toBe(false)
  })

  it('cannot be raised', () => {
    expect(changeButton('TenantUser', true).disabled).toBe(true)
  })
})
