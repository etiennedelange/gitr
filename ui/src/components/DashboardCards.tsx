import { AppWindow, CloudDownload, CloudUpload, Code, Ellipsis, GitBranch, SquareTerminal } from 'lucide-react'
import { api } from '../api'
import { notifyError, useBatch, useBatchRunning } from '../hooks'
import { useApp, type Fresh } from '../store'
import { useRepoMenu } from '../repoMenu'
import { useGroupMenu } from '../groupMenu'
import { absoluteTime, relativeTime } from '../lib/time'
import { needsAttention, statusClass, type Row } from '../lib/git'
import { runPush } from '../lib/send'
import { BranchName, CountChips, StatusMark } from './Marks'
import { RepoStatusText } from './RepoStatusText'
import type { DashboardView } from '../layout'
import type { RepoSummary } from '../types'

/** A run of cards under one heading ("Needs attention", a group); no label for an unbanded list. */
export interface CardSection {
  key: string
  label?: string
  count?: number
  /** The band is a group's own heading. */
  group?: boolean
  /** A group band's one line: "3 with changes · 2 behind". */
  summary?: string
  rows: Row[]
}

/**
 * The index of the card above (`dir` -1) or below (+1) card `at`, counting through sections of
 * `sizes` cards laid out `cols` to a row: the same column one row up or down, which may be the
 * previous or next section's nearest row (its last card when that row is shorter). `at` when there
 * is none.
 */
export function cardAbove(sizes: number[], at: number, cols: number, dir: 1 | -1): number {
  let start = 0
  let sec = 0
  while (sec < sizes.length && at >= start + sizes[sec]) start += sizes[sec++]
  if (sec >= sizes.length) return at
  const idx = at - start
  const col = idx % cols
  const row = Math.floor(idx / cols)
  if (dir === 1 && (row + 1) * cols < sizes[sec]) return start + Math.min((row + 1) * cols + col, sizes[sec] - 1)
  if (dir === -1 && row > 0) return at - cols
  // Into the next or previous section that has cards.
  for (let s = sec + dir, from = dir === 1 ? start + sizes[sec] : start; s >= 0 && s < sizes.length; s += dir) {
    if (dir === -1) from -= sizes[s]
    if (sizes[s]) {
      const target = dir === 1 ? Math.min(col, sizes[s] - 1) : Math.min(Math.floor((sizes[s] - 1) / cols) * cols + col, sizes[s] - 1)
      return from + target
    }
    if (dir === 1) from += sizes[s]
  }
  return at
}

/** How long a card's highlight plays after something new arrives; it matches the CSS animation. */
export const FLASH_MS = 1600

const HOST: Record<string, string> = { github: 'GitHub', ado: 'Azure DevOps' }

const FRESH_LABEL: Record<Fresh['kind'], string> = {
  trouble: 'New problem',
  behind: 'New incoming commits',
  dirty: 'New changes',
  ahead: 'New outgoing commits',
}

interface Props {
  view: Exclude<DashboardView, 'table'>
  sections: CardSection[]
  cursor: string | null
  setCursor: (path: string) => void
  /** There is more than one group, so a card outside its group's band names it. */
  grouped: boolean
  groupNames: Map<string, string>
}

