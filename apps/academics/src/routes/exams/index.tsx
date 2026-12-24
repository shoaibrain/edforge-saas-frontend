/**
 * /academics/exams: the year's exams on the five stages (design v2 exams/list), one page for every width.
 * The earlier table stays at `?view=table` on wide screens until export, bulk status and filters have a new home.
 */
import { useSearch } from '@tanstack/react-router'
import { useIsPhone } from '@edforge/ui'
import { YearExams } from '../../components/exams/year-list/YearExams'
import { ExamsPage } from './ExamsPage'

export function ExamsModule() {
  const phone = useIsPhone()
  const { view } = useSearch({ strict: false }) as { view?: string }
  return view === 'table' && !phone ? <ExamsPage /> : <YearExams />
}
