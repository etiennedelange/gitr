import { describe, expect, it } from 'vite-plus/test'
import type { FileEntry, Hunk, RepoSummary } from '../types'
import { fileStatus, matchesFilter, railBranch, sortRows, splitChanges, statusLetter, toSplitRows } from './git'

const file = (p: Partial<FileEntry>): FileEntry => ({
  path: 'a.txt',
  origPath: null,
  index: '.',
  worktree: '.',
  untracked: false,
  conflicted: false,
  ...p,
})

const summary = (p: Partial<RepoSummary>): RepoSummary => ({
  path: 'x',
  branch: 'main',
  detached: false,
  upstream: null,
  ahead: 0,
  behind: 0,
  staged: 0,
  unstaged: 0,
  conflicted: 0,
  remote: null,
  error: null,
  operation: null,
  ...p,
})

const row = (name: string, s?: Partial<RepoSummary>) => ({
  repo: { path: name, name, groupId: 'g' },
  summary: s ? summary(s) : undefined,
})

describe('splitChanges', () => {
  it('puts partially staged files on both sides', () => {
    const files = [
      file({ path: 'both', index: 'M', worktree: 'M' }),
      file({ path: 'new', untracked: true, worktree: '?' }),
      file({ path: 'staged', index: 'A' }),
      file({ path: 'conflict', conflicted: true, index: 'U', worktree: 'U' }),
    ]
    const { staged, unstaged } = splitChanges(files)
    expect(staged.map((f) => f.path)).toEqual(['both', 'staged'])
    expect(unstaged.map((f) => f.path)).toEqual(['conflict', 'both', 'new'])
  })

  it('shows side-specific letters', () => {
    const f = file({ index: 'A', worktree: 'M' })
    expect(statusLetter(f, true)).toBe('A')
    expect(statusLetter(f, false)).toBe('M')
    expect(statusLetter(file({ untracked: true }), false)).toBe('A')
    expect(fileStatus(file({ untracked: true }), false)).toEqual({ letter: 'A', kind: 'untracked', label: 'New file (untracked)' })
  })

  it("marks a conflict with git's U for unmerged, not C (which is a copy)", () => {
    const f = file({ conflicted: true, index: 'U', worktree: 'U' })
    expect(statusLetter(f, false)).toBe('U')
    expect(fileStatus(f, false)).toEqual({ letter: 'U', kind: 'conflict', label: 'Conflicted' })
    expect(fileStatus(file({ index: 'C' }), true)).toEqual({ letter: 'C', kind: 'copied', label: 'Copied' })
  })
})

describe('toSplitRows', () => {
  it('pairs removals with additions and keeps context aligned', () => {
    const hunk: Hunk = {
      header: '@@',
      oldStart: 1,
      newStart: 1,
      lines: [
        { kind: 'context', oldNo: 1, newNo: 1, text: 'a' },
        { kind: 'remove', oldNo: 2, newNo: null, text: 'b' },
        { kind: 'remove', oldNo: 3, newNo: null, text: 'c' },
        { kind: 'add', oldNo: null, newNo: 2, text: 'B' },
        { kind: 'context', oldNo: 4, newNo: 3, text: 'd' },
        { kind: 'add', oldNo: null, newNo: 4, text: 'e' },
      ],
    }
    const rows = toSplitRows(hunk).map((r) => [r.left?.text ?? null, r.right?.text ?? null])
    expect(rows).toEqual([
      ['a', 'a'],
      ['b', 'B'],
      ['c', null],
      ['d', 'd'],
      [null, 'e'],
    ])
  })
})

describe('dashboard rows', () => {
  it('filters by text on name or branch', () => {
    expect(matchesFilter(row('Api', { branch: 'feature/AB-1' }), 'all', 'ab-1')).toBe(true)
    expect(matchesFilter(row('Api'), 'all', 'web')).toBe(false)
  })

  it('filters by state', () => {
    expect(matchesFilter(row('a', { unstaged: 2 }), 'dirty', '')).toBe(true)
    expect(matchesFilter(row('a', {}), 'dirty', '')).toBe(false)
    expect(matchesFilter(row('a', { error: 'x' }), 'attention', '')).toBe(true)
    expect(matchesFilter(row('a', { operation: 'merging' }), 'attention', '')).toBe(true)
    expect(matchesFilter(row('a', { conflicted: 1 }), 'attention', '')).toBe(true)
    expect(matchesFilter(row('a', { unstaged: 3, behind: 2 }), 'attention', '')).toBe(false)
    // The last Fetch all / Pull all failed on it.
    expect(matchesFilter(row('a', {}), 'attention', '', true)).toBe(true)
  })

  it('sorts problems first by status', () => {
    const rows = [row('clean', {}), row('err', { error: 'boom' }), row('dirty', { staged: 1 }), row('unknown')]
    expect(sortRows(rows, 'status').map((r) => r.repo.name)).toEqual(['err', 'dirty', 'clean', 'unknown'])
    expect(sortRows(rows, 'name').map((r) => r.repo.name)).toEqual(['clean', 'dirty', 'err', 'unknown'])
  })
})

import { ago, branchNameProblem } from './git'

describe('ago', () => {
  const at = (secs: number) => Date.now() / 1000 - secs
  it('formats each range in its own unit', () => {
    expect(ago(at(20))).toBe('now')
    expect(ago(at(5 * 60))).toBe('5m')
    expect(ago(at(59.6 * 60))).toBe('59m')
    expect(ago(at(3 * 3600))).toBe('3h')
    expect(ago(at(10 * 86400))).toBe('10d')
    expect(ago(at(90 * 86400))).toBe('3mo')
    expect(ago(at(800 * 86400))).toBe('2y')
  })
})

