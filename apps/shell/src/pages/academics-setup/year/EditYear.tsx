/**
 * Edit year from the ⋯ menu: the year's name, and its start and end while it
 * is still being set up (opening a year locks its dates, OpenYear). One write,
 * PUT /schools/:id/academic-years/:yid; the server's refusal shows in the panel.
 * The school week is changed on its own card, never here.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, Drawer, Field, Input } from '@edforge/ui'
import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
import { tenantService } from '@/services/tenant.service'
import type { PlanCalendar, PlanYear } from './plan'
import { yearsKey } from './status'
import { DateField, WriteError } from './fields'

/** The PUT body: the name always; the dates only while the year is being set up. */
function editYearBody(year: Pick<PlanYear, 'status'>, draft: { name: string; start: string; end: string }) {
  const name = draft.name.trim()
  return year.status === 'planning' ? { name, startDate: draft.start, endDate: draft.end } : { name }
}

export function EditYearPanel({
  schoolId,
  year,
  title,
  calendar,
  language,
  today,
  onClose,
}: {
  schoolId: string
  year: PlanYear
  title: string
  calendar: PlanCalendar
  language: string
  today: string
  onClose: () => void
}) {
  const { t } = useTranslation('calendar')
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState({ name: year.name ?? '', start: year.startDate.slice(0, 10), end: year.endDate.slice(0, 10) })
  const [tried, setTried] = useState(false)
  const datesOpen = year.status === 'planning'
  const nameMissing = !draft.name.trim()
  const datesWrong = datesOpen && (!draft.start || !draft.end || draft.end < draft.start)
  const save = useMutation({
    mutationFn: () => tenantService.updateAcademicYear(schoolId, year.id, editYearBody(year, draft)),
    onSuccess: () => {
      toast.success(t('year.edit.saved', { year: draft.name.trim() }))
      onClose()
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: yearsKey(schoolId) })
      void queryClient.invalidateQueries({ queryKey: currentAcademicYearKey(schoolId) })
    },
  })
  const set = (patch: Partial<typeof draft>) => {
    save.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }
  const submit = () => {
    setTried(true)
    if (nameMissing || datesWrong) return
    save.mutate()
  }
  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      presentation="auto"
      closeDisabled={save.isPending}
      footer={
        <Button className="min-h-11 w-full" onClick={submit} isLoading={save.isPending}>
          {t('year.edit.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('year.edit.name')} required error={tried && nameMissing ? t('year.edit.nameRequired') : undefined}>
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} className="min-h-11 text-base" />
        </Field>
        {datesOpen ? (
          <div className="flex flex-col gap-3">
            <DateField label={t('year.edit.starts')} value={draft.start} onChange={(start) => set({ start })} calendar={calendar} language={language} today={today} invalid={tried && datesWrong} />
            <DateField label={t('year.edit.ends')} value={draft.end} onChange={(end) => set({ end })} calendar={calendar} language={language} today={today} invalid={tried && datesWrong} />
            {tried && datesWrong && (
              <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                {t('year.edit.datesWrong')}
              </p>
            )}
          </div>
        ) : (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('year.edit.datesLocked')}</p>
        )}
        <WriteError error={save.error} />
      </div>
    </Drawer>
  )
}
