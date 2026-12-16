/** A section link: a real href, and the in-app push on a plain click. */
export interface Link {
  href: string
  onPress?: () => void
}
