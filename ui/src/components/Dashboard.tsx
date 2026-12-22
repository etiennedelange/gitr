import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  AppWindow,
  Cloud,
  CloudDownload,
  Code,
  Ellipsis,
  FolderGit2,
  FolderPlus,
  LayoutGrid,
  LayoutList,
  RotateCw,
  Rows3,
  ScanSearch,
  Search,
  X,
} from 'lucide-react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { api } from '../api'
import { notifyError, useBatch, useBatchRunning, useConfig, useRepos, useRescan } from '../hooks'
import { matchesFilter, needsAttention, sortRows, statusClass, type Filter, type Row, type SortKey } from '../lib/git'
import { useApp } from '../store'
import { useRepoMenu } from '../repoMenu'
import { plainInput } from '../lib/inputProps'
import { useAddFolder } from '../lib/addFolder'
import { SignInBanner } from './SignInBanner'
import { AttentionBanner } from './AttentionBanner'
import { BranchName, CountChips, Divergence, StatusMark } from './Marks'
import { useLayout, type DashboardView } from '../layout'
import { BandMenuButton, DashboardCards, cardAbove, useBandMenu, type CardSection } from './DashboardCards'
import { RepoStatusText } from './RepoStatusText'
import { Select } from './Select'
import type { BatchProgress, RepoSummary } from '../types'

const FILTERS: Filter[] = ['all', 'attention', 'dirty', 'behind', 'ahead']
const FILTER_LABEL: Record<Filter, string> = { all: 'All', attention: 'Attention', dirty: 'Changes', behind: 'Behind', ahead: 'Ahead' }
const ROW_H = 34
const BAND_H = 40
const VIEWS: { view: DashboardView; label: string; title: string; Icon: typeof Rows3 }[] = [
  { view: 'table', label: 'Table', title: 'Table: one row per repository', Icon: Rows3 },
  { view: 'compact', label: 'Cards', title: 'Compact cards', Icon: LayoutGrid },
  { view: 'detailed', label: 'Details', title: 'Detailed cards, with the last commit', Icon: LayoutList },
]

/** A virtual list item: a repo row, or the heading of the band of rows below it. */
type Item = { kind: 'band'; key: string; label: string; count: number; group?: boolean; summary?: string } | { kind: 'row'; row: Row }

