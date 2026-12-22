# Changelog

All notable changes to Gitr. Each entry is added in the same commit as the change. Newest first.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.2.21] - 2026-12-22

### Added
- **Open in Visual Studio.** Next to Open in VS Code: on the dashboard's rows and cards, in a repository's right-click menu and in its Open menu. Gitr finds the newest installed Visual Studio (2017 or later) and opens the repository's solution, or its folder when it has none or several.
- **Collapse all groups.** A button beside the sidebar's filter folds every group in one click; once all are folded, it unfolds them.

## [0.2.20] - 2026-12-15

### Changed
- **The Gitr mark comes alive.** While Git is working (a fetch, pull, commit or rescan that takes more than a moment), a glint of light runs along the mark's lines, finishing its pass when the work ends. Hovering the mark or the name splits warm and cool fringes out from behind it, like light through a prism. Both stay still when Windows is set to reduce animations.
- **Settings save themselves.** There is no Save or Revert button any more: a switch, choice or folder change is saved the moment you make it, and typing is saved once you pause or leave Settings. The toolbar says "Saving…" and then "Saved". A group whose name you clear keeps its old name until you type a new one.

## [0.2.19] - 2026-12-15

### Changed
- **Dropdowns in Gitr's own style.** The Group and Sort choices on the dashboard and the pull and Copilot model choices in Settings open a list drawn by Gitr in the current theme, with a tick by the current choice, instead of the Windows list. The keyboard works as before: Up and Down change the choice, Alt+Down or Enter opens the list, and typing jumps to a match.

### Fixed
- **The group's … menu opens by its button.** It opened in the window's top-left corner instead.

## [0.2.18] - 2026-12-15

### Changed
- **Dialogs and right-click menus in Gitr's own style.** Questions such as Discard changes, Delete branch or Revert commit now open in a dialog drawn by Gitr in the current theme instead of a Windows message box, and right-click menus (on repositories, groups, files, branches, commits, the diff and text fields) match the app too. They work the same way: arrow keys, Enter and Escape, a letter jumps to an item, and a risky question starts on Cancel. Folder pickers are still the Windows ones.
- **A dark theme made for OLED screens.** The dark theme is now a neutral charcoal instead of warm brown-grey: deep enough to be easy on an OLED screen at night, but kept above the near-black where OLED pixels switch off and smear when you scroll. Text is a soft off-white instead of near-white, which glows less against the dark background; accents and status colours are a little calmer; and panels and menus are set apart by hairlines and lighter steps rather than shadows that vanish on a dark screen. Every text colour still meets WCAG AA contrast.
- **Update checks when you come back to Gitr.** Besides the check a few seconds after startup, Gitr now looks for an update when its window comes to the foreground, at most once every half hour. Nothing checks in the background while you're elsewhere.

## [0.2.17] - 2026-12-15

### Added
- **Remove folders and groups from the main view.** Right-click a group in the sidebar or on the dashboard, or use the … button that appears when you point at it, to remove one of its folders or the whole group. Gitr asks first, says how many repositories stop being listed, and deletes nothing from disk. Settings isn't needed any more.

### Changed
- **Silent updates.** Restart and update no longer shows an installer window: Gitr closes, updates in the background and opens again on the new version a few seconds later. This takes effect from the update after this one, since each version installs its successor its own way.

### Fixed
- **The stacked diff's file headers.** A header stuck at the top of the pane floated a little below it, with code showing through the gap; it now sits flush at the top. The selected file is marked by a filled header with the accent bar, like the selected row in the file list, instead of a thin outline that looked like a leftover focus ring.

## [0.2.16] - 2026-12-14

### Added
- **Every changed file in one scroll.** The diff pane now shows all changed files one after another, each as a card with its own heading (status, path, lines added and removed) that stays in view while you read it. Clicking a file in the list jumps to its card, and scrolling selects the file you're reading. Hide a card with its arrow; very large diffs wait behind a Show diff button. Find in diff (Ctrl+F) searches every file and steps from one to the next. It works on the History tab too. The new layers button in the diff's toolbar goes back to one file at a time.
- **Drag a folder in to add it.** Drop a repository, or the folder you keep your clones in, anywhere on the window to add it as a group, or on a group in the sidebar to add it there. A folder with no git repository in it is turned away with a note saying so.
- **Midnight theme.** A third theme, cool navy with a periwinkle accent, next to Light and Dark in Settings → Appearance. The sidebar's theme button switches between Light and whichever dark theme you chose last, and Match Windows uses that one too.

### Changed
- **Tighter sidebar.** Collapsed groups sit closer together; an open group still gets room after its repositories.

## [0.2.15] - 2026-12-10

### Added
- **A centre spot for the Fetch, Pull and Push buttons.** Besides before the name, beside the branch and next to the Open menus, they can now sit centred in the space between the branch and the menus on the right. Press and hold them and drop them there, or press Alt+Right or Alt+Left until they arrive. In a narrow window they stay right after the branch, as in the default spot.

### Fixed
- **Fetch, Pull and Push felt slow to respond.** After a click, the button took up to a second to start pulsing. It now pulses the moment you click, and the other two dim straight away. Extra clicks while it starts are ignored, and a click counts as Stop only after a short moment, so a double-click can't start a fetch and stop it again.

## [0.2.14] - 2026-12-10

