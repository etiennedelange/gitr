import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { DiffLine, FileDiff } from './types'

vi.mock('./nativeMenu', () => ({ showMenu: vi.fn(), copyText: vi.fn() }))
vi.mock('./api', () => ({
  api: { fileDiff: vi.fn(), fileDiffSyntax: vi.fn(), commitFileDiff: vi.fn(), commitFileDiffSyntax: vi.fn() },
  errorMessage: (e: unknown) => String(e),
}))
const { api } = await import('./api')
const { DiffView, changeRuns, diffItems } = await import('./components/DiffView')

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)
const worktree = { kind: 'worktree', path: 'a.cs', origPath: null, staged: false, untracked: false } as const

const context = (no: number): DiffLine => ({ kind: 'context', oldNo: no, newNo: no, text: `line ${no}` })
const remove = (no: number): DiffLine => ({ kind: 'remove', oldNo: no, newNo: null, text: `old ${no}` })
const add = (no: number): DiffLine => ({ kind: 'add', oldNo: null, newNo: no, text: `new ${no}` })
const diffOf = (lines: DiffLine[]): FileDiff => ({
  binary: false,
  truncated: false,
  hunks: [{ header: '@@ -1 +1 @@', oldStart: 1, newStart: 1, lines }],
})

describe('changeRuns', () => {
  const lines = [context(1), remove(2), remove(3), add(2), add(3), add(4), context(5), add(6)]

  it('puts removed lines on the left lane and added ones on the right, a run per stretch', () => {
    expect(changeRuns(diffItems(diffOf(lines), 'unified', false))).toEqual([
      { lane: 0, from: 1, to: 2 },
      { lane: 1, from: 3, to: 5 },
      { lane: 1, from: 7, to: 7 },
    ])
  })

  it('marks a modified split row on both lanes at once', () => {
    // Split pairs the two removed lines with the first two added ones; the third added stands alone.
    expect(changeRuns(diffItems(diffOf(lines), 'split', false))).toEqual([
      { lane: 0, from: 1, to: 2 },
      { lane: 1, from: 1, to: 3 },
      { lane: 1, from: 5, to: 5 },
    ])
  })

  it('skips hunk headers and gaps', () => {
    const items = diffItems({ ...diffOf([add(1)]), hunks: [diffOf([add(1)]).hunks[0], diffOf([add(9)]).hunks[0]] }, 'unified', true)
    // header, add, gap, header, add
    expect(changeRuns(items)).toEqual([
      { lane: 1, from: 1, to: 1 },
      { lane: 1, from: 4, to: 4 },
    ])
  })
})

// jsdom lays nothing out. Give the pane and the strip a height of 500px, the diff 1,000px of
// rows (20px each, so 50 rows), and every row its place in the scrolled content.
const ROW = 20
const tops = new WeakMap<Element, number>()
const saved = (['clientHeight', 'scrollHeight', 'scrollTop'] as const).map(
  (k) => [k, Object.getOwnPropertyDescriptor(Element.prototype, k)!] as const,
)
const savedRect = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect')!
const pane = () => document.querySelector<HTMLElement>('.diff-body')!

beforeAll(() => {
  Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, get: () => 500 })
  Object.defineProperty(Element.prototype, 'scrollHeight', { configurable: true, get: () => 1000 })
  Object.defineProperty(Element.prototype, 'scrollTop', {
    configurable: true,
    get(this: Element) {
      return tops.get(this) ?? 0
    },
    set(this: Element, v: number) {
      tops.set(this, v)
    },
  })
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const scrolled = document.querySelector('.diff-body')?.scrollTop ?? 0
    const i = this.getAttribute('data-index')
    const top = this.tagName === 'TABLE' ? -scrolled : i != null ? Number(i) * ROW - scrolled : 0
    const height = i != null ? ROW : 500
    return { top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect
  }
})
afterAll(() => {
  for (const [k, d] of saved) Object.defineProperty(Element.prototype, k, d)
  Object.defineProperty(Element.prototype, 'getBoundingClientRect', savedRect)
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

/** 50 lines: two removed at 10–11, three added at 12–14, the rest unchanged. */
const fifty = diffOf(
  Array.from({ length: 50 }, (_, i) => (i === 10 || i === 11 ? remove(i + 1) : i >= 12 && i <= 14 ? add(i + 1) : context(i + 1))),
)

const open = async () => {
  localStorage.setItem('diffExtent', 'full')
  vi.mocked(api.fileDiff).mockResolvedValue(fifty)
  vi.mocked(api.fileDiffSyntax).mockResolvedValue({ old: {}, new: {} })
  wrap(<DiffView repo="D:/w/a" source={worktree} />)
  await screen.findByText('line 1')
  return screen.getByTestId('diff-ruler')
}

describe('the overview strip', () => {
  it('marks where the changes are, at half scale', async () => {
    const ruler = await open()
    const marks = [...ruler.querySelectorAll<HTMLElement>('.ruler-mark')].map((m) => [m.className, m.style.top, m.style.height])
    // The strip (500px) stands for the whole diff (1,000px).
    expect(marks).toEqual([
      ['ruler-mark remove', '100px', '20px'],
      ['ruler-mark add', '120px', '30px'],
    ])
    expect(pane()).toHaveClass('ruled')
  })

  it('shows the part in view, and follows the pane as it scrolls', async () => {
    const ruler = await open()
    const box = () => ruler.querySelector<HTMLElement>('.ruler-view')!
    expect([box().style.top, box().style.height]).toEqual(['0px', '250px'])
    act(() => {
      pane().scrollTop = 300
      pane().dispatchEvent(new Event('scroll'))
    })
    expect(box().style.top).toBe('150px')
  })

  it('scrolls there when pressed below the box, and drags the box like a scrollbar thumb', async () => {
    const ruler = await open()
    const strip = ruler.querySelector('.ruler')!
    // The box is 250px and travels 250px for 500px of scrolling. Pressed at 300px, below it: the
    // box centres there, its top at 175px.
    fireEvent.pointerDown(strip, { button: 0, buttons: 1, clientY: 300, pointerId: 1 })
    expect(pane().scrollTop).toBe(350)
    fireEvent.pointerUp(strip, { pointerId: 1 })
    act(() => {
      pane().dispatchEvent(new Event('scroll'))
    })
    // Taken 10px into the box and moved 50px up: the pane moves 100px up, the grip stays put.
    fireEvent.pointerDown(strip, { button: 0, buttons: 1, clientY: 185, pointerId: 1 })
    expect(pane().scrollTop).toBe(350)
    fireEvent.pointerMove(strip, { buttons: 1, clientY: 135, pointerId: 1 })
    expect(pane().scrollTop).toBe(250)
    // Dragged past the end, it stops at the end.
    fireEvent.pointerMove(strip, { buttons: 1, clientY: 900, pointerId: 1 })
    expect(pane().scrollTop).toBe(500)
  })
})
