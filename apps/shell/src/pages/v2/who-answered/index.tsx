/**
 * Who answered. /messages/sent/forms is the list of family forms; /messages/sent/$sendId
 * is a form's answers; its `notice-board` view, and /messages/sent/all, are the
 * notice board.
 */
import type { ReactElement } from 'react'
import { useParams, useRouterState } from '@tanstack/react-router'
import { NotFound } from '../../../components/layout/NotFound'
import { NoticeBoard } from './board/NoticeBoard'
import { FormsList } from './forms/FormsList'
import { Answers } from './responses/Answers'
import { units } from './roles'

export default function WhoAnsweredPage(): ReactElement {
  const view: string | null = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('view') })
  const param = (useParams({ strict: false }) as { sendId?: string }).sendId
  // The one approved route takes an id, so the board with nothing chosen is `all`.
  const sendId = !param || param === 'all' ? null : param
  // The list's drawn address has no id, but only the place's route is approved, so it is `forms`.
  if (view === null && param === 'forms') return units['pending-forms-list'].length ? <FormsList /> : <NotFound />
  if (view === 'notice-board' || (view === null && sendId === null)) return <NoticeBoard sendId={sendId} />
  if ((view === null || view === 'responses') && sendId !== null) return <Answers formId={sendId} />
  return <NotFound />
}
