import type { APIRequestContext, Page } from '@playwright/test'
import { api, expect, open, personaSchoolId, test, watchErrors } from './live'

type AttendanceEntry = { studentId: string; status: string }

function todayInKathmandu(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kathmandu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function attendanceEntries(value: any, inheritedStudentId?: string): AttendanceEntry[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => attendanceEntries(item, inheritedStudentId))
  }
  if (value === null || typeof value !== 'object') return []

  const studentId = typeof value.studentId === 'string' ? value.studentId : inheritedStudentId
  const own: AttendanceEntry[] =
    studentId && typeof value.status === 'string' ? [{ studentId, status: value.status }] : []

  return own.concat(Object.values(value).flatMap((item) => attendanceEntries(item, studentId)))
}

async function teacherRoster(request: APIRequestContext) {
  const schoolId = await personaSchoolId(request, 'teacher')
  const sectionsResponse = await api(
    request,
    'teacher',
    'GET',
    `/academics/sections?schoolId=${encodeURIComponent(schoolId)}&isActive=true`,
  )
  expect(sectionsResponse.status, JSON.stringify(sectionsResponse.json)).toBe(200)
  expect(Array.isArray(sectionsResponse.json?.items)).toBe(true)

  const section = sectionsResponse.json.items[0]
  expect(section, 'teacher has at least one active section').toBeTruthy()
  expect(typeof section.sectionId).toBe('string')
  expect(typeof section.sectionNumber).toBe('string')
  const sectionId = section.sectionId as string

  const rosterResponse = await api(
    request,
    'teacher',
    'GET',
    `/academics/sections/${encodeURIComponent(sectionId)}/students?schoolId=${encodeURIComponent(schoolId)}`,
  )
  expect(rosterResponse.status, JSON.stringify(rosterResponse.json)).toBe(200)
  expect(Array.isArray(rosterResponse.json?.students)).toBe(true)

  const studentIds = Array.from(
    new Set(
      (rosterResponse.json.students as any[])
        .slice(0, 5)
        .map((student) => String(student.studentId ?? ''))
        .filter((studentId) => studentId.length > 0),
    ),
  )
  expect(studentIds.length, 'the first section has students for attendance').toBeGreaterThan(0)

  return { schoolId, sectionId, studentIds }
}

async function assertTeacherDay(page: Page) {
  const errors = watchErrors(page)
  await open(page, '/home')

  const main = page.locator('main')
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByText('Your classes today', { exact: true }).first()).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('link', { name: /^Take attendance/ }).first()).toBeVisible({ timeout: 20000 })
  if (page.viewportSize()!.width >= 768) {
    await expect(main.getByText(/\b(?:Not marked|Marked)\b/).first()).toBeVisible({ timeout: 20000 })
  }
  await expect(main).not.toContainText('0%')
  expect(errors).toEqual([])
}

test.describe('Teacher day view @wave-r2 @fe-batch1', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('Teacher day view - teacher - shows classes and attendance state at 1280px', async ({ page }) => {
    await assertTeacherDay(page)
  })

  test.describe('390px phone', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('Teacher day view - teacher - shows classes and attendance state at 390px', async ({ page }) => {
      await assertTeacherDay(page)
    })
  })
})

