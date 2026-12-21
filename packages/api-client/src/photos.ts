/**
 * Photos and logos the API serves behind sign-in (#1628 R4B-6/7). An <img src>
 * cannot send the token, so `useApiImage` reads the image as a blob and hands
 * back an object URL; `rowPhotoPath` asks for the 96px copy that rows, menus
 * and circles up to 96px show.
 */
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGetImage, isApiImagePath } from './index'

const DISPLAYABLE_DATA = /^data:image\/(?:png|jpe?g|gif|webp|avif)[;,]/i

/**
 * A URL an <img> may load as it is, with no token: an https URL (a signed
 * S3 link), a `blob:` object URL, or a raster `data:image`. Anything else
 * that is not an API image path (http, protocol-relative, `javascript:`, SVG
 * or other `data:`, a relative path the API does not serve) is shown as
 * nothing.
 */
function displayableUrl(path: string): string | null {
  if (DISPLAYABLE_DATA.test(path)) return path
  if (path.includes('\\')) return null
  let url: URL
  try {
    url = new URL(path)
  } catch {
    return null
  }
  if (url.protocol === 'blob:') return path
  return url.protocol === 'https:' && !url.username && !url.password ? path : null
}

const apiImageKey = (path: string) => ['api-image', path] as const

/**
 * Only an API image path (`/users/{id}/photo`, `/staff/{id}/photo`,
 * `/schools/{id}/logo`, see `isApiImagePath`) is read with the token. Its
 * bytes are cached by path, and the path carries `?v=`, so a changed image is
 * a new read and an unchanged one is never read twice. Each mount makes its
 * own object URL and revokes it on unmount. Null while loading, when there is
 * no path, or when the read failed (a 404 `SCHOOL_LOGO_NOT_FOUND` included):
 * the caller shows its fallback. Any other URL is never fetched: a safe one
 * (`displayableUrl`) comes back as it is for a plain <img src>, the rest as
 * null.
 */
export function useApiImage(path: string | null | undefined): string | null {
  const apiPath = isApiImagePath(path) ? path : null
  const display = path && !apiPath ? displayableUrl(path) : null
  const read = useQuery({
    queryKey: apiImageKey(apiPath ?? ''),
    queryFn: () => apiGetImage(apiPath!),
    enabled: !!apiPath,
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const blob = read.data
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob || !blob.type.startsWith('image/')) {
      setUrl(null)
      return
    }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])
  return display ?? (apiPath ? url : null)
}

const API_PHOTO_PATH = /^\/(users|staff)\/[^/?#]+\/photo(\?|$)/

/**
 * The 96px copy of a photo the API serves (`/users/{id}/photo?v=…`,
 * `/staff/{id}/photo?v=…`): `?size=96`, which falls back to the full photo
 * when there is no copy. Only the API's own photo paths change; an absolute
 * or signed URL is returned as it came, since a new query part would break
 * its signature.
 */
export function rowPhotoPath(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  if (!API_PHOTO_PATH.test(path)) return path
  const [base, query = ''] = path.split('?')
  const params = new URLSearchParams(query)
  params.set('size', '96')
  return `${base}?${params.toString()}`
}
