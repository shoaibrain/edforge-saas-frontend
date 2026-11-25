/**
 * Location Service
 *
 * API service functions for Location/Room CRUD operations.
 * Location represents a physical space within a school (Ed-Fi aligned).
 */

import { apiGet, apiPost, apiPatch, apiDelete } from '../lib/api'
import type { ExtraConfig } from '@edforge/api-client'
import type {
  LocationResponseDto,
  LocationListResponseDto,
  CreateLocationDto,
  UpdateLocationDto,
} from '@aibrains/shared-types'

// ============================================================================
// LOCATION CRUD
// ============================================================================

export async function getLocations(schoolId: string): Promise<LocationListResponseDto> {
  return apiGet<LocationListResponseDto>(`/schools/${schoolId}/locations`)
}

export async function getLocation(schoolId: string, locationId: string): Promise<LocationResponseDto> {
  return apiGet<LocationResponseDto>(`/schools/${schoolId}/locations/${locationId}`)
}

export async function createLocation(
  schoolId: string,
  data: CreateLocationDto,
  config?: ExtraConfig
): Promise<LocationResponseDto> {
  return apiPost<LocationResponseDto, CreateLocationDto>(
    `/schools/${schoolId}/locations`,
    data,
    config
  )
}

export async function updateLocation(
  schoolId: string,
  locationId: string,
  data: UpdateLocationDto,
  config?: ExtraConfig
): Promise<LocationResponseDto> {
  return apiPatch<LocationResponseDto, UpdateLocationDto>(
    `/schools/${schoolId}/locations/${locationId}`,
    data,
    config
  )
}

export async function deleteLocation(
  schoolId: string,
  locationId: string,
  config?: ExtraConfig
): Promise<void> {
  return apiDelete<void>(`/schools/${schoolId}/locations/${locationId}`, config)
}

// ============================================================================
// CONVENIENCE EXPORT
// ============================================================================

export const locationService = {
  getLocations,
  getLocation,
  createLocation,
  updateLocation,
  deleteLocation,
}
