/**
 * Who answered. /messages/sent/$sendId is one family form's answers; the list of
 * forms comes with the form builder.
 */
import type { ReactElement } from 'react'
import { useParams, useRouterState } from '@tanstack/react-router'
import { NotFound } from '../../../components/layout/NotFound'
import { Answers } from './responses/Answers'

export default function WhoAnsweredPage(): ReactElement {
  const view: string | null = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('view') })
  const param = (useParams({ strict: false }) as { sendId?: string }).sendId
  if ((view === null || view === 'responses') && param) return <Answers formId={param} />
  return <NotFound />
}
