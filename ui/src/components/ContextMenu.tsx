import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MenuEntry, PredefinedKind } from '../lib/menus'
import { closeMenu, useContextMenu } from '../lib/contextMenu'
import { notifyError } from '../hooks'

const KEYS: Partial<Record<PredefinedKind, string>> = {
  Undo: 'Ctrl+Z',
  Cut: 'Ctrl+X',
  Copy: 'Ctrl+C',
  Paste: 'Ctrl+V',
  SelectAll: 'Ctrl+A',
}

const isField = (el: Element | null): el is HTMLInputElement | HTMLTextAreaElement =>
  el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement

/** Whether an editing command can do anything in `el` right now (like the OS menu greys them out). */
function editEnabled(kind: PredefinedKind, el: HTMLElement | null): boolean {
  const readOnly = isField(el) ? el.readOnly || el.disabled : !el?.isContentEditable
  const hasSelection = isField(el) ? (el.selectionStart ?? 0) !== (el.selectionEnd ?? 0) : !!document.getSelection()?.toString()
  switch (kind) {
    case 'Cut':
      return !readOnly && hasSelection
    case 'Copy':
      return hasSelection
    case 'Paste':
    case 'Undo':
      return !readOnly
    case 'SelectAll':
      return true
  }
}

/** Runs an editing command on `el`, which keeps focus while the menu is open. */
async function runEdit(kind: PredefinedKind, el: HTMLElement | null) {
  el?.focus()
  switch (kind) {
    case 'Undo':
      document.execCommand('undo')
      return
    case 'Cut':
      document.execCommand('cut')
      return
    case 'Copy':
      document.execCommand('copy')
      return
    case 'Paste': {
      // The page can't run the browser's own paste; read the clipboard and insert it as typing (so Undo works).
      const text = await navigator.clipboard.readText()
      el?.focus()
      if (!document.execCommand('insertText', false, text) && isField(el))
        el.setRangeText(text, el.selectionStart ?? 0, el.selectionEnd ?? 0, 'end')
      return
    }
    case 'SelectAll':
      if (isField(el)) el.select()
      else document.execCommand('selectAll')
  }
}

interface Row {
  /** Position among the choosable rows (separators excluded). */
  idx: number
  key: string
  text: string
  hint?: string
  enabled: boolean
  run: () => void
}

/** The open context menu: at the cursor, kept inside the window, closed by Escape, a click elsewhere, scrolling or leaving the window. */
export function ContextMenu() {
  const menu = useContextMenu((s) => s.menu)
  if (!menu) return null
  return <MenuPanel key={`${menu.x},${menu.y},${menu.items.length}`} />
}

function MenuPanel() {
  const menu = useContextMenu((s) => s.menu)!
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: menu.x, top: menu.y })
  const [active, setActive] = useState(-1)

  // Separators stay in place; `rows` lists what can be chosen, in order.
  let count = 0
  const entries = menu.items.map((e: MenuEntry, i): Row | null => {
    if (e.kind === 'separator') return null
    const idx = count++
    if (e.kind === 'predefined')
      return {
        idx,
        key: `${e.item}-${i}`,
        text: e.text,
        hint: KEYS[e.item],
        enabled: editEnabled(e.item, menu.target),
        run: () => void runEdit(e.item, menu.target).catch(notifyError),
      }
    return { idx, key: `${e.id}-${i}`, text: e.text, enabled: e.enabled, run: e.action }
  })
  const rows = entries.filter((r): r is Row => r !== null)

  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const margin = 4
    const a = menu.anchor
    let left: number, top: number
    if (a) {
      // Below the button, its left edges lined up; at the window's right edge, its right edges instead.
      left = a.left + width + margin > window.innerWidth ? Math.max(margin, a.right - width) : a.left
      top = a.bottom + margin + height + margin > window.innerHeight ? Math.max(margin, a.top - margin - height) : a.bottom + margin
    } else {
      // Like an OS menu: open toward the room there is, flipping at the window's right and bottom edges.
      left = menu.x + width + margin > window.innerWidth ? Math.max(margin, menu.x - width) : menu.x
      top = menu.y + height + margin > window.innerHeight ? Math.max(margin, menu.y - height) : menu.y
    }
    setPos({ left, top })
  }, [menu.x, menu.y, menu.anchor])

  useEffect(() => {
    const choose = (r: Row | undefined) => {
      if (!r?.enabled) return
      closeMenu()
      r.run()
    }
    const onKey = (e: KeyboardEvent) => {
      const step = (from: number, dir: 1 | -1) => {
        if (!rows.length) return -1
        let i = from
        for (let n = 0; n < rows.length; n++) {
          i = (i + dir + rows.length) % rows.length
          if (rows[i].enabled) return i
        }
        return from
      }
      if (e.key === 'Escape') closeMenu()
      else if (e.key === 'ArrowDown') setActive((a) => step(a < 0 ? -1 : a, 1))
      else if (e.key === 'ArrowUp') setActive((a) => step(a < 0 ? 0 : a, -1))
      else if (e.key === 'Home') setActive(step(-1, 1))
      else if (e.key === 'End') setActive(step(0, -1))
      else if (e.key === 'Enter' || e.key === ' ') {
        if (active >= 0) choose(rows[active])
        else closeMenu()
      } else if (e.key === 'Tab' || e.key === 'Alt' || e.key === 'F10') closeMenu()
      else {
        // A letter jumps to the next item starting with it, as in Windows menus.
        const ch = e.key.length === 1 ? e.key.toLowerCase() : null
        if (!ch) return
        const i = rows.findIndex((r, n) => n > active && r.enabled && r.text.toLowerCase().startsWith(ch))
        const j = i >= 0 ? i : rows.findIndex((r) => r.enabled && r.text.toLowerCase().startsWith(ch))
        if (j < 0) return
        setActive(j)
      }
      e.preventDefault()
      e.stopPropagation()
    }
    const onDown = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node)) closeMenu()
    }
    const close = () => closeMenu()
    const onScroll = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) closeMenu()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('wheel', onScroll, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('wheel', onScroll, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  })

  return (
    <div
      ref={panel}
      className="context-menu"
      role="menu"
      aria-orientation="vertical"
      style={pos}
      // Keep focus (and the text selection) where it was: the editing commands act on it.
      onMouseDown={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {entries.map((r, i) => {
        if (!r) return <div key={`sep-${i}`} role="separator" />
        const { idx } = r
        return (
          <div
            key={r.key}
            role="menuitem"
            aria-disabled={!r.enabled || undefined}
            className={idx === active ? 'active' : undefined}
            onMouseEnter={() => setActive(idx)}
            onMouseLeave={() => setActive((a) => (a === idx ? -1 : a))}
            onClick={() => {
              if (!r.enabled) return
              closeMenu()
              r.run()
            }}
          >
            <span className="menu-text">{r.text}</span>
            {r.hint && <span className="menu-key">{r.hint}</span>}
          </div>
        )
      })}
    </div>
  )
}
