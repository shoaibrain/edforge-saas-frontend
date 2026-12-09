/**
 * Bell Schedule Service
 *
 * API service functions for BellSchedule CRUD operations.
 * BellSchedule defines class period times for specific day types (Ed-Fi aligned).
 */

import { apiGet, apiPost, apiPatch, apiDelete } from '../lib/api'
import type { ExtraConfig } from '@edforge/api-client'
import type {
  ApplyBellSchedulePresetDto,
  BellScheduleResponseDto,
  BellScheduleListResponseDto,
  CreateBellScheduleDto,
  UpdateBellScheduleDto,
} from '@aibrains/shared-types'

// ============================================================================
// BELL SCHEDULE CRUD
// ============================================================================

export async function getBellSchedules(schoolId: string): Promise<BellScheduleListResponseDto> {
  return apiGet<BellScheduleListResponseDto>(`/schools/${schoolId}/bell-schedules`)
}

export async function getBellSchedule(schoolId: string, bellScheduleId: string): Promise<BellScheduleResponseDto> {
  return apiGet<BellScheduleResponseDto>(`/schools/${schoolId}/bell-schedules/${bellScheduleId}`)
}

export async function createBellSchedule(
  schoolId: string,
  data: CreateBellScheduleDto,
  config?: ExtraConfig
): Promise<BellScheduleResponseDto> {
  return apiPost<BellScheduleResponseDto, CreateBellScheduleDto>(
    `/schools/${schoolId}/bell-schedules`,
    data,
    config
  )
}

export async function updateBellSchedule(
  schoolId: string,
  bellScheduleId: string,
  data: UpdateBellScheduleDto,
  config?: ExtraConfig
): Promise<BellScheduleResponseDto> {
  return apiPatch<BellScheduleResponseDto, UpdateBellScheduleDto>(
    `/schools/${schoolId}/bell-schedules/${bellScheduleId}`,
    data,
    config
  )
}

export async function deleteBellSchedule(
  schoolId: string,
  bellScheduleId: string,
  config?: ExtraConfig
): Promise<void> {
  return apiDelete<void>(`/schools/${schoolId}/bell-schedules/${bellScheduleId}`, config)
}

export async function setDefaultBellSchedule(
  schoolId: string,
  bellScheduleId: string,
  config?: ExtraConfig
): Promise<BellScheduleResponseDto> {
  return apiPost<BellScheduleResponseDto, Record<string, never>>(
    `/schools/${schoolId}/bell-schedules/${bellScheduleId}/set-default`,
    {},
    config
  )
}

/** The tenant's archetype picks the preset's periods on the server. */
export async function applyBellSchedulePreset(
  schoolId: string,
  data: ApplyBellSchedulePresetDto,
  config?: ExtraConfig
): Promise<BellScheduleResponseDto> {
  return apiPost<BellScheduleResponseDto, ApplyBellSchedulePresetDto>(
    `/schools/${schoolId}/bell-schedules/preset`,
    data,
    config
  )
}

// ============================================================================
// CONVENIENCE EXPORT
// ============================================================================

export const bellScheduleService = {
  getBellSchedules,
  getBellSchedule,
  createBellSchedule,
  updateBellSchedule,
  deleteBellSchedule,
  applyBellSchedulePreset,
  setDefaultBellSchedule,
}
