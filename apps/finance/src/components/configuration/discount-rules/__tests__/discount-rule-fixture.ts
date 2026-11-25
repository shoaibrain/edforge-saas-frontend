import type { DiscountRule } from '@edforge/types'
import type { AcademicYearOption } from '@edforge/finance-services'

export function rule(over: Partial<DiscountRule> = {}): DiscountRule {
  return {
    id: 'dr-1',
    schoolId: 'school-1',
    academicYearId: 'y-now',
    name: 'Sibling discount',
    type: 'percentage',
    value: 10,
    applicableFeeTypes: ['tuition'],
    condition: { type: 'sibling', minSiblings: 2 },
    priority: 0,
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...over,
  }
}

export const YEARS: AcademicYearOption[] = [
  { yearId: 'y-old', name: '2081-82', status: 'completed', isCurrent: false, startDate: '2024-04-13', endDate: '2025-04-13' },
  { yearId: 'y-now', name: '2082-83', status: 'active', isCurrent: true, startDate: '2025-04-14', endDate: '2026-04-13' },
  { yearId: 'y-test', name: 'Test year', status: 'planning', isCurrent: false, startDate: '2026-04-14', endDate: '2027-04-13' },
]