describe('branchNameProblem', () => {
  it('accepts normal names', () => {
    for (const n of ['feature/x', 'fix-123', 'release_1.2']) expect(branchNameProblem(n)).toBeNull()
  })
  it('explains what is wrong with names git refuses', () => {
    expect(branchNameProblem('has space')).toMatch(/space/)
    expect(branchNameProblem('-leading')).toMatch(/start with/)
    expect(branchNameProblem('a..b')).toMatch(/\.\./)
    expect(branchNameProblem('trailing/')).toMatch(/end with/)
    expect(branchNameProblem('x.lock')).toMatch(/\.lock/)
    expect(branchNameProblem('a:b')).toMatch(/:/)
    expect(branchNameProblem('')).toBeNull()
  })
})

import { freshKind, stillFresh } from './git'

describe('freshKind', () => {
  const s = (p: Partial<RepoSummary>): RepoSummary => ({
    path: 'r',
    branch: 'main',
    detached: false,
    upstream: 'origin/main',
    ahead: 0,
    behind: 0,
    staged: 0,
    unstaged: 0,
    conflicted: 0,
    remote: null,
    error: null,
    operation: null,
    ...p,
  })

  it('has nothing to compare with on the first summary', () => {
    expect(freshKind(undefined, s({ behind: 3 }))).toBeNull()
  })

  it('names what went up, trouble first', () => {
    expect(freshKind(s({}), s({ behind: 1, unstaged: 1 }))).toBe('behind')
    expect(freshKind(s({}), s({ unstaged: 1 }))).toBe('dirty')
    expect(freshKind(s({}), s({ ahead: 1 }))).toBe('ahead')
    expect(freshKind(s({}), s({ error: 'boom', behind: 2 }))).toBe('trouble')
    expect(freshKind(s({ conflicted: 1 }), s({ conflicted: 2 }))).toBe('trouble')
  })

  it('does not take staging part of a file for a new change', () => {
    // A partly staged file counts once as staged and once as unstaged.
    expect(freshKind(s({ unstaged: 1 }), s({ staged: 1, unstaged: 1 }))).toBeNull()
    expect(freshKind(s({ unstaged: 2 }), s({ staged: 2 }))).toBeNull()
    expect(freshKind(s({ staged: 2 }), s({ unstaged: 2 }))).toBeNull()
    expect(freshKind(s({ staged: 1, unstaged: 1 }), s({ staged: 1, unstaged: 2 }))).toBe('dirty')
  })

  it('ignores what only went down or stayed', () => {
    expect(freshKind(s({ behind: 3 }), s({ behind: 1 }))).toBeNull()
    expect(freshKind(s({ behind: 3 }), s({ behind: 3 }))).toBeNull()
    expect(freshKind(s({ ahead: 2 }), s({ ahead: 2 }))).toBeNull()
    expect(freshKind(s({ conflicted: 1 }), s({ conflicted: 1 }))).toBeNull()
    expect(freshKind(s({ error: 'boom' }), s({ error: 'boom' }))).toBeNull()
    expect(freshKind(s({ staged: 2 }), s({ unstaged: 2 }))).toBeNull()
  })

  it('stays fresh only while the state is there', () => {
    expect(stillFresh('behind', s({ behind: 1 }))).toBe(true)
    expect(stillFresh('behind', s({}))).toBe(false)
    expect(stillFresh('trouble', s({ conflicted: 1 }))).toBe(true)
    expect(stillFresh('dirty', s({ ahead: 1 }))).toBe(false)
    expect(stillFresh('ahead', s({ ahead: 1 }))).toBe(true)
    expect(stillFresh('ahead', s({ behind: 1 }))).toBe(false)
  })
})

describe('railBranch', () => {
  it('says nothing on a trunk branch or before the summary loads', () => {
    expect(railBranch(undefined)).toBeNull()
    expect(railBranch(summary({ branch: 'main' }))).toBeNull()
    expect(railBranch(summary({ branch: 'master' }))).toBeNull()
  })
  it('shows any other branch', () => {
    expect(railBranch(summary({ branch: 'feature/VA-2905' }))).toEqual({ label: 'feature/VA-2905', full: 'feature/VA-2905' })
    expect(railBranch(summary({ branch: 'develop' }))).toEqual({ label: 'develop', full: 'develop' })
  })
  it('shows the short commit of a detached HEAD', () => {
    expect(railBranch(summary({ branch: null, detached: true, head: 'abcdef1234' }))).toEqual({
      label: 'abcdef1',
      full: 'detached at abcdef1',
    })
  })
})

import { rankRepos } from './git'

describe('rankRepos', () => {
  const r = (name: string) => ({ path: `D:/${name}`, name, groupId: 'g' })
  const repos = [r('zeta'), r('alpha'), r('mid'), r('beta')]

  it('lists pinned repos first before anything is typed, each part A to Z', () => {
    expect(rankRepos(repos, '', ['D:/zeta', 'D:/mid']).map((x) => x.name)).toEqual(['mid', 'zeta', 'alpha', 'beta'])
  })

  it('ranks by the query alone once something is typed', () => {
    expect(rankRepos(repos, 'a', ['D:/zeta']).map((x) => x.name)).toEqual(['alpha', 'beta', 'zeta'])
  })
})