test.describe('Attendance save @wave-r2 @fe-batch1', () => {
  test('Attendance save - teacher - bulk attendance upserts and restores verified API state', async ({ request }) => {
    const { schoolId, sectionId, studentIds } = await teacherRoster(request)
    const date = todayInKathmandu()
    const records = studentIds.map((studentId) => ({ studentId, status: 'present' }))

    const initial = await api(request, 'teacher', 'POST', '/academics/section-attendance/bulk', {
      sectionId,
      schoolId,
      date,
      records,
    })

    if (initial.status === 400 || initial.status === 409) {
      const message =
        typeof initial.json?.message === 'string'
          ? initial.json.message
          : typeof initial.json?.error === 'string'
            ? initial.json.error
            : typeof initial.json?.error?.message === 'string'
              ? initial.json.error.message
              : ''
      expect(message.trim().length, 'date refusal includes a readable message').toBeGreaterThan(0)
      test.skip(true, `Attendance is not writable on ${date}: ${message}`)
      return
    }

    expect([200, 201], JSON.stringify(initial.json)).toContain(initial.status)
    expect(initial.json?.errors ?? []).toEqual([])

    const verify = async (expected: Record<string, string>) => {
      const saved = await api(
        request,
        'teacher',
        'GET',
        `/academics/section-attendance?schoolId=${encodeURIComponent(schoolId)}&sectionId=${encodeURIComponent(sectionId)}&date=${date}`,
      )
      expect(saved.status, JSON.stringify(saved.json)).toBe(200)
      const entries = attendanceEntries(saved.json)

      for (const [studentId, status] of Object.entries(expected)) {
        expect(
          entries.some((entry) => entry.studentId === studentId && entry.status === status),
          `${studentId} should be ${status}: ${JSON.stringify(saved.json)}`,
        ).toBe(true)
      }
    }

    const allPresent: Record<string, string> = {}
    for (const studentId of studentIds) allPresent[studentId] = 'present'
    await verify(allPresent)

    const firstStudentId = studentIds[0]
    let absentMayBeSaved = false
    try {
      const changed = await api(request, 'teacher', 'POST', '/academics/section-attendance/bulk', {
        sectionId,
        schoolId,
        date,
        records: [{ studentId: firstStudentId, status: 'absent' }],
      })
      absentMayBeSaved = changed.status === 200 || changed.status === 201
      expect([200, 201], JSON.stringify(changed.json)).toContain(changed.status)
      expect(changed.json?.errors ?? []).toEqual([])
      await verify({ ...allPresent, [firstStudentId]: 'absent' })
    } finally {
      if (absentMayBeSaved) {
        const restored = await api(request, 'teacher', 'POST', '/academics/section-attendance/bulk', {
          sectionId,
          schoolId,
          date,
          records: [{ studentId: firstStudentId, status: 'present' }],
        })
        expect([200, 201], JSON.stringify(restored.json)).toContain(restored.status)
        expect(restored.json?.errors ?? []).toEqual([])
      }
    }

    await verify(allPresent)
  })
})

test.describe('Wrong-role writes @wave-r2 @fe-batch1', () => {
  for (const persona of ['parent', 'student'] as const) {
    test(`Wrong-role writes - ${persona} - bulk attendance is refused with 403`, async ({ request }) => {
      const { schoolId, sectionId, studentIds } = await teacherRoster(request)
      const response = await api(request, persona, 'POST', '/academics/section-attendance/bulk', {
        sectionId,
        schoolId,
        date: todayInKathmandu(),
        records: [{ studentId: studentIds[0], status: 'present' }],
      })
      expect(response.status, JSON.stringify(response.json)).toBe(403)
    })
  }
})

test.describe('Exams list @wave-r2 @fe-batch1', () => {
  test('Exams list - teacher - filters and chips survive a nonsense search without exam cards', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/academics/exams')

    const heading = page.getByRole('heading', { name: 'Exams', exact: true })
    await expect(heading).toBeVisible({ timeout: 20000 })

    await expect(page.getByText('All year', { exact: true }).first()).toBeVisible({ timeout: 20000 })
    await expect(page.getByText(/\d+ exams?$/).first()).toBeVisible({ timeout: 20000 })

    const search = page.getByPlaceholder('Exam name or type', { exact: true })
    await expect(search).toBeVisible({ timeout: 20000 })

    for (const status of ['All', 'Draft', 'Scheduled', 'In progress', 'Closed', 'Published']) {
      await expect(
        page.getByRole('button', { name: new RegExp(`^${status}`, 'i') }).first(),
      ).toBeVisible({ timeout: 20000 })
    }

    await search.fill('zzzzqq')
    await expect(search).toHaveValue('zzzzqq')

    const examCards = page.locator(
      'main a[href^="/academics/exams/"]:not([href="/academics/exams/new"])',
    )
    await expect(examCards).toHaveCount(0, { timeout: 20000 })
    await expect(heading).toBeVisible({ timeout: 20000 })
    expect(errors).toEqual([])
  })
})

