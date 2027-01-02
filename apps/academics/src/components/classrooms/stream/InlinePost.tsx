/**
 * The stream's own composer, open: the kind, the words, who will read it and,
 * for homework, the due day. Only the kinds the server lets this person post.
 * The school admin picks which of the class's subjects the homework belongs to.
 */

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Calendar, Send, X } from 'lucide-react'
import { useIsTenantAdmin } from '@edforge/abac'
import { useCreateNotice } from '@edforge/api-client/hooks'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, IconButton, PillSelect, SegmentedControl, Textarea } from '@edforge/ui'
import type { CreateNoticeDto, SectionResponseDto } from '@aibrains/shared-types'
import { createClassworkItem } from '../../../services/academics.service'
import { classworkKeys } from '../../../hooks/useClasswork'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { DAY_IDS } from '../../../lib/classroom-rules'
import { dayWords, weekday } from './dayWords'
import { postTitle } from './postTitle'
import type { PostKind } from './usePostKinds'
import type { useClassGroup } from './useClassGroup'

/** The server's limit on a homework description; a notice is held to it too. */
const MESSAGE_MAX = 2000

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** The last school day of this week when it is past tomorrow, else of the next. */
function weekEnd(today: string, schoolDays: readonly string[]) {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay()
  const ahead = Math.max(...schoolDays.map((d) => (DAY_IDS as readonly string[]).indexOf(d))) - day
  return addDays(today, ahead >= 2 ? ahead : ahead + 7)
}

export function InlinePost({ section, schoolId, group, kinds, opened, online, onClose }: {
  section: SectionResponseDto
  schoolId: string
  group: ReturnType<typeof useClassGroup>
  kinds: PostKind[]
  /** Set while the box shows, with the usual post that opened it. Shut, it keeps what was typed. */
  opened?: { kind?: string }
  online: boolean
  /** `outside` is a tap elsewhere on the page. */
  onClose: (outside?: boolean) => void
}) {
  const { t, i18n } = useTranslation('portal')
  const queryClient = useQueryClient()
  const notice = useCreateNotice(schoolId)
  const admin = useIsTenantAdmin()
  const schoolDays = useSchoolDays(schoolId)
  const regional = getSchoolContext().resolvedSettings
  const today = schoolToday(regional?.timezone)
  const [picked, setPicked] = useState<PostKind>()
  const [subject, setSubject] = useState<string>()
  const [text, setText] = useState('')
  const [otherDay, setOtherDay] = useState<string>()
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  // A usual post that names a kind picks it again.
  const [seen, setSeen] = useState(opened)
  if (opened !== seen) {
    setSeen(opened)
    if (opened?.kind) setPicked(opened.kind as PostKind)
  }
  const kind = picked ?? kinds.find((k) => k === opened?.kind) ?? kinds[0]
  const open = !!opened
  const homework = kind === 'homework'
  const subjects = admin ? group.rows.filter((r) => r.subject) : []
  const chosen = subjects.find((r) => r.id === (subject ?? section.sectionId)) ?? subjects[0]
  const target = homework && chosen ? chosen.id : section.sectionId
  const students = homework && chosen ? chosen.students : section.currentEnrollment
  const due = otherDay ?? weekEnd(today, schoolDays.days)
  // A weekday names the day only within the week ahead.
  const dueWords = due > today && due < addDays(today, 7) ? weekday(due, i18n.language) : dayWords(due, i18n.language)
  const message = text.trim()

  // A tap outside closes it while nothing is written. "Inside" follows React's
  // tree, so a press in a list or calendar this box opens is not outside.
  const inside = useRef<Event | null>(null)
  useEffect(() => {
    if (!open || message) return
    const tapped = (e: Event) => {
      if (e !== inside.current) onClose(true)
    }
    // Not at once: the press that opened the box is still on its way up.
    const wait = setTimeout(() => document.addEventListener('click', tapped))
    return () => {
      clearTimeout(wait)
      document.removeEventListener('click', tapped)
    }
  }, [open, message, onClose])

  const post = async () => {
    if (!message || !online || busy) return
    setBusy(true)
    setFailed(false)
    try {
      if (homework) {
        await createClassworkItem({ sectionId: target, schoolId, type: 'assignment', status: 'published', title: postTitle(message), description: message, dueDate: due } as never)
      } else {
        await notice.mutateAsync({ title: postTitle(message), body: message, audience: 'families', sectionIds: [section.sectionId], publish: true } as CreateNoticeDto)
      }
      // The post is sent: a stream that cannot be read again must not read as a failed send.
      void queryClient.invalidateQueries({ queryKey: ['class-stream', schoolId, section.sectionId] })
      if (homework) void queryClient.invalidateQueries({ queryKey: classworkKeys.section(target) })
      setText('')
      setPicked(undefined)
      setSubject(undefined)
      setOtherDay(undefined)
      setPicking(false)
      setBusy(false)
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="mt-3.5 flex flex-col gap-2.5"
      onClickCapture={(e) => {
        inside.current = e.nativeEvent
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return
        e.stopPropagation()
        onClose()
      }}
    >
      {/* Shown with one kind too, so a message is not saved as homework unsaid. */}
      <div className="flex items-center justify-between gap-2">
        <SegmentedControl
          aria-label={t('classroom.post.kind')}
          value={kind}
          onChange={(value) => setPicked(value as PostKind)}
          tabs={kinds.map((k) => ({ id: k, label: t(`classroom.post.kinds.${k}`) }))}
        />
        <IconButton icon={X} label={t('common:close')} onClick={() => onClose()} className="shrink-0 rounded-full bg-[rgb(var(--background-tertiary))]" />
      </div>
      <Textarea autoFocus rows={3} aria-label={t('classroom.post.message')} maxLength={MESSAGE_MAX} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="me-auto text-phone-footnote text-[rgb(var(--text-secondary))]">
          {[t('classroom.post.audience', { count: students }), !admin && homework && section.courseName].filter(Boolean).join(' · ')}
        </span>
        {homework && subjects.length > 1 && (
          <PillSelect
            onPage
            hideLabel
            label={t('classroom.post.subject')}
            value={target}
            onChange={setSubject}
            options={subjects.map((r) => ({
              value: r.id,
              label: subjects.filter((s) => s.subject === r.subject).length > 1 ? `${r.subject} · ${r.teacher}` : r.subject,
            }))}
          />
        )}
        {homework && (
          <Button variant="ghost" aria-expanded={picking} onClick={() => setPicking((on) => !on)}>
            <Calendar className="size-4" aria-hidden="true" />
            {t('classroom.post.dueOn', { day: dueWords })}
          </Button>
        )}
        <Button onClick={() => void post()} disabled={!message || !online || busy}>
          <Send className="size-4" aria-hidden="true" />
          {busy ? t('classroom.post.sending') : failed ? t('classroom.post.retry') : t('classroom.post.send')}
        </Button>
      </div>
      {homework && picking && (
        <DateInput aria-label={t('classroom.post.due')} value={due} onChange={setOtherDay} calendarSystem={regional?.calendarSystem ?? 'gregorian'} today={today} />
      )}
      {!online && <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('classroom.post.offline')}</p>}
      {failed && <p role="alert" className="m-0 text-phone-footnote text-[rgb(var(--state-danger-fg))]">{t('classroom.post.failed')}</p>}
    </div>
  )
}
