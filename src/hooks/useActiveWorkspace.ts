import { useSyncExternalStore } from 'react'

/** The workspace the user is focused on ('all' = whole organization). Persisted per browser. */
const KEY = 'workpulse_active_workspace'
const listeners = new Set<() => void>()
let current: string = (() => {
  try {
    return localStorage.getItem(KEY) || 'all'
  } catch {
    return 'all'
  }
})()

export function setActiveWorkspace(id: string) {
  current = id
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // ignore
  }
  listeners.forEach((l) => l())
}

export function useActiveWorkspace(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current
  )
}
