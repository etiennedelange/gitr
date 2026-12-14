import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { api, errorMessage } from '../api'
import { dirName, fileName, type FileStatus } from '../lib/git'
import { diffMenu } from '../lib/menus'
import { copyText, showMenu } from '../nativeMenu'
import { DEFAULT_ZOOM } from '../lib/zoom'
import { useDiffSpotlight } from '../experiments'
import {
  DiffControls,
  FindBar,
  ROW_H,
  Rows,
  SPLIT_MIN_WIDTH,
  diffItems,
  loadExtent,
  loadMode,
  loadWrap,
  remember,
  useTextZoom,
  type DiffSource,
  type Extent,
  type Mode,
} from './DiffView'

/** One file in the stack. */
export interface StackEntry {
  /** Unique within the stack, e.g. "u:src/app.ts" for an unstaged file. */
  key: string
  source: DiffSource
  status: FileStatus
  /** Added and removed lines, when known: shown in the card's head, and used to size it before it loads. */
  lines?: { added: number; removed: number } | null
  /** A heading drawn above the first card of each run of entries with the same group. */
  group?: string
}

/** A diff with more rows than this waits behind a button, so one huge file doesn't stall the rest. */
export const LARGE_ROWS = 1500
/** With Find open, at most this many files load to be searched. */
const FIND_MAX_FILES = 300
/** How far outside the pane a card starts loading its diff. */
const LOAD_MARGIN = '800px 0px'
/** Without IntersectionObserver (tests, old engines) every card loads at once. */
const LAZY = typeof IntersectionObserver !== 'undefined'
/** A card whose top is within this of the pane's top counts as the one being read. */
const READ_LINE = 56

/**
 * Every changed file's diff in one scrolling pane, each as a card with its own head, as in a
 * code review. Selecting a file elsewhere scrolls to its card; scrolling selects the card at the
 * top. Diffs load as their cards come near the view.
 */
