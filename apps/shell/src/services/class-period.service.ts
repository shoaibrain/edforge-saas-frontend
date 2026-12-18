/**
 * Class Period Service
 *
 * API service functions for ClassPeriod CRUD operations.
 * ClassPeriod represents a time block within a school day (Ed-Fi aligned).
 */

import { apiGet, apiPost, apiPatch } from '../lib/api'
import type { ExtraConfig } from '@edforge/api-client'
import type {
  ClassPeriodResponseDto,
  ClassPeriodListResponseDto,
  CreateClassPeriodDto,
  UpdateClassPeriodDto,
} from '@aibrains/shared-types'

// ============================================================================
// CLASS PERIOD CRUD
// ============================================================================

export async function getClassPeriods(schoolId: string): Promise<ClassPeriodListResponseDto> {
  return apiGet<ClassPeriodListResponseDto>(`/schools/${schoolId}/class-periods`)
}

export async function createClassPeriod(
  schoolId: string,
  data: CreateClassPeriodDto,
  config?: ExtraConfig
): Promise<ClassPeriodResponseDto> {
  return apiPost<ClassPeriodResponseDto, CreateClassPeriodDto>(
    `/schools/${schoolId}/class-periods`,
    data,
    config
  )
}

export async function updateClassPeriod(
  schoolId: string,
  periodId: string,
  data: UpdateClassPeriodDto,
  config?: ExtraConfig
): Promise<ClassPeriodResponseDto> {
  return apiPatch<ClassPeriodResponseDto, UpdateClassPeriodDto>(
    `/schools/${schoolId}/class-periods/${periodId}`,
    data,
    config
  )
}
