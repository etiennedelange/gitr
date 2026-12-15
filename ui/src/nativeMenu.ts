import { api } from './api'
import { notifyError } from './hooks'
import { withInspect, type MenuEntry } from './lib/menus'
import { useApp } from './store'
import { closeMenu, useContextMenu } from './lib/contextMenu'

export { closeMenu }

// Where the last right-click (or menu key) happened; `showMenu` is called from its handlers.
let lastPoint = { x: 0, y: 0 }
if (typeof window !== 'undefined') {
  window.addEventListener(
    'contextmenu',
    (e) => {
      // The menu key reports the element's corner (or 0,0): open the menu by the element instead.
      if (e.clientX === 0 && e.clientY === 0 && e.target instanceof Element) {
        const r = e.target.getBoundingClientRect()
        lastPoint = { x: r.left + Math.min(16, r.width / 2), y: r.top + Math.min(r.height, 24) }
      } else lastPoint = { x: e.clientX, y: e.clientY }
    },
    true,
  )
}

/** Shows a context menu at the cursor, drawn in Gitr's own styling. Adds "Inspect" when dev tools are available. */
export async function showMenu(items: MenuEntry[]) {
  const all = withInspect(items, useApp.getState().devtools, () => void api.openDevtools().catch(notifyError))
  if (!all.length) return closeMenu()
  const active = document.activeElement
  useContextMenu.setState({ menu: { items: all, ...lastPoint, target: active instanceof HTMLElement ? active : null } })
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
