/**
 * Who answered. /messages/sent is the list of family forms; /messages/sent/$sendId is one
 * form's answers.
 */
import type { ReactElement } from 'react'
import { useParams, useRouterState } from '@tanstack/react-router'
import { NotFound } from '../../../components/layout/NotFound'
import { FormsList } from './forms/FormsList'
import { Answers } from './responses/Answers'
import { units } from './roles'

export default function WhoAnsweredPage(): ReactElement {
  const view: string | null = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('view') })
  const param = (useParams({ strict: false }) as { sendId?: string }).sendId
  if (view === null && !param) return units['pending-forms-list'].length ? <FormsList /> : <NotFound />
  if ((view === null || view === 'responses') && param) return <Answers formId={param} />
  return <NotFound />
}
