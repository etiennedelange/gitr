import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Layers, Search, WrapText, X } from 'lucide-react'
import { useLayout } from '../layout'
import { useVirtualizer } from '@tanstack/react-virtual'
import { api, errorMessage } from '../api'
import { dirName, fileName, toSplitRows } from '../lib/git'
import type { DiffLine, DiffSyntax, FileDiff, Span } from '../types'
import { diffMenu } from '../lib/menus'
import { copyText, showMenu } from '../nativeMenu'
import { plainInput } from '../lib/inputProps'
import { useDiffSpotlight } from '../experiments'
import { createWheelZoomAccumulator, DEFAULT_ZOOM, stepZoom, ZOOM_PRESETS } from '../lib/zoom'

export type Mode = 'unified' | 'split'
/** Only the changed hunks, or the whole file with its changes inline. */
export type Extent = 'hunks' | 'full'

export const SPLIT_MIN_WIDTH = 560
/** A diff with more rows than this draws only the rows in view: a whole file can have thousands,
 * and drawing them all took long enough to hold up its colours and every zoom step. */
export const VIRTUAL_MIN_ROWS = 400
/** A code line's height at the default font size (13px × 1.6); rows are measured once drawn. */
export const ROW_H = 21

const sign = { context: ' ', add: '+', remove: '-', nonewline: '\\' } as const

export function loadMode(): Mode {
  try {
    return localStorage.getItem('diffMode') === 'split' ? 'split' : 'unified'
  } catch {
    return 'unified'
  }
}

/** Long lines run off to the right (scroll) unless the user turned wrapping on. */
export function loadWrap(): boolean {
  try {
    return localStorage.getItem('diffWrap') === 'on'
  } catch {
    return false
  }
}

export function loadExtent(): Extent {
  try {
    return localStorage.getItem('diffExtent') === 'full' ? 'full' : 'hunks'
  } catch {
    return 'hunks'
  }
}

export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable; the choice then lasts until the view closes.
  }
}

function loadTextZoom(): number {
  try {
    const z = Number(localStorage.getItem('diffZoom'))
    return (ZOOM_PRESETS as readonly number[]).includes(z) ? z : DEFAULT_ZOOM
  } catch {
    return DEFAULT_ZOOM
  }
}

/**
 * Ctrl + wheel and Ctrl +/−/0 over the diff size its text alone, one zoom preset per step,
 * remembered across diffs. The app-wide zoom leaves wheel events inside `data-own-zoom` to this.
 */
export function useTextZoom(root: RefObject<HTMLDivElement | null>) {
  const [zoom, setZoom] = useState(loadTextZoom)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else remember('diffZoom', String(zoom))
  }, [zoom])
  useEffect(() => {
    const el = root.current
    if (!el) return
    const accumulate = createWheelZoomAccumulator()
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const dir = accumulate(e.deltaY, e.deltaMode)
      if (dir) setZoom((z) => stepZoom(z, dir))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [root])
  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.ctrlKey || e.altKey) return
    const k = e.key
    if (k === '=' || k === '+') setZoom(stepZoom(zoom, 1))
    else if (k === '-' || k === '_') setZoom(stepZoom(zoom, -1))
    else if (k === '0') setZoom(DEFAULT_ZOOM)
    else return
    e.preventDefault()
  }
  return { zoom, reset: () => setZoom(DEFAULT_ZOOM), onKeyDown }
}

/**
 * Clicking or arrowing quickly through files: a diff opened within this long of the previous one
 * waits until the selection rests, so the files passed over run no git.
 */
const SETTLE_MS = 150
let lastOpened = 0

function useSettled(): boolean {
  const [settled, setSettled] = useState(() => Date.now() - lastOpened >= SETTLE_MS)
  useEffect(() => {
    lastOpened = Date.now()
  }, [])
  useEffect(() => {
    if (settled) return
    const t = setTimeout(() => setSettled(true), SETTLE_MS)
    return () => clearTimeout(t)
  }, [settled])
  return settled
}

/** Where the diff comes from: the working tree (Changes) or a commit (History). */
export type DiffSource =
  | { kind: 'worktree'; path: string; origPath: string | null; staged: boolean; untracked: boolean }
  | { kind: 'commit'; sha: string; path: string; origPath: string | null }

