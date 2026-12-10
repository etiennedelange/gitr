import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { SYNC_SPOTS, useLayout, type SyncSpot } from '../layout'

/** Press and hold the sync buttons this long, without moving, to pick them up. */
export const HOLD_MS = 450
/** Moving further than this before the hold completes makes it an ordinary press. */
const SLOP = 4

/** The spot whose marker is nearest the pointer, among those in `root`. The lifted group follows
 *  the pointer by `offset`; it counts where it sits, not where it is drawn. */
export function nearestSpot(root: ParentNode, x: number, y: number, offset = { dx: 0, dy: 0 }): SyncSpot | null {
  let best: SyncSpot | null = null
  let bestD = Infinity
  for (const el of root.querySelectorAll<HTMLElement>('[data-sync-spot]')) {
    const b = el.getBoundingClientRect()
    const [ox, oy] = el.classList.contains('lifted') ? [offset.dx, offset.dy] : [0, 0]
    const r = { left: b.left - ox, right: b.right - ox, top: b.top - oy, bottom: b.bottom - oy }
    const dx = Math.max(r.left - x, 0, x - r.right)
    const dy = Math.max(r.top - y, 0, y - r.bottom)
    const d = dx * dx + dy * dy
    if (d < bestD) {
      bestD = d
      best = el.dataset.syncSpot as SyncSpot
    }
  }
  return best
}

/**
 * Moving the sync buttons between the header's spots, something done once or twice, so it shows
 * nothing until asked: press and hold the group to lift it, drag it to a spot (a cobalt line marks
 * where it lands) and let go; Esc cancels. A quick press is still a plain click. From the keyboard,
 * Alt+Left and Alt+Right move it while one of its buttons has focus. The spot is remembered.
 */
export function useSyncDrag() {
  const spot = useLayout((s) => s.syncSpot)
  const setSpot = useLayout((s) => s.setSyncSpot)
  /** Where the press started; `lifted` once the hold completed. */
  const press = useRef<{ x: number; y: number; id: number; el: HTMLElement; lifted: boolean } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [lift, setLift] = useState<{ dx: number; dy: number } | null>(null)
  const [target, setTarget] = useState<SyncSpot | null>(null)
  /** After a keyboard move, which of the group's buttons to focus again once it re-mounts. */
  const refocus = useRef(-1)
  const group = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (refocus.current < 0) return
    group.current?.querySelectorAll('button')[refocus.current]?.focus()
    refocus.current = -1
  }, [spot])

  const end = () => {
    clearTimeout(timer.current)
    press.current = null
    setLift(null)
    setTarget(null)
  }

  useEffect(() => {
    if (!lift) return
    const cancel = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      end()
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [lift])

  useEffect(() => () => clearTimeout(timer.current), [])

  const root = () => group.current?.closest('.repo-head') ?? document

  const groupProps = {
    ref: group,
    'data-sync-spot': spot,
    className: `icon-group sync-group${lift ? ' lifted' : ''}`,
    style: lift ? ({ transform: `translate(${lift.dx}px, ${lift.dy}px)` } as CSSProperties) : undefined,
    'aria-description': 'Press and hold to move, or Alt+Left and Alt+Right',
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || e.pointerType === 'touch') return
      const el = e.currentTarget
      press.current = { x: e.clientX, y: e.clientY, id: e.pointerId, el, lifted: false }
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        const p = press.current
        if (!p) return
        p.lifted = true
        p.el.setPointerCapture?.(p.id)
        setLift({ dx: 0, dy: 0 })
      }, HOLD_MS)
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const p = press.current
      if (!p) return
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      if (!p.lifted) {
        if (Math.hypot(dx, dy) > SLOP) end()
        return
      }
      setLift({ dx, dy })
      setTarget(nearestSpot(root(), e.clientX, e.clientY, lift ?? { dx: 0, dy: 0 }))
    },
    onPointerUp: () => {
      const p = press.current
      if (p?.lifted) {
        // The press ends in a drop, not a click on the button it started on. The click comes in
        // the same task as this pointerup, so the guard goes once that task is done.
        const doc = p.el.ownerDocument
        const swallow = (ev: MouseEvent) => {
          ev.stopPropagation()
          ev.preventDefault()
        }
        doc.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => doc.removeEventListener('click', swallow, { capture: true }), 0)
        if (target) setSpot(target)
      }
      end()
    },
    onPointerCancel: end,
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return
      const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (!by) return
      e.preventDefault()
      const next = SYNC_SPOTS[SYNC_SPOTS.indexOf(spot) + by]
      if (!next) return
      refocus.current = [...e.currentTarget.querySelectorAll('button')].indexOf(e.target as HTMLButtonElement)
      setSpot(next)
    },
  }

  /** A drop marker for `at`, shown only while the group is lifted. */
  const slot = (at: SyncSpot) =>
    lift && at !== spot ? <span className={`sync-slot${target === at ? ' target' : ''}`} data-sync-spot={at} aria-hidden /> : null

  return { spot, groupProps, slot, lifted: !!lift }
}
