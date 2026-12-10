// Tooltips in Gitr's own style instead of the system's. Every `title` attribute in the app stays
// the source of a tooltip (components and tests keep using it); while the pointer or keyboard focus
// is on an element, its title moves onto one shared, styled tooltip so the native one never shows.

/** Hover this long before a tooltip appears. */
export const SHOW_DELAY = 500
/** Within this long of one tooltip hiding, the next one shows at once (moving along a toolbar). */
export const WARM_FOR = 400
/** Space between the element and its tooltip, and the least space kept from the window's edges. */
const GAP = 6
const MARGIN = 4

const KEY = /\s*\(((?:Ctrl|Shift|Alt|Esc|Enter|Tab|F\d{1,2})(?:\s*\+\s*[\w.]+)*)\)$/

/** Split a trailing shortcut, "Find in diff (Ctrl+F)", into the text and its keys. */
export function splitShortcut(text: string): { text: string; keys: string[] } {
  const m = KEY.exec(text)
  if (!m) return { text, keys: [] }
  return { text: text.slice(0, m.index), keys: m[1].split(/\s*\+\s*/) }
}

/** Where a tooltip of `tip` size goes for an element at `at`: centred below it, or above it when
 *  there is no room below, and always inside a `view`-sized window. */
export function placeTooltip(
  at: { left: number; top: number; width: number; height: number },
  tip: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number; above: boolean } {
  const below = at.top + at.height + GAP
  const above = below + tip.height > view.height - MARGIN && at.top - GAP - tip.height >= MARGIN
  const top = above ? at.top - GAP - tip.height : Math.min(below, view.height - MARGIN - tip.height)
  const centred = at.left + at.width / 2 - tip.width / 2
  const left = Math.max(MARGIN, Math.min(centred, view.width - MARGIN - tip.width))
  return { left, top: Math.max(MARGIN, top), above }
}

/** Show `title` attributes as styled tooltips in `doc`. Returns the uninstaller. */
export function installTooltips(doc: Document): () => void {
  const win = doc.defaultView ?? window
  const tip = doc.createElement('div')
  tip.className = 'tooltip'
  tip.id = 'gitr-tooltip'
  tip.setAttribute('role', 'tooltip')
  tip.hidden = true
  doc.body.appendChild(tip)

  /** The element whose title is lent to the tooltip, and that title. */
  let owner: HTMLElement | SVGElement | null = null
  let text = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  let hiddenAt = -Infinity
  // A re-render can set the title again while it is lent out: take the new text instead.
  const watch = new MutationObserver(() => {
    if (!owner) return
    const t = owner.getAttribute('title')
    if (t === null) return
    owner.removeAttribute('title')
    if (!t.trim()) return release()
    text = t
    if (!tip.hidden) render()
  })

  const render = () => {
    const { text: words, keys } = splitShortcut(text)
    tip.replaceChildren(doc.createTextNode(words))
    if (keys.length) {
      const hint = doc.createElement('span')
      hint.className = 'tooltip-keys'
      for (const k of keys) {
        const kbd = doc.createElement('kbd')
        kbd.textContent = k
        hint.appendChild(kbd)
      }
      tip.appendChild(hint)
    }
    tip.hidden = false
    tip.style.left = '0px'
    tip.style.top = '0px'
    const r = owner!.getBoundingClientRect()
    const t = tip.getBoundingClientRect()
    const p = placeTooltip(r, t, { width: win.innerWidth, height: win.innerHeight })
    tip.style.left = `${Math.round(p.left)}px`
    tip.style.top = `${Math.round(p.top)}px`
    tip.dataset.side = p.above ? 'above' : 'below'
  }

  const describe = (el: Element, on: boolean) => {
    const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== tip.id)
    if (on) ids.push(tip.id)
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '))
    else el.removeAttribute('aria-describedby')
  }

  /** Give the title back and hide the tooltip. */
  const release = () => {
    clearTimeout(timer)
    watch.disconnect()
    if (owner) {
      if (!tip.hidden) hiddenAt = Date.now()
      describe(owner, false)
      if (!owner.hasAttribute('title') && text) owner.setAttribute('title', text)
    }
    owner = null
    text = ''
    tip.hidden = true
  }

  const take = (el: HTMLElement | SVGElement, now: boolean) => {
    if (el === owner) return
    release()
    const t = el.getAttribute('title') ?? ''
    if (!t.trim()) return
    owner = el
    text = t
    el.removeAttribute('title')
    describe(el, true)
    watch.observe(el, { attributes: true, attributeFilter: ['title'] })
    if (now || Date.now() - hiddenAt < WARM_FOR) render()
    else timer = setTimeout(() => owner && render(), SHOW_DELAY)
  }

  const titled = (target: EventTarget | null) =>
    target instanceof Element ? (target.closest('[title]') as HTMLElement | SVGElement | null) : null

  const onOver = (e: MouseEvent) => {
    const el = titled(e.target)
    if (el) take(el, false)
    else if (owner && !(e.target instanceof Node && owner.contains(e.target))) release()
  }
  const onOut = (e: MouseEvent) => {
    if (owner && !(e.relatedTarget instanceof Node && owner.contains(e.relatedTarget))) release()
  }
  // Keyboard focus shows the tooltip too, which the system's never did; a click does not.
  const onFocus = (e: FocusEvent) => {
    const el = e.target instanceof Element ? e.target : null
    if (el?.hasAttribute('title') && el.matches(':focus-visible')) take(el as HTMLElement, false)
  }
  const onBlur = (e: FocusEvent) => {
    if (owner && e.target === owner) release()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && owner && !tip.hidden) release()
  }
  const onPress = () => release()

  doc.addEventListener('mouseover', onOver)
  doc.addEventListener('mouseout', onOut)
  doc.addEventListener('focusin', onFocus)
  doc.addEventListener('focusout', onBlur)
  doc.addEventListener('keydown', onKey, true)
  doc.addEventListener('pointerdown', onPress, true)
  doc.addEventListener('wheel', onPress, { capture: true, passive: true })
  doc.addEventListener('scroll', onPress, true)
  win.addEventListener('blur', onPress)
  return () => {
    release()
    doc.removeEventListener('mouseover', onOver)
    doc.removeEventListener('mouseout', onOut)
    doc.removeEventListener('focusin', onFocus)
    doc.removeEventListener('focusout', onBlur)
    doc.removeEventListener('keydown', onKey, true)
    doc.removeEventListener('pointerdown', onPress, true)
    doc.removeEventListener('wheel', onPress, { capture: true })
    doc.removeEventListener('scroll', onPress, true)
    win.removeEventListener('blur', onPress)
    tip.remove()
  }
}