### Added
- **Move the Fetch, Pull and Push buttons.** Press and hold the sync buttons for a moment and they lift; drag them before the repository's name, beside the branch (where they start), or at the right next to the Open menus, and let go. A blue line shows where they'll land and Esc cancels; a quick click still fetches, pulls or pushes as before. From the keyboard, Alt+Left and Alt+Right move them while one of them has focus. The spot is remembered on this computer.

### Changed
- **Tooltips in Gitr's style.** Tooltips are now Gitr's own instead of the system's: a small card in the app's colours and font, light or dark with the theme, with a keyboard shortcut shown as keys ("Find in diff `Ctrl` `F`"). They also appear when you reach a button with the keyboard, and the next one shows at once as you move along a toolbar.

## [0.2.13] - 2026-12-09

### Changed
- **Checking out a branch takes you back to Changes.** Double-clicking a branch on the Branches tab (or using Checkout, its menu or Create & checkout) now returns to the Changes tab once the switch is done.
- **Clearer Fetch, Pull and Push buttons.** All three now use a cloud, for the remote: Fetch is a plain cloud (check for news, files untouched), Pull a cloud with an arrow down, Push a cloud with an arrow up. Pull or Push with nothing waiting is dimmed, so the one with work to do stands out, and each tooltip says what it will do here, for example "Pull: bring 2 commits from origin/main into main". The dashboard, cards and Commit & push button use the same icons. The Fetch, Pull and Push group sits on a solid capsule with slightly bolder icons, right after the branch and its upstream instead of at the far right, so it's a short move from the file list and commit box. The separate ↑/↓ badges went: the counts are on the buttons.
- **Fetch, Pull and Push show their own progress.** The running one pulses in its colour (blue for Fetch and Pull, green for Push) and the other two dim; point at it and it becomes Stop, click to stop. Other work (checking out, staging, committing, …) shows as a soft pill right after the sync buttons, with a crisper spinner and a round Stop button. Progress labels everywhere drop the trailing dots ("Fetching", "Committing", "Loading history", "Updating to Gitr 0.3.0", "Signing in"): the spinner or disabled button already shows it's running. Dots stay only where a button opens a dialog ("Add a folder…").
- **Hook output reads as part of the message.** When a hook rejects a commit or push, its output sits in a framed box inside the red panel, under a ✕ and the message.

### Fixed
- **Sync buttons looked clickable while busy.** Fetch, Pull and Push now dim while the repository is busy, as they can't be used then.
- **Pull and Push counts were grey.** The number of waiting commits beside the Pull or Push button now shows in the button's blue or green.
- **Coloured hook output showed escape codes.** Output from hooks that colour their text (gitleaks, linters) showed boxes and codes such as `[1;3m` in the hook panel. It now shows as plain text.

### Security
- **serde.** Updated `serde` to 1.0.230; the earlier version was withdrawn upstream.
- **Tauri 2.13.** Updated Tauri to 2.13 (and its dialog and window-state plugins), which moves its Linux GTK bindings from glib 0.18 to 0.22 and clears GHSA-wrw7-89jp-8q8g (RUSTSEC-2024-0429, unsound `VariantStrIter` iterators in glib). The Windows app never used that code.

## [0.2.12] - 2026-12-08

### Added
- **Pinned repositories.** Pin the repositories you're working on now and they get a **Pinned** section at the top of the sidebar, one click away without scrolling or filtering. Pin or unpin from a repository's right-click menu, or with the pin beside its name at the top of the repository view. Pinned repositories also come first in Ctrl+P before you type. Pins are remembered on this computer; a pinned repository still shows in its own group too.

## [0.2.11] - 2026-12-08

### Added
- **Overview strip beside the diff.** A narrow strip at the diff's right edge shows where the changes are in the whole file: removed lines in red on its left, added lines in green on its right, as in an editor's overview ruler. A shaded box marks the part on screen. The strip is also the diff's scrollbar: drag the box, or click anywhere on the strip to jump there.

### Fixed
- **Dragging a split diff's scrollbar moved only that half.** A sideways swipe or Shift + mouse wheel moved both halves, but dragging one half's scrollbar left the other behind. Dragging either scrollbar now moves both; a half whose lines end sooner stops at its end.

### Security
- **JSON parsing.** Updated `serde_json` to 1.0.157 for RUSTSEC-2026-0649 (a raw JSON value read from a map skipped validation) and RUSTSEC-2026-0650 (deeply nested JSON could overflow the stack). Also updated `pin-project-lite`, whose earlier versions were withdrawn upstream.

## [0.2.9] - 2026-12-04

### Added
- **Branch in the sidebar.** A repository that isn't on `main` or `master` shows its branch at the end of its row, in small grey type, so a clone left on a feature branch stands out. On `main` the row stays as it was. When space is short the branch gives way before the name and keeps its end (`…/VA-2905`); hover the row for the whole name. A detached HEAD shows its commit. The sidebar filter now matches branch names too.

## [0.2.8] - 2026-11-24

### Fixed
- **Split diff with wrapping off had one huge scrollbar.** The whole diff grew to fit the longest line, so a long line on one side pushed the other side out of view. Each half now has its own scrollbar under it; a sideways swipe or Shift + mouse wheel scrolls both halves together.

## [0.2.7] - 2026-11-10

### Changed
- **Empty side in Split.** The empty side of a row is a flat, slightly deeper fill instead of diagonal stripes, which looked harsh in dark mode and did not line up from row to row.

### Fixed
- **Split diff with wrapping off clipped tab-indented lines.** The columns were sized as if a tab were one character, so lines indented with tabs ran past their half. They are now sized by the columns a tab really takes.

