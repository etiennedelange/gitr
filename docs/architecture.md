---
type: Architecture
title: Architecture
description: How the UI, the Tauri backend and the git crates work together - commands and events, write locking, refreshes, and running git safely.
tags: [tauri, rust, react, git]
generated: { by: "claude-code/2.1.358", at: "2026-12-30T07:27:42Z" }
---

# Architecture

The [README](../README.md#layout) lists what each folder is for. This page explains how the parts work together.

## Commands and events

The UI calls the backend through one typed object, `api` in `ui/src/api.ts`. Each call is a Tauri command in `src-tauri/src/commands.rs` or `update.rs`, registered in `lib.rs`. The backend reports back with events:

| Event | Meaning |
|---|---|
| `repo-summary` | A repo was refreshed: branch, ahead/behind, counts, operation in progress, last commit |
| `repo-busy` | The operation shown for a repo changed, or it went idle |
| `batch-progress` | One repo's progress in Fetch all or Pull all |
| `hooks-started`, `hook-output` | Hooks of a commit or push, line by line |
| `ai-delta` | A piece of a generated commit message |
| `window-focused` | The window got focus back |

`useBackendEvents` in `ui/src/hooks.ts` handles all but `ai-delta` (`CommitBox.tsx`). A `repo-summary` goes into the Zustand store (`ui/src/store.ts`) and invalidates that repo's React Query data, so open views reload. History reloads only when HEAD or the ahead count changed.

Commands on a repository take its path, and `AppState::known_repo` rejects any path that isn't a discovered one.

## Reads, writes and refreshes

`src-tauri/src/ops.rs` coordinates the work on each repository and has no Tauri dependency:

- **Writes** (stage, commit, checkout, pull, push) take a per-repo first-in, first-out lock, once, at the command boundary. Reads take none. A test in `commands.rs` checks this.
- **Fetch and pull** requested while the same one runs on that repo share its result.
- **Stop** drops the running and queued work, which kills its git processes. On Windows a Job Object (`crates/gitr-core/src/job.rs`) also ends what git started.
- **Refreshes** are limited to one running and one queued per repo, and wait until its writes finish.
- **Closing the window** waits up to two minutes for running writes.

The file watcher (`watcher.rs`) watches the group folders, waits 400 ms for changes to settle, and refreshes the repos they belong to. While the window is unfocused it only remembers them.

## Running git

Gitr runs the git executable; `GitRunner` in `crates/gitr-core/src/runner.rs` runs every command on a repository. Each one gets the environment in `DEFAULT_ENV`: no terminal prompts, no optional locks, English output, literal paths and no editor.

- `locate.rs` finds git and checks its version.
- `error.rs` sorts failures into kinds, which `CmdError` carries to the UI so it can offer a fix.
- `pathbytes.rs` keeps file names that aren't valid UTF-8 intact.
- `hooks.rs` reads git's trace2 events to tell which hook failed.
- `highlight.rs` colours diffs. The UI asks for the colours separately, so the diff shows first.

## Other parts

- **Commit messages:** `gitr-ai` starts the Copilot CLI on first use and keeps it running until Gitr exits.
- **Discard:** `recycle.rs` moves files to the Recycle Bin. Files on a drive without one are refused, so the user is asked first.
- **Settings:** `config.toml` holds the settings and `repos.json` caches the discovered repositories. An unreadable `config.toml` is copied to `config.toml.bak`.
- **Updates:** `update.rs`; see [Branches and releases](releasing.md#in-app-updater).

## Testing

| Layer | Where |
|---|---|
| Git behaviour, on real temporary repos | `crates/gitr-core/tests/` |
| UI components | `ui/src/**/*.test.tsx` |
| UI with a fake backend | `pnpm mock`, `pnpm mock:web`; see the [preview README](../ui/src/preview/README.md) |
| The real app on Windows | `tools/e2e/`; see its [README](../tools/e2e/README.md) |
| The real app in the Linux dev container | the [`verify` skill](../.claude/skills/verify/SKILL.md) |