export function DiffView({ repo, source, note, conflicted }: { repo: string; source: DiffSource; note?: string; conflicted?: boolean }) {
  const [mode, setMode] = useState<Mode>(loadMode)
  const [wrap, setWrap] = useState(loadWrap)
  const spotlight = useDiffSpotlight()
  const [extent, setExtent] = useState<Extent>(loadExtent)
  const full = extent === 'full'
  const settled = useSettled()
  // Commit diffs never change, so they stay cached; worktree diffs are invalidated on refresh.
  const diff = useQuery(
    source.kind === 'commit'
      ? {
          queryKey: ['commitDiff', repo, source.sha, source.path, extent],
          queryFn: () => api.commitFileDiff(repo, source.sha, source.path, source.origPath, full),
          staleTime: Infinity,
          enabled: settled,
        }
      : {
          queryKey: ['diff', repo, source.path, source.staged, extent],
          queryFn: () => api.fileDiff(repo, source.path, source.staged, source.untracked && !source.staged, full),
          enabled: settled,
        },
  )

  // Colours come separately: they take longer, so the diff shows first and they fill in.
  const hasLines = !!diff.data && !diff.data.binary && diff.data.hunks.length > 0
  const syntax = useQuery(
    source.kind === 'commit'
      ? {
          queryKey: ['commitDiff', repo, source.sha, source.path, extent, 'syntax'],
          queryFn: () => api.commitFileDiffSyntax(repo, source.sha, source.path, source.origPath, full),
          staleTime: Infinity,
          enabled: hasLines,
        }
      : {
          queryKey: ['diff', repo, source.path, source.staged, extent, 'syntax'],
          queryFn: () => api.fileDiffSyntax(repo, source.path, source.staged, source.untracked && !source.staged, full),
          enabled: hasLines,
        },
  )
  const colours = syntax.data

  // Two columns of code need room; in a narrow pane the diff shows unified instead.
  const root = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const el = root.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < SPLIT_MIN_WIDTH))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const shown: Mode = narrow ? 'unified' : mode
  const text = useTextZoom(root)
  const body = useRef<HTMLDivElement>(null)
  // The overview strip beside the diff; Rows draws into it, as it knows where each row is.
  const [rulerHost, setRulerHost] = useState<HTMLDivElement | null>(null)

  // Find in the diff. Ctrl+F opens it from anywhere in the view; Enter and Shift+Enter step through.
  const [find, setFind] = useState({ open: false, query: '', caseSensitive: false })
  const [current, setCurrent] = useState(0)
  const [count, setCount] = useState(0)
  const findInput = useRef<HTMLInputElement>(null)
  const openFind = () => {
    setFind((f) => ({ ...f, open: true }))
    // Already open: just take the focus back. Newly open: the input isn't drawn until the next render.
    setTimeout(() => {
      findInput.current?.focus()
      findInput.current?.select()
    }, 0)
  }
  const closeFind = () => {
    setFind((f) => ({ ...f, open: false }))
    body.current?.focus()
  }
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return
      // Views kept mounted but hidden (another tab) must not answer.
      if (!root.current || root.current.checkVisibility?.() === false) return
      e.preventDefault()
      openFind()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const step = (d: number) => setCurrent((c) => (count ? (c + d + count) % count : 0))
  const path = source.path
  useEffect(() => setCurrent(0), [path])

  const changeMode = (m: Mode) => {
    remember('diffMode', m)
    setMode(m)
  }
  const toggleWrap = () => {
    remember('diffWrap', wrap ? 'off' : 'on')
    setWrap(!wrap)
  }
  const changeExtent = (e: Extent) => {
    remember('diffExtent', e)
    setExtent(e)
  }

  return (
    <div
      className={spotlight ? 'diff spotlight' : 'diff'}
      ref={root}
      data-own-zoom
      style={text.zoom === DEFAULT_ZOOM ? undefined : ({ '--diff-zoom': text.zoom / 100 } as CSSProperties)}
      onKeyDown={text.onKeyDown}
    >
      <div className="diff-head">
        <span className="diff-path ellipsis selectable" title={source.origPath ? `${source.origPath} → ${source.path}` : source.path}>
          {source.origPath ? <span className="diff-dir">{source.origPath} → </span> : null}
          {dirName(source.path) ? <span className="diff-dir">{dirName(source.path)}/</span> : null}
          <span className="diff-file">{fileName(source.path)}</span>
        </span>
        {note && <span className="diff-note">{note}</span>}
        <div className="spacer" />
        <DiffControls
          findOpen={find.open}
          onFind={() => (find.open ? closeFind() : openFind())}
          wrap={wrap}
          onWrap={toggleWrap}
          zoom={text.zoom}
          onZoomReset={text.reset}
          extent={extent}
          onExtent={changeExtent}
          mode={shown}
          narrow={narrow}
          onMode={changeMode}
        />
      </div>
      {find.open && (
        <FindBar
          input={findInput}
          query={find.query}
          caseSensitive={find.caseSensitive}
          onQuery={(query) => {
            setFind({ ...find, query })
            setCurrent(0)
          }}
          onCase={() => {
            setFind({ ...find, caseSensitive: !find.caseSensitive })
            setCurrent(0)
          }}
          current={current}
          count={count}
          onStep={step}
          onClose={closeFind}
        />
      )}
      <div className="diff-frame">
        <div
          // Split without wrapping scrolls each half on its own, so the pane never scrolls sideways.
          // With the overview strip beside it, the strip is the pane's scrollbar (as in an editor).
          className={`diff-body${shown === 'split' && !wrap ? ' halves' : ''}${hasLines ? ' ruled' : ''}`}
          ref={body}
          role="region"
          tabIndex={0}
          data-pane
          aria-label={`Diff of ${source.path}`}
          onContextMenu={(e) => {
            e.preventDefault()
            const text = window.getSelection()?.toString() ?? ''
            void showMenu(diffMenu({ hasSelection: !!text }, { copy: () => void copyText(text) }))
          }}
        >
          {(diff.isLoading || (!settled && !diff.data)) && (
            <div className="empty loading" role="status">
              Loading
            </div>
          )}
          {diff.isError && <div className="banner error selectable">{errorMessage(diff.error)}</div>}
          {diff.data?.binary && <div className="empty">Binary file</div>}
          {diff.data && !diff.data.binary && !diff.data.hunks.length && (
            <div className="empty">
              {conflicted
                ? 'Git has no diff to show for this file while it is conflicted. Open it in your editor to resolve the conflict markers.'
                : 'No textual changes'}
            </div>
          )}
          {hasLines && (
            <Rows
              key={shown}
              diff={diff.data}
              mode={shown}
              wrap={wrap}
              syntax={colours}
              header={!full}
              body={body}
              zoom={text.zoom}
              find={find.open ? { query: find.query, caseSensitive: find.caseSensitive, current } : null}
              onCount={setCount}
              rulerHost={rulerHost}
            />
          )}
          {diff.data?.truncated && <div className="banner">Diff truncated: the file is too large to show completely.</div>}
        </div>
        {hasLines && <div className="diff-ruler" ref={setRulerHost} data-testid="diff-ruler" />}
      </div>
    </div>
  )
}

