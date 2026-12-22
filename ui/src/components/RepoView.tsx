import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Cloud, CloudDownload, CloudUpload, Code, FolderOpen, GitBranch, GitMerge, Globe, Pin, Square, SquareTerminal } from 'lucide-react'
import { ask } from '../lib/confirm'
import { api } from '../api'
import { splitChanges } from '../lib/git'
import { canContinue, canSkip, operationNoun, operationTitle } from '../lib/operation'
import { reportOutcome, runIntegrate } from '../lib/integrate'
import { abortOperation as abortOp } from '../lib/abortOperation'
import { runPush } from '../lib/send'
import { stopOperation } from '../lib/stop'
import { notifyError, useAction, useBusy, useRepos } from '../hooks'
import { useApp } from '../store'
import { setPinned, usePins } from '../pins'
import type { LinkTarget } from '../types'
import { Changes } from './Changes'
import { Branches } from './Branches'
import { History } from './History'
import { BusyChip, opLabel } from './Busy'
import { HookPanel } from './HookPanel'
import { DropMenu, type DropMenuItem } from './DropMenu'
import { useSyncDrag } from './SyncSpot'

// Shown on the sync buttons themselves, so the busy pill skips them.
const SYNC_OPS = ['fetching', 'pulling', 'pushing']
type SyncKind = 'fetch' | 'pull' | 'push'
/** After a sync button starts its action, clicks on it are ignored this long before they mean Stop. */
export const STOP_GRACE = 600
const SYNC_OP: Record<SyncKind, string> = { fetch: 'fetching', pull: 'pulling', push: 'pushing' }

type Tab = 'changes' | 'history' | 'branches'
const TABS: Tab[] = ['changes', 'history', 'branches']
const TAB_LABEL: Record<Tab, string> = { changes: 'Changes', history: 'History', branches: 'Branches' }
const step = (t: Tab, by: number) => TABS[(TABS.indexOf(t) + by + TABS.length) % TABS.length]

