/** Small pieces the transport office pages share. */
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import type { PaperLine } from '../../lib/care-transport/papers'

export function Plate({ children }: { children: string }) {
  return (
    <span className="inline-block whitespace-nowrap rounded-md border-[1.5px] border-solid border-current px-1.5 text-sm font-semibold leading-5 tracking-wide" data-clarity-mask="true">
      {children}
    </span>
  )
}

/** `bare` drops AM/PM, for a timetable column whose direction already says it. */
export function clock(time: string, bare = false) {
  const [h, m] = time.split(':').map(Number)
  const format = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
  const parts = format.formatToParts(new Date(2000, 0, 1, h, m))
  return parts.filter((p) => !bare || p.type !== 'dayPeriod').map((p) => p.value).join('').trim()
}

/** "State inspection runs out in 6 days" and the shorter words a row's end carries. */
export function usePaperWords() {
  const { t } = useTranslation('people')
  const date = useSchoolDate()
  const name = (l: PaperLine) => t(`papers.${l.kind}`)
  return {
    name,
    /** The paper's name inside a sentence or a button. */
    short: (l: PaperLine) => t(`papers.short_${l.kind}`),
    say: (l: PaperLine) =>
      l.state === 'expired' ? t('papers.ranOut', { paper: name(l) }) : t('papers.runsOutIn', { paper: name(l), count: l.days ?? 0 }),
    end: (l: PaperLine) => {
      if (!l.doc) return t('papers.notAdded')
      if (!l.doc.expiresOn) return t('papers.onFile')
      const day = date.format(l.doc.expiresOn, 'medium')
      if (l.state === 'expired') return t('papers.ended', { date: day })
      return l.state === 'soon' ? t('papers.left', { count: l.days ?? 0, date: date.format(l.doc.expiresOn, 'monthDay') }) : t('papers.to', { date: day })
    },
  }
}

export const toneText = { soon: 'text-state-warning-fg', expired: 'text-state-danger-fg' } as const