/** The diff's tools: find, wrap, text size, Hunks / Full file, Unified / Split, and all files / one file. */
export function DiffControls(p: {
  findOpen: boolean
  onFind: () => void
  wrap: boolean
  onWrap: () => void
  zoom: number
  onZoomReset: () => void
  extent: Extent
  onExtent: (e: Extent) => void
  mode: Mode
  narrow: boolean
  onMode: (m: Mode) => void
}) {
  const full = p.extent === 'full'
  const stacked = useLayout((s) => s.diffLayout) === 'stack'
  const setDiffLayout = useLayout((s) => s.setDiffLayout)
  return (
    <>
      <button
        className="icon"
        title="Find in diff (Ctrl+F)"
        aria-label="Find in diff"
        aria-keyshortcuts="Control+F"
        aria-pressed={p.findOpen}
        onClick={p.onFind}
      >
        <Search className="ico" aria-hidden />
      </button>
      <button
        className="icon"
        title={p.wrap ? 'Long lines wrap. Click to scroll sideways instead.' : 'Long lines scroll sideways. Click to wrap them.'}
        aria-label="Wrap long lines"
        aria-pressed={p.wrap}
        onClick={p.onWrap}
      >
        <WrapText className="ico" aria-hidden />
      </button>
      <button
        className="icon"
        title={
          stacked
            ? 'All files in one scroll. Click to show one file at a time.'
            : 'One file at a time. Click to show all files in one scroll.'
        }
        aria-label="Show all files in one scroll"
        aria-pressed={stacked}
        onClick={() => setDiffLayout(stacked ? 'single' : 'stack')}
      >
        <Layers className="ico" aria-hidden />
      </button>
      {p.zoom !== DEFAULT_ZOOM && (
        <button className="diff-zoom-level" title="Diff text size (Ctrl + scroll). Click to reset." onClick={p.onZoomReset}>
          {p.zoom}%
        </button>
      )}
      <div className="segmented" role="group" aria-label="Diff extent">
        <button className={full ? '' : 'on'} aria-pressed={!full} onClick={() => p.onExtent('hunks')}>
          Hunks
        </button>
        <button className={full ? 'on' : ''} aria-pressed={full} onClick={() => p.onExtent('full')}>
          Full file
        </button>
      </div>
      <div className="segmented" role="group" aria-label="Diff layout">
        <button className={p.mode === 'unified' ? 'on' : ''} onClick={() => p.onMode('unified')}>
          Unified
        </button>
        <button
          className={p.mode === 'split' ? 'on' : ''}
          disabled={p.narrow}
          title={p.narrow ? 'Too narrow for a side-by-side diff' : undefined}
          onClick={() => p.onMode('split')}
        >
          Split
        </button>
      </div>
    </>
  )
}

