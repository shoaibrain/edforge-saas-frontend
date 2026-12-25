/**
 * Names the trail of the family form pages: the list is "Family forms", and a
 * form's own crumb is its title.
 */
import { useEffect } from 'react'

export function useFormsCrumb(formId?: string, title?: string) {
  useEffect(() => {
    const name = (segment: string, label: string) => window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment, label } }))
    name('sent', 'Family forms')
    if (formId && title) name(formId, title)
  }, [formId, title])
}
