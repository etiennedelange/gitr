import { useQueryClient } from '@tanstack/react-query'
import { useAddFolder, useRemoveFolder } from './lib/addFolder'
import { groupMenu } from './lib/menus'
import { showMenu } from './nativeMenu'
import { useApp } from './store'
import type { Config } from './types'

/** Returns an onContextMenu handler factory for a group (sidebar heading, dashboard band). */
export function useGroupMenu() {
  const qc = useQueryClient()
  const folder = useAddFolder()
  const removal = useRemoveFolder()
  return (groupId: string) => (e: { preventDefault(): void }) => {
    e.preventDefault()
    const g = qc.getQueryData<Config>(['config'])?.groups.find((x) => x.id === groupId)
    if (!g) return
    void showMenu(
      groupMenu(
        { name: g.name, roots: g.roots },
        {
          addFolder: () => void folder.add(g.id),
          removeFolder: (root) => void removal.remove(g.id, root),
          removeGroup: () => void removal.remove(g.id),
          settings: () => useApp.getState().setView({ kind: 'settings' }),
        },
      ),
    )
  }
}