/** The find bar under the diff's head: Enter and Shift+Enter step through, Esc closes. */
export function FindBar(p: {
  input: RefObject<HTMLInputElement | null>
  query: string
  caseSensitive: boolean
  onQuery: (q: string) => void
  onCase: () => void
  current: number
  count: number
  onStep: (d: number) => void
  onClose: () => void
}) {
  return (
    <div className="diff-find" role="search">
      <span className="search-field">
        <Search className="ico" aria-hidden />
        <input
          {...plainInput}
          ref={p.input}
          placeholder="Find in diff…"
          aria-label="Find in diff"
          value={p.query}
          onChange={(e) => p.onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              p.onStep(e.shiftKey ? -1 : 1)
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              p.onClose()
            }
          }}
        />
      </span>
      <button
        className={p.caseSensitive ? 'find-case on' : 'find-case'}
        title="Match case"
        aria-label="Match case"
        aria-pressed={p.caseSensitive}
        onClick={p.onCase}
      >
        Aa
      </button>
      <span className="find-count" role="status" aria-live="polite">
        {p.query && (p.count ? `${p.current + 1} of ${p.count >= MAX_MATCHES ? `${MAX_MATCHES}+` : p.count}` : 'No results')}
      </span>
      <button
        className="icon small"
        title="Previous (Shift+Enter)"
        aria-label="Previous match"
        disabled={!p.count}
        onClick={() => p.onStep(-1)}
      >
        <ChevronUp className="ico" aria-hidden />
      </button>
      <button className="icon small" title="Next (Enter)" aria-label="Next match" disabled={!p.count} onClick={() => p.onStep(1)}>
        <ChevronDown className="ico" aria-hidden />
      </button>
      <div className="spacer" />
      <button className="icon small" title="Close (Esc)" aria-label="Close find" onClick={p.onClose}>
        <X className="ico" aria-hidden />
      </button>
    </div>
  )
}

/** A line's colours: removed lines from the old file, the rest from the new one. */
function spansOf(line: DiffLine | null, syntax: DiffSyntax | undefined): Span[] | undefined {
  if (!line || !syntax) return undefined
  if (line.kind === 'remove') return line.oldNo == null ? undefined : syntax.old[line.oldNo]
  if (line.kind === 'nonewline') return undefined
  return line.newNo == null ? undefined : syntax.new[line.newNo]
}

/** A found piece of a line, `current` for the one the next/previous buttons are on. */
interface Mark {
  start: number
  end: number
  current: boolean
}

/** A line's text with its coloured pieces, and the found pieces marked. */
function Code({ text, spans, marks }: { text: string; spans: Span[] | undefined; marks?: Mark[] }) {
  // The text as runs of one colour each.
  const runs: { start: number; end: number; token: string | null }[] = []
  let at = 0
  for (const [start, end, token] of spans ?? []) {
    // Colours from before a refresh can be for older text; past the text's end they are dropped.
    if (start < at || end > text.length) break
    if (start > at) runs.push({ start: at, end: start, token: null })
    runs.push({ start, end, token })
    at = end
  }
  runs.push({ start: at, end: text.length, token: null })
  if (!marks?.length && runs.length === 1) return <>{text}</>

  const out: ReactNode[] = []
  for (const run of runs) {
    const piece = (from: number, to: number, mark?: Mark) => {
      if (from >= to) return
      let node: ReactNode = text.slice(from, to)
      if (mark) node = <mark className={mark.current ? 'find-hit cur' : 'find-hit'}>{node}</mark>
      if (run.token) node = <span className={`tk-${run.token}`}>{node}</span>
      out.push(<Fragment key={`${run.start}:${from}`}>{node}</Fragment>)
    }
    let cursor = run.start
    for (const m of marks ?? []) {
      if (m.end <= run.start || m.start >= run.end) continue
      const from = Math.max(m.start, run.start)
      const to = Math.min(m.end, run.end)
      piece(cursor, from)
      piece(from, to, m)
      cursor = to
    }
    piece(cursor, run.end)
  }
  return <>{out}</>
}

/** One row of the diff table. Hunks after the first start with a gap, then their header. */
type Item =
  | { kind: 'gap' }
  | { kind: 'header'; text: string; first: boolean }
  | { kind: 'line'; line: DiffLine }
  | { kind: 'pair'; left: DiffLine | null; right: DiffLine | null }

/** `header` is off for a full-file diff: its one hunk is the whole file, so the header says nothing. */
export function diffItems(diff: FileDiff, mode: Mode, header: boolean): Item[] {
  const items: Item[] = []
  diff.hunks.forEach((h, i) => {
    if (header) {
      if (i > 0) items.push({ kind: 'gap' })
      items.push({ kind: 'header', text: h.header, first: i === 0 })
    }
    if (mode === 'unified') for (const line of h.lines) items.push({ kind: 'line', line })
    else for (const r of toSplitRows(h)) items.push({ kind: 'pair', left: r.left, right: r.right })
  })
  return items
}

/** Most matches kept: a pattern like "e" in a huge file would otherwise mark every line. */
export const MAX_MATCHES = 2000

/** One place the search text was found: the row, which side of it (0, or 1 for a split's right), and where. */
export interface Match {
  item: number
  slot: number
  start: number
  end: number
}

const itemTexts = (item: Item): (string | null)[] =>
  item.kind === 'line' ? [item.line.text] : item.kind === 'pair' ? [item.left?.text ?? null, item.right?.text ?? null] : []