export function DiffStack({
  repo,
  entries,
  selected,
  onSelect,
  note,
}: {
  repo: string
  entries: StackEntry[]
  selected: string | null
  onSelect: (key: string) => void
  note?: string
}) {
  const [mode, setMode] = useState<Mode>(loadMode)
  const [wrap, setWrap] = useState(loadWrap)
  const [extent, setExtent] = useState<Extent>(loadExtent)
  const root = useRef<HTMLDivElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const text = useTextZoom(root)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const el = root.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < SPLIT_MIN_WIDTH))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const shown: Mode = narrow ? 'unified' : mode
  const spotlight = useDiffSpotlight()

  // Cards that came near the view load their diff, and keep it.
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set())
  const observer = useRef<IntersectionObserver | null>(null)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (list) => {
        const near = list.filter((e) => e.isIntersecting).map((e) => (e.target as HTMLElement).dataset.card!)
        if (near.length) setSeen((s) => (near.every((k) => s.has(k)) ? s : new Set([...s, ...near])))
      },
      { root: pane.current, rootMargin: LOAD_MARGIN },
    )
    observer.current = io
    for (const el of pane.current?.querySelectorAll<HTMLElement>('[data-card]') ?? []) io.observe(el)
    return () => io.disconnect()
  }, [])
  const watch = (el: HTMLElement | null) => {
    if (el) observer.current?.observe(el)
  }
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const fold = (key: string) =>
    setFolded((f) => {
      const next = new Set(f)
      if (!next.delete(key)) next.add(key)
      return next
    })

  // Find across every file: each card counts its own matches; the bar's position runs through them in order.
  const [find, setFind] = useState({ open: false, query: '', caseSensitive: false })
  const [current, setCurrent] = useState(0)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const findInput = useRef<HTMLInputElement>(null)
  const total = entries.reduce((n, e) => n + (counts[e.key] ?? 0), 0)
  const openFind = () => {
    setFind((f) => ({ ...f, open: true }))
    setTimeout(() => {
      findInput.current?.focus()
      findInput.current?.select()
    }, 0)
  }
  const closeFind = () => {
    setFind((f) => ({ ...f, open: false }))
    pane.current?.focus()
  }
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return
      if (!root.current || root.current.checkVisibility?.() === false) return
      e.preventDefault()
      openFind()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const step = (d: number) => {
    // Stepping takes over the scrolling, as a click in the list does.
    pinned.current = true
    setCurrent((c) => (total ? (c + d + total) % total : 0))
  }
  // Which card holds the current match, and its place among that card's matches.
  const at = useMemo(() => {
    let left = current
    for (const e of entries) {
      const n = counts[e.key] ?? 0
      if (left < n) return { key: e.key, index: left }
      left -= n
    }
    return null
  }, [entries, counts, current])
  const searchable = useMemo(() => new Set(entries.slice(0, FIND_MAX_FILES).map((e) => e.key)), [entries])

  // Selecting a file elsewhere brings its card to the top; until the user scrolls themselves, the
  // selection stays put rather than following the scroll (a short last card can't reach the top).
  const pinned = useRef(false)
  const spied = useRef<string | null>(null)
  const cardEl = (key: string) =>
    Array.from(pane.current?.querySelectorAll<HTMLElement>('[data-card]') ?? []).find((el) => el.dataset.card === key)
  useLayoutEffect(() => {
    if (!selected || selected === spied.current) return
    const el = cardEl(selected)
    const p = pane.current
    if (!el || !p) return
    pinned.current = true
    p.scrollTop = el.offsetTop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])
  const select = useRef(onSelect)
  select.current = onSelect
  useEffect(() => {
    const p = pane.current
    if (!p) return
    const release = () => (pinned.current = false)
    let frame = 0
    const onScroll = () => {
      if (pinned.current) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        let top: string | null = null
        for (const el of p.querySelectorAll<HTMLElement>('[data-card]')) {
          if (el.offsetTop <= p.scrollTop + READ_LINE) top = el.dataset.card ?? null
          else break
        }
        if (top && top !== spied.current) {
          spied.current = top
          select.current(top)
        }
      })
    }
    p.addEventListener('scroll', onScroll, { passive: true })
    for (const ev of ['wheel', 'pointerdown', 'keydown', 'touchstart']) p.addEventListener(ev, release, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      p.removeEventListener('scroll', onScroll)
      for (const ev of ['wheel', 'pointerdown', 'keydown', 'touchstart']) p.removeEventListener(ev, release)
    }
  }, [])

  const totals = entries.reduce((t, e) => ({ added: t.added + (e.lines?.added ?? 0), removed: t.removed + (e.lines?.removed ?? 0) }), {
    added: 0,
    removed: 0,
  })

  return (
    <div
      className={spotlight ? 'diff stack spotlight' : 'diff stack'}
      ref={root}
      data-own-zoom
      style={text.zoom === DEFAULT_ZOOM ? undefined : ({ '--diff-zoom': text.zoom / 100 } as CSSProperties)}
      onKeyDown={text.onKeyDown}
    >
      <div className="diff-head">
        <span className="stack-summary">
          <strong>
            {entries.length} {entries.length === 1 ? 'file' : 'files'}
          </strong>
          {(totals.added > 0 || totals.removed > 0) && (
            <span className="lines mono">
              <span className="add-n">+{totals.added}</span>
              <span className="del-n">−{totals.removed}</span>
            </span>
          )}
        </span>
        {note && <span className="diff-note">{note}</span>}
        <div className="spacer" />
        <DiffControls
          findOpen={find.open}
          onFind={() => (find.open ? closeFind() : openFind())}
          wrap={wrap}
          onWrap={() => {
            remember('diffWrap', wrap ? 'off' : 'on')
            setWrap(!wrap)
          }}
          zoom={text.zoom}
          onZoomReset={text.reset}
          extent={extent}
          onExtent={(e) => {
            remember('diffExtent', e)
            setExtent(e)
          }}
          mode={shown}
          narrow={narrow}
          onMode={(m) => {
            remember('diffMode', m)
            setMode(m)
          }}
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
          count={total}
          onStep={step}
          onClose={closeFind}
        />
      )}
      <div
        className="stack-body"
        ref={pane}
        tabIndex={0}
        data-pane
        role="region"
        aria-label="Diffs of all changed files"
        onContextMenu={(e) => {
          e.preventDefault()
          const sel = window.getSelection()?.toString() ?? ''
          void showMenu(diffMenu({ hasSelection: !!sel }, { copy: () => void copyText(sel) }))
        }}
      >
        {entries.map((e, i) => (
          <StackCard
            key={e.key}
            entry={e}
            groupHead={e.group && e.group !== entries[i - 1]?.group ? e.group : null}
            repo={repo}
            load={!LAZY || seen.has(e.key) || (find.open && !!find.query && searchable.has(e.key))}
            active={e.key === selected}
            folded={folded.has(e.key)}
            onFold={() => fold(e.key)}
            onSelect={() => {
              spied.current = null
              onSelect(e.key)
            }}
            mode={shown}
            wrap={wrap}
            extent={extent}
            zoom={text.zoom}
            body={pane}
            find={
              find.open && find.query
                ? { query: find.query, caseSensitive: find.caseSensitive, current: at?.key === e.key ? at.index : -1 }
                : null
            }
            onCount={(n) => setCounts((c) => (c[e.key] === n ? c : { ...c, [e.key]: n }))}
            watch={watch}
          />
        ))}
        <div className="stack-end" aria-hidden />
      </div>
    </div>
  )
}

