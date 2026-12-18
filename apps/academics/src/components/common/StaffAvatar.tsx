/**
 * A staff member's avatar (R-63, A-1): their photo, else today's generated
 * picture, else their initials. The photo is the API's 96px copy read with
 * the token (the classroom avatars are 96px or smaller); a row without a photo
 * reads nothing.
 */
import { Avatar, type AvatarProps } from '@edforge/ui'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'

export interface StaffAvatarProps extends Omit<AvatarProps, 'personKind' | 'personId' | 'photoUrl' | 'schoolPhotoUrl' | 'src'> {
  staffId: string | null | undefined
  /** The staff record's `photoUrl` (`/staff/{id}/photo?v=…`). */
  photoUrl?: string | null
}

export function StaffAvatar({ photoUrl, ...props }: StaffAvatarProps) {
  return photoUrl ? <StaffPhoto photoUrl={photoUrl} {...props} /> : <Plain {...props} />
}

function StaffPhoto({ photoUrl, ...props }: StaffAvatarProps & { photoUrl: string }) {
  return <Plain {...props} photo={useApiImage(rowPhotoPath(photoUrl))} />
}

function Plain({ staffId, photo, ...props }: Omit<StaffAvatarProps, 'photoUrl'> & { photo?: string | null }) {
  return <Avatar {...props} personKind="staff" personId={staffId} photoUrl={photo} />
}