/** Every place `query` appears in the code of the rows, in reading order. Headers aren't searched. */
export function findMatches(items: Item[], query: string, caseSensitive: boolean): Match[] {
  if (!query) return []
  const needle = caseSensitive ? query : query.toLowerCase()
  const out: Match[] = []
  for (let item = 0; item < items.length; item++) {
    const texts = itemTexts(items[item])
    for (let slot = 0; slot < texts.length; slot++) {
      const text = texts[slot]
      if (text == null) continue
      const hay = caseSensitive ? text : text.toLowerCase()
      for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) {
        out.push({ item, slot, start: i, end: i + needle.length })
        if (out.length >= MAX_MATCHES) return out
      }
    }
  }
  return out
}

/** The widest line, counting a tab as up to 8 columns (the default tab size). */
/** The columns a line takes when drawn: a tab runs to the next multiple of 8. */
export function textCols(text: string): number {
  let cols = 0
  for (const ch of text) cols = ch === '\t' ? cols + 8 - (cols % 8) : cols + 1
  return cols
}

export function widestLine(diff: FileDiff): string {
  let best = ''
  let bestCols = -1
  for (const h of diff.hunks)
    for (const l of h.lines) {
      if (l.text.length * 8 <= bestCols) continue
      const cols = textCols(l.text)
      if (cols > bestCols) [best, bestCols] = [l.text, cols]
    }
  return best
}

/**
 * The diff as one table. A long one draws only the rows in view (plus a margin), with spacer rows
 * standing in for the rest; a hidden row holding the widest line and the largest line numbers
 * keeps the columns as wide as if every row were drawn.
 */
