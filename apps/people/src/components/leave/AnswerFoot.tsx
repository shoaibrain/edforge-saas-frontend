/**
 * The foot of a waiting request, staff's or a student's: approve in one press, or
 * say why it is turned down first. The reason is optional and the person reads it.
 */
import { useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { showHigToast, useOnlineStatus } from '@edforge/ui'
import { Why } from './fields'
import { PanelFoot } from './PanelFoot'

const QUIET = 'ef-btn min-h-12 flex-1 bg-[rgb(var(--background-tertiary))] text-base leading-5.5 text-[rgb(var(--text-primary))]'
const MAIN = 'ef-btn filled min-h-12 flex-2 text-base leading-5.5'

export interface AnswerFootProps {
  state: 'idle' | 'sending' | 'failed'
  /** "Approve 2 days". */
  approveLabel: string
  /** Who reads the reason: "optional · Angelina sees this". */
  whySeen: string
  /** After a failure: who still sees it as waiting. */
  unchanged: string
  /** What is said once it is approved. */
  approved: string
  /** Each says whether the answer was saved. */
  approve: () => Promise<boolean>
  turnDown: (reason: string) => Promise<boolean>
  /** Forgets a failure, as the answer changes. */
  clear: () => void
  onClose: () => void
}

export function AnswerFoot({ state, approveLabel, whySeen, unchanged, approved, approve, turnDown, clear, onClose }: AnswerFootProps) {
  const { t } = useTranslation('people')
  const online = useOnlineStatus()
  const canUndo = useAcadFlag('acadLeaveAnswerUndo')
  const [turning, setTurning] = useState(false)
  const [why, setWhy] = useState('')
  const turnDownRef = useRef<HTMLButtonElement>(null)

  const answer = async (go: () => Promise<boolean>, message: string) => {
    if (!online || !(await go())) return
    onClose()
    showHigToast({ message, ...(canUndo && { onUndo: () => showHigToast({ message: t('leaveBoard.decide.undone') }) }) })
  }
  const step = (next: boolean) => {
    clear()
    setTurning(next)
    if (!next) window.setTimeout(() => turnDownRef.current?.focus(), 0)
  }
  const sending = state === 'sending'
  const foot = {
    offline: online ? undefined : t('leaveBoard.decide.offline'),
    failed: state === 'failed' ? { what: t(turning ? 'leaveBoard.decide.turnDownFailed' : 'leaveBoard.record.waiting'), rest: unchanged } : undefined,
  }
  const main = { type: 'button' as const, className: MAIN, 'aria-disabled': !online || undefined, 'aria-busy': sending || undefined }

  if (turning) {
    return (
      <PanelFoot {...foot} field={<Why flush autoFocus value={why} onChange={setWhy} seenBy={whySeen} />}>
        <div className="flex gap-2">
          <button type="button" className={QUIET} disabled={sending} onClick={() => step(false)}>{t('leaveBoard.decide.back')}</button>
          <button {...main} onClick={() => void answer(() => turnDown(why.trim()), t('leaveBoard.decide.turnedDown'))}>
            {t(state === 'failed' ? 'leaveBoard.ask.again' : 'leaveBoard.decide.turnDown')}
          </button>
        </div>
      </PanelFoot>
    )
  }
  return (
    <PanelFoot {...foot}>
      <div className="flex gap-2">
        <button ref={turnDownRef} type="button" className={QUIET} disabled={sending} onClick={() => step(true)}>{t('leaveBoard.decide.turnDown')}</button>
        <button {...main} onClick={() => void answer(approve, approved)}>
          {state === 'failed' ? t('leaveBoard.ask.again') : <><Check aria-hidden="true" />{approveLabel}</>}
        </button>
      </div>
    </PanelFoot>
  )
}
