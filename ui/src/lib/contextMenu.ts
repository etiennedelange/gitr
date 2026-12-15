import { create } from 'zustand'
import type { MenuEntry } from './menus'

export interface OpenMenu {
  items: MenuEntry[]
  x: number
  y: number
  /** The button that opened it, if a button did: the menu hangs below it instead of at the cursor. */
  anchor?: { left: number; right: number; top: number; bottom: number }
  /** What had focus when the menu opened: the editing commands act on it. */
  target: HTMLElement | null
}

/** The open context menu, if any. `ContextMenu` draws it. */
export const useContextMenu = create<{ menu: OpenMenu | null }>(() => ({ menu: null }))

export function closeMenu() {
  if (useContextMenu.getState().menu) useContextMenu.setState({ menu: null })
}