export function Rows({
  diff,
  mode,
  wrap,
  syntax,
  header,
  body,
  zoom,
  find,
  onCount,
  rulerHost,
  flat = false,
}: {
  diff: FileDiff
  mode: Mode
  wrap: boolean
  syntax: DiffSyntax | undefined
  header: boolean
  body: RefObject<HTMLDivElement | null>
  /** The diff's text zoom in percent: rows not yet drawn are estimated at that size. */
  zoom: number
  /** What to mark, or null while the find bar is closed. */
  find: { query: string; caseSensitive: boolean; current: number } | null
  onCount: (n: number) => void
  /** Where to draw the overview strip, or null when there is none. */
  rulerHost: HTMLDivElement | null
  /** Draw every row: the diff is one of several in a shared scrolling pane. */
  flat?: boolean
}) {
  const items = useMemo(() => diffItems(diff, mode, header), [diff, mode, header])
  const query = find?.query ?? ''
  const caseSensitive = find?.caseSensitive ?? false
  const matches = useMemo(() => findMatches(items, query, caseSensitive), [items, query, caseSensitive])
  const current = find?.current ?? -1
  const marks = useMemo(() => {
    const by = new Map<string, Mark[]>()
    matches.forEach((m, i) => {
      const key = `${m.item}:${m.slot}`
      by.set(key, [...(by.get(key) ?? []), { start: m.start, end: m.end, current: i === current }])
    })
    return by
  }, [matches, current])
  useEffect(() => onCount(matches.length), [matches, onCount])
  const virtual = !flat && items.length > VIRTUAL_MIN_ROWS
  const table = useRef<HTMLTableElement>(null)
  const rowH = (ROW_H * zoom) / 100
  const rows = useVirtualizer({
    count: items.length,
    getScrollElement: () => body.current,
    estimateSize: (i) => (items[i].kind === 'gap' ? 13 : rowH),
    // A hidden pane measures every row as 0 high, which would draw all of them.
    measureElement: (el) => el.getBoundingClientRect().height || rowH,
    overscan: 30,
    // The first screen of rows is drawn at once, before the pane has been measured.
    initialRect: { width: 0, height: 1200 },
    enabled: virtual,
  })
  // A new text size makes every row taller or shorter: drop the old measurements.
  useEffect(() => {
    rows.measure?.()
  }, [rows, zoom])
  // Bring the current match into view; a long diff draws only the rows in view, so scroll by row.
  useEffect(() => {
    const m = matches[current]
    if (!m) return
    if (virtual) rows.scrollToIndex(m.item, { align: 'center' })
    else table.current?.querySelector(`tr[data-index="${m.item}"]`)?.scrollIntoView?.({ block: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, current])
  const cols = mode === 'unified' ? 3 : 4
  const draw = (item: Item, key: number, measure?: boolean) => {
    const ref = measure ? rows.measureElement : undefined
    switch (item.kind) {
      case 'gap':
        return (
          <tr key={key} ref={ref} data-index={key} className="hunk-gap" aria-hidden="true">
            <td colSpan={cols} />
          </tr>
        )
      case 'header':
        return (
          <tr key={key} ref={ref} data-index={key} className={item.first ? 'hunk-header first' : 'hunk-header'}>
            <td colSpan={cols}>{item.text}</td>
          </tr>
        )
      case 'line':
        return (
          <tr key={key} ref={ref} data-index={key} className={item.line.kind}>
            <td className="ln">{item.line.oldNo ?? ''}</td>
            <td className="ln">{item.line.newNo ?? ''}</td>
            <td className="code selectable">
              <span className="sign">{sign[item.line.kind]}</span>
              <Code text={item.line.text} spans={spansOf(item.line, syntax)} marks={marks.get(`${key}:0`)} />
            </td>
          </tr>
        )
      case 'pair':
        return (
          <tr key={key} ref={ref} data-index={key}>
            <Side side={0} line={item.left} no={item.left?.oldNo} syntax={syntax} marks={marks.get(`${key}:0`)} />
            <Side side={1} line={item.right} no={item.right?.newNo} syntax={syntax} marks={marks.get(`${key}:1`)} />
          </tr>
        )
    }
  }

  let drawn: ReactNode
  if (!virtual) {
    drawn = items.map((it, i) => draw(it, i))
  } else {
    const shown = rows.getVirtualItems()
    const before = shown[0]?.start ?? 0
    const after = rows.getTotalSize() - (shown.at(-1)?.end ?? 0)
    drawn = (
      <>
        {mode === 'unified' && !wrap && <Sizer diff={diff} />}
        {before > 0 && <Spacer height={before} cols={cols} />}
        {shown.map((v) => draw(items[v.index], v.index, true))}
        {after > 0 && <Spacer height={after} cols={cols} />}
      </>
    )
  }

  // Split without wrapping: each half has its own sideways scrollbar; the two move together.
  const scroll = mode === 'split' && !wrap
  const bars = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)]
  const sideCols = useMemo(() => (scroll ? sideWidths(diff) : [0, 0]), [diff, scroll])
  useSideScroll(scroll, table, bars, body)
  // The current match may be off to the side: bring its half round to it.
  useEffect(() => {
    if (!scroll || !matches[current]) return
    let tries = 0
    let frame = 0
    const reveal = () => {
      const hit = table.current?.querySelector<HTMLElement>('mark.find-hit.cur')
      const text = hit?.closest<HTMLElement>('.side-text')
      const cell = hit?.closest<HTMLElement>('td')
      const bar = bars[Number(cell?.dataset.side ?? 0)].current
      if (!hit || !text || !cell || !bar) {
        if (++tries < 5) frame = requestAnimationFrame(reveal)
        return
      }
      const from = hit.getBoundingClientRect().left - text.getBoundingClientRect().left
      const view = bar.clientWidth
      if (from < bar.scrollLeft || from + hit.offsetWidth > bar.scrollLeft + view) bar.scrollLeft = Math.max(0, from - view / 2)
    }
    frame = requestAnimationFrame(reveal)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, current, scroll])

  const runs = useMemo(() => changeRuns(items), [items])
  // Where each row is, in the pane's scrolled content: a long diff knows rows it hasn't drawn from
  // the virtualizer's measurements (estimates until drawn), a short one reads its rows.
  const span = (): ((i: number) => [number, number] | null) | null => {
    const pane = body.current
    const t = table.current
    if (!pane || !t) return null
    const origin = pane.getBoundingClientRect().top - pane.scrollTop
    if (virtual) {
      const top = t.getBoundingClientRect().top - origin
      const cache = rows.measurementsCache
      return (i) => (cache?.[i] ? [top + cache[i].start, top + cache[i].end] : null)
    }
    const trs = new Map<number, HTMLElement>()
    for (const tr of t.querySelectorAll<HTMLElement>('tr[data-index]')) trs.set(Number(tr.dataset.index), tr)
    return (i) => {
      const r = trs.get(i)?.getBoundingClientRect()
      return r ? [r.top - origin, r.bottom - origin] : null
    }
  }
  const ruler = rulerHost && (
    <Ruler host={rulerHost} body={body} table={table} runs={runs} span={span} total={virtual ? rows.getTotalSize() : 0} />
  )

  return mode === 'unified' ? (
    <>
      <table ref={table} className={wrap ? 'hunk unified wrap' : 'hunk unified'}>
        <tbody>{drawn}</tbody>
      </table>
      {ruler}
    </>
  ) : (
    <>
      {/* Fixed column widths, so both sides get half whatever their lines are. */}
      {ruler}
      <table ref={table} className={wrap ? 'hunk split wrap' : 'hunk split side-scroll'}>
        <colgroup>
          <col className="ln-col" />
          <col />
          <col className="ln-col" />
          <col />
        </colgroup>
        <tbody>{drawn}</tbody>
      </table>
      {scroll && (
        <div className="split-scroll">
          {sideCols.map((cols, i) => (
            <Fragment key={i}>
              <div />
              <div className="split-scrollbar" ref={bars[i]} aria-hidden="true" data-testid={`split-scrollbar-${i ? 'right' : 'left'}`}>
                <div style={{ width: `calc(${cols}ch + 24px * var(--diff-zoom, 1) + var(--s4))` }} />
              </div>
            </Fragment>
          ))}
        </div>
      )}
    </>
  )
}

/** The widest line on each side of a split diff, in columns: old lines left, new lines right. */
export function sideWidths(diff: FileDiff): [number, number] {
  const w: [number, number] = [0, 0]
  for (const h of diff.hunks)
    for (const l of h.lines) {
      const cols = textCols(l.text)
      if (l.kind !== 'add') w[0] = Math.max(w[0], cols)
      if (l.kind !== 'remove') w[1] = Math.max(w[1], cols)
    }
  return w
}

