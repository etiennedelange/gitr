import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type React from 'react'
import { useApp } from './store'
import type { FileEntry, Operation, RepoStatus, RepoSummary } from './types'

const PATH = 'D:/Repos/work/api'

vi.mock('@tauri-apps/api/menu', () => ({ Menu: { new: vi.fn(async () => ({ popup: vi.fn(() => Promise.resolve()) })) } }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(() => Promise.resolve(() => {})), emit: vi.fn() }))
const ask = vi.fn<(q: string, o?: { okLabel?: string; title?: string }) => Promise<boolean>>()
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('./lib/confirm', async (orig) => ({
  ...(await orig<typeof import('./lib/confirm')>()),
  ask: (q: string, o?: { okLabel?: string }) => ask(q, o),
}))
vi.mock('./nativeMenu', () => ({ showMenu: vi.fn(), copyText: vi.fn(() => Promise.resolve()) }))

const summary = (s: Partial<RepoSummary> = {}): RepoSummary => ({
  path: PATH,
  branch: 'main',
  detached: false,
  upstream: 'origin/main',
  ahead: 0,
  behind: 0,
  staged: 0,
  unstaged: 0,
  conflicted: 0,
  remote: null,
  error: null,
  operation: null,
  ...s,
})
const file = (path: string, f: Partial<FileEntry> = {}): FileEntry => ({
  path,
  origPath: null,
  index: '.',
  worktree: 'M',
  untracked: false,
  conflicted: false,
  ...f,
})
let files: FileEntry[] = []

vi.mock('./api', () => ({
  api: {
    listRepos: vi.fn(() => Promise.resolve([{ path: 'D:/Repos/work/api', name: 'api', groupId: 'g' }])),
    repoSummary: vi.fn(() => Promise.resolve(useApp.getState().summaries['D:/Repos/work/api'])),
    status: vi.fn(() => Promise.resolve({ branch: 'main', files } as unknown as RepoStatus)),
    lineStats: vi.fn(() => Promise.resolve({ staged: [], unstaged: [] })),
    lastCommitUndo: vi.fn(() => Promise.resolve(null)),
    mergeMessage: vi.fn(() => Promise.resolve(null)),
    busyRepos: vi.fn(() => Promise.resolve([])),
    listModels: vi.fn(() => Promise.resolve([])),
    getConfig: vi.fn(() => Promise.resolve({ copilotModel: null })),
    continueOperation: vi.fn(() => Promise.resolve({ kind: 'done' })),
    abortOperation: vi.fn(() => Promise.resolve()),
    skipOperation: vi.fn(() => Promise.resolve({ kind: 'done' })),
    openWith: vi.fn(() => Promise.resolve()),
    branches: vi.fn(() =>
      Promise.resolve(
        ['main', 'feature'].map((name) => ({
          name,
          remote: false,
          isHead: name === 'main',
          upstream: null,
          ahead: 0,
          behind: 0,
          gone: false,
          sha: 'a',
          committedAt: 0,
        })),
      ),
    ),
    checkout: vi.fn(() => Promise.resolve()),
    runBatch: vi.fn(() => Promise.resolve()),
    cancelOperation: vi.fn(() => Promise.resolve()),
  },
  errorMessage: (e: unknown) => (e && typeof e === 'object' && 'message' in e ? (e as { message: string }).message : String(e)),
  errorDetail: () => null,
  asCmdError: (e: unknown) => (e && typeof e === 'object' && 'kind' in e ? e : null),
}))

const { api } = await import('./api')
const { RepoView } = await import('./components/RepoView')
const { useLayout, reloadLayout } = await import('./layout')
const { HOLD_MS } = await import('./components/SyncSpot')
const { STOP_GRACE } = await import('./components/RepoView')

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)
const flush = () => act(() => new Promise((r) => setTimeout(r, 20)))
const lastToast = () => useApp.getState().toasts.at(-1)?.message
const withOperation = (operation: Operation, s: Partial<RepoSummary> = {}) =>
  useApp.setState({ summaries: { [PATH]: summary({ operation, ...s }) } })

beforeEach(() => {
  vi.clearAllMocks()
  files = []
  useApp.setState({ toasts: [], busy: {}, summaries: { [PATH]: summary() } })
})
afterEach(cleanup)

