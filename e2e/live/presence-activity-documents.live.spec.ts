import type { APIRequestContext } from '@playwright/test'
import { api, expect, open, personaSchoolId, test, watchErrors, type Persona } from './live'

const CLEAN_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'utf8',
)

function errorCode(payload: any): unknown {
  return (
    payload?.code ??
    payload?.errorCode ??
    payload?.error?.code ??
    (typeof payload?.error === 'string' ? payload.error : undefined)
  )
}

function lastSeenTime(payload: any): number {
  const value = payload?.lastSeenAt
  expect(typeof value).toBe('string')
  expect(value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/)
  const parsed = Date.parse(value)
  expect(Number.isFinite(parsed)).toBe(true)
  return parsed
}

async function userIdFor(request: APIRequestContext, persona: Persona): Promise<string> {
  const response = await api(request, persona, 'GET', '/users/me')
  expect(response.status).toBe(200)
  const userId = response.json?.userId
  expect(typeof userId).toBe('string')
  expect(userId.length).toBeGreaterThan(0)
  return userId as string
}

function documentItems(payload: any): any[] {
  const items = Array.isArray(payload) ? payload : payload?.documents ?? payload?.items ?? []
  expect(Array.isArray(items)).toBe(true)
  return items
}

async function studentDocumentTarget(request: APIRequestContext) {
  const schoolId = await personaSchoolId(request, 'principal')
  const students = await api(
    request,
    'admin',
    'GET',
    `/academics/students?schoolId=${encodeURIComponent(schoolId)}&limit=1`,
  )
  expect(students.status).toBe(200)

  const student = students.json?.students?.[0] ?? students.json?.items?.[0]
  const studentId =
    typeof student === 'string' ? student : student?.studentId ?? student?.id ?? student?.student?.studentId
  expect(typeof studentId).toBe('string')
  expect(studentId.length).toBeGreaterThan(0)

  const base = `/academics/students/${encodeURIComponent(studentId as string)}/documents`
  const schoolQuery = `schoolId=${encodeURIComponent(schoolId)}`

  return {
    listRoute: `${base}?${schoolQuery}`,
    routeFor(documentId: string, action?: 'complete') {
      return `${base}/${encodeURIComponent(documentId)}${action ? `/${action}` : ''}?${schoolQuery}`
    },
  }
}

async function waitForScannedDocument(
  request: APIRequestContext,
  listRoute: string,
  documentId: string,
): Promise<any> {
  let latest: any

  await expect
    .poll(
      async () => {
        const listed = await api(request, 'admin', 'GET', listRoute)
        expect(listed.status).toBe(200)
        latest = documentItems(listed.json).find((item) => item?.documentId === documentId)
        return latest?.status ?? 'scanning'
      },
      { intervals: [5_000], timeout: 90_000 },
    )
    .not.toBe('scanning')

  expect(latest).toBeTruthy()
  return latest
}

async function verifyDocumentUpload(
  request: APIRequestContext,
  fileName: string,
  bytes: Buffer,
  expectedStatus: 'ready' | 'quarantined',
) {
  const target = await studentDocumentTarget(request)
  let documentId: string | undefined

  try {
    const created = await api(request, 'admin', 'POST', target.listRoute, {
      documentType: 'birth_certificate',
      fileName,
      fileType: 'application/pdf',
      fileSize: bytes.length,
    })

    if (typeof created.json?.document?.documentId === 'string') {
      documentId = created.json.document.documentId
    }

    expect(created.status).toBe(201)
    expect(documentId).toBeTruthy()
    expect(typeof created.json?.document?.status).toBe('string')
    expect(typeof created.json?.uploadUrl).toBe('string')

    const uploadUrl = created.json.uploadUrl as string
    const uploaded = await request.put(uploadUrl, {
      headers: { 'content-type': 'application/pdf' },
      data: bytes,
    })
    expect(uploaded.ok()).toBe(true)

    const completed = await api(
      request,
      'admin',
      'POST',
      target.routeFor(documentId as string, 'complete'),
    )
    expect(completed.status).toBe(200)

    const finalDocument = await waitForScannedDocument(request, target.listRoute, documentId as string)
    expect(finalDocument.status).toBe(expectedStatus)

    if (expectedStatus === 'ready') {
      expect(typeof finalDocument.downloadUrl).toBe('string')
      expect(finalDocument.downloadUrl.length).toBeGreaterThan(0)
    } else {
      expect(finalDocument.downloadUrl).toBeFalsy()
    }
  } finally {
    if (documentId) {
      const deleted = await api(request, 'admin', 'DELETE', target.routeFor(documentId))
      expect(deleted.status).toBe(204)

      const afterDelete = await api(request, 'admin', 'GET', target.listRoute)
      expect(afterDelete.status).toBe(200)
      expect(
        documentItems(afterDelete.json).some((item) => item?.documentId === documentId),
      ).toBe(false)
    }
  }
}