/**
 * Sideways scrolling for the two halves of a split diff. The halves share one position: a
 * sideways wheel or trackpad swipe (or Shift + wheel), Left/Right on the focused pane, and
 * dragging either half's scrollbar all move both. A half whose lines end sooner stops at its end.
 */
function useSideScroll(
  on: boolean,
  table: RefObject<HTMLTableElement | null>,
  bars: RefObject<HTMLDivElement | null>[],
  body: RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    const el = table.current
    const pane = body.current
    if (!on || !el || !pane) return
    // The position we last gave each bar, so the scroll event that echoes it back isn't taken
    // for the user dragging that bar.
    const given = [-1, -1]
    const shift = (i: number) => {
      const bar = bars[i].current
      if (bar) el.style.setProperty(`--sx-${i}`, `${-bar.scrollLeft}px`)
    }
    const put = (i: number, x: number) => {
      const bar = bars[i].current
      if (!bar) return
      bar.scrollLeft = x
      given[i] = bar.scrollLeft
      shift(i)
    }
    const by = (dx: number) => {
      const x = Math.max(0, ...bars.map((b) => b.current?.scrollLeft ?? 0)) + dx
      put(0, Math.max(0, x))
      put(1, Math.max(0, x))
    }
    const onBar = [0, 1].map((i) => () => {
      const bar = bars[i].current
      if (!bar) return
      shift(i)
      if (bar.scrollLeft === given[i]) return
      given[i] = bar.scrollLeft
      put(1 - i, bar.scrollLeft)
    })
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return
      const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0)
      if (!dx || Math.abs(e.deltaY) > Math.abs(dx) * 2) return
      e.preventDefault()
      by(dx)
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.target !== pane || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      e.preventDefault()
      by(e.key === 'ArrowLeft' ? -40 : 40)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    pane.addEventListener('keydown', onKey)
    bars.forEach((b, i) => b.current?.addEventListener('scroll', onBar[i]))
    return () => {
      el.removeEventListener('wheel', onWheel)
      pane.removeEventListener('keydown', onKey)
      bars.forEach((b, i) => b.current?.removeEventListener('scroll', onBar[i]))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on])
}

function Spacer({ height, cols }: { height: number; cols: number }) {
  return (
    <tr className="spacer" aria-hidden="true">
      <td colSpan={cols} style={{ height }} />
    </tr>
  )
}

/** A row of no height that sizes the columns for rows that aren't drawn. */
function Sizer({ diff }: { diff: FileDiff }) {
  const { text, oldNo, newNo } = useMemo(() => {
    let oldNo = 0
    let newNo = 0
    for (const h of diff.hunks)
      for (const l of h.lines) {
        oldNo = Math.max(oldNo, l.oldNo ?? 0)
        newNo = Math.max(newNo, l.newNo ?? 0)
      }
    return { text: widestLine(diff), oldNo, newNo }
  }, [diff])
  return (
    <tr className="sizer" aria-hidden="true">
      <td className="ln">{oldNo || ''}</td>
      <td className="ln">{newNo || ''}</td>
      <td className="code">
        <span className="sign"> </span>
        {text}
      </td>
    </tr>
  )
}

function Side({
  side,
  line,
  no,
  syntax,
  marks,
}: {
  side: 0 | 1
  line: DiffLine | null
  no: number | null | undefined
  syntax: DiffSyntax | undefined
  marks?: Mark[]
}) {
  return (
    <>
      <td className={`ln ${line?.kind ?? 'empty'}`}>{no ?? ''}</td>
      <td className={`code selectable ${line?.kind ?? 'empty'}`} data-side={side}>
        {line && line.kind !== 'context' && <span className="sign">{sign[line.kind]}</span>}
        <span className="side-clip">
          <span className="side-text">
            <Code text={line?.text ?? ''} spans={spansOf(line, syntax)} marks={marks} />
          </span>
        </span>
      </td>
    </>
  )
}

/** A stretch of changed rows on one lane of the overview strip: 0 for removed lines, 1 for added. */
export interface Run {
  lane: 0 | 1
  from: number
  to: number
}

/**
 * The changed rows, as runs of neighbouring rows per lane, in row order. A split row can change
 * on both sides at once (a modified line), so it can be in a run on each lane.
 */
export function changeRuns(items: Item[]): Run[] {
  const out: Run[] = []
  const open: (Run | null)[] = [null, null]
  items.forEach((item, i) => {
    const lanes: [boolean, boolean] =
      item.kind === 'line'
        ? [item.line.kind === 'remove', item.line.kind === 'add']
        : item.kind === 'pair'
          ? [item.left?.kind === 'remove', item.right?.kind === 'add']
          : [false, false]
    for (const lane of [0, 1] as const) {
      const run = open[lane]
      if (!lanes[lane]) open[lane] = null
      else if (run && run.to === i - 1) run.to = i
      else out.push((open[lane] = { lane, from: i, to: i }))
    }
  })
  return out
}