describe('Changes tab count', () => {
  it('counts the files the Changes list shows, not the summary (an untracked folder counts once there)', async () => {
    files = [
      file('build/a.o', { untracked: true, worktree: '?' }),
      file('build/b.o', { untracked: true, worktree: '?' }),
      file('build/c.o', { untracked: true, worktree: '?' }),
      file('src/x.ts', { index: 'M', worktree: 'M' }),
      file('c.txt', { index: 'U', worktree: 'U', conflicted: true }),
    ]
    // The summary would say 1 untracked folder + 1 staged + 2 unstaged + 1 conflicted.
    useApp.setState({ summaries: { [PATH]: summary({ staged: 1, unstaged: 3, conflicted: 1 }) } })
    wrap(<RepoView path={PATH} />)
    const tab = await screen.findByRole('tab', { name: /Changes/ })
    // x.ts is in both lists; the conflict is listed once.
    await vi.waitFor(() => expect(tab.textContent).toBe('Changes 6'))
  })
})

describe('operation banner', () => {
  const button = (name: string | RegExp) => screen.queryByRole('button', { name })

  it('bisect: no Continue, Skip or conflict count; End bisect asks, then ends it', async () => {
    withOperation('bisecting')
    wrap(<RepoView path={PATH} />)
    expect(await screen.findByText('Bisect in progress')).toBeTruthy()
    expect(button('Continue')).toBeNull()
    expect(button('Skip')).toBeNull()
    expect(screen.queryByText(/conflicted file/)).toBeNull()
    expect(screen.getByRole('note').textContent).toBe('Mark commits in a terminal: git bisect good or git bisect bad')

    ask.mockResolvedValueOnce(false)
    await act(async () => fireEvent.click(button('End bisect')!))
    expect(ask.mock.calls[0][0]).toMatch(/^End the bisect\?/)
    expect(ask.mock.calls[0][1]).toMatchObject({ okLabel: 'End bisect', cancelLabel: 'Cancel' })
    expect(api.abortOperation).not.toHaveBeenCalled()

    ask.mockResolvedValueOnce(true)
    await act(async () => fireEvent.click(button('End bisect')!))
    await flush()
    expect(api.abortOperation).toHaveBeenCalledWith(PATH)
    expect(lastToast()).toBe('Bisect ended')
  })

  it('git am: titled as applying patches, with Continue, Skip and Abort', async () => {
    withOperation('applying-patches')
    wrap(<RepoView path={PATH} />)
    expect(await screen.findByText('Applying patches (git am)')).toBeTruthy()
    expect(button('Continue')).toBeTruthy()
    expect(button('Skip')).toBeTruthy()
    expect(button('Abort')).toBeTruthy()
    expect(screen.getByRole('note').textContent).toContain('git am --continue')
  })

  it('a merge has no Skip', async () => {
    withOperation('merging', { conflicted: 1 })
    wrap(<RepoView path={PATH} />)
    expect(await screen.findByText('Merge in progress')).toBeTruthy()
    expect(button('Skip')).toBeNull()
  })

  it('Skip during a rebase says what is lost, and runs only after Yes', async () => {
    withOperation('rebasing', { conflicted: 1 })
    wrap(<RepoView path={PATH} />)
    const skip = await screen.findByRole('button', { name: 'Skip' })

    ask.mockResolvedValueOnce(false)
    await act(async () => fireEvent.click(skip))
    const [question, options] = ask.mock.calls[0]
    expect(question).toBe(
      'Skip the commit the rebase stopped on? Its changes are left out, and so are any edits you made to resolve its conflicts. ' +
        'The rebase then goes on with the rest.',
    )
    expect(options).toMatchObject({ title: 'Skip commit', okLabel: 'Skip commit' })
    expect(api.skipOperation).not.toHaveBeenCalled()

    ask.mockResolvedValueOnce(true)
    vi.mocked(api.skipOperation).mockResolvedValueOnce({ kind: 'conflicts', files: 2 })
    await act(async () => fireEvent.click(skip))
    await flush()
    expect(api.skipOperation).toHaveBeenCalledWith(PATH)
    expect(lastToast()).toBe('Stopped on conflicts in 2 files. Resolve them, then Continue, or Abort.')
  })

  it('Skip on a cherry-pick that finishes reports it', async () => {
    withOperation('cherry-picking', { conflicted: 1 })
    wrap(<RepoView path={PATH} />)
    ask.mockResolvedValueOnce(true)
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Skip' })))
    await flush()
    expect(ask.mock.calls[0][0]).toMatch(/^Skip the commit the cherry-pick stopped on\?/)
    expect(lastToast()).toBe('Cherry-pick finished')
  })
})

describe('Pin button in the header', () => {
  afterEach(() => localStorage.clear())

  it('pins and unpins the repo, remembered on this computer', async () => {
    const { pinnedPaths } = await import('./pins')
    wrap(<RepoView path={PATH} />)
    const pin = screen.getByRole('button', { name: 'Pin to top' })
    expect(pin).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(pin)
    expect(pin).toHaveAttribute('aria-pressed', 'true')
    expect(pinnedPaths()).toEqual([PATH])
    expect(JSON.parse(localStorage.getItem('pinnedRepos') ?? '[]')).toEqual([PATH])
    fireEvent.click(pin)
    expect(pin).toHaveAttribute('aria-pressed', 'false')
    expect(pinnedPaths()).toEqual([])
  })
})