export function RepoView({ path }: { path: string }) {
  const repos = useRepos()
  const repo = repos.data?.find((r) => r.path === path)
  const s = useApp((st) => st.summaries[path])
  const pinned = usePins().includes(path)
  const [tab, setTab] = useState<Tab>('changes')
  // The tab count matches the Changes list (same query): the summary counts an untracked folder
  // once and would disagree with it.
  const status = useQuery({ queryKey: ['status', path], queryFn: () => api.status(path) })
  const changeCount = useMemo(() => {
    if (!status.data) return null
    const { staged, unstaged } = splitChanges(status.data.files)
    return staged.length + unstaged.length
  }, [status.data])

  useEffect(() => {
    api.repoSummary(path).then(useApp.getState().setSummary, notifyError)
  }, [path])

  // The sync button just clicked, until the backend reports its operation running: the backend
  // checks first (is there a remote, how do the branches stand) and busy shows only after a short
  // delay, so without this a click looked ignored for up to a second.
  const [starting, setStartingState] = useState<SyncKind | null>(null)
  // When the last sync action was clicked: a click on its button counts as Stop only after
  // STOP_GRACE, so a double-click (or a few impatient ones) can't start and then stop it.
  const startedAt = useRef(0)
  const setStarting = (kind: SyncKind | null) => {
    if (kind) startedAt.current = Date.now()
    setStartingState(kind)
  }
  const settle = { onSettled: () => setStarting(null) }
  // Interactive: wait for a busy repo instead of being skipped like Fetch all / Pull all.
  const fetch = useAction(() => api.runBatch('fetch', [path], true))
  // Fast-forwards as before; on a diverged branch offers to rebase/merge (never pushes).
  const pull = useAction(() => runIntegrate(path, { push: false, beforeAsk: () => setStarting(null) }))
  // Hook rejections go to the hook panel; see runPush.
  const push = () => {
    setStarting('push')
    void runPush(path, s?.ahead ?? 1).finally(() => setStarting(null))
  }
  // Shared backend state: also covers commits, staging, branch work and Fetch all on this repo.
  const busyOp = useBusy(path)
  const busy = !!busyOp
  useEffect(() => {
    if (busyOp) setStarting(null)
  }, [busyOp])
  const branch = s?.branch ?? null
  // A running fetch, pull or push shows on its own button: it pulses, and a click stops it. One
  // still starting pulses too, but has nothing to stop yet.
  const running: SyncKind | null = busyOp === 'fetching' ? 'fetch' : busyOp === 'pulling' ? 'pull' : busyOp === 'pushing' ? 'push' : null
  const syncRun = running ?? (busy ? null : starting)
  const syncBusy = busy || !!starting
  const stop = () => busyOp && Date.now() - startedAt.current >= STOP_GRACE && void stopOperation(path, busyOp)
  const runTitle = busyOp ? `${opLabel(busyOp)}: click to stop` : starting ? `${opLabel(SYNC_OP[starting])}` : ''
  const stopLabel = (kind: SyncKind) => (running ? `Stop ${SYNC_OP[kind]}` : opLabel(SYNC_OP[kind]))
  const runClass = (kind: SyncKind) => (syncRun === kind ? ` running running-${kind}` : '')
  const sync = useSyncDrag()
  const stopIcon = <Square className="ico stop-ico" aria-hidden />
  // Tooltips say what each sync button does here, so the three never need decoding.
  const upstream = s?.upstream ?? 'the remote'
  const plural = (n: number) => `${n} commit${n === 1 ? '' : 's'}`
  const fetchTitle = `Fetch: check ${upstream} for new commits (your files stay as they are)`
  const pullTitle = s?.operation
    ? `${operationTitle(s.operation)}: finish or abort it first`
    : s?.behind
      ? `Pull: bring ${plural(s.behind)} from ${upstream} into ${branch ?? 'this branch'}`
      : `Pull: nothing new on ${upstream} since the last fetch`
  const pushTitle = s?.detached
    ? 'Detached HEAD: check out a branch to push'
    : !s?.upstream
      ? `Push: publish ${branch ?? 'this branch'} to the remote`
      : s.ahead
        ? `Push: send ${plural(s.ahead)} to ${s.upstream}`
        : `Push: nothing to send, ${s.upstream} is up to date`

  const open = (target: LinkTarget) => api.openRemote(path, target).catch(notifyError)

  const continueOperation = async () => {
    if (!s?.operation) return
    const noun = operationNoun(s.operation)
    try {
      reportOutcome(await api.continueOperation(path), `${noun.charAt(0).toUpperCase()}${noun.slice(1)} finished`)
    } catch (e) {
      notifyError(e)
    }
  }

  const abortOperation = async () => {
    if (s?.operation) await abortOp(path, s.operation)
  }

  // Skip throws away the commit it stopped on and any conflict resolutions made for it.
  const skipCommit = async () => {
    if (!s?.operation) return
    const noun = operationNoun(s.operation)
    const what = s.operation === 'applying-patches' ? 'patch' : 'commit'
    const ok = await ask(
      `Skip the ${what} the ${noun} stopped on? Its changes are left out, and so are any edits you made to resolve its conflicts. ` +
        `The ${noun} then goes on with the rest.`,
      {
        title: `Skip ${what}`,
        kind: 'warning',
        okLabel: `Skip ${what}`,
      },
    )
    if (!ok) return
    try {
      reportOutcome(await api.skipOperation(path), `${noun.charAt(0).toUpperCase()}${noun.slice(1)} finished`)
    } catch (e) {
      notifyError(e)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return
      if (e.key.toLowerCase() === 'o' && !e.shiftKey) {
        e.preventDefault()
        open(branch ? { kind: 'branch', branch } : { kind: 'repo' })
      } else if (e.key === 'Tab') {
        e.preventDefault()
        setTab((t) => step(t, e.shiftKey ? -1 : 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, branch])

  const remoteItems: DropMenuItem[] = [
    { label: 'Repository', onSelect: () => open({ kind: 'repo' }) },
    ...(branch
      ? [
          { label: `Branch ${branch} (Ctrl+O)`, onSelect: () => open({ kind: 'branch', branch }) },
          { label: 'Create pull request', onSelect: () => open({ kind: 'pullRequest', branch, target: null }) },
        ]
      : []),
  ]
  const openItems: DropMenuItem[] = [
    { label: 'Explorer', onSelect: () => api.openWith(path, 'explorer').catch(notifyError) },
    { label: 'Terminal', onSelect: () => api.openWith(path, 'terminal').catch(notifyError) },
    { label: 'VS Code', onSelect: () => api.openWith(path, 'vsCode').catch(notifyError) },
    { label: 'Visual Studio', onSelect: () => api.openWith(path, 'visualStudio').catch(notifyError) },
  ]

  // Beside the branch it syncs by default, close to where the mouse works; press and hold to move it.
  const syncGroup = (
    <div {...sync.groupProps} role="group" aria-label="Sync">
      <button
        className={`icon${runClass('fetch')}`}
        disabled={syncBusy && syncRun !== 'fetch'}
        onClick={() => {
          if (syncRun === 'fetch') return stop()
          setStarting('fetch')
          fetch.mutate([], settle)
        }}
        aria-label={syncRun === 'fetch' ? stopLabel('fetch') : 'Fetch'}
        title={syncRun === 'fetch' ? runTitle : fetchTitle}
      >
        <Cloud className={`ico ${syncRun === 'fetch' ? 'pulse' : ''}`} aria-hidden />
        {running === 'fetch' && stopIcon}
      </button>
      <button
        className={`icon ${s?.behind ? 'counted next next-behind' : s ? 'idle' : ''}${runClass('pull')}`}
        disabled={(syncBusy && syncRun !== 'pull') || (!syncBusy && !!s?.operation)}
        onClick={() => {
          if (syncRun === 'pull') return stop()
          setStarting('pull')
          pull.mutate([], settle)
        }}
        aria-label={syncRun === 'pull' ? stopLabel('pull') : `Pull${s?.behind ? ` (${s.behind})` : ''}`}
        title={syncRun === 'pull' ? runTitle : pullTitle}
      >
        <CloudDownload className={`ico ${syncRun === 'pull' ? 'pulse' : ''}`} aria-hidden />
        {running === 'pull' && stopIcon}
        {s?.behind ? (
          <span className="count" aria-hidden>
            {s.behind}
          </span>
        ) : null}
      </button>
      <button
        className={`icon ${s?.ahead ? 'counted next next-ahead' : s?.upstream ? 'idle' : ''}${runClass('push')}`}
        disabled={(syncBusy && syncRun !== 'push') || (!syncBusy && !!s?.detached)}
        aria-label={syncRun === 'push' ? stopLabel('push') : `Push${s?.ahead ? ` (${s.ahead})` : ''}`}
        title={syncRun === 'push' ? runTitle : pushTitle}
        onClick={() => (syncRun === 'push' ? stop() : push())}
      >
        <CloudUpload className={`ico ${syncRun === 'push' ? 'pulse' : ''}`} aria-hidden />
        {running === 'push' && stopIcon}
        {s?.ahead ? (
          <span className="count" aria-hidden>
            {s.ahead}
          </span>
        ) : null}
      </button>
    </div>
  )

  return (
    <div className="repo-view">
      {/* The centre spot shows while the sync buttons sit there or are lifted to move. */}
      <header className={`toolbar repo-head${sync.spot === 'center' || sync.lifted ? ' sync-centred' : ''}`}>
        <div className="title">
          {sync.spot === 'start' ? syncGroup : sync.slot('start')}
          <h1 title={repo?.path ?? path}>{repo?.name ?? path}</h1>
          {/* Pinned repos head the sidebar and Ctrl+P; the outline pin shows only on hover or focus. */}
          <button
            className={`icon pin-toggle ${pinned ? 'on' : ''}`}
            aria-pressed={pinned}
            aria-label="Pin to top"
            title={pinned ? 'Unpin from the top of the sidebar' : 'Pin to the top of the sidebar'}
            onClick={() => setPinned(path, !pinned)}
          >
            <Pin className="ico" aria-hidden />
          </button>
          <span className="branch-line">
            <button
              className="branch-name"
              title={`${branch ?? 'No branch'}: switch branch (Branches tab)`}
              onClick={() => setTab('branches')}
            >
              <GitBranch className="ico" aria-hidden />
              <span className="branch-text">{s?.detached ? '(detached)' : (branch ?? '…')}</span>
            </button>
            {s?.upstream ? (
              <span className="upstream selectable" title={s.upstream}>
                → {s.upstream}
              </span>
            ) : s ? (
              <span className="upstream none">No upstream</span>
            ) : null}
          </span>
          {sync.spot === 'branch' ? syncGroup : sync.slot('branch')}
          {/* What the repo is doing (fetch, commit, …) and Stop, next to the buttons that start most of it. */}
          <BusyChip path={path} except={SYNC_OPS} />
          {/* The centre spot: the title's leftover space, with the buttons centred in it. */}
          <div className="sync-centre">{sync.spot === 'center' ? syncGroup : sync.slot('center')}</div>
        </div>
        <div className="spacer" />
        <div className="head-actions">
          {sync.spot === 'end' ? syncGroup : sync.slot('end')}
          {s?.remote && <DropMenu label={`Open in ${s.remote.kind === 'ado' ? 'ADO' : 'GitHub'}`} icon={Globe} items={remoteItems} />}
          <DropMenu label="Open" icon={FolderOpen} items={openItems} />
        </div>
      </header>
      {s?.error && <div className="banner error selectable">{s.error}</div>}
      <HookPanel path={path} />
      {s?.operation && (
        <div className={`banner operation ${s.conflicted > 0 ? 'conflicted' : ''}`} role="status">
          <GitMerge className="ico" aria-hidden />
          <span className="operation-text">
            {operationTitle(s.operation)}
            {s.operation !== 'bisecting' && (
              <span className="muted">{s.conflicted === 1 ? '1 conflicted file' : `${s.conflicted} conflicted files`}</span>
            )}
          </span>
          <span className="actions">
            {canContinue(s.operation) && (
              <button
                className="small primary"
                disabled={busy || s.conflicted > 0}
                title={s.conflicted > 0 ? 'Resolve and stage the conflicted files first' : `Continue the ${operationNoun(s.operation)}`}
                onClick={() => void continueOperation()}
              >
                Continue
              </button>
            )}
            {canSkip(s.operation) && (
              <button
                className="small"
                disabled={busy}
                title={`Leave out the ${s.operation === 'applying-patches' ? 'patch' : 'commit'} it stopped on and go on with the rest`}
                onClick={() => void skipCommit()}
              >
                Skip
              </button>
            )}
            <button className="small" disabled={busy} onClick={() => void abortOperation()}>
              {s.operation === 'bisecting' ? 'End bisect' : 'Abort'}
            </button>
            <button className="small" onClick={() => api.openWith(path, 'terminal').catch(notifyError)}>
              <SquareTerminal className="ico" aria-hidden />
              Open terminal
            </button>
            <button className="small" onClick={() => api.openWith(path, 'vsCode').catch(notifyError)}>
              <Code className="ico" aria-hidden />
              Open in VS Code
            </button>
          </span>
        </div>
      )}
      <div
        className="tabs"
        role="tablist"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          const next = step(tab, e.key === 'ArrowRight' ? 1 : -1)
          setTab(next)
          document.getElementById(`tab-${next}`)?.focus()
        }}
      >
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            id={`tab-${t}`}
            aria-controls="repo-panel"
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            title={`${TAB_LABEL[t]} (Ctrl+Tab cycles)`}
            className={tab === t ? 'on' : ''}
            onClick={() => setTab(t)}
          >
            {TAB_LABEL[t]}
            {t === 'changes' && changeCount !== null ? ' ' : null}
            {t === 'changes' && changeCount !== null ? <span className="tab-count">{changeCount}</span> : null}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="repo-panel" aria-labelledby={`tab-${tab}`} className="repo-panel">
        {tab === 'changes' && <Changes path={path} />}
        {tab === 'history' && <History path={path} remote={s?.remote ?? null} />}
        {tab === 'branches' && <Branches path={path} remote={s?.remote ?? null} onSwitched={() => setTab('changes')} />}
      </div>
    </div>
  )
}
