import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type React from 'react'
import { useApp } from './store'
import type { Config, RepoEntry } from './types'

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('./lib/confirm', async (orig) => ({ ...(await orig<typeof import('./lib/confirm')>()), ask: vi.fn(() => Promise.resolve(true)) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }))

let rescanned: RepoEntry[] = []
vi.mock('./api', () => ({
  api: {
    saveConfig: vi.fn(() => Promise.resolve()),
    rescanRepos: vi.fn(() => Promise.resolve(rescanned)),
    refreshAll: vi.fn(() => Promise.resolve()),
  },
  errorMessage: (e: unknown) => String(e),
  errorDetail: () => null,
  asCmdError: () => null,
}))

const { ask } = await import('./lib/confirm')
const { api } = await import('./api')
const { useRemoveFolder } = await import('./lib/addFolder')
const { groupMenu } = await import('./lib/menus')

const work = { id: 'w', name: 'Work', roots: ['D:\\Repos\\Work', 'D:\\Clones'] }
const home = { id: 'h', name: 'Home', roots: ['D:\\Home'] }
const config = { groups: [work, home], zoom: 100 } as unknown as Config
const repos: RepoEntry[] = [
  { path: 'D:\\Repos\\Work\\api', name: 'api', groupId: 'w' },
  { path: 'D:\\Clones\\web', name: 'web', groupId: 'w' },
  { path: 'D:\\Clones\\cli', name: 'cli', groupId: 'w' },
  { path: 'D:\\Home\\notes', name: 'notes', groupId: 'h' },
]

let qc: QueryClient
const mount = () => {
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return renderHook(() => useRemoveFolder(), { wrapper }).result
}
const saved = () => vi.mocked(api.saveConfig).mock.calls[0]?.[0]

beforeEach(() => {
  qc = new QueryClient()
  qc.setQueryData(['config'], config)
  qc.setQueryData(['repos'], repos)
  rescanned = repos
  useApp.setState({ toasts: [], settingsDraft: null, view: { kind: 'dashboard' } })
  vi.clearAllMocks()
})
afterEach(cleanup)

describe('removing folders and groups from the main view', () => {
  it('removes one folder of a group, after asking, and says nothing on disk is deleted', async () => {
    const r = mount()
    await act(() => r.current.remove('w', 'D:\\Clones'))
    expect(vi.mocked(ask).mock.calls[0][0]).toBe(
      'Remove D:\\Clones from Work? Its 2 repositories are no longer listed. Nothing is deleted from disk.',
    )
    expect(saved().groups).toEqual([{ ...work, roots: ['D:\\Repos\\Work'] }, home])
    expect(useApp.getState().toasts.at(-1)?.message).toBe('Removed Clones from Work')
  })

  it('removes a whole group', async () => {
    const r = mount()
    await act(() => r.current.remove('h'))
    expect(vi.mocked(ask).mock.calls[0][0]).toMatch(/^Remove Home from Gitr\? Its 1 repository is no longer listed/)
    expect(saved().groups).toEqual([work])
    expect(useApp.getState().toasts.at(-1)?.message).toBe('Removed Home')
  })

  it('changes nothing when the question is declined', async () => {
    vi.mocked(ask).mockResolvedValueOnce(false)
    const r = mount()
    await act(() => r.current.remove('h'))
    expect(api.saveConfig).not.toHaveBeenCalled()
  })

  it('goes back to the dashboard when the open repository went with it, and keeps Settings edits in step', async () => {
    useApp.setState({ view: { kind: 'repo', path: 'D:\\Home\\notes' } })
    const draft = { ...config, scanDepth: 5 } as Config
    useApp.setState({ settingsDraft: { base: config, draft } })
    rescanned = repos.filter((x) => x.groupId !== 'h')
    const r = mount()
    await act(() => r.current.remove('h'))
    expect(useApp.getState().view).toEqual({ kind: 'dashboard' })
    const kept = useApp.getState().settingsDraft!
    expect(kept.base).toBe(qc.getQueryData(['config']))
    expect(kept.draft.scanDepth).toBe(5)
    expect(kept.draft.groups.map((g) => g.name)).toEqual(['Work'])
  })
})

describe('group menu', () => {
  const actions = { addFolder: vi.fn(), removeFolder: vi.fn(), removeGroup: vi.fn(), settings: vi.fn() }
  const texts = (g: { name: string; roots: string[] }) => groupMenu(g, actions).flatMap((e) => (e.kind === 'item' ? [e.text] : []))

  it('offers each folder of a group with several, and the group itself', () => {
    expect(texts(work)).toEqual([
      'Add folder to Work…',
      'Remove folder D:\\Repos\\Work…',
      'Remove folder D:\\Clones…',
      'Remove Work from Gitr…',
      'Edit groups in Settings',
    ])
  })

  it('offers only the group when it has one folder', () => {
    expect(texts(home)).toEqual(['Add folder to Home…', 'Remove Home from Gitr…', 'Edit groups in Settings'])
  })
})
