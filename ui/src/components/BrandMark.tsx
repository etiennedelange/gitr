import { useEffect, useRef, useState } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { BUSY_DISPLAY_DELAY, useBatchRunning } from '../hooks'
import { useApp } from '../store'

/** The mark's strokes: Lucide's git-pull-request, drawn here so its layers can move apart. */
function Strokes() {
  return (
    <>
      <circle cx="18" cy="18" r="3" />
      <circle cx="6" cy="6" r="3" />
      <path d="M13 6h3a2 2 0 0 1 2 2v7" />
      <line x1="6" x2="6" y1="9" y2="21" />
    </>
  )
}

/** Whether Git is working anywhere: a repository operation, Fetch all or Pull all, or a rescan. */
function useGitWorking() {
  const repoBusy = useApp((s) => Object.keys(s.busy).length > 0)
  const batch = useBatchRunning()
  const rescanning = useIsMutating({ mutationKey: ['rescan'] }) > 0
  const working = repoBusy || batch || rescanning
  // Only work that lasts: a quick write never starts the glint.
  const [lasting, setLasting] = useState(false)
  useEffect(() => {
    if (!working) return
    const t = setTimeout(() => setLasting(true), BUSY_DISPLAY_DELAY)
    return () => {
      clearTimeout(t)
      setLasting(false)
    }
  }, [working])
  return working && lasting
}

/**
 * Gitr's mark in the sidebar. The strokes are glass: while Git works, a glint runs up the main
 * line and round the branch into the merge node, and a pass under way always finishes. Hovering
 * the mark or the name splits warm and cool fringes out from behind it, like light through a prism.
 */
export function BrandMark() {
  const working = useGitWorking()
  const [glint, setGlint] = useState(false)
  if (working && !glint) setGlint(true)
  // A pass starts with the main line; by then the last one has reached the merge node, so that
  // is where the glint stops once the work is done. A listener of its own, as React's animation
  // events are vendor-prefixed where AnimationEvent is missing.
  const glintRef = useRef<SVGGElement>(null)
  const workingRef = useRef(working)
  useEffect(() => {
    workingRef.current = working
  })
  useEffect(() => {
    const g = glintRef.current
    if (!g) return
    const onPass = (e: Event) => {
      if (!workingRef.current && !(e.target as Element).classList.contains('late')) setGlint(false)
    }
    g.addEventListener('animationiteration', onPass)
    return () => g.removeEventListener('animationiteration', onPass)
  }, [glint])
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      data-working={glint || undefined}
    >
      <g className="brand-fringe warm">
        <Strokes />
      </g>
      <g className="brand-fringe cool">
        <Strokes />
      </g>
      <Strokes />
      {glint && (
        <g className="brand-glint" ref={glintRef}>
          <line x1="6" x2="6" y1="21" y2="9" pathLength="100" />
          <path className="late" d="M13 6h3a2 2 0 0 1 2 2v7" pathLength="100" />
        </g>
      )}
    </svg>
  )
}
