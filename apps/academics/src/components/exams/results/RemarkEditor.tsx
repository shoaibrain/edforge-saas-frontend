/** The class teacher's remark and the conduct line on one draft card, written beside the result sheet (S-5's "Add remark"). */
import { useState } from 'react'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { Button, Input, Textarea } from '@edforge/ui'
import { useUpdateResultCardConduct, useUpdateResultCardRemark } from '../../../hooks/useResultCards'

export function RemarkEditor({ card, t }: { card: ResultCardResponseDto; t: (key: string, o?: Record<string, unknown>) => string }) {
  const k = (key: string) => t(`examModule.results.remark.${key}`)
  const [remark, setRemark] = useState(card.classTeacherRemark ?? '')
  const [conduct, setConduct] = useState(card.conduct ?? '')
  const saveRemark = useUpdateResultCardRemark({ quiet: true })
  const saveConduct = useUpdateResultCardConduct({ quiet: true })
  const remarkChanged = remark.trim() !== '' && remark.trim() !== (card.classTeacherRemark ?? '').trim()
  const conductChanged = conduct.trim() !== '' && conduct.trim() !== (card.conduct ?? '').trim()
  const busy = saveRemark.isPending || saveConduct.isPending
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (conductChanged) saveConduct.mutate({ cardId: card.cardId, enrollmentId: card.enrollmentId, conduct: conduct.trim() })
        if (remarkChanged) saveRemark.mutate({ cardId: card.cardId, enrollmentId: card.enrollmentId, classTeacherRemark: remark.trim() })
      }}
    >
      <label className="flex flex-col gap-1 text-sm font-medium text-text-primary">
        {k('label')}
        <Textarea rows={3} maxLength={2000} value={remark} onChange={(e) => setRemark(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-text-primary">
        {k('conduct')}
        <Input maxLength={2000} value={conduct} onChange={(e) => setConduct(e.target.value)} />
      </label>
      <Button type="submit" size="sm" className="self-start rounded-full" disabled={(!remarkChanged && !conductChanged) || busy}>
        {k('save')}
      </Button>
    </form>
  )
}
