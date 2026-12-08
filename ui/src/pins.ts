import { useSyncExternalStore } from 'react'

// Pinned repositories: the ones being worked on now, listed at the top of the sidebar and first in
// Ctrl+P. Remembered on this computer only (like the theme), as a list of paths. A pin whose repo
// is gone (its folder removed or offline) is kept but not shown, so it returns with the repo.

const KEY = 'pinnedRepos'

const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

// The last list read or written; also the fallback when storage is unavailable. Returning the same
// array while nothing changed keeps useSyncExternalStore from re-rendering forever.
let cached: { raw: string | null; paths: string[] } = { raw: null, paths: [] }

function read(): string[] {
  let raw: string | null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return cached.paths
  }
  if (raw === cached.raw) return cached.paths
  let paths: string[] = []
  try {
    const v: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(v)) paths = v.filter((p): p is string => typeof p === 'string')
  } catch {
    // Unreadable: start over with no pins rather than failing.
  }
  cached = { raw, paths }
  return paths
}

function write(paths: string[]) {
  const raw = JSON.stringify(paths)
  cached = { raw, paths }
  try {
    localStorage.setItem(KEY, raw)
  } catch {
    // Storage unavailable: the pins then last until the page closes.
  }
  listeners.forEach((fn) => fn())
}

export const pinnedPaths = read

export function setPinned(path: string, pinned: boolean) {
  const paths = read()
  if (pinned === paths.includes(path)) return
  write(pinned ? [...paths, path] : paths.filter((p) => p !== path))
}

/** The pinned repo paths, in the order they were pinned; follows changes from anywhere. */
export function usePins(): string[] {
  return useSyncExternalStore(subscribe, read)
}