export function Dashboard() {
  const config = useConfig()
  const repos = useRepos()
  const summaries = useApp((s) => s.summaries)
  const progress = useApp((s) => s.batch)
  const setView = useApp((s) => s.setView)
  const batch = useBatch()
  const running = useBatchRunning()
  const repoMenu = useRepoMenu()
  const bandMenu = useBandMenu()
  const rescan = useRescan()
  const folder = useAddFolder()
  // Kept in the store so they survive a trip into a repo and back.
  const filter = useApp((s) => s.dashboard.filter)
  const text = useApp((s) => s.dashboard.text)
  const sort = useApp((s) => s.dashboard.sort)
  const group = useApp((s) => s.dashboard.group)
  const setDashboard = useApp((s) => s.setDashboard)
  const view = useLayout((s) => s.dashboardView)
  const setDashboardView = useLayout((s) => s.setDashboardView)
  const cards = view !== 'table'
  const [refreshing, setRefreshing] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)

  // While the results of Fetch all / Pull all are on screen, rows keep their places: the results
  // change their status, and re-sorting would move the row you are reading. Choosing a sort, or
  // coming back to the dashboard, sorts again.
  const holdOrder = Object.keys(progress).length > 0
  const order = useRef<{ sort: SortKey; at: Map<string, number> } | null>(null)
  const rows = useMemo(() => {
    const all = (repos.data ?? []).map((repo) => ({ repo, summary: summaries[repo.path] }))
    const held = order.current
    let sorted: Row[]
    if (holdOrder && held?.sort === sort && all.every((r) => held.at.has(r.repo.path))) {
      sorted = [...all].sort((a, b) => held.at.get(a.repo.path)! - held.at.get(b.repo.path)!)
    } else {
      sorted = sortRows(all, sort)
      // Held over every repo, so a filter, search or group still applies without moving rows.
      if (all.length) order.current = { sort, at: new Map(sorted.map((r, i) => [r.repo.path, i])) }
    }
    const failed = (path: string) => progress[path]?.state === 'error'
    return sorted.filter((r) => (!group || r.repo.groupId === group) && matchesFilter(r, filter, text, failed(r.repo.path)))
  }, [repos.data, summaries, filter, text, sort, group, holdOrder, progress])

  const attention = (r: Row) => needsAttention(r.summary, progress[r.repo.path]?.state === 'error')

  // The attention banner: every repo in the chosen group that needs you, whatever the search or tab.
  const urgent = useMemo(
    () =>
      sortRows(
        (repos.data ?? [])
          .filter((repo) => !group || repo.groupId === group)
          .map((repo) => ({ repo, summary: summaries[repo.path] }))
          .filter((r) => needsAttention(r.summary, progress[r.repo.path]?.state === 'error')),
        'name',
      ),
    [repos.data, summaries, group, progress],
  )

  // With more than one group, the rest are banded by group (told apart by their headings).
  const groups = useMemo(() => config.data?.groups ?? [], [config.data])
  const grouped = groups.length > 1

  // Sorted by status with all groups showing, the repos are banded by group. Repos that need you
  // stay in their group (sorted first) and are also listed in the attention banner above. Held
  // rows keep their places, so the bands only form when the order is fresh.
  const items = useMemo((): Item[] => {
    const flat = () => rows.map((row): Item => ({ kind: 'row', row }))
    if (sort !== 'status' || holdOrder) return flat()
    const rest = rows
    const bands: { key: string; label: string; group?: boolean; rows: Row[] }[] = []
    if (grouped && !group) {
      for (const g of groups) {
        const mine = rest.filter((r) => r.repo.groupId === g.id)
        if (mine.length) bands.push({ key: 'group:' + g.id, label: g.name, group: true, rows: mine })
      }
      const other = rest.filter((r) => !groups.some((g) => g.id === r.repo.groupId))
      if (other.length) bands.push({ key: 'rest', label: 'Everything else', rows: other })
    }
    if (bands.length < 2) return flat()
    return bands.flatMap((b): Item[] => [
      {
        kind: 'band',
        key: b.key,
        label: b.label,
        count: b.rows.length,
        group: b.group,
        summary: b.group ? bandSummary(b.rows) : undefined,
      },
      ...b.rows.map((row): Item => ({ kind: 'row', row })),
    ])
  }, [rows, sort, holdOrder, group, groups, grouped])

  // The same bands as the ledger, each a grid of cards.
  const sections = useMemo((): CardSection[] => {
    const out: CardSection[] = []
    for (const it of items) {
      if (it.kind === 'band') out.push({ key: it.key, label: it.label, count: it.count, group: it.group, summary: it.summary, rows: [] })
      else {
        if (!out.length) out.push({ key: 'all', rows: [] })
        out[out.length - 1].rows.push(it.row)
      }
    }
    return out
  }, [items])
  const groupNames = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups])

  // How many repos each filter tab would show, within the chosen group and search.
  const counts = useMemo(() => {
    const scoped = (repos.data ?? [])
      .map((repo) => ({ repo, summary: summaries[repo.path] }))
      .filter((r) => !group || r.repo.groupId === group)
    return Object.fromEntries(
      FILTERS.map((f) => [f, scoped.filter((r) => matchesFilter(r, f, text, progress[r.repo.path]?.state === 'error')).length]),
    ) as Record<Filter, number>
  }, [repos.data, summaries, group, text, progress])

  const scrollRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const virtual = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => (items[i]?.kind === 'band' ? BAND_H : ROW_H),
    overscan: 12,
  })

  // Ctrl+F finds a repository, as in Explorer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Put the list back where it was once there are rows to scroll.
  const restored = useRef(false)
  useLayoutEffect(() => {
    if (restored.current || !rows.length || !scrollRef.current) return
    restored.current = true
    scrollRef.current.scrollTop = useApp.getState().dashboard.scroll
  }, [rows.length])

  // Rows in display order (bands put the urgent ones first), for the keyboard cursor.
  const ordered = useMemo(() => items.flatMap((it) => (it.kind === 'row' ? [it.row] : [])), [items])
  const onListKey = (e: React.KeyboardEvent) => {
    const i = ordered.findIndex((r) => r.repo.path === cursor)
    const go = (n: number) => {
      const k = Math.min(ordered.length - 1, Math.max(0, n))
      const row = ordered[k]
      if (!row) return
      setCursor(row.repo.path)
      useApp.getState().markSeen(row.repo.path)
      if (cards) {
        const el = [...(scrollRef.current?.querySelectorAll<HTMLElement>('[data-path]') ?? [])].find(
          (c) => c.dataset.path === row.repo.path,
        )
        el?.scrollIntoView?.({ block: 'nearest' })
      } else virtual.scrollToIndex?.(items.findIndex((it) => it.kind === 'row' && it.row === row))
    }
    // Cards move a row of the grid up and down, and one card left and right.
    const across = cards ? columns(scrollRef.current) : 1
    const page = cards ? across * 3 : Math.max(1, Math.floor((scrollRef.current?.clientHeight ?? ROW_H) / ROW_H) - 1)
    const vertical = (dir: 1 | -1) =>
      cards
        ? cardAbove(
            sections.map((s) => s.rows.length),
            i,
            across,
            dir,
          )
        : i + dir
    if (e.key === 'ArrowDown') go(i < 0 ? 0 : vertical(1))
    else if (e.key === 'ArrowUp') go(i < 0 ? 0 : vertical(-1))
    else if (cards && e.key === 'ArrowRight') go(i + 1)
    else if (cards && e.key === 'ArrowLeft') go(i < 0 ? 0 : i - 1)
    else if (e.key === 'PageDown') go(i + page)
    else if (e.key === 'PageUp') go(i - page)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(ordered.length - 1)
    else if (e.key === 'Enter' && i >= 0) setView({ kind: 'repo', path: ordered[i].repo.path })
    else if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && i >= 0) repoMenu(ordered[i].repo.path)(e)
    else return
    e.preventDefault()
  }

  const refresh = () => {
    setRefreshing(true)
    api
      .refreshAll()
      .catch(notifyError)
      .finally(() => setRefreshing(false))
  }

  const paths = rows.map((r) => r.repo.path)
  const showingAll = filter === 'all' && !group && !text
  const states = Object.values(progress)
  const done = states.filter((p) => p.state !== 'running').length
  const total = states.length
  // What the last Fetch all / Pull all did, kept until the next one starts.
  const count = (f: (p: (typeof states)[number]) => boolean) => states.filter(f).length
  const needSignIn = count((p) => p.state === 'error' && !!p.signIn)
  const failed = count((p) => p.state === 'error') - needSignIn
  const skipped = count((p) => p.state === 'skipped')
  const outcome = [
    `${count((p) => p.state === 'ok')} done`,
    ...(skipped ? [`${skipped} skipped`] : []),
    ...(needSignIn ? [`${needSignIn} need sign-in`] : []),
    ...(failed ? [`${failed} failed`] : []),
  ].join(', ')

  const noRepos = !!repos.data && !repos.data.length
  const tallyText = tally(repos.data?.map((r) => summaries[r.path]) ?? [])

  return (
    <div className="dashboard">
      <header className="toolbar">
        <h1>Dashboard</h1>
        {total > 0 && (
          <span className={`progress-text ${running ? 'running' : ''}`} role="status">
            {running ? `${op(states)} ${done} of ${total}` : outcome}
          </span>
        )}
        <div className="spacer" />
        <div className="icon-group" role="group" aria-label="Sync">
          <button
            className="icon"
            disabled={running || !paths.length}
            onClick={() => batch.mutate({ op: 'fetch', paths })}
            aria-label={`Fetch ${showingAll ? 'all' : 'shown'}`}
            title={showingAll ? 'Fetch all (Ctrl+Shift+F)' : 'Fetch the shown repositories (Ctrl+Shift+F fetches all)'}
          >
            <Cloud className="ico" aria-hidden />
          </button>
          <button
            className="icon"
            disabled={running || !paths.length}
            onClick={() => batch.mutate({ op: 'pull', paths })}
            aria-label={`Pull ${showingAll ? 'all' : 'shown'}`}
            title={showingAll ? 'Pull all (Ctrl+Shift+P)' : 'Pull the shown repositories (Ctrl+Shift+P pulls all)'}
          >
            <CloudDownload className="ico" aria-hidden />
          </button>
        </div>
        <span className="toolbar-sep" aria-hidden />
        <button
          className="icon"
          disabled={refreshing}
          onClick={refresh}
          aria-label={refreshing ? 'Refreshing' : 'Refresh'}
          title="Refresh: re-read the status of every repository"
        >
          <RotateCw className={`ico ${refreshing ? 'spin' : ''}`} aria-hidden />
        </button>
        <button
          className="icon"
          disabled={rescan.isPending}
          onClick={() => rescan.mutate()}
          aria-label={rescan.isPending ? 'Scanning' : 'Rescan'}
          title="Rescan: look in your workspace folders for new or removed repositories"
        >
          <ScanSearch className={`ico ${rescan.isPending ? 'pulse' : ''}`} aria-hidden />
        </button>
        <button
          className="icon"
          disabled={folder.pending || !config.data}
          onClick={() => void folder.add()}
          aria-label="Add a folder of repositories"
          title="Add a folder of repositories…"
        >
          <FolderPlus className="ico" aria-hidden />
        </button>
      </header>

      <SignInBanner running={running} />

      {!noRepos && (
        <div className="filters">
          <span className="search-field">
            <Search className="ico" aria-hidden />
            <input
              {...plainInput}
              ref={searchRef}
              className="search"
              placeholder="Search name or branch…"
              aria-label="Search repositories"
              aria-keyshortcuts="Control+F"
              title="Search (Ctrl+F)"
              value={text}
              onChange={(e) => setDashboard({ text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && text) {
                  e.preventDefault()
                  e.stopPropagation()
                  setDashboard({ text: '' })
                } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
                  e.preventDefault()
                  if (!cursor && ordered[0]) setCursor(ordered[0].repo.path)
                  scrollRef.current?.focus()
                }
              }}
            />
            {text && (
              <button className="icon clear" aria-label="Clear search" title="Clear (Esc)" onClick={() => setDashboard({ text: '' })}>
                <X className="ico" aria-hidden />
              </button>
            )}
          </span>
          <div className="filter-tabs" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button
                key={f}
                className={`${filter === f ? 'on' : ''} ${f === 'attention' && counts.attention ? 'alert' : ''}`}
                aria-pressed={filter === f}
                onClick={() => setDashboard({ filter: f })}
              >
                {FILTER_LABEL[f]}
                <span className="filter-count">{counts[f]}</span>
              </button>
            ))}
          </div>
          <div className="spacer" />
          <div className="segmented layout-switch" role="group" aria-label="Layout">
            {VIEWS.map(({ view: v, label, title, Icon }) => (
              <button
                key={v}
                className={view === v ? 'on' : ''}
                aria-pressed={view === v}
                title={title}
                onClick={() => setDashboardView(v)}
              >
                <Icon className="ico" aria-hidden />
                <span className="layout-label">{label}</span>
              </button>
            ))}
          </div>
          {(config.data?.groups.length ?? 0) > 1 && (
            <Select
              aria-label="Group"
              value={group}
              onChange={(v) => setDashboard({ group: v })}
              options={[{ value: '', label: 'All groups' }, ...(config.data?.groups.map((g) => ({ value: g.id, label: g.name })) ?? [])]}
            />
          )}
          <Select<SortKey>
            aria-label="Sort by"
            value={sort}
            onChange={(v) => setDashboard({ sort: v })}
            options={[
              { value: 'status', label: 'Sort by status' },
              { value: 'name', label: 'Sort by name' },
              { value: 'behind', label: 'Sort by behind' },
            ]}
          />
        </div>
      )}

      {!noRepos && (
        <AttentionBanner
          rows={urgent}
          progress={progress}
          running={running}
          open={(path) => setView({ kind: 'repo', path })}
          retry={(path, op) => batch.mutate({ op, paths: [path], interactive: true })}
        />
      )}
      {!noRepos && !cards && (
        <div className="table-head row" aria-hidden>
          <span />
          <span>Repository</span>
          <span>Branch</span>
          <span className="th-divergence">
            <span>Behind</span>
            <span>Ahead</span>
          </span>
          <span className="num">Changes</span>
          <span>Status</span>
          <span />
        </div>
      )}
      <div
        className={cards ? 'card-list' : 'table-body'}
        ref={scrollRef}
        tabIndex={noRepos ? -1 : 0}
        aria-label="Repositories"
        data-pane
        onKeyDown={onListKey}
        onScroll={(e) => useApp.setState((st) => ({ dashboard: { ...st.dashboard, scroll: e.currentTarget.scrollTop } }))}
      >
        {!rows.length &&
          (noRepos ? (
            <div className="empty first-run-empty">
              <FolderGit2 className="ico" aria-hidden />
              <p className="empty-title">No repositories yet</p>
              <p>Point Gitr at the folder you keep your clones in. Every repository under it shows up here.</p>
              <button className="primary" disabled={folder.pending} onClick={() => void folder.add()}>
                <FolderPlus className="ico" aria-hidden />
                {folder.pending ? 'Adding' : 'Add a folder…'}
              </button>
            </div>
          ) : repos.data ? (
            <div className="empty">
              <p>No repositories match.</p>
              {(text || filter !== 'all' || group) && (
                <button className="small" onClick={() => setDashboard({ text: '', filter: 'all', group: '' })}>
                  Show all
                </button>
              )}
            </div>
          ) : null)}
        {cards && (
          <DashboardCards view={view} sections={sections} cursor={cursor} setCursor={setCursor} grouped={grouped} groupNames={groupNames} />
        )}
        <div style={{ height: cards ? 0 : virtual.getTotalSize(), position: 'relative' }}>
          {!cards &&
            virtual.getVirtualItems().map((v) => {
              const it = items[v.index]
              if (!it) return null
              const place = {
                position: 'absolute' as const,
                top: 0,
                left: 0,
                right: 0,
                height: v.size,
                transform: `translateY(${v.start}px)`,
              }
              if (it.kind === 'band') {
                return (
                  <div
                    key={'band:' + it.key}
                    className={`band ${v.index === 0 ? 'first' : ''}`}
                    style={place}
                    onContextMenu={bandMenu(it.key)}
                  >
                    <span className="band-label">{it.label}</span>
                    <span className="band-count">{it.count}</span>
                    <BandMenuButton band={it.key} label={it.label} />
                    {it.summary && <span className="band-summary">{it.summary}</span>}
                  </div>
                )
              }
              const { repo, summary: s } = it.row
              const p = progress[repo.path]
              const changes = s ? s.staged + s.unstaged + s.conflicted : 0
              const open = () => setView({ kind: 'repo', path: repo.path })
              return (
                <div
                  key={repo.path}
                  className={`row ${repo.path === cursor ? 'cursor' : ''} ${attention(it.row) ? 'urgent' : ''} ${statusClass(s).split(' ')[1] === 'clean' ? 'quiet' : ''}`}
                  aria-current={repo.path === cursor ? 'true' : undefined}
                  onClick={() => setCursor(repo.path)}
                  style={place}
                  onDoubleClick={open}
                  onContextMenu={repoMenu(repo.path)}
                >
                  <StatusMark summary={s} />
                  <button className="link repo-link" tabIndex={-1} onClick={open} title={repo.path}>
                    {repo.name}
                  </button>
                  <span
                    className="mono branch-cell ellipsis"
                    title={s?.branch ? (s.upstream ? `${s.branch} → ${s.upstream}` : s.branch) : undefined}
                  >
                    {s?.detached ? '(detached)' : s?.branch ? <BranchName name={s.branch} /> : '…'}
                  </span>
                  <Divergence summary={s} />
                  <span className="num counts">{changes ? <CountChips summary={s} only="changes" /> : null}</span>
                  <span className="ellipsis status-cell" title={p?.message ?? s?.error ?? undefined}>
                    <RepoStatusText path={repo.path} summary={s} />
                  </span>
                  <span className="row-tools">
                    <button
                      className="icon"
                      tabIndex={-1}
                      title="Pull"
                      aria-label={`Pull ${repo.name}`}
                      disabled={running || !s?.behind}
                      onClick={(e) => {
                        e.stopPropagation()
                        batch.mutate({ op: 'pull', paths: [repo.path], interactive: true })
                      }}
                    >
                      <CloudDownload className="ico" aria-hidden />
                    </button>
                    <button
                      className="icon"
                      tabIndex={-1}
                      title="Open in VS Code"
                      aria-label={`Open ${repo.name} in VS Code`}
                      onClick={(e) => {
                        e.stopPropagation()
                        api.openWith(repo.path, 'vsCode').catch(notifyError)
                      }}
                    >
                      <Code className="ico" aria-hidden />
                    </button>
                    <button
                      className="icon"
                      tabIndex={-1}
                      title="Open in Visual Studio"
                      aria-label={`Open ${repo.name} in Visual Studio`}
                      onClick={(e) => {
                        e.stopPropagation()
                        api.openWith(repo.path, 'visualStudio').catch(notifyError)
                      }}
                    >
                      <AppWindow className="ico" aria-hidden />
                    </button>
                    <button
                      className="icon"
                      tabIndex={-1}
                      title="More (Shift+F10)"
                      aria-label={`More actions for ${repo.name}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        setCursor(repo.path)
                        repoMenu(repo.path)(e)
                      }}
                    >
                      <Ellipsis className="ico" aria-hidden />
                    </button>
                  </span>
                </div>
              )
            })}
        </div>
      </div>
      <footer className="table-foot status-bar" aria-label="Status">
        <span className="tally">{tallyText}</span>
        {!noRepos && <Legend />}
      </footer>
    </div>
  )
}

/** How many cards a row of the grid holds, read from the first grid's columns. */
function columns(list: HTMLElement | null): number {
  const grid = list?.querySelector('.card-grid')
  const tracks = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0
  return Math.max(1, tracks)
}

/** "Fetching" or "Pulling", for the running batch's progress. */
const op = (states: BatchProgress[]) => (states.some((p) => p.op === 'pull') ? 'Pulling' : 'Fetching')

/** A group band's one-line summary: "3 with changes · 2 behind · 1 ahead", or "all clean". */
function bandSummary(rows: Row[]): string {
  const n = (f: (s: RepoSummary) => boolean) => rows.filter((r) => r.summary && f(r.summary)).length
  const changes = n((s) => s.staged + s.unstaged + s.conflicted > 0)
  const behind = n((s) => s.behind > 0)
  const ahead = n((s) => s.ahead > 0)
  const parts = [
    ...(changes ? [`${changes} with changes`] : []),
    ...(behind ? [`${behind} behind`] : []),
    ...(ahead ? [`${ahead} ahead`] : []),
  ]
  return parts.length ? parts.join(' · ') : 'all clean'
}

/** One line on the whole set, all groups and filters included. */
function tally(all: (RepoSummary | undefined)[]): string {
  const known = all.filter((s): s is RepoSummary => !!s)
  if (!all.length) return ''
  if (known.length < all.length) return `${all.length} repositories · reading status`
  const n = (f: (s: RepoSummary) => boolean) => known.filter(f).length
  const changes = n((s) => s.staged + s.unstaged + s.conflicted > 0)
  const behind = n((s) => s.behind > 0)
  const ahead = n((s) => s.ahead > 0)
  const trouble = n((s) => !!s.error || s.conflicted > 0)
  const total = `${all.length} ${all.length === 1 ? 'repository' : 'repositories'}`
  if (!changes && !behind && !ahead && !trouble) return `${total}, all clean and up to date`
  return [
    total,
    ...(changes ? [`${changes} with changes`] : []),
    ...(behind ? [`${behind} behind`] : []),
    ...(ahead ? [`${ahead} ahead`] : []),
    ...(trouble ? [`${trouble} need${trouble === 1 ? 's' : ''} attention`] : []),
  ].join(' · ')
}

/** What the marks mean, for anyone new to them. */
function Legend() {
  const item = (cls: string, label: string) => (
    <span className="legend-item">
      <span className={`dot ${cls}`} aria-hidden />
      {label}
    </span>
  )
  return (
    <span className="legend" aria-label="Legend">
      {item('dirty', 'changes')}
      {item('behind', 'behind')}
      {item('ahead', 'ahead')}
      {item('clean', 'clean')}
      {item('operation', 'in progress')}
      {item('conflict', 'conflict')}
      {item('error', 'error')}
    </span>
  )
}