/** The thinnest a mark is drawn, so a one-line change in a long file still shows. */
const MARK_MIN = 2
/** The shortest the box for the part in view gets, so it can still be taken hold of. */
const THUMB_MIN = 20

/**
 * The overview strip: where the changes are in the whole diff, removed lines in the left lane and
 * added ones in the right, with a box for the part in view. It is also the pane's vertical
 * scrollbar: drag the box, or press elsewhere to go there. It is the pane's height and stands for
 * its whole scrolled length.
 */
function Ruler({
  host,
  body,
  table,
  runs,
  span,
  total,
}: {
  host: HTMLDivElement
  body: RefObject<HTMLDivElement | null>
  table: RefObject<HTMLTableElement | null>
  runs: Run[]
  span: () => ((i: number) => [number, number] | null) | null
  /** A long diff's estimated height: it changes as rows are measured, which moves the marks. */
  total: number
}) {
  const [marks, setMarks] = useState<{ lane: 0 | 1; top: number; height: number }[]>([])
  const [view, setView] = useState<{ top: number; height: number } | null>(null)
  // Bumped when the pane, the table or the strip changes size (wrapping, zoom, a resized window).
  const [resized, setResized] = useState(0)
  useEffect(() => {
    const pane = body.current
    if (!pane || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setResized((n) => n + 1))
    for (const el of [pane, table.current, host]) if (el) ro.observe(el)
    return () => ro.disconnect()
  }, [body, table, host])

  // The scale: the strip's height over the pane's scrolled length.
  const scale = () => {
    const pane = body.current
    if (!pane) return 0
    const length = Math.max(pane.scrollHeight, pane.clientHeight)
    return length && host.clientHeight ? host.clientHeight / length : 0
  }
  // The box, as a scrollbar's thumb: never shorter than THUMB_MIN, and travelling the strip's
  // height less its own as the pane scrolls from top to bottom.
  const thumb = () => {
    const pane = body.current
    const k = scale()
    if (!pane || !k || pane.scrollHeight <= pane.clientHeight + 1) return null
    const height = Math.max(pane.clientHeight * k, THUMB_MIN)
    return { pane, height, travel: host.clientHeight - height, range: pane.scrollHeight - pane.clientHeight }
  }
  const showView = () => {
    const t = thumb()
    setView(t && { top: (t.pane.scrollTop / t.range) * t.travel, height: t.height })
  }

  useLayoutEffect(() => {
    const at = span()
    const k = scale()
    const out: { lane: 0 | 1; top: number; height: number }[] = []
    const last: ({ lane: 0 | 1; top: number; height: number } | null)[] = [null, null]
    if (at && k)
      for (const run of runs) {
        const a = at(run.from)
        const b = at(run.to)
        if (!a || !b) continue
        const top = a[0] * k
        const height = Math.max((b[1] - a[0]) * k, MARK_MIN)
        // Marks that touch on the strip become one, so a big diff draws a few hundred at most.
        const prev = last[run.lane]
        if (prev && top <= prev.top + prev.height + 0.5) prev.height = Math.max(prev.height, top + height - prev.top)
        else out.push((last[run.lane] = { lane: run.lane, top, height }))
      }
    setMarks(out)
    showView()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, total, resized])

  useEffect(() => {
    const pane = body.current
    if (!pane) return
    pane.addEventListener('scroll', showView, { passive: true })
    return () => pane.removeEventListener('scroll', showView)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, host])

  // Where on the box the pointer took hold of it, so a drag moves the box as a scrollbar's thumb
  // moves; a press outside the box centres it on that point first, then drags from there.
  const grip = useRef(0)
  const press = (clientY: number) => {
    const t = thumb()
    if (!t) return
    const y = clientY - host.getBoundingClientRect().top
    const top = (t.pane.scrollTop / t.range) * t.travel
    if (y >= top && y <= top + t.height) grip.current = y - top
    else {
      grip.current = t.height / 2
      drag(clientY)
    }
  }
  const drag = (clientY: number) => {
    const t = thumb()
    if (!t || t.travel <= 0) return
    const y = clientY - host.getBoundingClientRect().top - grip.current
    t.pane.scrollTop = Math.max(0, Math.min(t.range, (y / t.travel) * t.range))
  }

  return createPortal(
    <div
      className="ruler"
      aria-hidden="true"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture?.(e.pointerId)
        press(e.clientY)
      }}
      onPointerMove={(e) => {
        if (e.buttons & 1) drag(e.clientY)
      }}
    >
      {view && <div className="ruler-view" style={{ top: view.top, height: view.height }} />}
      {marks.map((m, i) => (
        <div key={i} className={m.lane ? 'ruler-mark add' : 'ruler-mark remove'} style={{ top: m.top, height: m.height }} />
      ))}
    </div>,
    host,
  )
}
