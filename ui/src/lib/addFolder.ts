import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { open } from '@tauri-apps/plugin-dialog'
import { ask } from './confirm'
import { api } from '../api'
import { notifyError, useRescan } from '../hooks'
import { useApp } from '../store'
import type { Config, Group, RepoEntry } from '../types'

/** "D:\Repos\" → "Repos". */
export const folderName = (p: string) =>
  p
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .pop() || p

/** Windows paths compare without case, slash style or a trailing separator. */
const norm = (p: string) =>
  p
    .replace(/[\\/]+$/, '')
    .replace(/\//g, '\\')
    .toLowerCase()

/** The group whose folders already cover `dir` (the same folder, one inside it, or one around it). */
export function overlapping(groups: Group[], dir: string): { group: Group; root: string } | null {
  const d = norm(dir)
  for (const group of groups) {
    for (const root of group.roots) {
      const r = norm(root)
      if (d === r || d.startsWith(r + '\\') || r.startsWith(d + '\\')) return { group, root }
    }
  }
  return null
}

export const pickFolder = async () => {
  const dir = await open({ directory: true, multiple: false, title: 'Choose a folder containing repositories' })
  return typeof dir === 'string' ? dir : null
}

/**
 * Adds a folder of repositories from anywhere in the app: as a new group named after the folder,
 * or to an existing group. Saves the settings straight away and rescans, so the repositories
 * appear without a trip to Settings. Unsaved Settings edits keep the new folder too.
 */
export function useAddFolder() {
  const qc = useQueryClient()
  const rescan = useRescan()
  const [pending, setPending] = useState(false)

  /** Adds `given`, or a folder the user picks, as a new group or to the group `groupId`. */
  const add = async (groupId?: string, given?: string) => {
    const saved = qc.getQueryData<Config>(['config'])
    if (!saved || pending) return
    const dir = given ?? (await pickFolder())
    if (!dir) return
    const { toast } = useApp.getState()
    const clash = overlapping(saved.groups, dir)
    if (clash) {
      toast(
        'info',
        norm(clash.root) === norm(dir)
          ? `${dir} is already in ${clash.group.name}`
          : `${dir} overlaps ${clash.root} in ${clash.group.name}. Change the folders in Settings.`,
      )
      return
    }
    const target = groupId ? saved.groups.find((g) => g.id === groupId) : undefined
    const added: Group = target
      ? { ...target, roots: [...target.roots, dir] }
      : { id: crypto.randomUUID(), name: folderName(dir), roots: [dir] }
    const withFolder = (c: Config): Config => ({
      ...c,
      groups: target ? c.groups.map((g) => (g.id === target.id ? { ...g, roots: [...g.roots, dir] } : g)) : [...c.groups, added],
    })
    const next = withFolder(saved)
    const inGroup = (repos: RepoEntry[] | undefined) => (repos ?? []).filter((r) => r.groupId === added.id).length
    const before = inGroup(qc.getQueryData<RepoEntry[]>(['repos']))
    setPending(true)
    try {
      await api.saveConfig(next)
      qc.setQueryData(['config'], next)
      // Edits left unsaved in Settings carry the new folder, so a later Save doesn't drop it. The
      // base must be the cached object itself: Settings only resumes a draft whose base is.
      const draft = useApp.getState().settingsDraft
      const base = qc.getQueryData<Config>(['config']) ?? next
      useApp.getState().setSettingsDraft(draft ? { base, draft: withFolder(draft.draft) } : null)
    } catch (e) {
      notifyError(e)
      setPending(false)
      return
    }
    try {
      // The rescan reports its own failure; the folder is saved either way.
      const repos = await rescan.mutateAsync().catch(() => null)
      if (!repos) return
      const found = inGroup(repos) - before
      const where = target ? ` to ${target.name}` : ''
      toast(
        'info',
        found
          ? `Added ${folderName(dir)}${where}: ${found} ${found === 1 ? 'repository' : 'repositories'}`
          : `Added ${folderName(dir)}${where}. No repositories found in it yet.`,
      )
    } finally {
      setPending(false)
    }
  }

  return { add, pending: pending || rescan.isPending }
}

/**
 * Takes a folder out of a group, or a whole group out of Gitr, from anywhere in the app. Asks
 * first; nothing on disk is touched. A group left with no folders goes too. Saves straight away
 * and rescans, as adding does, and unsaved Settings edits lose the same folder.
 */
export function useRemoveFolder() {
  const qc = useQueryClient()
  const rescan = useRescan()

  /** Removes `root` from the group `groupId`, or the whole group when `root` is left out. */
  const remove = async (groupId: string, root?: string) => {
    const saved = qc.getQueryData<Config>(['config'])
    const group = saved?.groups.find((g) => g.id === groupId)
    if (!saved || !group) return
    const whole = !root || group.roots.length <= 1
    const count = (qc.getQueryData<RepoEntry[]>(['repos']) ?? []).filter(
      (r) => r.groupId === groupId && (whole || norm(r.path) === norm(root ?? '') || norm(r.path).startsWith(norm(root ?? '') + '\\')),
    ).length
    const listed = count ? `Its ${count} ${count === 1 ? 'repository is' : 'repositories are'} no longer listed. ` : ''
    const question = whole
      ? `Remove ${group.name} from Gitr? ${listed}Nothing is deleted from disk.`
      : `Remove ${root} from ${group.name}? ${listed}Nothing is deleted from disk.`
    const title = whole ? 'Remove group' : 'Remove folder'
    if (!(await ask(question, { title, kind: 'warning', okLabel: 'Remove', cancelLabel: 'Keep' }))) return
    const without = (c: Config): Config => ({
      ...c,
      groups: whole
        ? c.groups.filter((g) => g.id !== groupId)
        : c.groups.map((g) => (g.id === groupId ? { ...g, roots: g.roots.filter((r) => r !== root) } : g)),
    })
    // The settings as they are now: the dialog was open a while.
    const current = qc.getQueryData<Config>(['config']) ?? saved
    const next = without(current)
    try {
      await api.saveConfig(next)
      qc.setQueryData(['config'], next)
      const draft = useApp.getState().settingsDraft
      // The base must be the cached object itself: Settings only resumes a draft whose base is.
      const base = qc.getQueryData<Config>(['config']) ?? next
      useApp.getState().setSettingsDraft(draft ? { base, draft: without(draft.draft) } : null)
    } catch (e) {
      notifyError(e)
      return
    }
    const app = useApp.getState()
    const repos = await rescan.mutateAsync().catch(() => null)
    // The open repository went with it: back to the dashboard.
    if (repos && app.view.kind === 'repo') {
      const open = app.view.path
      if (!repos.some((r) => r.path === open)) useApp.getState().setView({ kind: 'dashboard' })
    }
    app.toast('info', whole ? `Removed ${group.name}` : `Removed ${folderName(root)} from ${group.name}`)
  }

  return { remove, pending: rescan.isPending }
}
