/**
 * New post in a classroom (?mode=post): the kind, the words, when homework is
 * due, and who will see it. Only the kinds the server lets this person post.
 */

import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Send } from 'lucide-react'
import { useCreateNotice } from '@edforge/api-client/hooks'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, Field, InlineAlert, PageHero, SegmentedControl, Textarea, useTaskFrame } from '@edforge/ui'
import type { CreateNoticeDto, SectionResponseDto } from '@aibrains/shared-types'
import { createClassworkItem } from '../../../services/academics.service'
import { classroomTitle } from '../../../lib/classroom-title'
import type { ClassroomSearch } from '../../../lib/classroom-search'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { postTitle } from './postTitle'
import { usePostKinds, type PostKind } from './usePostKinds'

export function NewPost({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { t } = useTranslation('portal')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const kinds = usePostKinds(section)
  const notice = useCreateNotice(schoolId)
  const asked = (useSearch({ strict: false }) as ClassroomSearch).post
  const [picked, setPicked] = useState<PostKind>()
  const [text, setText] = useState('')
  const [due, setDue] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const kind = picked ?? kinds.find((k) => k === asked) ?? kinds[0]
  const regional = getSchoolContext().resolvedSettings
  const name = classroomTitle(section)
  const title = t('classroom.post.title', { name })
  const back = () => void navigate({ search: {} as never, replace: true })
  useDockPlace({ shape: 'task', kind: 'Section' })
  useTaskFrame({ title, onCancel: back })

  const post = async () => {
    setTried(true)
    if (!text.trim() || !kind) return
    setBusy(true)
    setFailed(false)
    try {
      if (kind === 'notice') {
        await notice.mutateAsync({ title: postTitle(text), body: text.trim(), audience: 'families', sectionIds: [section.sectionId], publish: true } as CreateNoticeDto)
      } else {
        await createClassworkItem({ sectionId: section.sectionId, schoolId, type: 'assignment', title: postTitle(text), description: text.trim(), status: 'published', ...(due && { dueDate: due }) } as never)
      }
      await queryClient.invalidateQueries({ queryKey: ['class-stream', schoolId, section.sectionId] })
      back()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="flex max-w-160 flex-col gap-5 p-4 lg:p-5">
      <Button variant="ghost" size="sm" className="self-start" onClick={back}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        {name}
      </Button>
      <PageHero variant="page" title={title} description={section.courseName} className="pb-0 md:pb-0" />
      {!kind ? (
        <InlineAlert variant="info" title={t('classroom.post.notYours')} />
      ) : (
        <>
          {/* Shown with one kind too, so a message is not saved as homework unsaid. */}
          {(kinds.length > 1 || kind === 'homework') && (
            <SegmentedControl
              aria-label={t('classroom.post.kind')}
              value={kind}
              onChange={(value) => setPicked(value as PostKind)}
              tabs={kinds.map((k) => ({ id: k, label: t(`classroom.post.kinds.${k}`) }))}
            />
          )}
          <Field required label={t('classroom.post.message')} error={tried && !text.trim() ? t('classroom.post.empty') : undefined}>
            <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          {kind === 'homework' && (
            <Field label={t('classroom.post.due')}>
              <DateInput value={due} onChange={setDue} calendarSystem={regional?.calendarSystem ?? 'gregorian'} today={schoolToday(regional?.timezone)} />
            </Field>
          )}
          <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{t(`classroom.post.who.${kind}`, { count: section.currentEnrollment, name })}</p>
          <div className="flex flex-wrap items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] pt-4">
            {failed && <span role="alert" className="flex-1 text-phone-footnote text-[rgb(var(--state-danger-fg))]">{t('classroom.post.failed')}</span>}
            <Button className="ms-auto" onClick={() => void post()} disabled={busy}>
              <Send className="size-4" aria-hidden="true" />
              {failed ? t('classroom.post.retry') : t('classroom.post.send')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
