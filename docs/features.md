# Features

This document owns PlanSwap's intended user-visible behavior: what each command and `planswap.*` setting does, the outcome of the key flows including cancel and failure results, and the deliberate boundary rules. Layout and message texts live in the code and the i18n tables, and the rationale lives in [Claude design](design.md), [Codex design](codex-design.md) and [agy design](agy-design.md).

PlanSwap activates on Linux (including WSL), native Windows and macOS. On other platforms it shows an unsupported-platform warning and stops activation.

## 1. Accounts and directories

- `default` is `~/.claude` (or the host's `CLAUDE_CONFIG_DIR`) and cannot be removed. A named account `<name>` uses `~/.claude-<name>` and is created by adding it or registered by auto-discovery (section 6).
- The current account comes only from `CLAUDE_CONFIG_DIR` in `claudeCode.environmentVariables`; a value matching no registered account appears as a current "External directory" row. Storage, pruning, email/plan and sign-in detection: [Claude design 4](design.md#4-data-model).
- Every named account is shared or independent (section 6): chosen when adding (2.3), changed with 5.6 / 5.7.
- Aliases exist only for named accounts and change only the display (2.4).
- Aliases and recommendation exclusions (2.1) belong to the account's directory, not to its sign-in: signing in to another identity in the same directory keeps them.
- **Same sign-in warning**: registered accounts of one vendor signed in to the same account and workspace are named once per situation per window session ([Claude design 6.8](design.md#68-accounts-signed-in-to-the-same-identity)).
- **Environment warnings** appear at activation, at most once per window, each with a persistent "Don't Show Again": a variable that overrides the selected folder's sign-in (only its name is read, never its value); on Windows, a home folder inside OneDrive; a `CLAUDE_CONFIG_DIR` or `CODEX_HOME` value with leading or trailing spaces.

## 2. Sidebar

The PlanSwap icon opens a tab for each detected tool. Claude and Codex appear for a CLI or the official editor extension, agy for its CLI. A saved account also keeps its tab visible. For Claude and Codex this includes existing registered account folders and recognized sign-ins in the default or active home. An empty default folder or a macOS credential store preference alone does not count. The status bar follows the Claude and Codex tabs (section 3).

Detection runs at startup, on window focus and on Refresh. Claude and Codex also respond to extension changes. With no tabs the welcome page offers official installation links and **Check again**. If the remembered tab is unavailable the first visible tab opens until the remembered one returns or the user selects another.

Each page lists all accounts, current first and the rest in the order the user arranged them (2.1), with usage refresh buttons, an add form and Tools (7). The title bar has `planswap.openSettings` (Settings UI filtered to PlanSwap) and `planswap.refresh` (5.5).

Settings (application scope, applied immediately):

- `planswap.usageDisplay` (`remaining` / `used`, default `remaining`) picks whether usage bars and percentages show what is left or what is used, on every page and in the status bar text and tooltip (section 3). Bar colors and the status bar background always follow what is left.
- `planswap.sidebar.showEmail`, `planswap.sidebar.showFiveHourLimit` and `planswap.sidebar.showWeeklyLimit` (default on) hide a row's email, 5-hour or 7-day window on every page (on the agy page, the windows of each model group); `planswap.sidebar.showModelLimits` (default off) adds Claude's model-specific windows; `planswap.usageWarningThreshold` (default 30) and `planswap.usageErrorThreshold` (default 10), both 0–100, are the shared remaining percentages at or below which sidebar bars and the status bar background turn to the warning or error color (error wins). The email setting also hides Claude and Codex account emails in the status bar tooltip, using account labels instead; user-defined names and aliases are unchanged. The other sidebar settings do not affect the status bar.
- `planswap.sidebar.showRecommendation` (default on): off hides the [recommended account](#22-recommended-account) card and the per-row exclude buttons; the marks are kept.
- `planswap.claude.usageAutoRefresh` / `planswap.codex.usageAutoRefresh` (default on) and `planswap.claude.usageRefreshMinutes` (10–1440) / `planswap.codex.usageRefreshMinutes` (5–1440; both default 15, out-of-range values clamped) control each product's automatic usage checks. Off stops every automatic check while manual refreshes still work and shown values stay (except a Codex result whose sign-in changed), and the status bar still shows the effective Codex account's stored observation, as its row does; turning on or shortening the interval checks at once if due. Automatic checks cover every registered signed-in account of the product (Codex: not API key accounts), the current / effective one first, then the others one at a time, each once its last check from any window or trigger is older than the interval; `planswap.usageAutoRefreshCurrentOnly` (default off) limits them to the current Claude and the effective Codex account. The first automatic check runs about 20 seconds after activation; after that, `planswap.usageCheckIntervalSeconds` (30–600, default 120; out-of-range values clamped) sets how often the checks look for due accounts, and a change applies at once. Refresh buttons and commands come first: automatic checks of the other accounts pause while a manual refresh waits or runs and never query an account in the same moment, and every query, manual and failed ones included, counts as that account's last check, so the automatic checks leave it alone for the interval.
- `planswap.claude.usageTimeoutSeconds` (10–120, default 30) / `planswap.codex.usageTimeoutSeconds` (5–120, default 15; out-of-range values clamped) limit how long one usage check may run before it is ended and reported as timed out. They apply to automatic checks, manual refreshes and refresh-all, from the next check on.
- `planswap.notifications.enabled` (default on) and `planswap.notifications.threshold` (1–99, default 20; out-of-range values clamped): a warning notification, with **Open PlanSwap**, when a general window (5-hour, 7-day; never a model-specific one) of the current Claude or the effective Codex account has at most the threshold percent left but more than 0, naming the account, the window, the percentage and the time to reset. A used-up window (0% or Codex's limit reached) gets none, since Claude Code and Codex report it themselves. Each window is announced once until its reset, across windows and restarts; with several low windows at once the one with least left is named. Only the focused editor window announces, after a usage result, an account-info change, an automatic check tick, focus or a settings change, so a window already low is announced when the notices are turned on or the threshold raised. Checks of other accounts never notify.
- `planswap.claude.confirmSwitch` (default on): off switches Claude accounts from the panel without the modal confirmation (5.1). Codex switching always confirms (12.5).

After a switch in this window, a banner names the new account until reload, offering **Reload Window**; closing only hides it, and a later switch updates the name.

The Settings editor has five groups: **General** (7 settings), **Sidebar** (6), **Status Bar** (3), **Accounts** (5) and **Advanced** (3). Accounts lists the three Claude settings together, followed by the two Codex settings. Advanced holds `planswap.usageCheckIntervalSeconds`, `planswap.claude.usageTimeoutSeconds` and `planswap.codex.usageTimeoutSeconds`. Their keys, ranges, defaults and application scope are unchanged.

Shared colors apply immediately. Each sidebar window uses its own remaining percentage, including model-specific windows when shown; the status bar uses the lowest general remaining percentage across its shown products. Sharing thresholds does not make every window the same color. Former per-surface color keys are no longer read or contributed, and user settings are not rewritten.

### 2.1 All accounts list

Rows show the name (link badge when shared), email (or "Logged in"), plan, cached usage ([Claude usage limits](#42-claude-usage-limits)) and a sign-in hint on signed-out non-current rows. Row actions:

- **Switch** (5.1) on non-current rows, also by double-click or Enter; a single click does nothing.
- **Terminal / Log in** (5.4) on every row, including the external directory.
- **Link** (5.6) / **Unlink** (5.7) on non-current independent / shared named rows, each after a modal confirmation.
- **Remove** (named, non-current rows) confirms inside the row (Cancel restores it; the confirmation is dropped if the account leaves the list), then continues with 5.3; **Rename** (2.4) on named rows.
- **Exclude from recommendations** / **Include in recommendations** (lightbulb toggle, registered rows whose limits can be queried; highlighted while excluded) marks the account for the [recommended account](#22-recommended-account) card. The toggle is hidden when the page has only one account. The mark is stored per vendor ([Claude design 4](design.md#persisted-state)) and cleared when the account is removed or its directory disappears.
- **Card order**: every card but the current one can be dragged to another place in the list, or moved one place with Alt+Up / Alt+Down while it has the focus; a grip appears at the card's left edge on hover. The current account always stays first, so a card never moves above it. Each page keeps its own order ([Claude design 4](design.md#persisted-state)), shared by every editor on the distribution and also used by the Command Palette account pickers; accounts added later follow, the default account first, then by name, which is also the order before anything was dragged. A removed account, or one whose directory disappears, leaves the order. Nothing is draggable while fewer than two cards could change place.

### 2.2 Recommended account

While the current account (Codex: the effective one) runs low, a card above the list recommends another account of the same page: **Recommended: \<name\>**, one line with its general windows as its row shows them ("5 hours 58% remaining · 7 days 46% remaining", following `planswap.usageDisplay` and the `planswap.sidebar.show*` window settings) and how long ago it was observed ("Updated 2 minutes ago", kept current every minute; shown even when the window settings hide every window), and the actions **Switch** (the same action as the row's button: Claude's usual confirmation, or the Codex selection with its restart) and **Terminal** (5.4 / `planswap.codex.openTerminal`), each with a tooltip naming the account and saying whether it switches. The card appears while the current account's lowest general window is at or below `planswap.sidebar.recommendationThreshold` (default 10%, independent of colors), and names the registered, not excluded account with the most left in its lowest general window, not signed in to the same account and workspace as the current one, provided nothing of it is used up and it is strictly better than the current account. Model-specific windows never count, since PlanSwap does not know which model comes next; while the Claude switch notice or the Codex pending-restart notice is shown, no recommendation card is shown, since the next account is already chosen. The card never queries anything: it works from the observations the rows already show, so it can be as old as the last check of that account. The display settings do not change which account is recommended, only the figures shown. `planswap.sidebar.showRecommendation` off hides it. The card's close button ("Hide until the recommendation changes") hides it while the same account is current and the same account would be recommended; another recommended or current account shows it again, and once that current account is observed above the threshold the closed card is forgotten, so the next drop shows it. The closed card is remembered per page in the state file, so it applies to every editor window on the machine or WSL distribution (other windows pick it up at their next refresh, within a minute); only the last closed card is kept.

The independent recommendation threshold is clamped to 0–100, defaults to 10 and compares the unrounded observation. It reads only `planswap.sidebar.recommendationThreshold`; color settings do not affect it. Changes apply immediately.

Claude and Codex are recommended separately; a percentage of one subscription is not the same amount of work as the same percentage of another, so the card compares accounts of one product only.

### 2.3 Add-account section

For a hidden product, its add command explains how to install it. On a visible tab, the "+" add toggle (labeled "Add account") or an add command opens the form; while it is open the toggle shows "×" (Cancel) and closes it, as Esc does, and the form submits with an icon-only check mark (labeled "Add"); the name is checked as typed. Two options under the name choose the mode, each described by purpose: linked to the default account (selected by default; continue the same work, only the sign-in is separate) or independent (keep work and personal apart, starting from a copy of the current settings). Success collapses and clears the form; failure keeps it open with the reason. Refreshes keep the typed input and checkbox. A help line names the directory to be created; each page keeps its own form.

### 2.4 Inline rename

The pencil makes the name editable: Enter, save or blur saves, an unchanged name just leaves edit mode, Esc cancels, and an invalid name stays in edit mode with the reason. A name must be non-empty, at most 32 characters, single-line, not the external-directory name in any language, and not equal, ignoring case, to another name or alias of the same vendor; different pages may share an alias. Entering the account's own name clears its alias.

## 3. Status bar

One item shows a dashboard icon and `Claude 97% · Codex 82%`: per product, the remaining percentage (rounded down; with `planswap.usageDisplay` set to `used`, 100 minus it) of its shortest general window, normally 5 hours, and no account name. Once a longer general window has the least left and is at or below the higher of the two background thresholds, the text states that window instead, with its duration: `Claude 2% (7d)`, so the number agrees with the background. A product without a usable figure (signed out, no subscription or an API key, no fresh result, Codex run inside WSL) shows its name only. Only visible Claude and Codex tabs selected by the status bar settings contribute; with none left, the item is hidden. A click opens the sidebar. Color and window selection compare unrounded observations; rounding affects display only. The background turns to the error color when the lowest general window (never a model-specific one) of the shown products is at or below the error threshold, else to the warning color at or below the warning threshold ([Claude design 5.4](design.md#54-status-bar)).

Settings (application scope, applied immediately): `planswap.statusBar.enabled` (default on) hides the item when off; `planswap.statusBar.products` (`both`, `claude`, `codex`; default `both`) drops a left-out product from the text, tooltip and background; `planswap.usageWarningThreshold` (default 30) and `planswap.usageErrorThreshold` (default 10), both 0–100, set the background thresholds; `planswap.statusBar.alignment` (`left` / `right`, default `right`) picks the side.

- **Tooltip**, one block per shown product, each between horizontal rules: a bold product-name line, then a header with email (or the account label when emails are hidden) and plan (else "API key", the account label, or not signed in) and a refresh link (`planswap.claude.refreshUsage` / `planswap.codex.refreshUsage`) while usage can be shown; one row per general window, shortest first, with bar, remaining percentage, reset time and a used-up mark; short status lines (checking, query failed (signing out is not a failure), limit reached, a Codex selection pending restart, Codex inside WSL on native Windows). A signed-out product shows its header only. The Codex block always describes this window's effective account, never the pending selection.
- It updates with the sidebar (sections 8 and 12.8) and when `planswap.language` changes. The screen reader label spells the figures out.

## 4. Usage limits

Usage figures come only from the official CLIs run under each account ([account and data safety](../AGENTS.md#account-and-data-safety)). Automatic Codex checks never query API key accounts or Codex inside WSL ([Codex design 8.7](codex-design.md#87-usage-limits)).

### 4.1 Codex account usage observations

Rows of signed-in ChatGPT accounts show each last-observed window (duration, time to reset, remaining-percentage bar colored at the shared `planswap.usageWarningThreshold` / `planswap.usageErrorThreshold` settings (section 2); a used-up window shows 0%), as Claude rows do ([Claude usage limits](#42-claude-usage-limits)). Accounts other than the effective one are updated by the automatic checks (section 2) and by `planswap.codex.refreshAllUsage` ([12.4](#124-refresh-usage-limits-of-all-codex-accounts)). Observations survive restarts and expire after 24 hours, each window at its reset; retention and clearing rules: [Codex design 8.7](codex-design.md#87-usage-limits).

### 4.2 Claude usage limits

Usage checks try `claude` on PATH first (`claude.cmd` also on Windows), then `~/.local/bin/claude` on Linux, WSL and macOS, then the official extension's bundled CLI. Account terminals append the fallback folder to PATH.

A refresh succeeds only when the CLI's structured usage report is valid and the account's official cache supports the result. A recent official cache hit counts as success even when its values and fetch time stay unchanged. Missing or unavailable report data causes a failed refresh, even if recent historical values remain visible; it neither triggers a second executable query nor implies an outdated CLI. A valid empty result shows no quota bars, including when old cache fields remain. Signing in as another account during the query prevents that query from succeeding.

Only subscription sign-ins have usage limits; other accounts show and start nothing. The status bar shows the current account's general windows (section 3). Every registered signed-in row shows what Claude Code last cached in that account's own `.claude.json`, with model-specific windows only under `planswap.sidebar.showModelLimits` (limits for anything other than a model are not shown); nothing shows when the cache is missing, older than 24 hours or from another sign-in. Automatic checks run in the focused window: the current account once both its cache (from any window or terminal) and this window's last attempt are older than the interval, then the other registered signed-in accounts under the same condition unless `planswap.usageAutoRefreshCurrentOnly` is on (section 2); a switch or sign-in checks the current account at once under the same condition ([Claude design 6.9](design.md#69-claude-usage-limits)).

### 4.3 Claude subscription availability

A Claude usage refresh returning unavailable data can trigger a minimal official CLI model request. Normal usage results, timeouts and generic query errors do not trigger this probe. Only a structured subscription-access denial marks an account unavailable; network, authentication and rate-limit failures do not imply an expired subscription. Probes may consume a small amount of quota. Automatic retries after an unknown result are limited to once per hour per account in the current window session. Confirmed unavailable accounts stop automatic queries; a manual usage refresh (5.8, 5.9) still queries them.

An unavailable account shows only a warning icon beside its name, with no extra text row. Its last identified plan is muted with a historical-plan tooltip, cached quota bars disappear, and it is excluded from recommendations without changing the user's exclusion preference. Its recommendation lightbulb button is hidden while unavailable and returns after recovery when the usual display conditions are met. Clicking the icon rechecks that account; the icon becomes a disabled spinner while running. A successful probe removes the warning and refreshes usage; another unknown failure retains the warning. Manual probes have a one-minute cooldown. Switching and terminal access remain available. Availability resets on sign-in identity change or extension-host restart.

### 4.4 Usage refresh buttons

Each page's list heading has **Refresh** (`planswap.claude.refreshUsage` / `planswap.codex.refreshUsage`, current account) and **Refresh all** (`planswap.claude.refreshAllUsage`, 5.9 / `planswap.codex.refreshAllUsage`, 12.4). Each appears only when the current row, or for Refresh all some registered row, can be queried, and neither while the page is disabled.

### 4.5 Manual refresh cooldown

Because both usage endpoints are rate limited per account ([Claude design 6.9](design.md#69-claude-usage-limits), [Codex design 8.7](codex-design.md#87-usage-limits)), manual refreshes (button, tooltip link, Command Palette, refresh-all) do not query an account within 60 seconds of its last query from this window, scheduled ones included; for Claude a cache fetched by any window or terminal also counts.

- A single refresh in the cooldown only shows a message; a running query is still joined.
- Refresh-all skips accounts in the cooldown and counts them in its final message; if all are, it runs nothing.
- The cooldown is per product and account, in memory only, and does not affect scheduled checks.

## 5. Commands

Claude account commands are in the Command Palette category "Claude Account"; panel actions reach the same flows ([Claude design 6](design.md#6-commands-and-flows)). A palette command that needs an account asks for it in a QuickPick; with nothing to pick, an info message appears and nothing runs.

### 5.1 Switch account `planswap.switchAccount`

From the row (switch button, double-click or Enter, with a modal confirmation unless `planswap.claude.confirmSwitch` is off) or the palette (non-current registered accounts; the pick is the confirmation). New sessions use the target, in every window (section 10); open sessions keep the old account until a reload, offered by the reload banner (or a notification while the sidebar is hidden). A missing named directory is refused; a shared target is re-linked first and problems only warn. A workspace or folder setting that sets `CLAUDE_CONFIG_DIR` is refused with a message naming that folder, because the user setting PlanSwap writes would not take effect under it. A failed settings write is reported and the account stays unchanged.

### 5.1a Switch Claude accounts from a command

An external URI can select `default` or a registered Claude account by its original name, ignoring letter case; display aliases are not accepted. It performs the same linked-account synchronization and reports the same switching failures as the sidebar, without PlanSwap's confirmation dialog. The editor may still ask permission the first time it opens a URI for this extension. An optional reload runs only after success; otherwise existing sessions keep their account until reloaded.

The entry point defaults to WSL and rejects a local Windows window instead of switching its accounts. A caller can restrict it to an exact WSL distribution, or explicitly request native Windows. A distribution restriction checks the receiving window and does not choose one. Invalid parameters, unknown accounts, and missing or non-directory account folders show errors without switching or reloading. Codex is unaffected. See the [user guide](user-guide.md#switch-claude-accounts-from-a-command) for Windows/WSL commands and [Claude design](design.md#61a-external-uri-switching) for the routing guard.

### 5.2 Add account `planswap.addAccount`

The palette entry only focuses the sidebar's add form, which shows validation errors. `~/.claude-<name>` is created or reused as is; if creation fails nothing is registered. A shared account is linked to the default account, an independent one gets a one-time copy of the default configuration; a failure there only warns and the account is still added ([Claude design 6.2](design.md#62-add)).

### 5.3 Delete account `planswap.removeAccount`

From the row's inline confirmation or the palette (modal; named, non-current accounts). The default account and the external directory cannot be removed; the current or a busy account is refused before and after every confirmation. Removal clears the alias; deleting the directory is always a separate modal, and a kept directory is ignored by auto-discovery until its name is added again. On macOS, deleting the directory of a subscription account first signs it out with the official CLI, so a folder created later at the same path does not start signed in; if that fails, a modal asks whether to **Delete Anyway** ([Claude design: macOS support](design.md#macos-support)). Deletion rules: section 9.

### 5.4 Run claude in a terminal as an account `planswap.openTerminal`

From the row's terminal or "Log in" button (every row, including the external directory) or the palette (registered accounts, plus the external directory when current). Opens `Claude (<label>)` running `claude` (using the search order in section 4.2) under that account; if it closes with a named account still signed out, a warning names the likely override ([Claude design 6.4](design.md#64-open-claude-in-a-terminal)).

### 5.5 Refresh `planswap.refresh`

Title bar and palette: re-syncs both vendors' account lists with the disk (section 6) and redraws everything.

### 5.6 Share an independent account

Row link button (independent named, not current) or `planswap.shareAccount`. After a modal confirmation, refused for the current or a busy account, the account's data moves into the default directory without overwriting anything there and is replaced by links ([Claude design 6.7](design.md#67-shared-and-independent-accounts)). Account registration, current/selected state and busy state are checked again after the Windows file-link fallback dialog, before any conversion. Cancelling changes nothing; "linked" is reported only when the link exists, and after an error moved files stay in the default directory.

### 5.7 Unlink a shared account

Panel only (row unlink button; shared named, not current), with the same confirmation and refusals as 5.6. The account becomes independent with a one-time copy of the default configuration; history, sessions and the login stay, and the default directory is not modified. An own `.claude.json` that cannot take the default MCP servers stops it before anything changes; if copying fails later, the account stays shared, the entries copied so far stay its own, and the link check lists them as conflicts.

### 5.8 Refresh usage limits `planswap.claude.refreshUsage`

Palette, [usage refresh button](#44-usage-refresh-buttons) and tooltip link: queries the current account now ([Claude usage limits](#42-claude-usage-limits)); a running query is joined, and within the [manual refresh cooldown](#45-manual-refresh-cooldown) only the cooldown message appears. Signed-out and non-subscription accounts start nothing.

### 5.9 Refresh usage limits of all accounts `planswap.claude.refreshAllUsage`

Palette and the layers button, manual only: queries every registered signed-in subscription account in turn so rows can be compared before switching; the external directory is excluded and accounts in the cooldown are skipped and counted. Progress is cancellable, one failure does not stop the others, and one message summarizes the run; after a cancellation with failures, the failure warning follows it. With no eligible account nothing runs; a second run while one is active does nothing.

## 6. Auto-discovery, shared and independent accounts

- **Auto-discovery** (activation and Refresh): unregistered real `~/.claude-<name>` directories (not symlinks, not the default directory, not ignored, no case-insensitive clash with a name or alias) are registered, so hand-made folders are adopted and a lost state file does not empty the list. Accounts whose directory vanished are dropped with their alias, not ignored; a directory that merely cannot be inspected (no permission, an I/O error) keeps its entry and alias.
- **Shared** ("linked" in the UI): the supported configuration and history entries link to the default directory without overwriting its existing content; login identity stays separate. MCP servers, project settings (trust included) and MCP sign-ins are kept in sync with the default account, onboarding state is added: a switch syncs the account it leaves and the account it opens in both directions, so a change made in any linked account or directly in the default account reaches every linked account; a change on one side since the last sync wins, and of two changes the account's (a sync failure cancels the switch). The Claude sign-in stays separate. An unsafe account info target (credentials, default-account data, a hardlink or a dangling file link) is refused before its contents are read; safe external info-file links remain supported. A child of `skills` or `plugins` whose default entry is broken or unreadable (a dangling link, no permission) is reported and left unlinked while its siblings are linked. Links refresh only on add, before a switch, by Re-link's Repair and after linking; a background check of the focused window (on activation and on regaining focus, at most every 10 minutes) adds to linked Claude accounts, the account in use included, the default account's MCP servers they lack (add only: a server the account has is never removed or changed, the default account is never written, a server removed from the account since the last sync is not added back) and names them in one information notice that says a new Claude conversation is needed to use them; otherwise it only points out problems that Repair can fix, once per change across windows and again after a day; a project setting that differs only in trust or the external CLAUDE.md include prompts, and an MCP sign-in the account already has in an older version, are left to Re-link, since a switch syncs them; the account in use is checked too.
- **Independent**: a one-time, never-overwriting copy of the default configuration; history and sessions stay separate.

Rules: [Claude design 6.7](design.md#67-shared-and-independent-accounts), [AGENTS.md](../AGENTS.md#account-and-data-safety); MCP OAuth and `env` caveats: [Claude design 11](design.md#11-known-limitations-and-risks).

## 7. Tool buttons

The footer toolbar (every page, even with Codex switching disabled) shows CLI and extension versions (local probes, no network), opens the user guide in the panel language and the repository, and runs Reload Window / Restart Extension Host without confirmation. The WSL server restart is only `planswap.codex.restartServer` (12.5).

The Claude and Codex pages' Tools section opens the effective account's `CLAUDE.md` / `AGENTS.md` (a missing one is created empty after confirmation), opens Settings filtered to `claudeCode.` / `chatgpt.` (labeled Claude Settings / Codex Settings, so it is not mistaken for PlanSwap's own settings), runs Update CLI (`claude update`, or `codex update` with `CODEX_HOME` removed so the selected account cannot affect installation detection; no state change) and Re-link (only while a linked account exists), in that order. The agy page's Tools section is described in section 16. Re-link first checks every linked account without changing anything: all fine is reported as such; otherwise one notification says in plain words that accounts differ from the default account and what Repair does, then one sentence per account names, in everyday terms, missing or outdated links, missing default entries, replaced history files, settings that differ from the default account (Claude: MCP servers, project settings, MCP sign-ins, first-run setup; the account in use included), and what blocks a repair (an account in use), with a **Repair** button when something is repairable. Links pointing elsewhere and the account's own files are listed as kept as they are, without counting as problems (all fine is still reported); Claude Code's plugin cache files (top-level files under `plugins/`) are not listed. Claude Repair touches only the accounts and repairable entries listed in that notification, including the named settings groups of `.claude.json`; it preserves extra account MCP servers and project settings. Project MCP enable/disable lists are reconciled together: explicit default choices replace the opposite account state for those servers, while unrelated account choices stay. Codex Repair keeps its full refresh of linked accounts. One failure does not stop the rest and makes the result a warning. Claude does not report absent optional configuration or runtime targets (including `tasks` and `uploads`) as faults, but initializes them on add/switch before first use. `todos` is retired from creation and checks; existing data stays. Missing core history targets are reported with an explicit warning that creating empty targets does not restore history. Invalid source types or inaccessible targets are check errors. Claude entries intentionally kept independent do not require unused default targets. Normally expired plugin install backups do not trigger repair notifications; missing skill and plugin content still does. Codex also allows an absent optional `themes` source during checks, initializes it on add/switch, and still reports missing links to existing themes.

Palette: `planswap.tools.openClaudeMd`, `planswap.tools.openAgentsMd`, `planswap.tools.openSettings` and `planswap.tools.sync` (both ask for Claude Code or Codex), `planswap.tools.reloadWindow`, `planswap.tools.restartExtHost`, `planswap.tools.cliVersions`, `planswap.tools.diagnostics`, and `planswap.openSettings` (PlanSwap's settings, also the title-bar gear). If Codex fails to initialize, only the Codex restart and Codex Re-link stop, with a warning.

## 8. Refresh triggers

The panel and status bar refresh when `claudeCode.environmentVariables` changes; a shown row's account info file changes, including a new usage cache; the sidebar becomes visible; an account is added or removed or a PlanSwap terminal closes; Refresh runs; every minute (expired usage windows disappear); and when `planswap.language` or a `planswap.sidebar.*` setting changes. File changes within half a second share one refresh.

The sidebar page is kept while it is hidden: shown again, it displays what it last showed at once, then the current state, and an open form keeps its input. While hidden only the status bar refreshes.

## 9. Safety checks before deleting a directory

Only a real, existing `~/.claude-<name>` directly under home that neither is nor contains the default directory is deleted, without a shell or following links, so linked default content survives; otherwise it is kept and the reason shown ([Claude design 6.3](design.md#63-account-removal-and-directory-deletion-both-vendors), [AGENTS.md](../AGENTS.md#account-and-data-safety)).

## 10. Multi-window behavior

- A switch applies to new sessions and official panel headers in every window of the WSL distribution (or Windows profile); only the switching window shows the reload banner.
- Other windows' sidebar and status bar follow the setting change; Refresh is the fallback.
- The account list is shared through `~/.config/planswap/state.json`, so other windows and editors see additions on their next refresh; writes from several windows take turns, so none is lost ([Claude design 4](design.md#persisted-state)).

## 11. Platform guard

Only Linux (WSL), native Windows and macOS are supported; elsewhere activation warns once and registers nothing ([Claude design 8](design.md#8-platform-guard)).

## 12. Codex account switching

Independent of Claude switching ([Codex design](codex-design.md)). `auth.json` is only read ([Codex credentials](../AGENTS.md#account-and-data-safety)); `~/.codex` changes only through shared-account operations (12.10), which never overwrite. If the Codex part fails to initialize, Claude is unaffected: the Codex page shows as not enabled and every `planswap.codex.*` command and page action reports the reason.

### 12.1 Accounts and directories

- `default` is `~/.codex` (never removable); named accounts are `~/.codex-<name>`, added or auto-discovered as in section 6, with their own list, ignore list and aliases.
- The **selected account** is what this editor's state file names ([Codex design 4a](codex-design.md#4a-per-editor-selection-and-the-server-env-setup-hook)): `~/.config/planswap/codex-home.vscode` / `codex-home.vscodium` in a VS Code / VSCodium WSL window (falling back to the shared file until that editor's first switch), otherwise the shared `~/.config/planswap/codex-home`; empty: default; shared by the windows of that editor, last writer wins. A window's **effective account** is its extension host's `CODEX_HOME` (else `~/.codex`); an unregistered one appears as an external row, which offers no switch (it never becomes the selection).
- For ordinary accounts, signed in means `auth.json` exists; a damaged file shows unknown email and plan but still counts as signed in, and API key mode shows "API key". API cards instead show their configuration status (12.11). The same-sign-in warning (section 1) compares user id plus workspace, never the email, and is skipped for API accounts.

### 12.2 Codex tab in the sidebar

Until switching is enabled (12.9) the page offers only an explanation of the restart this connection needs, an **Enable Codex switching** button and the Tools section. Once enabled it works like the Claude page, except: no reload banner, but a notice while the selected account differs from this window's effective one (including after another window's switch); and the effective and selected rows can neither be removed, linked nor unlinked.

### 12.3 Commands

Category "Codex Account"; QuickPicks as in section 5, without email.

- `planswap.codex.enable` (disabled-page button, Command Palette): on WSL/Linux runs the [pre-checks](codex-design.md#4-login-shell-configuration), writes the rc marker blocks after a modal confirmation and self-checks them; a failure reports every reason and removes only blocks written by this run. Native Windows manages the per-user `CODEX_HOME` instead and refuses enable, switch and account terminals while Codex runs inside WSL, where the Codex page shows a warning banner instead of the sign-in and terminal buttons; the banner and the refusal warning offer **Open Setting**, which opens the Settings editor at `chatgpt.runCodexInWindowsSubsystemForLinux` without changing it ([Codex design 9a](codex-design.md#9a-native-windows)). macOS writes one block into the login shell's startup file (`~/.zshenv` for zsh) after a modal confirmation that names it, and refuses login shells other than zsh and bash ([Codex design 9b](codex-design.md#9b-macos)).
- `planswap.codex.disable` (Command Palette): after confirmation removes the rc blocks, the `server-env-setup` blocks and every state file, changing nothing when a block is damaged (native Windows: the state file, and the user `CODEX_HOME` while it still points at an account directory; macOS: the blocks in the shell startup files and the state file); open windows keep `CODEX_HOME` until restarted.
- `planswap.codex.switchAccount` (switch button, double-click, Enter): 12.5.
- `planswap.codex.addAccount`: focuses the add form; 12.6.
- `planswap.codex.shareAccount` (row `link` button): 12.10.
- `planswap.codex.removeAccount` (trash button): 12.7.
- `planswap.codex.openTerminal` (terminal or sign-in button, also for an effective external directory): opens `Codex (<label>)` running `codex` as that account, or `codex login` with the sign-in tip when signed out ([Codex design 8.4](codex-design.md#84-terminal)); refused on native Windows while Codex runs inside WSL; after PATH the terminal tries `~/.local/bin/codex` on Linux, WSL and macOS, then the Codex extension's bundled binary.
- `planswap.codex.refreshUsage` (refresh button, tooltip link): queries the effective account now, joining a running query; within the [manual refresh cooldown](#45-manual-refresh-cooldown) only the cooldown message; refused while Codex runs inside WSL on native Windows.
- `planswap.codex.refreshAllUsage` (layers button): 12.4.
- `planswap.codex.restartServer`: in WSL Antigravity / VSCodium, a modal confirmation and the restart of 12.5; elsewhere only the manual instructions.

All are also in the Command Palette.

### 12.4 Refresh usage limits of all Codex accounts

As [5.9](#59-refresh-usage-limits-of-all-accounts-planswapclauderefreshallusage), for signed-in ChatGPT accounts (not API key). The effective account is queried as by `planswap.codex.refreshUsage`; any other result becomes that account's [usage observation](#41-codex-account-usage-observations) unless its sign-in changed meanwhile. Cancelling stops a non-effective account's query; the effective account's finishes. Refused while Codex runs inside WSL on native Windows.

### 12.5 Switch

- Refused until enabled; requests during a switch are ignored. A target already effective in this window only resets the state file, without confirmation or restart.
- Otherwise a modal confirmation matching the [connection](codex-design.md#5-restarting-the-wsl-side-server): **Switch and restart** for WSL Antigravity / VSCodium, **Save selection** with manual restart instructions elsewhere. Cancelling, a missing target directory or the account disappearing meanwhile changes nothing.
- A shared target is re-linked first (problems only warn), then the selection is saved; if saving fails nothing restarts. Antigravity / VSCodium then restart the verified WSL server (else the manual alternative): every WSL window needs one Reload Window and integrated terminals close.
- In a VS Code or VSCodium WSL window the first switch also writes the PlanSwap block into that editor's `server-env-setup` ([Codex design 4a](codex-design.md#4a-per-editor-selection-and-the-server-env-setup-hook)); the other editor's selection, windows and terminals are untouched.

### 12.6 Add

Names are validated as in 5.2; the directory must not be, contain or link to `~/.codex`, nor be a link itself, nor (on Windows) differ from an existing folder only in letter case. `~/.codex-<name>` is created or reused; if creation fails nothing is registered. **Shared** links the entries of 12.10; **independent** copies the default configuration once without overwriting ([Codex design 8.2](codex-design.md#82-add)); only blocked or unreadable files are reported. `auth.json` is never copied or linked. Link or copy problems only warn; the account is still registered.

These are the existing account rules. The add form also offers **API service**, which always requires a new directory and follows 12.11.

### 12.7 Remove

The default, effective and selected accounts and a [busy](codex-design.md#86-shared-and-independent-accounts) account are refused, re-checked after every confirmation up to the deletion. Removal unregisters the account, ignores its directory and clears its alias; deleting the directory is a separate modal with the [deletion checks](design.md#63-account-removal-and-directory-deletion-both-vendors). A shared account's linked data stays in `~/.codex`.

### 12.8 Refresh triggers

The Codex page and status bar refresh when an account's `auth.json` or the state file changes, when the panel becomes visible, after add or remove, when a PlanSwap terminal closes, on `planswap.refresh` (which also prunes and discovers `~/.codex-*` directories) and when `planswap.language` or, on native Windows, `chatgpt.runCodexInWindowsSubsystemForLinux` changes.

### 12.9 State file and rc marker block

On WSL/Linux, enabling writes a never-localized [marker block](codex-design.md#4-login-shell-configuration) into `~/.profile` and `~/.bashrc` that sets `CODEX_HOME` from the shared state file when the shell inherited none. On macOS the same block goes into the login shell's startup file instead. Enabled means both files carry an intact block (Linux), the shell's startup file does (macOS) or the state file exists (Windows); PlanSwap then owns `CODEX_HOME`. On macOS an account whose `config.toml` keeps its sign-in in the Keychain (`cli_auth_credentials_store` other than `file`) shows a note instead of its email, plan and sign-in state, and its usage is not checked. In a VS Code or VSCodium WSL window the first switch adds the same kind of block to `~/.vscode-server/server-env-setup` or `~/.vscodium-server/server-env-setup`, read by that editor's WSL server before it starts ([Codex design 4a](codex-design.md#4a-per-editor-selection-and-the-server-env-setup-hook)). Activation migrates the ai-switcher 0.1.0–0.1.3 setup and updates marker blocks of earlier versions in place.

### 12.10 Shared and independent Codex accounts

Same model as section 6 with `~/.codex`; entries and rules in [Codex design 8.6](codex-design.md#86-shared-and-independent-accounts). Login, memory directories (including `memories_v2/`), logs, daemon files and caches stay per account; a default `themes`, `skills` or `plugins/cache` entry that cannot be read, or a dangling child in those folders, is reported and left unlinked while the other entries are linked; thread databases are shared on Linux only. A single-line `sqlite_home = "."` (or a dot-only equivalent such as `"./"`) is allowed when linking or copying configuration; unsupported SQLite paths and forced sign-in restrictions still prevent the configuration from being linked or copied. Link and Unlink are refused for the effective or selected account and while it is busy, need a modal confirmation and cannot be undone automatically. Linking moves data into `~/.codex` without overwriting and warns that another ChatGPT account's sessions may not resume; unlinking leaves shared sessions, history and databases in `~/.codex`.

### 12.11 Codex API cards

The Codex add form offers a separate **API service** account type, completed entirely in the sidebar. After entering a name and choosing linked or independent, the user picks the service from a list (DeepSeek, OpenRouter, Z.ai, Kimi, xAI, Ollama and LM Studio on this machine, or a custom endpoint, which shows an address field), types the API key in a password field; the model list is offered at once from the saved lists (DeepSeek: its catalog; OpenRouter, Ollama and LM Studio: refreshed in the background after activation without a key; Kimi, xAI and Z.ai: once loaded with a key), otherwise it loads by itself (`GET /models` once the endpoint is complete and, for services that require one, the key typed, after typing pauses for a second or the field loses focus) and is saved for the service, **Load models** refreshing it; the list, which can be filtered by typing, and the user picks one. A failed load names the cause in the form and can be retried; only then can the model ID be typed into the list instead (for endpoints without a usable `/models`). The key is required for the cloud presets and optional for local servers and custom endpoints. Endpoints must use `https://`, or `http://` on this machine only. Closing the form discards it without a message. Existing account directories cannot be repurposed by this flow, and existing subscription accounts are not migrated.

The card shows the service (**DeepSeek API**, **OpenRouter API**, … or **Custom API**), the configured model, the endpoint host for services other than DeepSeek, and the configuration status, along with the existing selected/current and sharing indicators. A configured key does not mean the connection has been tested. The card offers editing, an account terminal and the existing switch, rename, share/unshare and remove actions subject to their existing restrictions. Editing opens fields in the card: the service list (starting at the card's service), the endpoint (services other than DeepSeek), a key field where empty retains the saved key, and the model list, loaded at once with the saved key; **Save** writes them. Choosing another service starts from its preset endpoint (custom: empty) and never keeps the saved key: the key is required for a service that needs one and may stay empty for the others, and the edit area says so, adds that sessions from the previous service may not continue, and suggests copying the saved key first. When the card has a saved key, an eye button at the end of the key field shows it as text in the field and hides it again; hiding the sidebar hides it too. With an empty key field a changed endpoint keeps the saved key, both for loading the model list there and for saving; the edit area then says that the saved key will be sent to the new endpoint, and a typed key replaces it. A saved key is never sent to another service. API cards have no sign-in button, subscription usage bars, quota refresh or quota-based recommendation. Missing or invalid managed provider settings produce an explicit error before selection or terminal startup.

Creating or editing a card does not select it or restart anything. Selecting it follows the existing Codex confirmation and restart behavior; the effective account changes only after the new environment actually reaches the client. Returning to a subscription account uses that account's existing configuration. A configured model is not a report of the model used by an already-running conversation.

Linked API cards share the existing permitted instructions, skills and history, while their provider settings, key and model catalog remain independent during creation, repair and either sharing conversion. Default-config edits do not propagate into the card. Only supported scalar approval/sandbox settings are seeded once; MCP definitions and project trust are not imported from the default configuration. Shared history is not a guarantee of cross-provider resume, and resuming with an API service may send conversation context to it. Services other than DeepSeek have no model catalog, so Codex uses default model metadata for them and warns about an unknown model.

The same editor's windows in one WSL distribution share its selection, so this feature does not provide one backend per project window. VS Code and VSCodium keep their existing separate selections. Native Windows retains its user-wide environment and full-editor restart requirements. Claude is unaffected. Storage and configuration details are in [Codex design 8.8](codex-design.md#88-api-cards); outstanding runtime acceptance is in [TODO](../TODO.md).

## 13. Language

`planswap.language` (application scope): `auto` follows the VS Code display language, or `en`, `zh-cn`, `zh-tw`, `es`, `ja`, `ko`. Changes apply without reload to everything rendered at runtime; manifest strings (commands, view names, setting descriptions) follow VS Code's display language. A legacy `aiSwitcher.language` is carried over once. Commands, paths, ids, account terminal names, plan names and the rc marker block are never translated; aliases show as typed ([Claude design 5.5](design.md#55-localization-i18n)).

## 14. Diagnostics report

`planswap.tools.diagnostics` opens an untitled Markdown report in the PlanSwap language; only the copy action writes the clipboard and nothing is uploaded. It holds versions, platform, anonymous account references, credential-override variable names (never values) and the Codex switching state, but no names, aliases, directories, emails, identifiers or raw errors. Collecting it is read-only.

## 15. Claude API cards

The Claude add form offers the same **API service** account type as the Codex one ([12.11](#1211-codex-api-cards)), completed in the sidebar: a new account name, linked or independent, then the service (DeepSeek, Kimi, Ollama on this machine, OpenRouter, Z.ai, or a custom endpoint, which shows an address field), the API key in a password field and the model. The model list is offered at once where it is known (DeepSeek: its two models; OpenRouter and Ollama: refreshed in the background after activation without a key; the others once loaded with a key) and otherwise loads by itself, as for Codex cards; after a failed load the model ID can be typed. The key is required for DeepSeek, Kimi, OpenRouter and Z.ai and optional for Ollama and custom endpoints. The endpoint must serve Claude Code's Anthropic Messages API; addresses must use `https://`, or `http://` on this machine only. Existing folders and subscription accounts are never converted.

The card shows the service (**DeepSeek API**, … or **Custom API**), the model, the endpoint host and the configuration status instead of an email and plan, and has no sign-in button, sign-in hint, usage bars, usage refresh, subscription check or recommendation (it is never recommended and its row has no exclude button). The gear opens the edit fields in the card: the service list, the endpoint, a new key (empty keeps the saved one) and the model; **Save** writes them. Changing the service and the eye button work as for Codex cards. With an empty key field a changed endpoint keeps the saved key, for the model list and for saving, and the edit area says so, as for Codex cards; a typed key replaces it. Rename, terminal, share/unshare and remove work as for other named accounts; share and unshare ask with card-specific texts. A missing or invalid configuration shows its error on the card and refuses switching, sharing and unsharing.

Switching uses the ordinary Claude switch, confirmation and reload banner ([5.1](#51-switch-account-planswapswitchaccount)); new Claude Code sessions after the reload, and the account terminal, use the service and model without a sign-in. Creating or editing a card does not switch to it. The status bar shows the card's label and service label without usage. Linked cards share the default account's history and other linked entries, but their settings stay their own, so changes to the default account's Claude Code settings do not reach them. The key is stored in plaintext in the card's own `settings.json` ([Claude design 6.10](design.md#610-claude-api-cards), [Privacy](privacy.md)).

## 16. agy (Antigravity CLI) accounts

Switches the Google account the Antigravity CLI (`agy`) is signed in to and shows its usage limits; independent of Claude and Codex ([agy design](agy-design.md)). It does not switch the Antigravity desktop IDE's own sign-in, and in a WSL window it acts on the agy inside WSL only.

- **Tab**: shown for saved accounts or when the agy CLI is found (on PATH, or `~/.local/bin/agy` on Linux; in WSL never the Windows-side agy), checked on activation and whenever the window regains focus; without it the Command Palette hides agy commands. Saved accounts still support rename and reorder. Only known non-current copies offer removal. A failed sign-in read clears the current marker and its terminal and usage controls until a successful read. A change in the detected CLI cancels a pending switch or removal before it writes. Without the CLI, checking the current account does not import or update any sign-in. An installation link replaces CLI actions.
- **Accounts**: with the CLI installed, every Google account agy signs in to is saved by PlanSwap as soon as it sees that sign-in (activation, focus, after an action, when an agy terminal closes, on `planswap.refresh`, when agy starts or stops using its newer unified sign-in, and on Linux / WSL when agy's sign-in files change); a renewed sign-in replaces the saved one. The current card is the account agy is signed in to now. Cards show the email (the default name is the part before `@`), the plan from the sign-in or the last verified plan from a hidden agy session, and the usage limits. The plan label omits the `Google AI` prefix. Rename and drag ordering work as on the other pages.
- **Add**: the add section explains that agy keeps one sign-in at a time and offers **Open agy**, a terminal running agy, where the user runs `/logout`, then `/login` with the other Google account; `planswap.agy.signIn` does the same from the Command Palette with a tip.
- **Switch** (switch button, double-click, Enter, `planswap.agy.switchAccount` QuickPick): no confirmation. PlanSwap saves the current account's latest sign-in, writes the chosen account's sign-in where agy reads it, reads it back and checks it; then it says that agy sessions started from now on use that account and that running sessions keep their account until restarted. It neither checks nor stops running agy sessions, and never switches by itself. A failed check puts the previous sign-in back and reports an error, never a switch. Switching is refused, with a warning on the page, when agy's sign-in cannot be read, when it cannot be told which Google account agy is signed in to (so that sign-in is not lost), and on Linux when agy keeps its sign-in in the system keyring, which PlanSwap does not write, or when that cannot be checked; then no card is shown as current and no usage is queried. A switch also waits for PlanSwap's own usage and plan queries to end, and is refused when a stopped query has not exited.
- **Usage limits**: queried with agy's read-only `/usage` command for the signed-in account only, on activation and on focus once the last check is 15 minutes old, after a switch, when a new sign-in is seen, and from the refresh button or `planswap.agy.refreshUsage`. Each model group's 5-hour and 7-day windows are shown; a result is kept only when agy was signed in to the same account before and after the query. Other cards show their own last observed windows. No recommendation, refresh-all or low-limit notification, and the status bar does not show agy.
- **Terminal**: only the current card offers one (agy has a single sign-in), named `Antigravity (<label>)`.
- **Remove** (trash button, inline confirmation): deletes PlanSwap's saved copy, its alias, order and usage record; agy's own sign-in is untouched. The current account cannot be removed.
- **Tools**: **Rules** lists the existing agy global rules files (`~/.gemini/GEMINI.md`, `~/.gemini/AGENTS.md`, the same two under `~/.gemini/config/`, and every `.md` file in `~/.gemini/config/rules/`) and opens the one picked; when none exists it offers to create `~/.gemini/GEMINI.md`. **agy Settings** opens `~/.gemini/antigravity-cli/settings.json`, offering to create it (as `{}`) when missing. **Update CLI** runs `agy update` in a terminal. There is no Re-link. The footer works as on the other pages.
