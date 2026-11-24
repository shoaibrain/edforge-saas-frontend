/**
 * FamilyCard — the family group the active child belongs to: its name, the contact the school has
 * on file, and the parent's other children in it. Hidden when the child is in no family group.
 */

import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client'
import { Button, Card, CardContent, ContentSection, ErrorState, InlineAlert, Skeleton, Text } from '@edforge/ui'
import { usePortalStudentFamily } from '../../../hooks/usePortalStudentFamily'
import { useParentPortal } from '../ParentPortalLayout'

export interface FamilyCardProps {
  studentId: string
  schoolId: string
  staggerIndex?: number
}

export function FamilyCard({ studentId, schoolId, staggerIndex }: FamilyCardProps) {
  const { t } = useTranslation('portal')
  const { children, setActiveChildId } = useParentPortal()
  const { data, isLoading, error, refetch } = usePortalStudentFamily(studentId, schoolId)

  if (isLoading) {
    return (
      <ContentSection staggerIndex={staggerIndex}>
        <Skeleton className="h-5 w-32 mb-3" />
        <Skeleton className="h-24" />
      </ContentSection>
    )
  }

  if (error) {
    const { status, code } = readApiError(error)
    // The family routes answer 404 while family groups are switched off on the server.
    if (status === 404) return null
    return (
      <ContentSection heading={t('family.heading')} staggerIndex={staggerIndex}>
        {code === 'FAMILIES_STAFF_ONLY' ? (
          <InlineAlert variant="info">{t('family.staffOnly')}</InlineAlert>
        ) : (
          <Card>
            <ErrorState
              size="inline"
              title={code === 'SCOPE_UNAVAILABLE' ? t('access.scopeUnavailable') : t('family.failed')}
              description={t('access.failedHint')}
              action={
                <Button variant="outline" size="sm" onClick={() => void refetch()}>
                  {t('access.retry')}
                </Button>
              }
            />
          </Card>
        )}
      </ContentSection>
    )
  }

  if (!data?.family) return null

  const { family, siblings } = data
  const contact = [family.primaryContact.name, family.primaryContact.phone, family.primaryContact.email].filter(Boolean)
  const ownChildren = new Set(children.map((child) => child.studentId))

  return (
    <ContentSection heading={t('family.heading')} subheading={t('family.subheading')} staggerIndex={staggerIndex}>
      <Card>
        <CardContent className="space-y-4">
          <Text weight="semibold">{family.name}</Text>
          <div>
            <Text variant="label">{t('family.contact')}</Text>
            <Text variant="secondary">{contact.join(' · ')}</Text>
          </div>
          {siblings.length > 0 && (
            <div>
              <Text variant="label">{t('family.siblings')}</Text>
              <ul className="divide-y divide-[rgb(var(--border-secondary))]">
                {siblings.map((sibling) => (
                  <li key={sibling.studentId} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <Text weight="medium" className="truncate">
                        {sibling.studentName}
                      </Text>
                      {sibling.gradeLevel && (
                        <Text variant="caption">{t('family.grade', { grade: sibling.gradeLevel })}</Text>
                      )}
                    </div>
                    {ownChildren.has(sibling.studentId) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('family.viewChild', { name: sibling.studentName })}
                        onClick={() => setActiveChildId(sibling.studentId)}
                      >
                        {t('family.view')}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </ContentSection>
  )
}
