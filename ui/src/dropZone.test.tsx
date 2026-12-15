import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Config, FolderInfo } from './types'

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('./lib/confirm', async (orig) => ({ ...(await orig<typeof import('./lib/confirm')>()), ask: vi.fn() }))
// Each window event's handler, so a test can play a drag.
const handlers = new Map<string, (e: { payload: unknown }) => void>()
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn((event: string, fn: (e: { payload: unknown }) => void) => {
    handlers.set(event, fn)
    return Promise.resolve(() => handlers.delete(event))
  }),
}))
const folders: Record<string, FolderInfo> = {
  'C:/Users/me/Downloads': { kind: 'empty' },
  'C:/Users/me/notes.txt': { kind: 'notFolder' },
  'D:/Repos/Clients': { kind: 'repos', count: 2 },
}
vi.mock('./api', () => ({
  api: {
    inspectFolder: vi.fn((p: string) => Promise.resolve(folders[p])),
    saveConfig: vi.fn(() => Promise.resolve()),
    rescanRepos: vi.fn(() => Promise.resolve([])),
    refreshAll: vi.fn(() => Promise.resolve()),
  },
  errorMessage: (e: unknown) => String(e),
  errorDetail: () => null,
  asCmdError: () => null,
}))
const { api } = await import('./api')
const { DropZone } = await import('./components/DropZone')

const config = { groups: [{ id: 'w', name: 'Work', roots: ['D:/Repos/Work'] }], zoom: 100 } as unknown as Config

beforeEach(() => {
  const qc = new QueryClient()
  qc.setQueryData(['config'], config)
  qc.setQueryData(['repos'], [])
  render(
    <QueryClientProvider client={qc}>
      <DropZone />
    </QueryClientProvider>,
  )
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const fire = (event: string, payload: unknown) => act(async () => handlers.get(`tauri://${event}`)!({ payload }))

describe('dropping a folder on the window', () => {
  it('shows where it will go while dragging, and nothing once the drag leaves', async () => {
    await fire('drag-enter', { paths: ['D:/Repos/Clients'], position: { x: 10, y: 10 } })
    expect(screen.getByText('Drop to add the folder')).toBeInTheDocument()
    await fire('drag-leave', null)
    expect(screen.queryByText('Drop to add the folder')).toBeNull()
  })

  it('adds a folder of repositories as a group named after it', async () => {
    await fire('drag-drop', { paths: ['D:/Repos/Clients'], position: { x: 10, y: 10 } })
    const saved = vi.mocked(api.saveConfig).mock.calls[0][0]
    expect(saved.groups.map((g) => [g.name, g.roots])).toEqual([
      ['Work', ['D:/Repos/Work']],
      ['Clients', ['D:/Repos/Clients']],
    ])
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('refuses a folder with no git repository and says so, until dismissed', async () => {
    await fire('drag-drop', { paths: ['C:/Users/me/Downloads'], position: { x: 10, y: 10 } })
    expect(api.saveConfig).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog', { name: '“Downloads” isn’t a git repository' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('refuses a file, and counts the other refused items dropped with it', async () => {
    await fire('drag-drop', { paths: ['C:/Users/me/notes.txt', 'C:/Users/me/Downloads'], position: { x: 10, y: 10 } })
    expect(screen.getByRole('alertdialog', { name: '“notes.txt” is a file, not a folder' })).toHaveTextContent(
      '1 more item was left out too.',
    )
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})