describe('Switching branch from the Branches tab', () => {
  it('returns to the Changes tab after a double-click checkout', async () => {
    wrap(<RepoView path={PATH} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Branches' }))
    fireEvent.doubleClick(await screen.findByText('feature'))
    await flush()
    expect(api.checkout).toHaveBeenCalledWith(PATH, 'feature', false)
    expect(screen.getByRole('tab', { name: /Changes/ })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('Sync button tooltips', () => {
  it('say what Pull and Push will do with the waiting commits', () => {
    useApp.setState({ summaries: { [PATH]: summary({ behind: 2, ahead: 1 }) } })
    wrap(<RepoView path={PATH} />)
    expect(screen.getByRole('button', { name: 'Pull (2)' })).toHaveAttribute('title', 'Pull: bring 2 commits from origin/main into main')
    expect(screen.getByRole('button', { name: 'Push (1)' })).toHaveAttribute('title', 'Push: send 1 commit to origin/main')
    expect(screen.getByRole('button', { name: 'Fetch' }).title).toMatch(/^Fetch: check origin\/main for new commits/)
  })
})

describe('sync buttons can move', () => {
  const group = () => screen.getByRole('group', { name: 'Sync' })
  const fetchButton = () => screen.getByRole('button', { name: 'Fetch' })
  /** Which header part holds the group: before the name, beside the branch, or with the Open menus. */
  const where = () =>
    group().closest('.head-actions')
      ? 'end'
      : group().closest('.sync-centre')
        ? 'center'
        : group().nextElementSibling?.tagName === 'H1'
          ? 'start'
          : 'branch'
  // The lifted group's box moves with its transform, as a browser reports it; it still counts at
  // home, or every drop lands back where it started.
  const place = () => {
    for (const el of document.querySelectorAll<HTMLElement>('[data-sync-spot]')) {
      const x =
        { start: 0, branch: 300, center: 550, end: 800 }[el.dataset.syncSpot!]! +
        Number(/translate\((-?[\d.]+)px/.exec(el.style.transform)?.[1] ?? 0)
      el.getBoundingClientRect = () => ({ left: x, right: x + 2, top: 0, bottom: 20, width: 2, height: 20, x, y: 0 }) as DOMRect
    }
  }
  const hold = async () => {
    fireEvent.pointerDown(fetchButton(), { button: 0, clientX: 300, clientY: 10, pointerId: 1, pointerType: 'mouse' })
    await act(() => vi.advanceTimersByTimeAsync(HOLD_MS))
  }
  const moveTo = (x: number) => {
    place()
    fireEvent.pointerMove(group(), { clientX: x - 10, clientY: 10, pointerId: 1 })
    place()
    fireEvent.pointerMove(group(), { clientX: x, clientY: 10, pointerId: 1 })
  }

  beforeEach(() => {
    localStorage.removeItem('layout')
    reloadLayout()
  })
  afterEach(() => vi.useRealTimers())

  it('Alt+arrows move it between spots, keep focus on the same button, and the spot is remembered', async () => {
    wrap(<RepoView path={PATH} />)
    await screen.findByRole('group', { name: 'Sync' })
    expect(where()).toBe('branch')
    fetchButton().focus()
    fireEvent.keyDown(fetchButton(), { key: 'ArrowRight' })
    expect(where()).toBe('branch')
    fireEvent.keyDown(fetchButton(), { key: 'ArrowRight', altKey: true })
    expect(where()).toBe('center')
    expect(document.querySelector('.repo-head')!.classList.contains('sync-centred')).toBe(true)
    expect(document.activeElement).toBe(fetchButton())
    fireEvent.keyDown(fetchButton(), { key: 'ArrowRight', altKey: true })
    expect(where()).toBe('end')
    expect(document.querySelector('.repo-head')!.classList.contains('sync-centred')).toBe(false)
    fireEvent.keyDown(fetchButton(), { key: 'ArrowRight', altKey: true })
    expect(where()).toBe('end')
    for (let i = 0; i < 3; i++) fireEvent.keyDown(fetchButton(), { key: 'ArrowLeft', altKey: true })
    expect(where()).toBe('start')
    expect(JSON.parse(localStorage.getItem('layout')!).syncSpot).toBe('start')

    cleanup()
    reloadLayout()
    wrap(<RepoView path={PATH} />)
    await screen.findByRole('group', { name: 'Sync' })
    expect(where()).toBe('start')
  })

  it('press and hold lifts it; dropping moves it to the nearest spot without clicking the button; Esc cancels', async () => {
    wrap(<RepoView path={PATH} />)
    await screen.findByRole('group', { name: 'Sync' })
    vi.useFakeTimers()
    await hold()
    expect(group().classList.contains('lifted')).toBe(true)
    expect(document.querySelectorAll('.sync-slot')).toHaveLength(3)
    moveTo(760)
    expect(document.querySelector('.sync-slot.target')?.getAttribute('data-sync-spot')).toBe('end')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.querySelectorAll('.sync-slot')).toHaveLength(0)
    fireEvent.pointerUp(group(), { pointerId: 1 })
    expect(where()).toBe('branch')

    await hold()
    moveTo(20)
    fireEvent.pointerUp(group(), { pointerId: 1 })
    fireEvent.click(fetchButton())
    expect(where()).toBe('start')
    expect(useLayout.getState().syncSpot).toBe('start')
    expect(api.runBatch).not.toHaveBeenCalled()

    await hold()
    moveTo(560)
    fireEvent.pointerUp(group(), { pointerId: 1 })
    expect(where()).toBe('center')
    // The guard against the drop's click lasts one task; after it, a click is a click again.
    await act(() => vi.advanceTimersByTimeAsync(1))
    fireEvent.click(fetchButton())
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(api.runBatch).toHaveBeenCalledTimes(1)
  })

  it('a quick press, or one that moves before the hold completes, stays an ordinary press', async () => {
    wrap(<RepoView path={PATH} />)
    await screen.findByRole('group', { name: 'Sync' })
    vi.useFakeTimers()
    fireEvent.pointerDown(fetchButton(), { button: 0, clientX: 300, clientY: 10, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerUp(fetchButton(), { pointerId: 1 })
    fireEvent.click(fetchButton())
    await act(() => vi.advanceTimersByTimeAsync(HOLD_MS))
    expect(group().classList.contains('lifted')).toBe(false)
    expect(api.runBatch).toHaveBeenCalledWith('fetch', [PATH], true)

    fireEvent.pointerDown(fetchButton(), { button: 0, clientX: 300, clientY: 10, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerMove(group(), { clientX: 320, clientY: 10, pointerId: 1 })
    await act(() => vi.advanceTimersByTimeAsync(HOLD_MS))
    expect(group().classList.contains('lifted')).toBe(false)
    expect(where()).toBe('branch')
  })
})

describe('sync buttons answer the click at once', () => {
  it('Fetch pulses from the click, before the backend reports it busy; the others wait and a second click does nothing', async () => {
    let done!: () => void
    vi.mocked(api.runBatch).mockReturnValueOnce(new Promise((r) => (done = () => r([]))))
    wrap(<RepoView path={PATH} />)
    const fetchButton = await screen.findByRole('button', { name: 'Fetch' })
    await act(async () => fireEvent.click(fetchButton))
    expect(fetchButton.classList.contains('running-fetch')).toBe(true)
    expect(fetchButton.querySelector('.pulse')).not.toBeNull()
    expect(fetchButton.getAttribute('aria-label')).toBe('Fetching')
    expect(fetchButton.querySelector('.stop-ico')).toBeNull()
    expect((screen.getByRole('button', { name: /^Pull/ }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: /^Push/ }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => fireEvent.click(fetchButton))
    await flush()
    expect(api.runBatch).toHaveBeenCalledTimes(1)
    expect(fetchButton.classList.contains('running-fetch')).toBe(true)

    await act(async () => done())
    await flush()
    expect(fetchButton.classList.contains('running-fetch')).toBe(false)
    expect((screen.getByRole('button', { name: /^Pull/ }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('once the backend reports it, the button offers Stop, but only after a grace so a double-click cannot stop it', async () => {
    vi.mocked(api.runBatch).mockReturnValueOnce(new Promise(() => {}))
    const cancel = vi.mocked(api.cancelOperation)
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000)
    try {
      wrap(<RepoView path={PATH} />)
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Fetch' })))
      await act(async () => useApp.getState().setRepoBusy(PATH, 'fetching'))
      const stop = await screen.findByRole('button', { name: 'Stop fetching' })
      expect(stop.querySelector('.stop-ico')).not.toBeNull()
      now.mockReturnValue(1_000 + STOP_GRACE - 1)
      await act(async () => fireEvent.click(stop))
      await flush()
      expect(cancel).not.toHaveBeenCalled()
      now.mockReturnValue(1_000 + STOP_GRACE)
      await act(async () => fireEvent.click(stop))
      await flush()
      expect(cancel).toHaveBeenCalledWith(PATH)
    } finally {
      now.mockRestore()
    }
  })
})