test.describe('Exam setup @wave-r2 @fe-batch1', () => {
  test.use({ persona: 'admin' })

  test('Exam setup - admin - shows the form and Cancel returns to exams', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/academics/exams/new')

    await expect(page.getByText('Create exam', { exact: false }).first()).toBeVisible({ timeout: 20000 })
    for (const section of ['Kind of exam and term', 'Who is sitting', 'Name and dates', 'Papers and timetable']) {
      await expect(page.getByRole('heading', { name: section }).first()).toBeVisible({ timeout: 20000 })
    }
    for (const button of ['Save draft', 'Open for marks', 'Cancel']) {
      await expect(page.getByRole('button', { name: button, exact: true })).toBeVisible({ timeout: 20000 })
    }
    for (const kind of ['Unit test', 'Terminal', 'Send-up', 'Pre-board', 'Final']) {
      await expect(page.getByText(kind).first()).toBeVisible({ timeout: 20000 })
    }

    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    const discard = page.locator('[role=dialog],[role=alertdialog]').getByRole('button', { name: 'Discard', exact: true })
    await expect(page.locator('[role=dialog],[role=alertdialog]').getByText('Discard your changes?')).toBeVisible({ timeout: 10000 })
    await page.locator('[role=dialog],[role=alertdialog]').getByRole('button', { name: 'Keep editing' }).click()
    await expect(page).toHaveURL(/\/academics\/exams\/new$/)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await discard.click()
    await expect(page).toHaveURL(/\/academics\/exams$/, { timeout: 20000 })
    expect(errors).toEqual([])
  })

  test('Exam setup - admin - an empty form cannot be opened for marks', async ({ page, request }) => {
    const errors = watchErrors(page)
    const before = await api(request, 'admin', 'GET', `/academics/exams?schoolId=${await personaSchoolId(request, 'principal')}`)
    await open(page, '/academics/exams/new')

    const openForMarks = page.getByRole('button', { name: 'Open for marks', exact: true })
    await expect(openForMarks).toBeVisible({ timeout: 20000 })
    if (await openForMarks.isEnabled()) await openForMarks.click({ trial: false })
    await expect(page).toHaveURL(/\/academics\/exams\/new$/, { timeout: 10000 })

    const after = await api(request, 'admin', 'GET', `/academics/exams?schoolId=${await personaSchoolId(request, 'principal')}`)
    expect(after.status).toBe(before.status)
    expect(JSON.stringify(after.json?.items ?? after.json?.exams ?? []).length).toBe(
      JSON.stringify(before.json?.items ?? before.json?.exams ?? []).length,
    )
    expect(errors).toEqual([])
  })
})

test.describe('Exam timetable @wave-r2 @fe-batch1', () => {
  test('Exam timetable - teacher - stage and grade toggles are clickable without page errors', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, '/academics/exams')

    await expect(page.getByRole('heading', { name: 'Exams', exact: true })).toBeVisible({
      timeout: 20000,
    })
    const byStage = page.getByRole('button', { name: 'By stage', exact: true })
    const byGrade = page.getByRole('button', { name: 'By grade', exact: true })
    await expect(byStage).toBeVisible({ timeout: 20000 })
    await expect(byGrade).toBeVisible({ timeout: 20000 })

    await byGrade.click()
    await expect(page.locator('main')).toBeVisible({ timeout: 20000 })
    await byStage.click()
    await expect(page.locator('main')).toBeVisible({ timeout: 20000 })
    expect(errors).toEqual([])
  })
})
