import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { FileDiff } from './types'
import type { StackEntry } from './components/DiffStack'

vi.mock('./nativeMenu', () => ({ showMenu: vi.fn(), copyText: vi.fn() }))

const diffOf = (word: string): FileDiff => ({
  binary: false,
  truncated: false,
  hunks: [
    {
      header: '@@ -1,2 +1,2 @@',
      oldStart: 1,
      newStart: 1,
      lines: [
        { kind: 'remove', oldNo: 1, newNo: null, text: `old ${word}` },
        { kind: 'add', oldNo: null, newNo: 1, text: `new ${word}` },
      ],
    },
  ],
})
vi.mock('./api', () => ({
  api: {
    fileDiff: vi.fn((_r: string, path: string) => Promise.resolve(diffOf(path))),
    fileDiffSyntax: vi.fn(() => Promise.resolve({ old: {}, new: {} })),
  },
  errorMessage: (e: unknown) => String(e),
}))
const { api } = await import('./api')
const { DiffStack } = await import('./components/DiffStack')
const { letterStatus } = await import('./lib/git')

const entry = (path: string, staged = false): StackEntry => ({
  key: (staged ? 's:' : 'u:') + path,
  source: { kind: 'worktree', path, origPath: null, staged, untracked: false },
  status: letterStatus('M'),
  lines: { added: 1, removed: 1 },
  group: staged ? 'Staged' : 'Unstaged',
})
const entries = [entry('src/a.ts'), entry('src/b.ts'), entry('c.ts', true)]

const mount = (selected: string | null = null, onSelect = vi.fn()) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DiffStack repo="D:/w/alpha" entries={entries} selected={selected} onSelect={onSelect} />
    </QueryClientProvider>,
  )

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

describe('all files in one scroll', () => {
  it('shows every file as a card with its own head and diff, under its list heading', async () => {
    mount()
    expect(screen.getByText('3 files')).toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: /^Diff of / }).map((c) => c.getAttribute('aria-label'))).toEqual([
      'Diff of src/a.ts',
      'Diff of src/b.ts',
      'Diff of c.ts',
    ])
    expect(await screen.findByText('new src/b.ts')).toBeInTheDocument()
    expect(screen.getByText('new c.ts')).toBeInTheDocument()
    expect(screen.getByText('Unstaged')).toBeInTheDocument()
    expect(screen.getByText('Staged')).toBeInTheDocument()
    expect(vi.mocked(api.fileDiff).mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['src/a.ts', false],
      ['src/b.ts', false],
      ['c.ts', true],
    ])
  })

  it('marks the selected file, and selects a file when its head is clicked', async () => {
    const onSelect = vi.fn()
    mount('u:src/b.ts', onSelect)
    const b = screen.getByRole('region', { name: 'Diff of src/b.ts' })
    expect(b).toHaveClass('active')
    fireEvent.click(within(screen.getByRole('region', { name: 'Diff of c.ts' })).getByText('c.ts'))
    expect(onSelect).toHaveBeenCalledWith('s:c.ts')
  })

  it('hides a file with its chevron, and shows it again', async () => {
    mount()
    await screen.findByText('new src/a.ts')
    fireEvent.click(screen.getByRole('button', { name: 'Hide src/a.ts' }))
    expect(screen.queryByText('new src/a.ts')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show src/a.ts' }))
    expect(await screen.findByText('new src/a.ts')).toBeInTheDocument()
  })

  it('finds across every file and steps from one file into the next', async () => {
    mount()
    await screen.findByText('new c.ts')
    fireEvent.click(screen.getByRole('button', { name: 'Find in diff' }))
    const input = await screen.findByRole('textbox', { name: 'Find in diff' })
    fireEvent.change(input, { target: { value: 'new' } })
    expect(await screen.findByText('1 of 3')).toBeInTheDocument()
    const current = () => document.querySelector('mark.find-hit.cur')?.closest('section')?.getAttribute('aria-label')
    expect(current()).toBe('Diff of src/a.ts')
    await act(async () => fireEvent.keyDown(input, { key: 'Enter' }))
    expect(screen.getByText('2 of 3')).toBeInTheDocument()
    expect(current()).toBe('Diff of src/b.ts')
    await act(async () => fireEvent.keyDown(input, { key: 'Enter', shiftKey: true }))
    await act(async () => fireEvent.keyDown(input, { key: 'Enter', shiftKey: true }))
    expect(current()).toBe('Diff of c.ts')
  })
})