## [0.2.6] - 2026-11-10

### Added
- **Experiments in Settings.** A new Experiments section holds beta features, off by default. The first is **Spotlight diff**: unchanged lines fade so the changes stand out, removed code is struck through, and the line under the pointer lights up.

### Added
- **Wrap long lines in the diff.** Lines no longer wrap by default, in Unified or Split: long ones scroll sideways. The wrap button above the diff turns wrapping on and off, and Gitr remembers the choice.
- **+ and − in Split.** Added and removed lines carry their sign in Split too.

### Changed
- **The diff looks like code.** The diff now sits on its own surface (warm grey in light, near-black in dark) apart from the app's warm chrome, with a tinted line-number gutter, a darker file header, blue-tinted hunk headers, a coloured edge bar on added and removed lines, and a hatched filler for the empty side in Split.

## [0.2.5] - 2026-11-09

### Added
- **Find in the diff.** Press **Ctrl+F** (or the magnifier above the diff) to search the file's diff. Every match is highlighted, the current one outlined, and **Enter** / **Shift+Enter** step to the next and previous (it scrolls there, even in a very long diff). **Aa** matches case; **Esc** closes. Works in Unified and Split, in Changes and History.

### Changed
- **New files show A, not ?.** An untracked file now has the same green **A** as a staged new file, so it keeps its letter when you stage it. Its tooltip says "New file (untracked)".

## [0.2.4] - 2026-11-09

### Changed
- **Long file lists stay fast.** The Staged and Unstaged lists and a commit's file list now draw only the files in view, so a change or commit with thousands of files opens at once and the arrow keys no longer lag. Short lists look and work as before.

## [0.2.3] - 2026-11-06

### Fixed
- **The window buttons line up with the toolbar.** Minimise, Maximise and Close are now centred on the same line as the toolbar icons beside them.

### Security
- **The updater no longer includes a zip library.** Gitr's updates are a signed installer, never a zip file, so the zip code (which had an advisory, RUSTSEC-2026-0429) is gone from the app.

## [0.2.2] - 2026-11-06

### Changed
- **One surface, no title bar.** The Windows title bar is gone: the sidebar and the main area now run to the top of the window, and Minimise, Maximise and Close sit at the top right, beside the toolbar. Drag the window by the top bar (beside "Gitr" or the page title), and double-click it to maximise or restore.

## [0.2.1] - 2026-11-05

### Changed
- **Ledger: a quieter, warmer look.** Gitr has its own design system, Ledger, and the whole app now follows it.
  - **Colours.** Both themes use warm neutrals instead of cool blue-greys, with a calmer cobalt. The colours for changes, behind, ahead, in progress (now violet) and trouble were retuned to match, and differ in lightness too, so they stay apart with red–green colour blindness. Text-field and dropdown borders are darker, so they're easier to see.
  - **No floating pane.** The main area now runs to the window's edges, with one thin line between it and the sidebar.
  - **Home.** The **Dashboard** entry is now a home icon beside "Gitr", with a small violet dot when a repository needs attention.
  - **The dashboard reads like a ledger.** Names are regular weight and clean repositories are shown in softer grey. Behind and ahead are plain numbers (↓12 ↑1) instead of bars, a zero leaves the cell empty instead of showing a dash, and branch names show their folder path dimmed so the branch's own name reads first. Each group's heading ends with a one-line summary, such as "2 with changes · 1 behind".
  - **What needs you, in a banner.** Repositories with a merge or rebase waiting, conflicts or a failed fetch are listed in a banner above the dashboard, each with its next step: **Abort** (after asking), **Retry** for a failed fetch, and **Open**. They no longer move to a separate "Needs attention" section; they stay in their own group, sorted first. More than three fold under **Show N more**.
  - **A quieter sidebar.** The sidebar shows each repository's mark and name; the counts are on the dashboard, and screen readers still hear them.
- **A tidier "Fetching" indicator.** While a repository fetches, pulls, pushes or commits, the top of the repository view and the dashboard now show a small spinner and the operation's name ("Fetching") with a Stop button beside it, instead of lower-case pulsing text and a separate **Stop** button. The Fetch button no longer spins as well, and a quick operation no longer flashes the indicator on and off.

### Fixed
- **Numbers in the dashboard kept shifting.** Counts and badges now use even-width digits, so a column of numbers stays aligned as they change.
- **Card names are easier to click.** Their click area is now at least 24 pixels tall.
- **The dashboard search box** reads "Search name or branch…"; its Ctrl+F shortcut is in the tooltip and announced to screen readers.

## [0.2.0] - 2026-10-26

### Added
- **Dashboard cards.** The dashboard now shows each repository as a card by default. The table is still there: a **Table / Cards / Details** switch next to the group and sort menus changes between the table, compact cards and detailed cards, and Gitr remembers your choice. Cards show the branch, counts, behind and ahead, and the status, with **Pull** when commits are waiting and **Push** when you have commits to send. If a hook rejects a push, the message offers to show the hook's output. Detailed cards also show the remote, the upstream branch, staged and unstaged files, and the last commit's subject and age.
- **New changes stand out.** When a repository gets new changes, incoming or outgoing commits, or an error, its card briefly lights up in that colour and a small dot stays beside its counts until you hover over or open it. With animations turned off in Windows, only the dot shows.

