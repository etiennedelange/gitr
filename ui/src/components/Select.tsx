import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption<T extends string> {
  value: T
  label: string
}

/**
 * A dropdown drawn in Gitr's style, in place of `<select>`, whose list the OS draws. It behaves
 * like one: Up/Down change the value while closed (as on Windows), Enter, Space or Alt+Down open
 * the list, arrows move in it, Enter picks, Escape closes, and typing jumps to a matching option.
 */
export function Select<T extends string>(props: {
  value: T
  options: SelectOption<T>[]
  onChange: (value: T) => void
  id?: string
  className?: string
  'aria-label'?: string
  'aria-describedby'?: string
}) {
  const { value, options, onChange } = props
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; minWidth: number } | null>(null)
  const listId = useId()
  const current = options.findIndex((o) => o.value === value)
  const typed = useRef({ text: '', at: 0 })

  const show = () => {
    setActive(Math.max(0, current))
    setOpen(true)
  }
  const pick = (i: number) => {
    const o = options[i]
    setOpen(false)
    if (o && o.value !== value) onChange(o.value)
  }

  // Below the button, as wide as it at least; above it when there's no room below.
  useLayoutEffect(() => {
    if (!open || !button.current || !list.current) return
    const r = button.current.getBoundingClientRect()
    const h = list.current.offsetHeight
    const w = Math.max(r.width, list.current.offsetWidth)
    const top = r.bottom + 4 + h + 4 > window.innerHeight ? Math.max(4, r.top - 4 - h) : r.bottom + 4
    const left = Math.max(4, Math.min(r.left, window.innerWidth - w - 4))
    setPos({ left, top, minWidth: r.width })
  }, [open])

  // Closes like a native list: a click elsewhere, scrolling the page, resizing or leaving the window.
  useEffect(() => {
    if (!open) return
    const inside = (t: EventTarget | null) => t instanceof Node && (list.current?.contains(t) || button.current?.contains(t))
    const onDown = (e: MouseEvent) => {
      if (!inside(e.target)) setOpen(false)
    }
    const onScroll = (e: Event) => {
      if (!inside(e.target)) setOpen(false)
    }
    const close = () => setOpen(false)
    window.addEventListener('mousedown', onDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [open])

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [open, active])

  const typeAhead = (key: string) => {
    const now = Date.now()
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + key.toLowerCase(), at: now }
    const from = open ? active : current
    const match = (start: number) => options.findIndex((o, i) => i >= start && o.label.toLowerCase().startsWith(typed.current.text))
    let i = match(typed.current.text.length > 1 ? Math.max(0, from) : from + 1)
    if (i < 0) i = match(0)
    if (i < 0) return
    if (open) setActive(i)
    else if (options[i].value !== value) onChange(options[i].value)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = options.length - 1
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown') || e.key === 'F4') show()
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        const i = e.key === 'Home' ? 0 : e.key === 'End' ? last : Math.min(last, Math.max(0, current + (e.key === 'ArrowDown' ? 1 : -1)))
        if (options[i] && options[i].value !== value) onChange(options[i].value)
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) typeAhead(e.key)
      else return
      e.preventDefault()
      return
    }
    if (e.key === 'ArrowDown') setActive((a) => Math.min(last, a + 1))
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(last)
    else if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowUp')) pick(active)
    else if (e.key === 'Escape') {
      // Only this list closes, not the view behind it.
      e.stopPropagation()
      setOpen(false)
    } else if (e.key === 'Tab') {
      setOpen(false)
      return
    } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) typeAhead(e.key)
    else return
    e.preventDefault()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        id={props.id}
        className={`select ${props.className ?? ''}`.trim()}
        role="combobox"
        aria-label={props['aria-label']}
        aria-describedby={props['aria-describedby']}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      >
        <span className="select-value">{options[current]?.label ?? ''}</span>
        <ChevronDown className="ico chev" aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            id={listId}
            className="select-list"
            role="listbox"
            aria-label={props['aria-label']}
            style={pos ? { left: pos.left, top: pos.top, minWidth: pos.minWidth } : { visibility: 'hidden' }}
            // Focus stays on the button, so the keys keep working and blur still closes the list.
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((o, i) => (
              <div
                key={o.value}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                className={i === active ? 'active' : undefined}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(i)}
              >
                <Check className="ico tick" aria-hidden />
                <span>{o.label}</span>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
