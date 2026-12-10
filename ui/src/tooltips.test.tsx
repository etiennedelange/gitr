import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { fireEvent } from '@testing-library/react'
import { installTooltips, placeTooltip, SHOW_DELAY, splitShortcut } from './lib/tooltips'

describe('splitShortcut', () => {
  it('splits a trailing shortcut into keys', () => {
    expect(splitShortcut('Find in diff (Ctrl+F)')).toEqual({ text: 'Find in diff', keys: ['Ctrl', 'F'] })
    expect(splitShortcut('Previous (Shift+Enter)')).toEqual({ text: 'Previous', keys: ['Shift', 'Enter'] })
    expect(splitShortcut('Close (Esc)')).toEqual({ text: 'Close', keys: ['Esc'] })
  })
  it('leaves prose in brackets alone', () => {
    const t = 'Pull the shown repositories (Ctrl+Shift+P pulls all)'
    expect(splitShortcut(t)).toEqual({ text: t, keys: [] })
    expect(splitShortcut('Switch branch (Branches tab)').keys).toEqual([])
  })
})

describe('placeTooltip', () => {
  const view = { width: 800, height: 600 }
  it('centres below the element', () => {
    expect(placeTooltip({ left: 100, top: 10, width: 40, height: 20 }, { width: 60, height: 24 }, view)).toEqual({
      left: 90,
      top: 36,
      above: false,
    })
  })
  it('goes above when there is no room below, and stays inside the window', () => {
    const p = placeTooltip({ left: 780, top: 570, width: 20, height: 20 }, { width: 100, height: 24 }, view)
    expect(p).toEqual({ left: 696, top: 540, above: true })
  })
})

describe('installTooltips', () => {
  let uninstall: () => void
  let button: HTMLButtonElement
  const tip = () => document.getElementById('gitr-tooltip')!

  beforeEach(() => {
    vi.useFakeTimers()
    button = document.createElement('button')
    button.title = 'Find in diff (Ctrl+F)'
    button.innerHTML = '<svg><path /></svg>'
    document.body.appendChild(button)
    uninstall = installTooltips(document)
  })
  afterEach(() => {
    uninstall()
    button.remove()
    vi.useRealTimers()
  })

  it('shows the title in its own tooltip after a pause, so the native one never shows', () => {
    fireEvent.mouseOver(button.querySelector('path')!)
    expect(button.hasAttribute('title')).toBe(false)
    expect(tip().hidden).toBe(true)
    vi.advanceTimersByTime(SHOW_DELAY)
    expect(tip().hidden).toBe(false)
    expect(tip().textContent).toBe('Find in diffCtrlF')
    expect(tip().querySelectorAll('kbd')).toHaveLength(2)
    expect(button.getAttribute('aria-describedby')).toBe('gitr-tooltip')
  })

  it('gives the title back when the pointer leaves or presses', () => {
    fireEvent.mouseOver(button)
    vi.advanceTimersByTime(SHOW_DELAY)
    fireEvent.mouseOut(button, { relatedTarget: document.body })
    expect(tip().hidden).toBe(true)
    expect(button.title).toBe('Find in diff (Ctrl+F)')
    expect(button.hasAttribute('aria-describedby')).toBe(false)

    fireEvent.mouseOver(button)
    fireEvent.pointerDown(button)
    expect(button.title).toBe('Find in diff (Ctrl+F)')
  })

  it('follows a title that changes while it is shown', async () => {
    fireEvent.mouseOver(button)
    vi.advanceTimersByTime(SHOW_DELAY)
    button.setAttribute('title', 'Stop fetching')
    await Promise.resolve()
    expect(button.hasAttribute('title')).toBe(false)
    expect(tip().textContent).toBe('Stop fetching')
    fireEvent.mouseOut(button, { relatedTarget: document.body })
    expect(button.title).toBe('Stop fetching')
  })
})
