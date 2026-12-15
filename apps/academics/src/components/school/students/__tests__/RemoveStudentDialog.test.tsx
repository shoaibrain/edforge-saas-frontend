/// <reference types="@testing-library/jest-dom" />
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { initI18n } from '@edforge/i18n'
import { RemoveStudentDialog } from '../RemoveStudentDialog'

vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { currency: 'NPR', calendarSystem: 'gregorian' } }),
}))

let accountsResponse: Array<{ studentId: string; balance: number }> = []
let accountsStatus = 200

const server = setupServer(
  http.get('*/finance/schools/:schoolId/student-accounts', () => {
    if (accountsStatus !== 200) {
      return HttpResponse.json({ message: 'Unavailable' }, { status: accountsStatus })
    }
    return HttpResponse.json({ items: accountsResponse, hasMore: false })
  }),
)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  server.listen({ onUnhandledRequest: 'bypass' })
})

afterEach(() => {
  accountsResponse = []
  accountsStatus = 200
  server.resetHandlers()
})

afterAll(() => server.close())

function renderDialog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <RemoveStudentDialog
        studentId="stu-1"
        name="Asha Sharma"
        schoolId="school-1"
        busy={false}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />
    </QueryClientProvider>,
  )
}

describe('RemoveStudentDialog (#1129)', () => {
  it('shows the outstanding balance warning when balance > 0', async () => {
    accountsResponse = [{ studentId: 'stu-1', balance: 4500 }]
    renderDialog()

    expect(screen.getByText("Removing ends this year's enrollment and class memberships. The student's records stay.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove student' })).toBeInTheDocument()
    expect(
      await screen.findByText(/NPR 4,500 is still owed on this student's account\. Removing the student does not cancel or change any invoice\./),
    ).toBeInTheDocument()
  })

  it('hides the balance warning when balance is 0', async () => {
    accountsResponse = [{ studentId: 'stu-1', balance: 0 }]
    renderDialog()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Remove student' })).toBeInTheDocument()
    })
    expect(screen.queryByText(/is still owed on this student's account/)).not.toBeInTheDocument()
  })

  it('hides the balance warning when balance is unknown', async () => {
    accountsStatus = 500
    renderDialog()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Remove student' })).toBeInTheDocument()
    })
    expect(screen.queryByText(/is still owed on this student's account/)).not.toBeInTheDocument()
  })
})
