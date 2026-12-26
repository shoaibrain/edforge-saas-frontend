/**
 * Student record requests against the server's own rule: its permission guard
 * answers 400 to anyone but a tenant admin who names no `schoolId`. A mock
 * that answers without it hides a page that fails for every school role.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'

// The workspace MSW server (started by the root vitest setup), loaded by a
// non-literal path so the academics typecheck does not pull in test-utils.
const SERVER_MODULE = '../../../../../test-utils/mocks/server'
const { server } = (await import(/* @vite-ignore */ SERVER_MODULE)) as { server: SetupServerApi }

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'ten-1' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch-1' }))

import { useDeleteStudent, useIemisImportJob, useUpdateStudent, useUpdateStudentDescriptors } from '../useStudents'
import { useContactReach } from '../useContactReach'

const student = { studentId: 's1', firstName: 'Asha', lastName: 'Rai', guardians: [] }

/** The guard: no `schoolId` is a 400; another school's is a 403. */
function guarded(request: Request, answer: () => Response) {
  const schoolId = new URL(request.url).searchParams.get('schoolId')
  if (!schoolId) return HttpResponse.json({ message: 'Missing required parameter: schoolId' }, { status: 400 })
  if (schoolId !== 'sch-1') return HttpResponse.json({ message: 'Permission denied' }, { status: 403 })
  return answer()
}

beforeEach(() => {
  server.use(
    http.get('*/academics/students/import/iemis/jobs/:jobId', ({ request }) => guarded(request, () => HttpResponse.json({ jobId: 'j1', status: 'failed' }))),
    http.get('*/academics/students/:studentId', ({ request }) => guarded(request, () => HttpResponse.json(student))),
    http.patch('*/academics/students/:studentId/descriptors', ({ request }) => guarded(request, () => HttpResponse.json(student))),
    http.patch('*/academics/students/:studentId', ({ request }) => guarded(request, () => HttpResponse.json(student))),
    http.delete('*/academics/students/:studentId', ({ request }) => guarded(request, () => new HttpResponse(null, { status: 204 }))),
  )
})
afterEach(cleanup)

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('student record requests name the school', () => {
  it('saves a student and their demographics, and removes a student', async () => {
    const { result } = renderHook(() => ({ edit: useUpdateStudent(), descriptors: useUpdateStudentDescriptors(), remove: useDeleteStudent() }), { wrapper })
    await act(async () => {
      await expect(result.current.edit.mutateAsync({ studentId: 's1', data: {}, silent: true })).resolves.toMatchObject({ studentId: 's1' })
      await expect(result.current.descriptors.mutateAsync({ studentId: 's1', data: {} })).resolves.toMatchObject({ studentId: 's1' })
      await expect(result.current.remove.mutateAsync('s1')).resolves.not.toThrow()
    })
  })

  it('reads an import job', async () => {
    const { result } = renderHook(() => useIemisImportJob('j1'), { wrapper })
    await waitFor(() => expect(result.current.data?.status).toBe('failed'))
  })

  it("reads the guardians before it offers to reach one", async () => {
    const { result } = renderHook(() => useContactReach(['s1'], 'sch-1'), { wrapper })
    await waitFor(() => expect(result.current.mayReach({ phone: '9800000000' } as never)).toBe(true))
  })
})
