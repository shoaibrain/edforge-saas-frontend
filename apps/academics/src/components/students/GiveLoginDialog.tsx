/**
 * Give a student a portal login. The server makes an account and emails the
 * invitation to the address typed here (or the student's email on record),
 * or links the student's existing account. Refusals show in place; a login
 * made meanwhile reloads the student instead.
 */
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Field, InlineAlert, Input, Modal, ModalFooter, onVersionConflict } from '@edforge/ui'
import { studentKeys, useCreateStudentAccount } from '../../hooks/useStudents'
import { studentRefusal } from '../../lib/student-refusals'

type Translate = (key: string, values?: Record<string, unknown>) => string

const EMAIL_CODES = new Set(['STUDENT_EMAIL_REQUIRED', 'STUDENT_ACCOUNT_CONFLICT'])

export interface GiveLoginDialogProps {
  studentId: string
  name: string
  /** The student's email on record, if any. */
  email?: string | null
  schoolId: string
  t: Translate
  onClose: () => void
}

export function GiveLoginDialog({ studentId, name, email, schoolId, t, onClose }: GiveLoginDialogProps) {
  const queryClient = useQueryClient()
  const give = useCreateStudentAccount()
  const [value, setValue] = useState(email ?? '')
  const [refusal, setRefusal] = useState<{ text: string; field: boolean } | null>(null)

  const submit = () => {
    setRefusal(null)
    const typed = value.trim()
    give.mutate(
      { studentId, schoolId, body: typed ? { email: typed } : {} },
      {
        onSuccess: ({ loginStatus }) => {
          if (loginStatus === 'linked') toast.success(t('school.students.login.linked', { name }), { description: t('school.students.login.linkedNote') })
          else toast.success(t('school.students.login.invited', { name }), { description: t('school.students.login.invitedNote', { email: typed || email || '' }) })
          onClose()
        },
        onError: (err) => {
          const refused = studentRefusal(err, t)
          if (refused.reload) {
            void onVersionConflict(queryClient, [studentKeys.detail(studentId), studentKeys.profile(studentId), studentKeys.lists()], refused.text)
            onClose()
            return
          }
          setRefusal({ text: refused.text, field: EMAIL_CODES.has(refused.code ?? '') })
        },
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={() => !give.isPending && onClose()} title={t('school.students.login.title', { name })} description={t('school.students.login.body')} size="md">
      <div className="flex flex-col gap-3">
        <Field
          label={t('school.students.login.email')}
          required={!email}
          optionalText={t('school.students.add.optional')}
          helperText={email ? t('school.students.login.emailOnRecord') : t('school.students.login.emailNone')}
          error={refusal?.field ? refusal.text : undefined}
        >
          <Input type="email" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" />
        </Field>
        {refusal && !refusal.field && <InlineAlert variant="danger">{refusal.text}</InlineAlert>}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={give.isPending}>{t('school.students.login.cancel')}</Button>
        <Button onClick={submit} disabled={!email && !value.trim()} isLoading={give.isPending}>{t('school.students.login.submit')}</Button>
      </ModalFooter>
    </Modal>
  )
}