test.describe('@wave-r2 presence heartbeat', () => {
  for (const persona of ['teacher', 'accountant', 'parent'] as const) {
    test(`presence heartbeat - ${persona} - returns a recent timestamp that never moves backwards`, async ({
      request,
    }) => {
      const first = await api(request, persona, 'PUT', '/users/me?view=presence')
      expect(first.status).toBe(200)
      const firstSeen = lastSeenTime(first.json)
      expect(Math.abs(Date.now() - firstSeen)).toBeLessThanOrEqual(5 * 60 * 1000)

      const second = await api(request, persona, 'PUT', '/users/me?view=presence')
      expect(second.status).toBe(200)
      const secondSeen = lastSeenTime(second.json)
      expect(secondSeen).toBeGreaterThanOrEqual(firstSeen)
    })
  }

  test('presence heartbeat - teacher - rejects an unsupported view', async ({ request }) => {
    const response = await api(request, 'teacher', 'PUT', '/users/me?view=bogus')
    expect(response.status).toBe(400)
    expect(errorCode(response.json)).toBe('UNSUPPORTED_VIEW')
  })

  test('presence heartbeat - teacher - rejects an invalid hidden value', async ({ request }) => {
    const response = await api(
      request,
      'teacher',
      'PUT',
      '/users/me?view=presence&hidden=maybe',
    )
    expect(response.status).toBe(400)
    expect(errorCode(response.json)).toBe('INVALID_HIDDEN')
  })

  test('presence heartbeat - parent - hiding hides from a teacher, not from a principal, and is restored', async ({ request }) => {
    const parentUserId = await userIdFor(request, 'parent')
    const read = (persona: 'teacher' | 'principal') =>
      api(request, persona, 'GET', `/users/summary?view=presence&userIds=${encodeURIComponent(parentUserId)}`)
    try {
      const visible = await api(request, 'parent', 'PUT', '/users/me?view=presence&hidden=false')
      expect(visible.status).toBe(200)
      const seenByTeacher = await read('teacher')
      expect(seenByTeacher.status).toBe(200)
      const row = seenByTeacher.json.items.find((i: any) => i.userId === parentUserId)
      expect(row, 'a teacher sees a parent they ask for').toBeTruthy()
      expect(['today', 'week', 'older', 'never']).toContain(row.band)
      expect(row.lastSeenAt, 'a teacher gets the band only, never a time').toBeUndefined()

      const hidden = await api(request, 'parent', 'PUT', '/users/me?view=presence&hidden=true')
      expect(hidden.status).toBe(200)
      const hiddenFromTeacher = await read('teacher')
      expect(hiddenFromTeacher.status).toBe(200)
      expect(hiddenFromTeacher.json.items.some((i: any) => i.userId === parentUserId)).toBe(false)
      const hiddenFromPrincipal = await read('principal')
      expect(hiddenFromPrincipal.status).toBe(200)
      expect(hiddenFromPrincipal.json.items.some((i: any) => i.userId === parentUserId)).toBe(true)
    } finally {
      const restored = await api(request, 'parent', 'PUT', '/users/me?view=presence&hidden=false')
      expect(restored.status).toBe(200)
    }
  })

  test('presence read scope - teacher - can read their own presence summary', async ({ request }) => {
    const teacherId = await userIdFor(request, 'teacher')
    const response = await api(
      request,
      'teacher',
      'GET',
      `/users/summary?view=presence&userIds=${encodeURIComponent(teacherId)}`,
    )
    expect(response.status).toBe(200)
    expect(Array.isArray(response.json?.items)).toBe(true)
  })

  test('presence read scope - admin - rejects more than 200 user ids', async ({ request }) => {
    const userIds = Array.from(
      { length: 201 },
      (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    )
    const response = await api(
      request,
      'admin',
      'GET',
      `/users/summary?view=presence&userIds=${userIds.join(',')}`,
    )
    expect(response.status).toBe(400)
    expect(errorCode(response.json)).toBe('TOO_MANY_USER_IDS')
  })

  test('presence read scope - admin - rejects an unsupported summary view', async ({ request }) => {
    const response = await api(request, 'admin', 'GET', '/users/summary?view=bogus')
    expect(response.status).toBe(400)
    expect(errorCode(response.json)).toBe('UNSUPPORTED_VIEW')
  })

  test('presence read scope - teacher - cannot read an unscoped user summary', async ({
    request,
  }) => {
    const response = await api(request, 'teacher', 'GET', '/users/summary')
    expect(response.status).toBe(403)
  })
})

test.describe('@wave-r2 @fe-batch1 #1161 activity feed', () => {
  test.describe('admin UI', () => {
    test.use({ persona: 'admin' })

    test('activity feed - admin - activity log shows a heading and list or empty state', async ({
      page,
    }) => {
      const errors = watchErrors(page)
      await open(page, '/settings')

      const activityLink = page.getByRole('link', { name: 'Activity log', exact: true })
      await expect(activityLink).toBeVisible({ timeout: 20_000 })
      await activityLink.click()

      await expect(page).toHaveURL(/\/settings\/organization\/access\?tab=activity/, { timeout: 20_000 })
      await expect(page.getByRole('heading', { name: 'People & access' })).toBeVisible({ timeout: 20_000 })

      const main = page.locator('main').first()
      const activityList = main.getByRole('list').first()
      const activityTable = main.getByRole('table').first()
      const emptyState = main
        .getByText(/no activity|no events|no results|nothing here|nothing to show|nothing has happened/i)
        .first()

      await expect(activityList.or(activityTable).or(emptyState)).toBeVisible({ timeout: 20_000 })
      expect(errors).toEqual([])
    })
  })
})

test.describe('@wave-r3 documents', () => {
  test('documents - admin - clean PDF becomes ready with a download and is deleted', async ({
    request,
  }) => {
    test.setTimeout(180_000)
    await verifyDocumentUpload(request, 'e2e-live.pdf', CLEAN_PDF, 'ready')
  })

  test('documents - admin - EICAR PDF is quarantined without a download and is deleted', async ({
    request,
  }) => {
    test.setTimeout(180_000)
    test.fail(true, 'Scanner not enforcing yet: the EICAR file ends ready, not quarantined. Remove when the ClamAV scan (epic #1840 D1) is live.')

    const eicar = [
      'X5O!P%@AP[4\\PZX54(P^)7CC)7}$',
      'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
    ].join('')
    const bytes = Buffer.from(
      `%PDF-1.4\n${eicar}\n%%EOF\n`,
      'utf8',
    )

    await verifyDocumentUpload(request, 'e2e-live-eicar.pdf', bytes, 'quarantined')
  })

  for (const persona of ['teacher', 'parent', 'student'] as const) {
    test(`documents - ${persona} - staff-only upload is refused`, async ({ request }) => {
      const target = await studentDocumentTarget(request)
      const response = await api(request, persona, 'POST', target.listRoute, {
        documentType: 'birth_certificate',
        fileName: `e2e-live-refused-${persona}.pdf`,
        fileType: 'application/pdf',
        fileSize: CLEAN_PDF.length,
      })

      const unexpectedDocumentId = response.json?.document?.documentId
      if (response.status === 201 && typeof unexpectedDocumentId === 'string') {
        await api(request, 'admin', 'DELETE', target.routeFor(unexpectedDocumentId))
      }

      expect(response.status).toBe(403)
    })
  }
})
