import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { LocationResponseDto } from '@aibrains/shared-types'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import { deleteLocation } from '@/services/location.service'
import { moveSectionToLocation } from '@/services/section-rooms.service'
import { locationKeys } from '@/hooks/useLocations'

/**
 * Move every class out of a room, then delete it. The server's location delete
 * does not check sections (V-1), so a partial move stops before the delete and
 * leaves the room in place.
 */
export function useMoveAndDeleteRoom(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      room,
      target,
      sectionIds,
    }: {
      room: LocationResponseDto
      target?: LocationResponseDto
      sectionIds: string[]
    }) => {
      if (sectionIds.length > 0 && !target) throw new Error('A room to move the classes to is required.')
      for (const sectionId of sectionIds) await moveSectionToLocation(schoolId, sectionId, target!.locationId)
      await deleteLocation(schoolId, room.locationId, REFUSAL_SHOWN)
      return { moved: sectionIds.length, target }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: locationKeys.list(schoolId) })
      void queryClient.invalidateQueries({ queryKey: ['academics-setup', 'rooms', 'sections', schoolId] })
      void queryClient.invalidateQueries({ queryKey: ['academics-setup', 'classes'] })
      void queryClient.invalidateQueries({ queryKey: ['timetable'] })
    },
  })
}