function StackCard({
  entry,
  groupHead,
  repo,
  load,
  active,
  folded,
  onFold,
  onSelect,
  mode,
  wrap,
  extent,
  zoom,
  body,
  find,
  onCount,
  watch,
}: {
  entry: StackEntry
  groupHead: string | null
  repo: string
  load: boolean
  active: boolean
  folded: boolean
  onFold: () => void
  onSelect: () => void
  mode: Mode
  wrap: boolean
  extent: Extent
  zoom: number
  body: React.RefObject<HTMLDivElement | null>
  find: { query: string; caseSensitive: boolean; current: number } | null
  onCount: (n: number) => void
  watch: (el: HTMLElement | null) => void
}) {
  const { source, status: st, lines } = entry
  const full = extent === 'full'
  const enabled = load && !folded
  // The same cache entries as the one-file view, so switching between them costs nothing.
  const diff = useQuery(
    source.kind === 'commit'
      ? {
          queryKey: ['commitDiff', repo, source.sha, source.path, extent],
          queryFn: () => api.commitFileDiff(repo, source.sha, source.path, source.origPath, full),
          staleTime: Infinity,
          enabled,
        }
      : {
          queryKey: ['diff', repo, source.path, source.staged, extent],
          queryFn: () => api.fileDiff(repo, source.path, source.staged, source.untracked && !source.staged, full),
          enabled,
        },
  )
  const hasLines = !!diff.data && !diff.data.binary && diff.data.hunks.length > 0
  const rowCount = useMemo(() => (hasLines ? diffItems(diff.data!, mode, !full).length : 0), [hasLines, diff.data, mode, full])
  const [shownLarge, setShownLarge] = useState(false)
  const large = rowCount > LARGE_ROWS && !shownLarge
  const syntax = useQuery(
    source.kind === 'commit'
      ? {
          queryKey: ['commitDiff', repo, source.sha, source.path, extent, 'syntax'],
          queryFn: () => api.commitFileDiffSyntax(repo, source.sha, source.path, source.origPath, full),
          staleTime: Infinity,
          enabled: hasLines && !large && !folded,
        }
      : {
          queryKey: ['diff', repo, source.path, source.staged, extent, 'syntax'],
          queryFn: () => api.fileDiffSyntax(repo, source.path, source.staged, source.untracked && !source.staged, full),
          enabled: hasLines && !large && !folded,
        },
  )
  const drawn = hasLines && !large && !folded
  // A card that hasn't loaded keeps roughly the room its diff will take, so the scrollbar and the
  // cards below don't jump much as diffs arrive.
  const guess = lines ? Math.min(lines.added + lines.removed + 6, 400) * ((ROW_H * zoom) / 100) : 60
  useEffect(() => {
    if (!drawn) onCount(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawn])

  const path = source.path
  return (
    <>
      {groupHead && <div className="stack-group">{groupHead}</div>}
      <section
        className={`stack-card${active ? ' active' : ''}${folded ? ' folded' : ''}`}
        data-card={entry.key}
        ref={watch}
        aria-label={`Diff of ${path}`}
      >
        <header className="stack-card-head" onClick={onSelect}>
          <button
            className="icon small fold"
            aria-expanded={!folded}
            aria-label={folded ? `Show ${path}` : `Hide ${path}`}
            title={folded ? 'Show this file' : 'Hide this file'}
            onClick={(e) => {
              e.stopPropagation()
              onFold()
            }}
          >
            <ChevronRight className={`ico chevron${folded ? '' : ' open'}`} aria-hidden />
          </button>
          <span className={`letter l-${st.kind}`} title={st.label}>
            <span aria-hidden>{st.letter}</span>
            <span className="sr-only">{st.label}</span>
          </span>
          <span className="diff-path ellipsis selectable" title={source.origPath ? `${source.origPath} → ${path}` : path}>
            {source.origPath ? <span className="diff-dir">{source.origPath} → </span> : null}
            {dirName(path) ? <span className="diff-dir">{dirName(path)}/</span> : null}
            <span className="diff-file">{fileName(path)}</span>
          </span>
          <div className="spacer" />
          {lines && (lines.added > 0 || lines.removed > 0) && (
            <span className="lines mono" title={`+${lines.added} −${lines.removed} lines`}>
              <span className="add-n">+{lines.added}</span>
              <span className="del-n">−{lines.removed}</span>
            </span>
          )}
        </header>
        {!folded && (
          <div
            className={`stack-card-body${mode === 'split' && !wrap ? ' halves' : ''}`}
            style={drawn ? undefined : { minHeight: diff.data ? undefined : guess }}
          >
            {enabled && diff.isLoading && (
              <div className="empty loading" role="status">
                Loading
              </div>
            )}
            {diff.isError && <div className="banner error selectable">{errorMessage(diff.error)}</div>}
            {diff.data?.binary && <div className="empty small">Binary file</div>}
            {diff.data && !diff.data.binary && !diff.data.hunks.length && <div className="empty small">No textual changes</div>}
            {hasLines && large && (
              <div className="empty small stack-large">
                <span className="muted">Large diff, {rowCount.toLocaleString()} lines.</span>
                <button className="small" onClick={() => setShownLarge(true)}>
                  Show diff
                </button>
              </div>
            )}
            {drawn && (
              <Rows
                key={mode}
                diff={diff.data!}
                mode={mode}
                wrap={wrap}
                syntax={syntax.data}
                header={!full}
                body={body}
                zoom={zoom}
                find={find}
                onCount={onCount}
                rulerHost={null}
                flat
              />
            )}
            {diff.data?.truncated && <div className="banner">Diff truncated: the file is too large to show completely.</div>}
          </div>
        )}
      </section>
    </>
  )
}
