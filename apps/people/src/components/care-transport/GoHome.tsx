import { useEffect } from 'react'

/** Home is the shell's page: this app's router would look for it under /people. */
export function GoHome() {
  useEffect(() => {
    window.location.replace('/home')
  }, [])
  return null
}