### Changed
- **A calmer, clearer look.** Every view now sits on one sheet beside the sidebar, with a cobalt accent, larger controls and more room between rows. Cards lift off the page, and their Open in VS Code, terminal and More buttons appear when you point at a card. Incoming commits are now shown in cyan, so they are never confused with the selection. The mark beside the name at the top of the sidebar is now a branch merging back, drawn in the accent.
- **Settings, reorganised.** Settings now sits centred on the page. Each setting is a row with a short explanation under its name and the control on the right, grouped per section. On and off settings are switches, the theme is a three-way switch (Match Windows, Light, Dark), and each workspace group shows how many repositories it holds. Keyboard shortcuts are grouped by where they work and drawn as keys. The bar at the top says when you have unsaved changes.
- **Groups no longer have colours.** The coloured stripes and squares beside workspace groups in the sidebar, the dashboard table and the cards are gone, and so is the colour choice in **Settings → Workspaces**; a colour saved by an earlier version is dropped the next time settings are saved. Groups are told apart by their headings and the space between them; a card outside its group's heading names the group instead.

### Fixed
- **Windows narrower than 1100 pixels showed nothing.** With the window between its minimum width and 1100 pixels, the dashboard, a repository and Settings all came up blank beside the sidebar's icon strip. They now show as they do in a wider window.
- **Buttons looked cut off in the dark theme.** Their bottom edge disappeared against the panel behind them. Buttons and text boxes now have an even border all round, in both themes.
- **Clearer for screen readers in Settings.** Each workspace group's buttons now say which group they act on (for example "Remove group Work").
- **Clearer confirmations.** Deleting a branch, discarding files that can't go to the Recycle Bin, aborting a merge or rebase, ending a bisect, removing a stale lock and trusting a folder now ask with buttons that say what they do (for example **Delete branch** / **Cancel**) instead of Yes / No.
- **Better with a screen reader.** Info messages such as "Deleted feature" are now read out, the Stage, Unstage and Discard buttons in Changes say which file they act on, and the branch filter, new-branch name and Ctrl+P fields have labels. Those row buttons are also a little bigger to hit.
- **Create & checkout explains an empty name.** The button no longer sits disabled until you type; pressing it with no name says what's missing.
- **Dates in your format.** Commit dates and times follow your Windows region settings (for example "Oct 3, 2026, 2:02 PM" in the US), and "5 min ago" no longer wraps between the number and "min".

### Security
- **Safer connections.** Updated the TLS library Gitr uses for updates and AI requests (rustls 0.23.46, rustls-webpki 0.103.16, webpki-root-certs 1.0.10). The fixes stop a forged server reply from weakening later connections, close a way for certificates from distrusted authorities to be accepted, and remove distrusted root certificates.

## [0.1.10] - 2026-10-20

### Added
- **Zoom the diff on its own.** Ctrl + scroll over a diff now makes its text bigger or smaller without zooming the rest of Gitr; with the diff focused, Ctrl + and Ctrl − do the same and Ctrl 0 resets it. The size is remembered, and while it isn't 100% a small badge next to Hunks / Full file shows it (click it to reset). Ctrl + scroll elsewhere still zooms the whole window.

### Changed
- **Fewer git processes when opening diffs.** Opening a diff ran git four times on the Changes tab (six for a staged file, nine for a commit in History); it now runs it two to four times. Clicking or arrowing quickly through files no longer runs git for the files you pass over: the diff loads once the selection rests.

### Fixed
- **Long diffs colour sooner and zoom smoothly.** In a long diff, especially a whole file, the code stayed plain for a noticeable moment after it showed, and each Ctrl + scroll zoom step stalled the window. The diff now draws only the lines on screen, so a 4,000-line file is coloured almost at once and zooms without a pause. Switching between Hunks and Full file, or coming back to a file, reuses its colours instead of working them out again.

## [0.1.9] - 2026-10-20

### Added
- **Full file diffs.** A new **Hunks / Full file** switch next to Unified and Split shows the whole file with its changes inline, instead of only the changed lines and a few around them. It works on the Changes and History tabs, in both layouts, and your choice is remembered.

### Changed
- **Softer dark theme.** The dark theme's backgrounds are lifted off near-black (the main background is now `#242428`, the sidebar `#1e1e22`), so it is easier on the eyes, especially on OLED screens, where near-black panels next to bright text are tiring to read. Borders, highlights and the diff's added and removed lines are lifted to match, and every text colour still meets WCAG AA contrast on the surfaces it sits on.

### Fixed
- **Faint text in the dark theme.** The dimmest text, such as diff line numbers, counts and placeholders, was below WCAG AA contrast on raised panels, menus, hunk headers and added or removed diff lines. It is now a step lighter.

## [0.1.8] - 2026-10-19

### Added
- **Resizable panes.** Drag the edge of the sidebar, the file list, the commit list in History, the line between Unstaged and Staged, or the foot of a commit's file list to resize it. Arrow keys move a focused edge; double-click or Enter puts it back. Sizes are remembered, and so are the window's size, position and whether it was maximised.
- **Changed files as a tree.** Changes and History now show changed files in their folders, with single-folder chains such as `src/Export` on one row. Click a folder to collapse it; a folder's + and − stage or unstage everything in it, and its discard button discards it. The two buttons next to the list's title switch between the tree and the flat list; the tree is the default and your choice is remembered.

### Fixed
- **Diff colours appear sooner.** Opening a diff could take a second or two before its code was coloured, longest for the first TypeScript or TSX file, and the end of a long file could stay uncoloured. Colouring now takes a fraction of that.

## [0.1.7] - 2026-10-19