/** The dashboard as cards: compact ones in a dense grid, or detailed ones with the last commit. */
export function DashboardCards({ view, sections, cursor, setCursor, grouped, groupNames }: Props) {
  const bandMenu = useBandMenu()
  return (
    <>
      {sections.map((sec, i) => (
        <section key={sec.key} className="card-section" aria-label={sec.label}>
          {sec.label && (
            <div className={`card-band ${i === 0 ? 'first' : ''}`} onContextMenu={bandMenu(sec.key)}>
              <span className="band-label">{sec.label}</span>
              <span className="band-count">{sec.count}</span>
              <BandMenuButton band={sec.key} label={sec.label} />
              {sec.summary && <span className="band-summary">{sec.summary}</span>}
            </div>
          )}
          <div className={`card-grid ${view}`}>
            {sec.rows.map((row) => (
              <RepoCard
                key={row.repo.path}
                view={view}
                row={row}
                cursor={row.repo.path === cursor}
                setCursor={setCursor}
                // Under its group's own heading a card doesn't repeat the group.
                groupName={grouped && !sec.group ? groupNames.get(row.repo.groupId) : undefined}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

function RepoCard({
  view,
  row,
  cursor,
  setCursor,
  groupName,
}: {
  view: Props['view']
  row: Row
  cursor: boolean
  setCursor: (path: string) => void
  groupName: string | undefined
}) {
  const { repo, summary: s } = row
  const setView = useApp((st) => st.setView)
  const failed = useApp((st) => st.batch[repo.path]?.state === 'error')
  const fresh = useApp((st) => st.fresh[repo.path])
  const markSeen = useApp((st) => st.markSeen)
  const busy = useApp((st) => !!st.busy[repo.path])
  const batch = useBatch()
  const running = useBatchRunning()
  const repoMenu = useRepoMenu()
  const open = () => {
    markSeen(repo.path)
    setView({ kind: 'repo', path: repo.path })
  }
  // Played once per arrival: the key is its time, and once it is old a re-render draws no flash.
  const flashing = !!fresh && Date.now() - fresh.at < FLASH_MS
  const behind = s?.behind ?? 0
  const ahead = s?.ahead ?? 0

  const tools = (
    <span className="card-tools">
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
        title="Open terminal here"
        aria-label={`Open a terminal in ${repo.name}`}
        onClick={(e) => {
          e.stopPropagation()
          api.openWith(repo.path, 'terminal').catch(notifyError)
        }}
      >
        <SquareTerminal className="ico" aria-hidden />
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
  )
  // What the repo is waiting for: a pull when it is behind, a push when it is ahead (both when
  // the branches diverged: the rejected push's toast offers to rebase or merge). Quiet buttons in
  // the state's ink, so they never compete with a primary button.
  const waiting = !s?.operation && !s?.error
  const pull = waiting && behind > 0 && (
    <button
      className="quiet small next next-behind"
      tabIndex={-1}
      disabled={running}
      title={`Pull ${behind} incoming commit${behind === 1 ? '' : 's'}`}
      onClick={(e) => {
        e.stopPropagation()
        batch.mutate({ op: 'pull', paths: [repo.path], interactive: true })
      }}
    >
      <CloudDownload className="ico" aria-hidden />
      Pull ↓{behind}
    </button>
  )
  const push = waiting && ahead > 0 && !!s?.upstream && (
    <button
      className="quiet small next next-ahead"
      tabIndex={-1}
      disabled={running || busy}
      title={`Push ${ahead} outgoing commit${ahead === 1 ? '' : 's'} to ${s.upstream}`}
      onClick={(e) => {
        e.stopPropagation()
        void pushFromCard(repo.path, repo.name, ahead)
      }}
    >
      <CloudUpload className="ico" aria-hidden />
      Push ↑{ahead}
    </button>
  )

  return (
    <article
      className={`repo-card ${view} ${cursor ? 'cursor' : ''} ${needsAttention(s, failed) ? 'urgent' : ''} ${statusClass(s).split(' ')[1] === 'clean' ? 'quiet' : ''}`}
      data-path={repo.path}
      aria-label={repo.name}
      aria-current={cursor ? 'true' : undefined}
      onClick={() => {
        setCursor(repo.path)
        markSeen(repo.path)
      }}
      onMouseEnter={() => markSeen(repo.path)}
      onDoubleClick={open}
      onContextMenu={repoMenu(repo.path)}
    >
      {flashing && <span key={fresh.at} className={`card-flash ${fresh.kind}`} aria-hidden />}
      <div className="card-body">
        <div className="card-top">
          <StatusMark summary={s} />
          <button className="link repo-link card-name" tabIndex={-1} onClick={open} title={repo.path}>
            {repo.name}
          </button>
          {groupName && <span className="card-group">{groupName}</span>}
          <span className="card-counts">
            {view === 'compact' && <CountChips summary={s} />}
            {fresh && !fresh.seen && (
              <span className={`fresh-dot ${fresh.kind}`} title={`${FRESH_LABEL[fresh.kind]} since you last looked`}>
                <span className="sr-only">{FRESH_LABEL[fresh.kind]}</span>
              </span>
            )}
          </span>
          {view === 'detailed' && s?.remote && (
            <button
              className="link card-remote"
              tabIndex={-1}
              title={`Open ${repo.name} on ${HOST[s.remote.kind] ?? 'the web'}`}
              onClick={(e) => {
                e.stopPropagation()
                api.openRemote(repo.path, { kind: 'repo' }).catch(notifyError)
              }}
            >
              {HOST[s.remote.kind] ?? s.remote.owner}
            </button>
          )}
        </div>
        <div className="card-branch mono" title={s?.branch ? (s.upstream ? `${s.branch} → ${s.upstream}` : s.branch) : undefined}>
          <GitBranch className="ico" aria-hidden />
          <span className="ellipsis">{s?.detached ? '(detached)' : s?.branch ? <BranchName name={s.branch} /> : '…'}</span>
          {view === 'detailed' && s?.upstream && <span className="card-upstream ellipsis">→ {s.upstream}</span>}
        </div>
        {view === 'compact' ? (
          <div className="card-mid">
            <span className="ellipsis status-cell">
              <RepoStatusText
                path={repo.path}
                summary={s}
                idle={s && !changesOf(s) && !s.behind && !s.ahead && <span className="muted">Up to date</span>}
              />
            </span>
          </div>
        ) : (
          <Detail path={repo.path} summary={s} />
        )}
      </div>
      <div className="card-foot">
        {view === 'detailed' && (
          <span className="ellipsis status-cell card-word">
            <RepoStatusText path={repo.path} summary={s} hideError idle={s && <IdleWord s={s} />} />
          </span>
        )}
        {tools}
        {(pull || push) && (
          <span className="card-next">
            {pull}
            {push}
          </span>
        )}
      </div>
    </article>
  )
}

/**
 * Pushes as the repo view does. A hook that rejects the push is recorded for the repo's hook
 * panel, which the dashboard doesn't show, so the failure also gets a toast that opens it.
 */
async function pushFromCard(path: string, name: string, ahead: number) {
  if (await runPush(path, ahead)) return
  const failed = useApp.getState().hookRuns[path]?.failed
  if (!failed) return
  useApp.getState().toast('error', `${name}: ${failed.error.message}`, failed.error.detail ?? null, null, {
    label: 'Show hook output',
    run: async () => useApp.getState().setView({ kind: 'repo', path }),
  })
}

const changesOf = (s: RepoSummary) => s.staged + s.unstaged + s.conflicted

/** The detailed card's middle: changes, behind and ahead side by side, then the last commit. */
function Detail({ path, summary: s }: { path: string; summary: RepoSummary | undefined }) {
  if (!s) return <div className="card-detail" />
  const changes = s.staged + s.unstaged + s.conflicted
  const pct = (n: number) => `${(n / changes) * 100}%`
  const head = s.lastCommit
  return (
    <div className="card-detail">
      {s.error ? (
        <p className="card-alert" title={path}>
          {s.error}
        </p>
      ) : (
        <>
          <div className="card-stats">
            <Stat n={changes} mark="±" cls="dirty" label="changes" />
            <Stat n={s.behind} mark="↓" cls="behind" label="behind" />
            <Stat n={s.ahead} mark="↑" cls="ahead" label="ahead" />
          </div>
          {changes > 0 && (
            <div
              className="card-mix"
              role="img"
              aria-label={[
                s.conflicted && `${s.conflicted} conflicted`,
                s.staged && `${s.staged} staged`,
                s.unstaged && `${s.unstaged} unstaged`,
              ]
                .filter(Boolean)
                .join(', ')}
            >
              {s.conflicted > 0 && <span className="mix-conflict" style={{ width: pct(s.conflicted) }} />}
              {s.staged > 0 && <span className="mix-staged" style={{ width: pct(s.staged) }} />}
              {s.unstaged > 0 && <span className="mix-unstaged" style={{ width: pct(s.unstaged) }} />}
            </div>
          )}
        </>
      )}
      {head && (
        <div className="card-commit">
          {s.head && <span className="mono sha">{s.head.slice(0, 7)}</span>}
          <span className="ellipsis subject" title={head.subject}>
            {head.subject}
          </span>
          <span className="when" title={absoluteTime(head.time)}>
            {relativeTime(head.time)}
          </span>
        </div>
      )}
    </div>
  )
}

function Stat({ n, mark, cls, label }: { n: number; mark: string; cls: string; label: string }) {
  return (
    <span className={`card-stat ${n ? cls : 'zero'}`}>
      <b aria-hidden>{n ? `${mark}${n}` : '–'}</b>
      <span aria-hidden>{label}</span>
      <span className="sr-only">
        {n || 'no'} {label}
      </span>
    </span>
  )
}

/** The detailed card's foot when nothing else is going on: what the counts add up to. */
function IdleWord({ s }: { s: RepoSummary }) {
  const parts = [s.staged && `${s.staged} staged`, s.unstaged && `${s.unstaged} unstaged`].filter(Boolean)
  if (parts.length) return <span className="muted">{parts.join(' · ')}</span>
  if (s.behind || s.ahead) return null
  return <span className="muted">Up to date</span>
}

/** A group band's menu, on right-click; other bands (attention, "Other") have none. */
export function useBandMenu() {
  const groupMenu = useGroupMenu()
  return (band: string) => (e: { preventDefault(): void }) => {
    if (band.startsWith('group:')) groupMenu(band.slice(6))(e)
  }
}

/** The same menu from a button that shows on hover, so it can be found without a right-click. */
export function BandMenuButton({ band, label }: { band: string; label: string }) {
  const menu = useBandMenu()
  if (!band.startsWith('group:')) return null
  return (
    <button className="icon band-more" aria-label={`${label} options`} title="Add or remove folders" onClick={menu(band)}>
      <Ellipsis className="ico" aria-hidden />
    </button>
  )
}
