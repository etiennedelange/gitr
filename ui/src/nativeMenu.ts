import { api } from './api'
import { notifyError } from './hooks'
import { withInspect, type MenuEntry } from './lib/menus'
import { useApp } from './store'
import { closeMenu, useContextMenu, type OpenMenu } from './lib/contextMenu'

export { closeMenu }

// What opened the menu: `showMenu` is called from contextmenu and click handlers, which don't pass
// the event on. A right-click opens it at the cursor; a button opens it below the button.
let opener: { x: number; y: number; anchor?: OpenMenu['anchor'] } = { x: 0, y: 0 }
if (typeof window !== 'undefined') {
  const rect = (el: Element) => {
    const r = el.getBoundingClientRect()
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
  }
  window.addEventListener(
    'contextmenu',
    (e) => {
      // The menu key reports the element's corner (or 0,0): open the menu by the element instead.
      if (e.clientX === 0 && e.clientY === 0 && e.target instanceof Element) {
        const r = e.target.getBoundingClientRect()
        opener = { x: r.left + Math.min(16, r.width / 2), y: r.top + Math.min(r.height, 24) }
      } else opener = { x: e.clientX, y: e.clientY }
    },
    true,
  )
  window.addEventListener(
    'click',
    (e) => {
      const button = e.target instanceof Element ? e.target.closest('button, [role="button"]') : null
      if (button) {
        const anchor = rect(button)
        opener = { x: anchor.left, y: anchor.bottom, anchor }
      }
    },
    true,
  )
}

/** Shows a context menu at the cursor, drawn in Gitr's own styling. Adds "Inspect" when dev tools are available. */
export async function showMenu(items: MenuEntry[]) {
  const all = withInspect(items, useApp.getState().devtools, () => void api.openDevtools().catch(notifyError))
  if (!all.length) return closeMenu()
  const active = document.activeElement
  useContextMenu.setState({ menu: { items: all, ...opener, target: active instanceof HTMLElement ? active : null } })
}

/** Writes text to the clipboard, falling back to execCommand if the async API is unavailable. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.append(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
}
