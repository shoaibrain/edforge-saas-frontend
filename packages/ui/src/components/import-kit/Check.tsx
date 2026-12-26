import type { ReactNode } from 'react'
import { Check, CircleCheck } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { cn, focusRing } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { buttons, card, sectionTitle, tile } from './styles'
import { useImportNumber } from './number'

export interface CheckCountsProps {
  ready: number
  total: number
  questions: number
  rowsToFix: number
  alreadyHere: number
  className?: string
}

/** What will happen to every row before anything is added. */
export function CheckCounts({ ready, total, questions, rowsToFix, alreadyHere, className }: CheckCountsProps) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  return (
    <p className={cn('m-0 mx-1 flex flex-wrap gap-x-5 gap-y-2 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))] tabular-nums', className)}>
      <span>
        <b className="font-semibold">{n(ready)}</b> {t('importKit.check.ofReady', { total: n(total) })}
      </span>
      {(questions > 0 || rowsToFix > 0) && (
        <span>{t(`importKit.check.${questions === 0 ? 'rowsLeft' : rowsToFix === 0 ? 'questionsOnly' : questions === 1 ? 'questionThenRows' : 'questionsThenRows'}`, { count: rowsToFix === 0 ? questions : rowsToFix, questions: n(questions), rows: n(rowsToFix) })}</span>
      )}
      {alreadyHere > 0 && <span className="text-[rgb(var(--text-secondary))]">{t('importKit.check.alreadyHere', { count: alreadyHere, n: n(alreadyHere) })}</span>}
    </p>
  )
}

export interface CheckOption {
  id: string
  label: string
}

/**
 * One problem shared by many rows, asked once: "23 rows say "7C". Which class
 * is that?" with the school's own answers. One answer fixes every row it covers.
 */
export interface CheckQuestionData {
  id: string
  title: ReactNode
  /** What the school has instead, or what the answer will do. */
  detail?: ReactNode
  options: readonly CheckOption[]
  answer?: string
}

export interface CheckQuestionProps extends CheckQuestionData {
  onAnswer: (questionId: string, optionId: string) => void
  /** A picture of what is asked about, before the question. */
  lead?: ReactNode
  /** What the answer covers (faces, the values), between the question and its answers. */
  extra?: ReactNode
  /** Given: an answered question folds to one line with "Change", and the first answer is the gray one. */
  change?: { label: string; onPress: () => void }
  /** "Question 1 of 3", on the phone. */
  position?: { index: number; total: number }
  className?: string
}

export function CheckQuestion({ id, title, detail, options, answer, onAnswer, position, lead, extra, change, className }: CheckQuestionProps) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const headingId = `${id}-q`
  const chosen = change && options.find((o) => o.id === answer)
  if (change && chosen)
    return (
      <section aria-labelledby={headingId} className={cn(card, 'flex items-start gap-3 px-4 py-3', className)}>
        <span aria-hidden="true" className={cn(tile, 'h-8 w-8 rounded-[8px]')}>
          <Check className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={headingId} className="m-0 text-base leading-5.5 font-semibold text-[rgb(var(--text-primary))] tabular-nums">
            {title}
          </h3>
          <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{chosen.label}</span>{' '}
          <button type="button" className={cn('min-h-7 rounded-[8px] px-1.5 text-phone-footnote font-semibold text-[rgb(var(--tint))]', focusRing)} onClick={change.onPress}>
            {change.label}
          </button>
        </div>
      </section>
    )
  return (
    <section aria-labelledby={headingId} className={cn(card, 'p-4 md:p-5', className)}>
      {position && (
        <div className="mb-1.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          {t('importKit.check.questionOf', { n: n(position.index + 1), total: n(position.total) })}
        </div>
      )}
      <div className="flex items-start gap-3">
        {lead}
        <div className="min-w-0 flex-1">
          <h3 id={headingId} className="m-0 text-base leading-6 font-semibold text-[rgb(var(--text-primary))] tabular-nums">
            {title}
          </h3>
          {detail && <p className="m-0 mt-1.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{detail}</p>}
        </div>
      </div>
      {extra}
      <div role="group" aria-labelledby={headingId} className="mt-3 flex flex-wrap gap-2">
        {options.map((o, i) => {
          const on = answer === o.id
          if (change)
            return (
              <button key={o.id} type="button" className={i === 0 ? buttons.gray : buttons.plain} onClick={() => onAnswer(id, o.id)}>
                {o.label}
              </button>
            )
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => onAnswer(id, o.id)}
              className={cn(
                'min-h-10 rounded-[12px] border px-3.5 text-phone-subhead leading-5 font-medium transition-colors duration-150',
                on
                  ? 'border-[rgb(var(--separator))] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] ring-[1.5px] ring-[rgb(var(--tint-ink))] ring-inset'
                  : 'border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]',
                focusRing,
              )}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export interface CheckQuestionsProps {
  questions: readonly CheckQuestionData[]
  onAnswer: (questionId: string, optionId: string) => void
  /** `one` asks one at a time (the phone); `all` lists them. Follows the breakpoint by default. */
  layout?: 'one' | 'all'
  className?: string
}

/** The questions block above "Rows to fix". */
export function CheckQuestions({ questions, onAnswer, layout, className }: CheckQuestionsProps) {
  const { t } = useTranslation('common')
  const breakpoint = useBreakpoint()
  const reduce = useReducedMotion()
  const one = (layout ?? (breakpoint === 'phone' ? 'one' : 'all')) === 'one'
  if (questions.length === 0) return null

  if (!one) {
    return (
      <section className={cn('mb-1 flex flex-col gap-3', className)}>
        <h2 className={sectionTitle}>{t('importKit.check.answerOnce')}</h2>
        {questions.map((q) => (
          <CheckQuestion key={q.id} {...q} onAnswer={onAnswer} />
        ))}
      </section>
    )
  }

  const open = questions.findIndex((q) => !q.answer)
  const index = open === -1 ? questions.length - 1 : open
  const q = questions[index]
  return (
    <section className={cn('mb-1 flex flex-col gap-2', className)}>
      <h2 className={sectionTitle}>{t('importKit.check.questions')}</h2>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={q.id}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: -24 }}
          transition={{ duration: reduce ? 0.12 : 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <CheckQuestion {...q} onAnswer={onAnswer} position={{ index, total: questions.length }} />
        </motion.div>
      </AnimatePresence>
    </section>
  )
}

/** Columns the school has no field for: listed, so nothing seems to vanish. */
export function NotBroughtIn({ columns, className }: { columns: readonly string[]; className?: string }) {
  const { t, i18n } = useTranslation('common')
  if (!columns.length) return null
  const list = new Intl.ListFormat(i18n.language, { style: 'short', type: 'unit' }).format(columns)
  return <p className={cn('m-0 mx-1 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]', className)}>{t('importKit.check.notBroughtIn', { columns: list })}</p>
}

export interface CheckClearProps {
  title: string
  detail: string
  className?: string
}

export function CheckClear({ title, detail, className }: CheckClearProps) {
  return (
    <div className={cn(card, 'flex items-center gap-3 p-4 md:p-5', className)}>
      <span aria-hidden="true" className={cn(tile, 'h-8 w-8 rounded-[8px]')}>
        <CircleCheck className="h-4.5 w-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <b className="block text-base leading-6 font-semibold">{title}</b>
        <div className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{detail}</div>
      </div>
    </div>
  )
}
