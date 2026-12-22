import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useConfig, useRepos } from '../hooks'
import { useApp } from '../store'
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Ellipsis,
  FolderPlus,
  House,
  Moon,
  Pin,
  Settings as SettingsIcon,
  Sun,
} from 'lucide-react'
import { useRepoMenu } from '../repoMenu'
import { plainInput } from '../lib/inputProps'
import { BusyDot } from './Busy'
import { BrandMark } from './BrandMark'
import { BranchName, StatusMark } from './Marks'
import { needsAttention, railBranch, statusClass } from '../lib/git'
import { useAddFolder } from '../lib/addFolder'
import { useGroupMenu } from '../groupMenu'
import { darkTheme, isDark, saveThemePref, useTheme } from '../theme'
import { usePins } from '../pins'
import type { RepoEntry, RepoSummary } from '../types'

/** The Pinned section's id; real group ids are UUIDs, so it can't clash with one. */
const PINNED = ':pinned'

export function Sidebar() {
  const config = useConfig()
  const repos = useRepos()
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const summaries = useApp((s) => s.summaries)
  const pins = usePins()
  const [filter, setFilter] = useState('')
  const repoMenu = useRepoMenu()
  const folder = useAddFolder()
  const groupMenu = useGroupMenu()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  // Repos that need the user, shown on the Dashboard item so it's visible from inside a repo.
  const urgent = useApp(
    (s) => (repos.data ?? []).filter((r) => needsAttention(s.summaries[r.path], s.batch[r.path]?.state === 'error')).length,
  )

  // While filtering, groups without a match disappear and the rest open so matches are visible.
  const filtering = filter.trim() !== ''
  // Pinned repos head the tree in a section of their own, and stay in their group as well. Its
  // items' keys start "p:" rather than "r:", so each row in the tree has its own key.
  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const matches = (r: RepoEntry) => !q || r.name.toLowerCase().includes(q) || !!summaries[r.path]?.branch?.toLowerCase().includes(q)
    const byName = (a: RepoEntry, b: RepoEntry) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    const all = repos.data ?? []
    const pinned = all.filter((r) => pins.includes(r.path))
    return [
      ...(pinned.length ? [{ id: PINNED, name: 'Pinned', prefix: 'p:', repos: pinned.filter(matches).sort(byName) }] : []),
      ...(config.data?.groups ?? []).map((g) => ({
        id: g.id,
        name: g.name,
        prefix: 'r:',
        repos: all.filter((r) => r.groupId === g.id && matches(r)).sort(byName),
      })),
    ].filter((g) => !q || g.repos.length > 0)
  }, [config.data, repos.data, filter, summaries, pins])
  // The tree is one Tab stop; arrow keys move within it (like a Windows tree view). The stop is the
  // item last focused, else the open repo, else the first group.
  const treeRef = useRef<HTMLDivElement>(null)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const keys = groups.flatMap((g) => ['g:' + g.id, ...(filtering || !collapsed[g.id] ? g.repos.map((r) => g.prefix + r.path) : [])])
  const activeKeys = view.kind === 'repo' ? ['r:' + view.path, 'p:' + view.path] : []
  const tabStop = [focusKey, ...activeKeys, keys[0]].find((k) => k && keys.includes(k)) ?? null

  // One button folds every group, then unfolds them. With some open it folds the rest.
  const allCollapsed = groups.length > 0 && groups.every((g) => collapsed[g.id])
  const foldLabel = allCollapsed ? 'Expand all groups' : 'Collapse all groups'
  const FoldIcon = allCollapsed ? ChevronsUpDown : ChevronsDownUp

  const focusItem = (key: string | undefined) => {
    const items = treeRef.current?.querySelectorAll<HTMLElement>('[data-key]') ?? []
    if (key)
      Array.from(items)
        .find((el) => el.dataset.key === key)
        ?.focus()
  }
  const onTreeKey = (e: KeyboardEvent) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key
    if (!key) return
    const i = keys.indexOf(key)
    const isGroup = key.startsWith('g:')
    const groupId = isGroup ? key.slice(2) : groups.find((g) => g.repos.some((r) => g.prefix + r.path === key))?.id
    const open = isGroup && (filtering || !collapsed[key.slice(2)])
    if (e.key === 'ArrowDown') focusItem(keys[i + 1])
    else if (e.key === 'ArrowUp') focusItem(keys[i - 1])
    else if (e.key === 'Home') focusItem(keys[0])
    else if (e.key === 'End') focusItem(keys[keys.length - 1])
    else if (e.key === 'ArrowRight' && isGroup && !open) setCollapsed((c) => ({ ...c, [key.slice(2)]: false }))
    else if (e.key === 'ArrowRight' && isGroup) focusItem(keys[i + 1]?.startsWith('r:') ? keys[i + 1] : undefined)
    else if (e.key === 'ArrowLeft' && isGroup && open && !filtering) setCollapsed((c) => ({ ...c, [key.slice(2)]: true }))
    else if (e.key === 'ArrowLeft' && !isGroup && groupId) focusItem('g:' + groupId)
    else return
    e.preventDefault()
  }

  return (
    <nav className="sidebar" aria-label="Repositories">
      <div className="brand">
        <BrandMark />
        <span className="nav-label">Gitr</span>
        {/* Home: the dashboard, as an icon. A dot says something needs you, from anywhere in the app. */}
        <button
          className={`icon home-button ${view.kind === 'dashboard' ? 'active' : ''}`}
          onClick={() => setView({ kind: 'dashboard' })}
          aria-current={view.kind === 'dashboard' ? 'page' : undefined}
          aria-label={urgent ? `Dashboard, ${urgent} ${urgent === 1 ? 'repository needs' : 'repositories need'} attention` : 'Dashboard'}
          title="Dashboard (Ctrl+D)"
        >
          <House className="ico" aria-hidden />
          {urgent > 0 && <span className="home-alert" aria-hidden />}
        </button>
      </div>
      <div className="rail-tools">
        <input
          {...plainInput}
          className="search"
          placeholder="Filter repositories…"
          aria-label="Filter repositories in the sidebar by name or branch"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && filter) {
              e.preventDefault()
              e.stopPropagation()
              setFilter('')
            }
          }}
        />
        <button
          className="icon"
          // Filtering holds every group open, so there is nothing to fold.
          disabled={filtering || !groups.length}
          onClick={() => setCollapsed(Object.fromEntries(groups.map((g) => [g.id, !allCollapsed])))}
          aria-label={foldLabel}
          title={foldLabel}
        >
          <FoldIcon className="ico" aria-hidden />
        </button>
        <button
          className="icon add-folder"
          disabled={folder.pending || !config.data}
          onClick={() => void folder.add()}
          aria-label="Add a folder of repositories"
          title="Add a folder of repositories…"
        >
          <FolderPlus className={`ico ${folder.pending ? 'pulse' : ''}`} aria-hidden />
        </button>
      </div>
      <div className="tree" ref={treeRef} data-pane onKeyDown={onTreeKey}>
        {filtering && !groups.length && <div className="empty small">No repositories match.</div>}
        {config.data && !config.data.groups.length && (
          <div className="tree-empty">
            <p>Add the folder you keep your clones in. Every repository under it shows up here.</p>
            <button className="small" disabled={folder.pending} onClick={() => void folder.add()}>
              <FolderPlus className="ico" aria-hidden />
              Add a folder…
            </button>
          </div>
        )}
        {groups.map((g) => (
          <div key={g.id} className={`group ${g.id === PINNED ? 'pinned' : ''}`}>
            <button
              className="group-head"
              data-key={'g:' + g.id}
              tabIndex={tabStop === 'g:' + g.id ? 0 : -1}
              onFocus={() => setFocusKey('g:' + g.id)}
              title={g.name}
              aria-expanded={filtering || !collapsed[g.id]}
              onClick={() => setCollapsed((c) => ({ ...c, [g.id]: !c[g.id] }))}
              onContextMenu={(e) => (g.id === PINNED ? e.preventDefault() : groupMenu(g.id)(e))}
            >
              {collapsed[g.id] && !filtering ? (
                <ChevronRight className="chevron" aria-hidden />
              ) : (
                <ChevronDown className="chevron" aria-hidden />
              )}
              {g.id === PINNED && <Pin className="group-pin" aria-hidden />}
              <span className="group-name">{g.name}</span>
              <span className="count">{g.repos.length}</span>
            </button>
            {/* The group's menu (add or remove folders, remove the group) without a right-click. */}
            {g.id !== PINNED && (
              <button
                className="icon group-more"
                // A pointer shortcut: the heading itself opens the same menu (right-click, Menu key).
                tabIndex={-1}
                aria-hidden
                title="Add or remove folders"
                onClick={(e) => groupMenu(g.id)(e)}
              >
                <Ellipsis className="ico" aria-hidden />
              </button>
            )}
            {(filtering || !collapsed[g.id]) &&
              g.repos.map((r) => {
                const s = summaries[r.path]
                const active = view.kind === 'repo' && view.path === r.path
                const branch = railBranch(s)
                return (
                  <button
                    key={r.path}
                    className={`repo-item ${active ? 'active' : ''} ${statusClass(s).split(' ')[1] === 'clean' ? 'quiet' : ''}`}
                    data-key={g.prefix + r.path}
                    tabIndex={tabStop === g.prefix + r.path ? 0 : -1}
                    onFocus={() => setFocusKey(g.prefix + r.path)}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setView({ kind: 'repo', path: r.path })}
                    onContextMenu={repoMenu(r.path)}
                    title={`${r.name}${branch ? ` · ${branch.full}` : ''}\n${r.path}`}
                  >
                    <StatusMark summary={s} />
                    <span className="repo-name">{r.name}</span>
                    {/* Only off-trunk branches show, so a repo left on a feature branch stands out. */}
                    {branch && (
                      <span className={`repo-branch mono ${s?.detached ? 'detached' : ''}`}>
                        {/* The tag runs right to left so it truncates at the start; the name stays left to right. */}
                        <bdi dir="ltr">
                          <span className="sr-only">on </span>
                          <BranchName name={branch.label} />
                        </bdi>
                      </span>
                    )}
                    <BusyDot path={r.path} />
                    {/* The rail shows only the mark; the counts stay for screen readers. */}
                    <SpokenCounts summary={s} />
                  </button>
                )
              })}
          </div>
        ))}
      </div>
      <div className="rail-foot">
        <button
          className={`nav-item nav-settings ${view.kind === 'settings' ? 'active' : ''}`}
          onClick={() => setView({ kind: 'settings' })}
          title="Settings (Ctrl+,)"
        >
          <SettingsIcon className="ico" aria-hidden />
          <span className="nav-label">Settings</span>
        </button>
        <ThemeToggle />
      </div>
    </nav>
  )
}

/** "3 uncommitted", "2 behind", "1 ahead", for screen readers only. */
function SpokenCounts({ summary: s }: { summary: RepoSummary | undefined }) {
  const changes = s ? s.staged + s.unstaged + s.conflicted : 0
  return (
    <>
      {changes > 0 && <span className="sr-only">{changes} uncommitted</span>}
      {!!s?.behind && <span className="sr-only">{s.behind} behind</span>}
      {!!s?.ahead && <span className="sr-only">{s.ahead} ahead</span>}
    </>
  )
}

/** Flips between light and the last dark theme chosen (Dark or Midnight) in one click; Settings →
 * Appearance picks the dark theme, or follows Windows. */
function ThemeToggle() {
  const next = isDark(useTheme().resolved) ? 'light' : darkTheme()
  const label = `Switch to ${next} theme`
  return (
    <button className="icon theme-toggle" title={label} aria-label={label} onClick={() => saveThemePref(next)}>
      {next === 'light' ? <Sun className="ico" aria-hidden /> : <Moon className="ico" aria-hidden />}
    </button>
  )
}
