/**
 * A face whose photo the API serves behind sign-in (`/users/{id}/photo`,
 * `/staff/{id}/photo`): its 96px copy read with the token, else the initials.
 * An `<img>` given that path sends no token and never loads. A face without a
 * photo reads nothing.
 */
import { Avatar, type AvatarProps } from '@edforge/ui'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'

export function PhotoAvatar({ photoUrl, ...props }: AvatarProps) {
  return photoUrl ? <WithPhoto {...props} photoUrl={photoUrl} /> : <Avatar {...props} />
}

function WithPhoto({ photoUrl, ...props }: AvatarProps & { photoUrl: string }) {
  return <Avatar {...props} photoUrl={useApiImage(rowPhotoPath(photoUrl))} />
}