### Added
- **Syntax colours in diffs.** Diffs now colour code by language, as other git clients do: keywords, types, function names, strings, numbers and comments each have their own colour, in both the unified and split layout, on the Changes and History tabs. The language comes from the file name (C#, TypeScript, Rust, XML, JSON, Markdown and about 200 more). Each side is coloured from the whole file, so a changed line inside a multi-line comment or string is coloured as part of it. The diff still shows straight away; the colours follow a moment later. Very large files and plain text stay uncoloured.

### Changed
- **New typefaces.** The interface is now set in IBM Plex Sans and code, paths and branch names in JetBrains Mono, both included with the app. Before, diffs used Cascadia Mono only if Windows had it, so on Windows 10 they fell back to Consolas. Text is also one step larger (14 px body, 13 px code) and headings a little lighter. The file list and the history list are slightly wider, so file names and the commit button's "Commit 3 files to feature/…" label still fit at the usual window sizes.

## [0.1.6] - 2026-10-15

### Added
- **Group colours.** With more than one group, each group has a colour, shown as a thin stripe down the left edge of its repositories in the sidebar and on the dashboard, and as a small square next to its name. When All groups is showing and the dashboard is sorted by status, the repositories below **Needs attention** are split by group under each group's name, so you can see at a glance which are Work and which are Personal. New groups get the next unused colour; change it in Settings → Workspace groups.

## [0.1.5] - 2026-10-15

### Changed
- **Push half of the commit button.** The "& Push" half of the commit button is now an upload arrow and **Push**, the same arrow as Push in the toolbar. It still commits first, then pushes (Ctrl+Shift+Enter).

## [0.1.4] - 2026-10-13

### Changed
- **Icon toolbars.** The buttons at the top right are now icons instead of words. In a repository, Fetch, Pull and Push sit together in one small capsule; when there's something to pull or push, the arrow shows the count in blue or green. Open in GitHub/ADO is a globe and Open is a folder, each with a small menu arrow. On the dashboard, Fetch all and Pull all share the same capsule, set apart from Refresh, Rescan and Add folder. Hover over any icon to see what it does and its shortcut.

### Fixed
- **Stop now really stops a hung hook on Windows.** Stopping a commit or push whose hook hangs ended git and the hook's shell, but the commands the hook had started (a lint or test run, say) kept running in the background until they finished by themselves. Stop now ends everything git started.

## [0.1.2] - 2026-10-11

### Added
- **Light/dark toggle in the sidebar.** A sun or moon button next to Settings switches between the light and dark theme in one click. Settings → Appearance → Theme shows the same choice, and still offers Follow Windows.

## [0.1.1] - 2026-10-11

### Changed
- **New look: the ledger.** A cooler, denser window with one violet accent that no longer looks like the blue used for "behind". The dashboard puts repositories that need you in a **Needs attention** band above the rest, its filters (All, Attention, Changes, Behind, Ahead) say how many repositories each would show, and a Behind / Ahead column draws incoming commits to the left of a centre line and outgoing ones to the right. Rows offer Pull, Open in VS Code and the repository menu on hover; Shift+F10 or the menu key opens the menu for the selected row, and Ctrl+F jumps to the search. In a repository, Pull or Push is highlighted when it's the next thing to do, the branch name opens the Branches tab, and the commit button says what it will do ("Commit 3 files to main"). The sidebar's Dashboard item counts the repositories that need attention.
- **The quiet workbench.** One continuous window instead of floating cards on a dotted ground: a soft warm-grey sidebar beside a flat work surface, divided by hairlines. A repository's state is a small mark and a coloured numeral (±, ↓, ↑) instead of a filled chip, the open tab has a thin indigo underline, and the typeface is Hanken Grotesk (bundled).

### Added
- **Update Gitr from inside the app.** A few seconds after it starts, Gitr checks GitHub Releases for a newer version. When there is one, a bar at the top says "Gitr 0.3.0 is available." with **What's new** (the release page), **Restart and update**, and a button that hides it until the next start. Restart and update downloads the new installer, waits for any running commit, pull or checkout to finish, and installs it without questions; Gitr then starts again on the new version. **Settings → Updates** shows the version you have and has **Check for updates**. Updates are signed, and Gitr refuses one whose signature doesn't match. A failed check at startup stays quiet.
- **Add a folder without opening Settings.** The folder button beside the sidebar filter and in the dashboard title bar picks a folder of repositories, adds it as a new group, saves and rescans, then says how many repositories it found. Right-click a group in the sidebar to add a folder to that group. The first-run dashboard and an empty sidebar offer the same button. A folder that is already scanned, or sits inside or around one that is, is refused with a message instead of listing its repositories twice. Unsaved Settings edits keep the new folder.
- **Go to a repository: Ctrl+P.** Type part of a repository's name and press Enter. Names that start with what you type come first; each row shows the repository's dot, group, branch and counts.
- **F6 moves between panes.** F6 and Shift+F6 cycle focus through the sidebar, the file lists, the diff and the commit message (and the lists in History, Branches and Settings), as in Explorer.
- **Dashboard status bar.** Below the table: a tally of every repository ("12 repositories · 4 with changes · 2 behind", or "all clean and up to date") and a legend for the dots and rings.
- **Third-party notices.** The installer puts `THIRD_PARTY_NOTICES.txt` next to Gitr: every Rust crate and npm package that ships in the app, with its licence and the licence texts it carries. `pnpm notices` regenerates it and `pnpm test` fails when it is out of date.
- **History tab.** The repo view has a History tab between Changes and Branches, showing the current branch's commits newest first on a single commit line: the branch and tags at each commit, commits not yet pushed marked with a purple ring and "↑ not pushed", merges with a double ring. Select a commit for its full message, author, parents and changed files with line counts and renames, and a file for its diff (a merge shows what it brought in, against its first parent). Right-click copies the SHA, subject or message, or opens the commit in GitHub or Azure DevOps. It loads 200 commits at a time and reloads only when the branch moves.
- **Revert a commit.** **Revert** in the History tab adds a commit that undoes the selected one, after asking; nothing is pushed. If it conflicts, the repo shows the usual Reverting banner with Continue, Skip and Abort.
- **Reset the branch to a commit, with Undo.** **Reset to here…** moves the branch back to an earlier commit and keeps the changes, staged or unstaged as you choose; files on disk never change and there is no hard reset. The dialog says how many commits leave the branch, warns when some of them were never pushed or are already on the remote (Gitr never force-pushes), and starts on Cancel. **Undo reset** in the toast and above the list puts the branch back until something else changes it.
- **Bisect and `git am` are shown.** A repository in the middle of `git bisect` or `git am` no longer looks normal: the dashboard row gets a "bisecting" or "applying-patches" pill, and the repo view a banner. A bisect's banner has **End bisect** (`git bisect reset`, back to where it started, after asking) and the commit box says to mark commits with `git bisect good` / `git bisect bad` in a terminal; `git am` gets **Continue**, **Skip** and **Abort**. Pull, checkout and Undo last commit wait until it is finished, as for a merge or rebase.
- **Skip during a rebase, cherry-pick, revert or `git am`.** The repo banner has **Skip** next to Continue. It asks first, saying that the commit's changes and any edits made to resolve its conflicts are left out, then goes on with the rest (`git rebase --skip` and so on); a rebase can stop again on the next commit. A merge has no Skip.
- **One sign-in instead of a pile of sign-in windows.** Fetch all and Pull all no longer open Git Credential Manager windows. A repository whose sign-in has expired shows "Sign-in needed", the summary counts them ("Fetched 18/20, 2 need sign-in"), and the dashboard shows a banner with **Sign in**. It signs in once with one of them (one window), then fetches or pulls the others again without asking; repositories on another server get their own single sign-in, and one repository whose sign-in fails doesn't stop the rest. A 403 (no access), a changed SSH host key or a missing repository is reported as a failure with its own message, since signing in can't fix it. Fetch, Pull and Push in the repo view, and Fetch and Pull in a repository's right-click menu, still show the sign-in window when needed.
- **Hooks you can see and skip.** When a commit or push runs your git hooks (pre-commit, commit-msg, pre-push, …), a panel in the repo view shows their output as it is printed, so a slow lint step no longer looks like a hang. If a hook rejects the commit or push, the panel stays with its output and names the hook ("The pre-commit hook rejected the commit."), your commit message stays in the box, and **Commit without hooks** / **Push without hooks** repeats it with `--no-verify` after asking. **Open terminal** and a close button sit next to it.
- **Stop a running operation.** While a repository is busy, its pill on the dashboard and in the repo view has a **Stop** button. It ends the operation and anything queued behind it, including hooks, credential helpers and ssh that git started, so a hung pre-commit hook or a stalled fetch or push no longer needs Task Manager. Fetch and push stop at once; operations that may be writing local files (commit, pull, checkout, rebase, …) ask first. A stopped operation shows "Stopped committing." as information, and the commit message stays in the box. If git was stopped while it held `index.lock`, the message says so and offers **Remove stale lock**.
- **Light and dark themes.** Repositories show as dots whose size shows how many changes they have; clean repositories are hollow and errors and conflicts are red rings, always with a ±, ↓ or ↑ count beside them. File status is a small letter tile, and Lucide icons replace text glyphs. The theme follows Windows, with **System / Light / Dark** in Settings, applied before the first paint; the title bar follows it too.
- **Line counts per changed file.** Each file shows its added and removed lines (+38 −12), split into staged and unstaged (`git diff --numstat`).
- **Mock data for visual testing.** `npm run mock` opens Gitr with synthetic repositories instead of yours (the backend stays idle), and `npm run mock:web` does the same in a browser. A toolbar switches between scenarios (default, many repos, errors, all clean, first run) and theme, and shows sample toasts. See `ui/src/preview/README.md`.
- **Pull handles a diverged branch.** When your branch and the remote have both moved on, Pull in the repo view no longer stops at "Diverged": it asks once, with the facts ("Your branch and origin/main have diverged: 2 local commits, 3 on the remote. Rebase your 2 commits onto origin/main?"), then rebases or merges, stashing uncommitted changes for the operation and putting them back afterwards. It follows `pull.rebase` when the repo's own git config or your global git config sets it (the system-wide `pull.rebase=false` that the Git for Windows installer writes is ignored); otherwise the new **Settings → When branches have diverged** (Rebase by default). A branch that is only behind still fast-forwards without asking.
- **Rebase & push after a rejected push.** The rejected-push toast now offers **Rebase & push** (or **Merge & push**) instead of a Pull that couldn't help, and pushes once the rebase or merge finished cleanly. Its message is now "Your branch and the remote have both moved on. Rebase or merge, then push."
- **Continue a rebase or merge.** When it stops on conflicts Gitr says so ("Stopped on conflicts in 2 files"), and the repo banner has **Continue** next to Abort, enabled once nothing is conflicted. If your uncommitted changes conflict when they are put back, Gitr says so and they stay safe in `git stash list`.
- **Errors offer a fix.** Error toasts now carry a button where there is an obvious next step: **Rebase & push** (or **Merge & push**) when a push is rejected because the remote has new commits; **Remove stale lock** when a leftover `index.lock` blocks git (only while Gitr isn't working on that repo, after a confirmation that names the file); **Trust this folder** when git refuses a folder owned by another user (adds it to `safe.directory` in your global git config, after a confirmation); **Open terminal here** for sign-in, hook and signing failures.
- **Merge, rebase, cherry-pick and revert in progress are shown.** The dashboard row gets a pill ("merging", "rebasing", …) and the repo view a banner with the number of conflicted files and **Abort** (asks first), **Open terminal** and **Open in VS Code**. Pull, checkout, create-and-checkout and Undo last commit are blocked until it is finished or aborted. During a merge, Commit stays available and is prefilled with git's merge message; during the others it is disabled with a hint to continue in a terminal.
- **Gitr finds git, and says when it can't.** It looks in the new **Settings → Git path** (empty = automatic), then PATH, the Git for Windows folders and Scoop, and shows which git it uses and its version. If git is missing or older than 2.27, a banner at the top explains it, with `winget install Git.Git` to copy and **Choose git.exe…** / **Check again**. A new Git path applies immediately.
- **Undo last commit.** The commit box shows **↶ Undo last commit** (with the commit's subject as tooltip) when the last commit has not been pushed and is not a merge commit. Undoing asks no question: the branch moves back one commit, all of its changes stay staged, and its full message returns to the commit box. It also works for a repository's first commit.
- **Discard asks before deleting anything permanently.** The confirmation now says the current version goes to the Recycle Bin. If some files can't be moved there, Gitr asks "Couldn't move N file(s) to the Recycle Bin: … Discard them permanently?"; No leaves them untouched.
- **Busy repositories show what they are doing.** A repository running a change shows the operation (e.g. "committing…", "pulling…") as a pill on its dashboard row, a pulsing dot in the sidebar and a label in the repo view toolbar. In the repo view, every action that would change the repository (fetch/pull/push, commit, stage/unstage/discard including keyboard shortcuts and double-click, and branch checkout/create/delete) is disabled until it is done. Busy state appears only after 200 ms so quick actions such as staging one file don't make buttons flicker; actions in that window are queued safely.
- **Log files.** Daily files in `%APPDATA%\gitr\logs` (14 kept). Each git call writes one line, with credentials in URLs replaced by `***`. Panics are logged, `GITR_LOG` sets the level (default `info`), and Settings has an **Open logs folder** button.

### Changed
- **Conflicts look like conflicts.** A conflicted file has git's own **U** on a solid red tile (it was a purple C, the same as a copied file), heads the Unstaged list and opens on its own. Above its diff a note says what to do, with **Open in VS Code** and **Mark resolved** (stages it). The operation banner and the dashboard pill are red while conflicts remain and neutral otherwise, no longer the orange of uncommitted changes; the pill counts them ("merging · 2 conflicts"). Untracked files show **?** instead of U.
- **The sidebar is one Tab stop.** Arrow keys move through groups and repositories, Left and Right fold and unfold a group, Home and End jump. Tab no longer visits every repository.
- **The sidebar becomes a strip in narrow windows.** Below 1100px wide it shows only the state dots (names in tooltips and for screen readers), and the file list narrows before the diff does, so the diff keeps its room.
- **First run explains itself.** With no groups yet, Settings says what a group is and offers **Choose a folder…** as the main button; the first folder is saved at once, so the sidebar fills in without pressing Save. The empty sidebar says where repositories come from.
- **Dashboard rows read like the sidebar.** Behind, ahead and changes use the same ↓ ↑ ± chips, with a dash when there is nothing. Fetch all / Pull all results are plain words ("Up to date", "Pull failed · …"), a row that needs a sign-in says so quietly under the banner, and rows keep their places while the results are shown.
- **Screen readers hear file status.** Status tiles are read as "Modified", "Conflicted", "Untracked" …, and the selected file is announced as the arrow keys move through the Changes lists.
- **Development uses pnpm and Vite+.** `pnpm install`, `pnpm dev`, `pnpm test` and `pnpm build` replace the npm commands; the UI runs on Vite+ (`vp dev`, `vp build`, `vp test`, `vp lint`, `vp fmt`), configured in `ui/vite.config.ts`, and Oxfmt formats the code in its existing style (single quotes, no semicolons, 140 columns). The dev container adds the Oxc VS Code extension as the formatter.
- **Dashboard rows don't walk untracked folders.** The dashboard and sidebar now count an untracked folder as one change (`git status --untracked-files=normal`), so a large unignored build or `node_modules` folder no longer slows every refresh. The repo view's Changes list still lists every file, and its tab count now matches that list.
- **SSH never waits for an answer.** Unless you set up SSH yourself (`GIT_SSH_COMMAND`, `GIT_SSH` or `core.sshCommand`), Gitr runs ssh so that a server's key is accepted the first time (a changed key is still refused), it never asks for a typed password, and in Fetch all / Pull all it asks nothing at all: a key that needs a passphrase fails with "Sign-in needed" instead of hanging.
- **Gitr rests while you work elsewhere.** While its window is in the background, file changes no longer trigger `git status` runs; Gitr notes which repositories changed and refreshes each of them once when you switch back. Refreshes after Gitr's own fetches, pulls and commits still run in the background. Switching back also refreshes the open repository, so changes the file watcher missed show up.
- **Hook failures are recognised exactly.** Gitr reads which hook failed from git's own trace instead of guessing from whether a hook file exists. A commit that fails for another reason in a repo with hooks is no longer called a hook failure, and a hook whose output mentions a network or lock error is no longer mistaken for one.
- **Gitr now needs Git 2.27 or newer** (was 2.25), for `merge --autostash`. The git banner says so for older versions.
- **Clearer error messages.** Git failures are recognised by kind (push rejected, lock file, local changes overwritten, folder owned by another user, sign-in, network, signing, hook, not a repository, conflicts) and shown in plain language, for example "Your branch and the remote have both moved on. Rebase or merge, then push." git's own output is still under **details**, now including what git printed to stdout (a rejected push's reason was missing before). A failing hook is recognised even though it prints only its own output.
- **Pull all explains diverged repositories better:** "Diverged from upstream. Open the repo to rebase or merge." Pull all itself still only fast-forwards.
- **Discard moves files to the Recycle Bin.** Before reverting a modified file or removing an untracked one, Gitr moves the current version to the Windows Recycle Bin, where it keeps its name and original location, so "Restore" puts it back. Staged changes are still kept. Files on drives without a Recycle Bin (network, removable) and files the bin refuses are left untouched instead of being deleted.
- **Untracked files are deleted by Gitr itself instead of `git clean`.** Only files git lists as untracked (not ignored) are deleted, and every path is checked before anything is removed.
- **Tests run against an isolated git environment**: no global or system config, fixed identities and dates. New regression tests cover risky file names, long path lists, slow hooks, editors and log redaction.

### Fixed
- **A merge or rebase waiting no longer looks like an ordinary repository.** On the dashboard and in the sidebar it has its own mark, it sorts with the repositories that have conflicts, and the Attention filter (formerly Errors) now also shows conflicts, operations in progress and failed Fetch all / Pull all results.
- **Split diff** gave the old side almost all the width and cut the new side off at the window edge, with the divider in a different place in each hunk. Each side now gets half, and long lines wrap inside their half.
- **Commit button off screen** in a short window during a rebase or cherry-pick: the commit box now always stays in its panel, and the file lists shrink first.
- **The shortcut list in Settings** said Ctrl+Tab switches between Changes and Branches; it steps through Changes, History and Branches.
- **The "Select a file to view its diff" hint** failed AA contrast in the light theme.
- **Files whose names aren't valid UTF-8 can be staged, diffed and discarded.** A Latin-1 name such as `caf\xe9.txt` (possible on Linux and macOS) was shown with `�` and git rejected the path when you acted on it. The name is now kept as git printed it. In the list the odd byte may show as a placeholder glyph.
- The Changes tab counted a conflicted file twice. It now shows the number of entries in the Changes list.
- The commit box told you to continue a rebase, cherry-pick or revert in a terminal, although the banner has had **Continue** since diverged-pull. It now points to the banner first.
- **Rows no longer go stale after a burst of file changes.** When the operating system dropped file-change events (for example during a large checkout), Gitr ignored the error and some repositories kept showing old state. Now every repository is refreshed.
- **An idle repository no longer refreshes in a loop.** With `core.fsmonitor` enabled, every `git status` writes a cookie file inside `.git`, which the file watcher took for a change, so it started the next `git status`: about 300 runs in 75 seconds on an idle repo. The watcher now only reacts to the parts of `.git` that change what Gitr shows (HEAD, index, refs, packed-refs, config, fetch/merge/rebase/cherry-pick state) and ignores git's own bookkeeping.
- **Changes to `Cargo.lock`, `yarn.lock` and other worktree files ending in `.lock` now refresh the repository.** The watcher used to ignore every `*.lock` file, not just git's internal lock files.
- **A repository inside two groups is no longer listed twice.** When a repo is reachable from several group roots (for example a group for the repo itself and one for its parent folder), it now appears once, in the group whose root is closest to it. Before, `rescan` only removed duplicates that happened to be next to each other.
- **Actions on the same repository no longer run on top of each other.** Stage, unstage, discard, commit, checkout, branch create/delete, pull and push now wait their turn per repository, in the order they were requested. Before, overlapping actions could fail with `index.lock` errors or interleave (for example a pull during a commit). Status and diffs never wait.
- **Fetch all / Pull all skip a repository that is busy** with another change and show "skipped · busy (committing)" for it. The rest of the batch carries on.
- **A fetch or pull already running on a repository is joined, not repeated.** For example, clicking Fetch in the repo view during Fetch all waits for that fetch and reports its result, and git runs once.
- **File-change refreshes are merged per repository** (one running, one queued) and held back while a change is running, so a burst of file events no longer starts many `git status` runs.
- **Discard, stage and unstage no longer treat file names as patterns.** Discarding `a[12].txt` used to also delete `a1.txt` and `a2.txt`. Every git command now runs with literal pathspecs (`GIT_LITERAL_PATHSPECS=1`), and file lists are passed through stdin in one call, which also removes the Windows command-line length limit.
- **Commits, merges, checkouts and other local writes are no longer killed after 30 s.** Before, a slow pre-commit hook or an LFS download during a pull could be cut off mid-write and leave `.git/index.lock` behind. Reads still time out after 30 s and fetch/push after 300 s.
- **Git can never block on an editor.** `GIT_EDITOR=true` and `GIT_MERGE_AUTOEDIT=no` are set on every command.

