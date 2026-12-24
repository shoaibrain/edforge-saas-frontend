import type { ReactNode } from 'react'

/** The query's letters in bold where they match the row's name. */
export function highlight(text: string, query: string): ReactNode {
  const q = query.trim()
  if (!q) return text
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return text
  return <>{text.slice(0, i)}<b className="font-bold">{text.slice(i, i + q.length)}</b>{text.slice(i + q.length)}</>
}
