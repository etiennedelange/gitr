import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useApp } from './store'

vi.mock('./api', () => ({
  api: { openDevtools: vi.fn(() => Promise.resolve()) },
  errorMessage: (e: unknown) => String(e),
  errorDetail: () => null,
  asCmdError: () => null,
}))

const { ask, useAsks } = await import('./lib/confirm')
const { ConfirmDialog } = await import('./components/ConfirmDialog')
const { ContextMenu } = await import('./components/ContextMenu')
const { showMenu } = await import('./nativeMenu')
const { useContextMenu } = await import('./lib/contextMenu')

describe('in-app confirmation dialog', () => {
  beforeEach(() => useAsks.setState({ queue: [] }))
  afterEach(cleanup)

  it('shows the question in a Gitr dialog and resolves with the button chosen', async () => {
    render(<ConfirmDialog />)
    let answer: Promise<boolean>
    act(() => {
      answer = ask('Delete local branch x?\n\nIt has 2 commits not pushed.', {
        title: 'Delete branch',
        kind: 'warning',
        okLabel: 'Delete branch',
      })
    })
    const dialog = screen.getByRole('dialog', { name: 'Delete branch' })
    expect(dialog).toHaveClass('confirm-dialog', 'warning')
    expect(dialog).toHaveTextContent('Delete local branch x?')
    expect(dialog).toHaveTextContent('It has 2 commits not pushed.')
    // A risky question starts on Cancel, so Enter alone never confirms it.
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Delete branch' }))
    await expect(answer!).resolves.toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Escape answers no, and queued questions follow one at a time', async () => {
    render(<ConfirmDialog />)
    let first: Promise<boolean>, second: Promise<boolean>
    act(() => {
      first = ask('One?', { title: 'First', okLabel: 'Yes' })
      second = ask('Two?', { title: 'Second', okLabel: 'Yes' })
    })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    fireEvent(screen.getByRole('dialog', { name: 'First' }), new Event('cancel', { cancelable: true }))
    await expect(first!).resolves.toBe(false)
    expect(screen.getByRole('dialog', { name: 'Second' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    await expect(second!).resolves.toBe(true)
  })
})

describe('in-app context menu', () => {
  beforeEach(() => {
    useApp.setState({ devtools: false })
    useContextMenu.setState({ menu: null })
  })
  afterEach(cleanup)

  const open = async (actions: Record<string, () => void>, disabled: string[] = []) => {
    await act(() =>
      showMenu([
        { kind: 'item', id: 'a', text: 'Open', enabled: true, action: actions.open },
        { kind: 'separator' },
        { kind: 'item', id: 'b', text: 'Push', enabled: !disabled.includes('Push'), action: actions.push },
        { kind: 'item', id: 'c', text: 'Copy path', enabled: true, action: actions.copy },
      ]),
    )
  }

  it('draws the items in the app and runs the one clicked', async () => {
    const actions = { open: vi.fn(), push: vi.fn(), copy: vi.fn() }
    render(<ContextMenu />)
    await open(actions, ['Push'])
    const menu = screen.getByRole('menu')
    expect(menu).toHaveClass('context-menu')
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Open', 'Push', 'Copy path'])
    expect(screen.getAllByRole('separator')).toHaveLength(1)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Push' }))
    expect(actions.push).not.toHaveBeenCalled()
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy path' }))
    expect(actions.copy).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('moves with the arrow keys past disabled items, runs on Enter and closes on Escape', async () => {
    const actions = { open: vi.fn(), push: vi.fn(), copy: vi.fn() }
    render(<ContextMenu />)
    await open(actions, ['Push'])
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(screen.getByRole('menuitem', { name: 'Copy path' })).toHaveClass('active')
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(actions.copy).toHaveBeenCalledOnce()

    await open(actions)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(actions.open).not.toHaveBeenCalled()
  })

  it('closes on a click elsewhere', async () => {
    render(
      <>
        <button>elsewhere</button>
        <ContextMenu />
      </>,
    )
    await open({ open: vi.fn(), push: vi.fn(), copy: vi.fn() })
    fireEvent.mouseDown(screen.getByText('elsewhere'))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens below the button that opened it, not at the last right-click', async () => {
    render(
      <>
        <button onClick={() => void showMenu([{ kind: 'item', id: 'a', text: 'Add folder', enabled: true, action: () => {} }])}>
          more
        </button>
        <ContextMenu />
      </>,
    )
    // An earlier right-click elsewhere must not decide where this menu goes.
    fireEvent.contextMenu(document.body, { clientX: 5, clientY: 5 })
    const button = screen.getByText('more')
    button.getBoundingClientRect = () => ({
      left: 200,
      right: 228,
      top: 300,
      bottom: 324,
      width: 28,
      height: 24,
      x: 200,
      y: 300,
      toJSON: () => ({}),
    })
    await act(async () => fireEvent.click(button))
    const menu = screen.getByRole('menu')
    expect(menu.style.left).toBe('200px')
    expect(menu.style.top).toBe('328px')
  })
})
