/**
 * Copy from last year: offers last year's courses again in a term of this
 * year, one grade at a time on the server. It asks first with a dry run and
 * says how many will be offered. Teachers and classrooms are not copied.
 * Shown only where acadRolloverOfferings is on, to people who may copy.
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { usePermission } from '@edforge/abac'
import { useCopyOfferings } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { Button, InlineAlert, Modal, ModalFooter } from '@edforge/ui'
import { NativeSelect } from '@edforge/ui/forms'
import type { AcademicSessionListResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../../../lib/api'
import { useAcademicYears } from '../../../hooks/useSchool'
import { useAcademicsI18n } from '../../../lib/i18n'

export function CopyOfferings({ schoolId, grades }: { schoolId: string; grades: readonly string[] }) {
  const on = useFeature('acadRolloverOfferings')
  const may = usePermission('create', 'course-copy')
  return on && may && schoolId && grades.length > 0 ? <CopyDialog schoolId={schoolId} grades={grades} /> : null
}

function useTerms(schoolId: string, yearId: string | undefined) {
  return useQuery({
    queryKey: ['academic-sessions', schoolId, yearId],
    queryFn: () => apiGet<AcademicSessionListResponseDto>(`/schools/${encodeURIComponent(schoolId)}/academic-sessions`, { academicYearId: yearId! }),
    enabled: !!yearId,
    select: (page) => [...page.items].sort((a, b) => a.beginDate.localeCompare(b.beginDate)),
  })
}

function CopyDialog({ schoolId, grades }: { schoolId: string; grades: readonly string[] }) {
  const { t } = useAcademicsI18n()
  const [open, setOpen] = useState(false)
  const years = [...(useAcademicYears(schoolId).data ?? [])].sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''))
  const at = Math.max(0, years.findIndex((y) => y.isCurrent))
  const last = useTerms(schoolId, open ? years[at - 1]?.yearId : undefined).data
  const next = useTerms(schoolId, open ? years[at]?.yearId : undefined).data
  const [fromPick, setFrom] = useState<string | null>(null)
  const [toPick, setTo] = useState<string | null>(null)
  const from = fromPick ?? last?.[0]?.academicSessionId
  const to = toPick ?? next?.[0]?.academicSessionId
  const copy = useCopyOfferings(schoolId)
  const [result, setResult] = useState<{ dryRun: boolean; count: number }>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const run = async (dryRun: boolean) => {
    if (!from || !to) return
    setBusy(true)
    setFailed(false)
    try {
      const courses = new Set<string>()
      // In turn: a course that spans grades is written once and skipped after.
      for (const gradeLevel of grades) {
        const res = await copy.mutateAsync({ fromSessionId: from, toSessionId: to, gradeLevel: gradeLevel as never, dryRun })
        res.created.forEach((c) => courses.add(c.courseId))
      }
      setResult({ dryRun, count: courses.size })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const close = (value: boolean) => {
    setOpen(value)
    if (!value) {
      setResult(undefined)
      setFailed(false)
    }
  }
  const terms = (list: typeof last) => (list ?? []).map((s) => ({ value: s.academicSessionId, label: s.sessionName }))
  const done = result && !result.dryRun

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {t('curriculumModule.copy.button')}
      </Button>
      <Modal open={open} onClose={() => close(false)} title={t('curriculumModule.copy.button')} description={t('curriculumModule.copy.hint')} size="md">
          {years.length > 0 && at === 0 ? (
            <InlineAlert variant="info" title={t('curriculumModule.copy.noLastYear')} />
          ) : (
            <div className="flex flex-col gap-3">
              <NativeSelect label={t('curriculumModule.copy.from')} options={terms(last)} value={from ?? ''} onChange={(v) => { setFrom(v); setResult(undefined) }} />
              <NativeSelect label={t('curriculumModule.copy.to')} options={terms(next)} value={to ?? ''} onChange={(v) => { setTo(v); setResult(undefined) }} />
              {result && <InlineAlert variant={done ? 'success' : 'info'} title={t(`curriculumModule.copy.${done ? 'done' : result.count ? 'will' : 'nothing'}`, { count: result.count })} />}
              {failed && <InlineAlert variant="danger" title={t('curriculumModule.copy.failed')} />}
            </div>
          )}
          <ModalFooter>
            <Button variant="ghost" onClick={() => close(false)}>
              {t(done ? 'curriculumModule.copy.close' : 'curriculumModule.copy.cancel')}
            </Button>
            {!done && (
              <Button disabled={busy || !from || !to || result?.count === 0} onClick={() => void run(!result)}>
                {t(result ? 'curriculumModule.copy.confirm' : 'curriculumModule.copy.check')}
              </Button>
            )}
          </ModalFooter>
      </Modal>
    </>
  )
}
