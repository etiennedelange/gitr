import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type React from 'react'
import type { Config, RepoEntry } from './types'

vi.mock('@tauri-apps/api/menu', () => ({ Menu: { new: vi.fn(async () => ({ popup: vi.fn(() => Promise.resolve()) })) } }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('./lib/confirm', async (orig) => ({ ...(await orig<typeof import('./lib/confirm')>()), ask: vi.fn(() => Promise.resolve(true)) }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ setTheme: vi.fn(() => Promise.resolve()) }) }))
const showMenu = vi.fn()
vi.mock('./nativeMenu', () => ({ showMenu: (...a: unknown[]) => showMenu(...a), copyText: vi.fn() }))

const config: Config = {
  groups: [
    { id: 'w', name: 'Work', roots: ['D:/w'] },
    { id: 'p', name: 'Personal', roots: ['D:/p'] },
  ],
  scanDepth: 3,
  excludes: [],
  concurrency: 4,
  copilotModel: null,
  copilotCliPath: null,
  watch: true,
  zoom: 100,
  devtools: false,
  gitPath: null,
  divergedStrategy: 'rebase',
}
const repos: RepoEntry[] = [
  { path: 'D:/w/api', name: 'api', groupId: 'w' },
  { path: 'D:/w/web', name: 'web', groupId: 'w' },
  { path: 'D:/p/notes', name: 'notes', groupId: 'p' },
]
vi.mock('./api', () => ({
  api: {
    getConfig: vi.fn(() => Promise.resolve(config)),
    listRepos: vi.fn(() => Promise.resolve(repos)),
  },
  errorMessage: (e: unknown) => String(e),
  errorDetail: () => null,
  asCmdError: () => null,
}))

const { Sidebar } = await import('./components/Sidebar')
const { RepoSwitcher } = await import('./components/RepoSwitcher')
const { setPinned, pinnedPaths } = await import('./pins')
const { useApp } = await import('./store')

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)
const pinnedSection = () => screen.getByRole('button', { name: /^Pinned/ }).closest('.group') as HTMLElement

beforeEach(() => {
  localStorage.clear()
  showMenu.mockClear()
  useApp.setState({ view: { kind: 'dashboard' }, summaries: {} })
})
afterEach(() => {
  cleanup()
  act(() => setPinned('D:/w/web', false))
  localStorage.clear()
})

describe('pinned repositories in the sidebar', () => {
  it('shows no Pinned section until something is pinned', async () => {
    wrap(<Sidebar />)
    await screen.findByRole('button', { name: /^Work/ })
    expect(screen.queryByRole('button', { name: /^Pinned/ })).toBeNull()
  })

  it('lists pinned repos at the top, and still in their own group', async () => {
    localStorage.setItem('pinnedRepos', JSON.stringify(['D:/p/notes', 'D:/w/api']))
    wrap(<Sidebar />)
    await screen.findByRole('button', { name: /^Pinned/ })
    const heads = screen.getAllByRole('button', { expanded: true }).map((b) => b.textContent)
    expect(heads[0]).toMatch(/^Pinned/)
    expect(
      within(pinnedSection())
        .getAllByRole('button')
        .map((b) => b.querySelector('.repo-name')?.textContent ?? null),
    ).toEqual([null, 'api', 'notes'])
    expect(screen.getAllByTitle(/^notes/)).toHaveLength(2)
  })

  it('opens a pinned repo with one click', async () => {
    localStorage.setItem('pinnedRepos', JSON.stringify(['D:/w/web']))
    wrap(<Sidebar />)
    await screen.findByRole('button', { name: /^Pinned/ })
    fireEvent.click(within(pinnedSection()).getByTitle(/^web/))
    expect(useApp.getState().view).toEqual({ kind: 'repo', path: 'D:/w/web' })
  })

  it('pins from the right-click menu and updates the tree at once', async () => {
    wrap(<Sidebar />)
    const web = await screen.findByTitle(/^web/)
    fireEvent.contextMenu(web)
    const items = showMenu.mock.calls[0][0] as { kind: string; id?: string; text?: string; action?: () => void }[]
    const pin = items.find((i) => i.id === 'pin')
    expect(pin?.text).toBe('Pin to top')
    act(() => pin?.action?.())
    expect(pinnedPaths()).toEqual(['D:/w/web'])
    expect(within(pinnedSection()).getByTitle(/^web/)).toBeInTheDocument()

    fireEvent.contextMenu(within(pinnedSection()).getByTitle(/^web/))
    const again = showMenu.mock.calls[1][0] as { id?: string; text?: string; action?: () => void }[]
    const unpin = again.find((i) => i.id === 'pin')
    expect(unpin?.text).toBe('Unpin')
    act(() => unpin?.action?.())
    expect(screen.queryByRole('button', { name: /^Pinned/ })).toBeNull()
  })

  it('hides a pin whose repo is gone, but keeps it for when the repo returns', async () => {
    localStorage.setItem('pinnedRepos', JSON.stringify(['D:/gone/old']))
    wrap(<Sidebar />)
    await screen.findByRole('button', { name: /^Work/ })
    expect(screen.queryByRole('button', { name: /^Pinned/ })).toBeNull()
    expect(pinnedPaths()).toEqual(['D:/gone/old'])
  })

  it('filters the Pinned section with the rest', async () => {
    localStorage.setItem('pinnedRepos', JSON.stringify(['D:/w/api', 'D:/p/notes']))
    wrap(<Sidebar />)
    await screen.findByRole('button', { name: /^Pinned/ })
    fireEvent.change(screen.getByRole('textbox', { name: /Filter repositories/ }), { target: { value: 'not' } })
    expect(within(pinnedSection()).queryByTitle(/^api/)).toBeNull()
    expect(within(pinnedSection()).getByTitle(/^notes/)).toBeInTheDocument()
  })

  it('moves through the Pinned section with the arrow keys like any group', async () => {
    localStorage.setItem('pinnedRepos', JSON.stringify(['D:/w/api']))
    wrap(<Sidebar />)
    const head = await screen.findByRole('button', { name: /^Pinned/ })
    head.focus()
    fireEvent.keyDown(head, { key: 'ArrowDown' })
    const pinnedApi = within(pinnedSection()).getByTitle(/^api/)
    expect(pinnedApi).toHaveFocus()
    fireEvent.keyDown(pinnedApi, { key: 'ArrowLeft' })
    expect(head).toHaveFocus()
    fireEvent.keyDown(head, { key: 'ArrowLeft' })
    expect(head).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('pinned repositories in Ctrl+P', () => {
  it('lists pinned repos first before anything is typed', async () => {
    localStorage.setItem('pinnedRepos', JSON.stringify(['D:/w/web']))
    wrap(<RepoSwitcher onClose={() => {}} />)
    const options = await screen.findAllByRole('option')
    expect(options.map((o) => o.querySelector('.switch-name')?.textContent)).toEqual(['web', 'api', 'notes'])
    expect(within(options[0]).getByLabelText('Pinned')).toBeInTheDocument()
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
  })
})
