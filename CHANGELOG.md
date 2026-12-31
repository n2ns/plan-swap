# Changelog

## [0.8.2] - 2027-01-01

### Changed

- Messages about linking, Re-link and Repair are shorter, and a long list of skills or files is cut to three names and a count.

### Fixed

- The rename pencil no longer covers the terminal button or the plan tag beside an account name that just fits its line.
- Linking an account to the default one now also names the default skills and plugins it could not link because their source is broken or unreadable.
- A Codex API card that could not be created no longer leaves its folder behind, so the same name can be used again.

## [0.8.1] - 2026-12-26

### Fixed

- Checking Claude usage limits no longer makes Claude Code read all session transcripts of the last seven days. With many sessions each check read gigabytes, which slowed the check and, in WSL, kept that much Windows memory in use. Checks now finish in about two seconds. A Claude Code version too old for this gets a message asking to update it.

## [0.8.0] - 2026-12-26

### Changed

- Narrow tabs show icons with tooltips. Account cards highlight usage percentages and reveal secondary actions on hover or keyboard focus. The welcome page is simpler and the footer fits on one line.
- The sidebar shows detected tools and tools with saved accounts. With none, it offers installation links and **Check again**. The status bar follows the visible Claude and Codex tabs and your display settings.

### Fixed

- Pending agy switches and removals are cancelled if the detected CLI changes. A failed sign-in check clears the previous account’s current marker and terminal action.
- Claude and Codex can use the CLI detected in `~/.local/bin` even when that directory is missing from PATH.
- A macOS credential store preference alone no longer makes Codex appear. Saved agy accounts keep their current-account protection after uninstalling the CLI.

## [0.7.7] - 2026-12-24

### Changed

- PlanSwap does less work in the background: bursts of account file changes cause one refresh, and a hidden sidebar no longer reads every account on each change.

### Fixed

- Opening the sidebar again after it was hidden shows the accounts at once. The page used to be rebuilt each time and stayed without accounts until the extension host answered, which could take seconds in a long-running window. An open form now also keeps its input; a shown API key is hidden with the sidebar.

## [0.7.6] - 2026-12-23

### Fixed

- agy: in WSL and over SSH, switching and usage recording no longer depend on the system keyring, which agy never uses there. A stopped user session bus made PlanSwap show "Could not check the system keyring" and disable both.

## [0.7.5] - 2026-12-23

### Fixed

- agy: accounts signed in with agy's newer unified sign-in (seen in agy 1.5.32 and 1.6.2) are detected, saved and switched on Windows, macOS and Linux / WSL. PlanSwap read only the earlier sign-in, so a newly signed-in account never appeared.

## [0.7.4] - 2026-12-12

### Fixed

- agy cards can now show the subscription name even when the saved sign-in omits it. PlanSwap reads it from a hidden agy session and keeps the last verified name for each account. Cards omit the `Google AI` prefix.

## [0.7.3] - 2026-12-08

### Changed

- Shortened verbose sidebar hints, notifications and link/unlink confirmation dialogs across all six languages while keeping key safety and action guidance.
- agy: usage limit queries now run `agy usage --json` first and fall back to `agy -p /usage --output-format json` on older agy versions.

### Fixed

- agy: the inline remove confirmation now says that only PlanSwap's saved copy is deleted and agy's own sign-in is untouched, instead of promising a separate folder-deletion prompt.
- agy: closing an agy terminal and running **Refresh** (`planswap.refresh`) now sync agy's sign-in and CLI availability (including on macOS and Windows), and a new sign-in seen via the token file watcher queries its usage limits right away.
- agy: switching now prevents a concurrent usage query from starting while a switch is waiting or running, skips querying intermediate accounts during back-to-back switches, refreshes the panel when the current account's plan name changes, and maps agy plan colors (`Free`, `Pro`, `Ultra`) independently of Codex.

## [0.7.2] - 2026-11-26

### Added

- agy: the page has a **Tools** section: **Rules** opens one of agy's global rules files, **agy Settings** opens agy's `settings.json`, and **Update CLI** runs `agy update`.
- agy: the versions card in the footer also lists the agy CLI version.

## [0.7.1] - 2026-11-18

### Changed

- agy: within each model group the 5-hour limit is shown above the 7-day limit.
- agy: the Gemini 4 Argon limits, when the plan has them, are shown above the other Gemini models' limits.
- agy: model groups have short names: **Argon**, **Gemini** and **Claude/GPT**.

### Fixed

- agy: switching is also refused when no session bus is found but `dbus-launch` and a system keyring service are installed, since agy then starts a bus of its own and may read its sign-in from the keyring.
- agy: switching is refused while agy may read its sign-in from the system keyring over the user session bus `/run/user/<uid>/bus` (or `dbus-session`), also when the editor's environment does not name it.
- agy: on Windows, saving a renewed sign-in retries while another program briefly keeps the saved copy open.
- Claude: a current account folder that cannot be read no longer blocks switching to another account, removing it or **Re-link**.
- Claude: unlinking an account whose own `.claude.json` is damaged stops before anything is unlinked, instead of leaving it half independent.
- Claude: switching to a linked account no longer warns about plugin cache files Claude Code rewrote in it.
- Claude: on macOS, the usage query and the subscription check use `CLAUDE_CONFIG_DIR` exactly as written in the setting, so an account whose folder is written with a trailing slash no longer reads as signed out.
- Claude and Codex: after signing in to another account in the same folder, a low usage-limit notice is shown for the new account's limit period.
- Claude: the reload banner names the account that is current now, also after another window switched or the account was renamed.
- Codex: an API card whose model ID is invalid is refused before its folder is created, so the same name can be used again.
- Codex: in a remote window outside WSL, the account selection uses the shared state file and takes effect after the server restart.
- Codex: with automatic checks on, the status bar shows a newer usage result another window just fetched.
- PlanSwap's state file lock left behind by an editor that was shut down while holding it is taken over after a minute, even when its process number was reused.
- agy: refreshing usage while a stopped usage query had not exited yet no longer leaves the extension host busy forever at the next refresh or switch.
- Claude: an account's info file that Claude Code deleted and recreated no longer removes the default account's MCP servers and project settings at the next switch, also when nothing else changed after the account's first start.
- Claude: a linked account whose default `settings.json` cannot be linked keeps the plugin settings in its own copy, so its linked plugins stay enabled.
- Claude: a copy of a default `settings.json` set up for a third-party API key or API key helper also leaves out that service's address and model, so the new account's own sign-in is not sent there.
- Codex: an account whose own `config.toml` selects DeepSeek without being a PlanSwap API card, the default account included, can be switched to and opens its terminal again.

## [0.7.0] - 2026-11-18

### Added

- An **agy** tab for the Antigravity CLI, shown only while `agy` is installed: PlanSwap saves every Google account agy signs in to, switches agy's sign-in to another saved account with one click (without stopping running agy sessions, which keep their account until restarted), and shows each account's usage limits per model group from agy's `/usage`. **Open agy** in the add section opens a terminal to sign in another account. Switching checks the written sign-in and puts the previous one back if the check fails; it is not available when agy keeps its sign-in in the Linux system keyring or that cannot be checked. In the Command Palette, under **Antigravity Account**: **Switch Antigravity Account**, **Sign In Another Antigravity Account** and **Refresh Antigravity Usage Limits**.

### Changed

- The extension is now named **PlanSwap: Claude Code, Codex & Antigravity Account Switcher**, and its description covers the Antigravity CLI (agy) accounts.

## [0.6.2] - 2026-11-03

### Changed

- Claude plans show their current names: Max 20x is now shown as Ultra and Max 5x as Max. Ultra keeps the top plan color.

## [0.6.1] - 2026-10-28

### Fixed

- Switching a Claude account while a workspace setting (`.vscode/settings.json`) sets `CLAUDE_CONFIG_DIR` is now refused with a message naming that folder, instead of writing a user setting that the workspace value keeps overriding.
- A usage query whose `claude` or `codex` process ignores the timeout no longer lets the next query start beside it: the process is ended, forcefully after a second, and the next one waits for its exit.
- A linked Claude or Codex account no longer fails every link repair, switch and background check because one skill, plugin or theme entry in the default account is a dangling link or unreadable: that entry is reported and left unlinked, the others are linked.
- On Windows and macOS a Codex daemon pid file left behind by a crashed daemon no longer blocks removing or linking that account forever once another program reuses the pid: the process must be a codex process.
- An account whose folder is temporarily unreadable (no permission, an I/O error) keeps its entry and display name instead of being dropped at the next refresh; only a folder that is really gone is dropped.
- A registered account whose folder was replaced by a file or made unreadable no longer keeps the whole account list from rendering.
- An API card edit lock left behind by a crashed edit no longer blocks every later edit of that card: a lock older than a minute is taken over.
- The diagnostics report names macOS as the platform instead of "unknown".

## [0.6.0] - 2026-10-28

### Added

- macOS support: PlanSwap now runs on a Mac. It has been tested in VS Code with a zsh login shell; VSCodium, Antigravity IDE and a bash login shell are supported but not yet tested there. Claude accounts switch as on Linux, each keeping its own sign-in in the macOS Keychain; deleting a Claude account's folder first signs it out, so a folder created later at the same path does not start signed in. Codex switching writes its block into your login shell's startup file (`~/.zshenv` for zsh, the login file for bash) and asks you to fully quit (⌘Q) and reopen the editor after a switch. Linked Claude accounts on a Mac sign in to OAuth MCP servers once each, since those sign-ins are kept in the Keychain.
- API cards can change their service while editing: choose another service in the card's edit area, such as a local Ollama server instead of a custom endpoint. The saved key does not move to the new service; enter its key, or leave the field empty for a service that needs none. Settings Codex or Claude Code added to the card are kept.
- An eye button at the end of an API card's key field shows the saved key while editing, so it can be copied before changing the service.

### Changed

- Changing the endpoint of an API card with a saved key no longer requires entering the key again. With the key field empty, the saved key is kept and sent to the new endpoint, and the edit form says so; enter a new key to replace it.

### Fixed

- The **Enable Codex switching** button on the Codex tab now wraps its label in a narrow sidebar instead of cutting it off.
- Editing the endpoint of a Codex or Claude API card that has no saved key, such as a local server, no longer asks for the key again: the model list now loads from the new endpoint without a key, so the card can be saved.

## [0.5.2] - 2026-10-27

### Added

- Claude API cards: a Claude account can now use another AI service instead of a Claude sign-in. Choose **API service** in the Claude add form, then the service (DeepSeek, Kimi, OpenRouter, Z.ai, Ollama on this machine, or any custom Anthropic-compatible endpoint such as a LiteLLM gateway), enter the key and pick the model, all in the sidebar. After switching to the card and reloading, Claude Code and the card's terminal use the service without a sign-in screen. Cards can be linked or independent, can be edited from the card, and have no usage bars or recommendations. The key is stored only in the card's own `settings.json`.

## [0.5.1] - 2026-10-27

### Added

- Codex API cards for more services: besides DeepSeek, an API card can use OpenRouter, Z.ai, Kimi, xAI, Ollama and LM Studio on this machine, or any custom Responses endpoint such as a LiteLLM gateway. Adding and editing happen entirely in the sidebar: choose the service, enter the key, pick a model from the service's model list, which is ready at once (OpenRouter, Ollama and LM Studio lists are kept up to date in the background) or loads by itself (when the list cannot be loaded, the model ID can be typed instead). Cards for local servers and custom endpoints can run without a key, and editing can change the endpoint. The add form's **DeepSeek API** option is now **API service**.
- A close button (**×**) on the recommended-account card hides it until the recommendation changes: another account is recommended, another account is current, or the current account recovers and runs low again.

### Changed

- The add button next to **All accounts** shows only **+**. While the add form is open it turns into **×** to cancel, the form's submit button is a check mark, and the name field and submit button use smaller text.

## [0.5.0] - 2026-10-26

### Added

- Independent DeepSeek API cards in the Codex list, with model and API-key editing, account terminals and the existing account-switching flow. Linked cards keep their provider configuration and plaintext key separate from the default account. API cards do not query subscription quotas or appear in quota-based recommendations.

### Changed

- PlanSwap is now licensed under Apache-2.0 instead of MIT.

### Fixed

- When a Codex account cannot be linked, unlinked or removed because its codex daemon is still running, the warning now says how to stop the daemon instead of asking to close sessions and terminals, which does not stop it.

## [0.4.6] - 2026-10-25

### Added

- Switch Claude accounts from an external URI without opening the sidebar, with optional window reload after success. Requests default to WSL, can require an exact distribution, and require an explicit target for native Windows to prevent accidental local switches.

## [0.4.5] - 2026-10-24

### Changed

- The background check now adds MCP servers of the default Claude account that a linked account lacks, including the account in use, and tells you which ones it added; start a new Claude conversation to use them. It only adds: servers the account already has are never removed or changed, the default account is not changed, and a server you removed from the account is not added back. Everything else still waits for **Repair**.
- The link check and **Repair** notifications are shorter and use plain words: they say which account differs from the default account and how, one sentence per account, and what **Repair** does.

### Fixed

- PlanSwap now waits for Claude Code's own lock before it writes a `.claude.json` (MCP servers and project settings), so PlanSwap and Claude Code no longer overwrite each other's changes when both save the file at the same moment; if Claude Code keeps the file locked, PlanSwap leaves it unchanged and tries again at the next check. This matters more now that the background check adds MCP servers while Claude Code runs.

## [0.4.4] - 2026-10-23

### Changed

- The status bar tooltip tells the products apart: each block starts with a bold "Claude" / "Codex" line and the blocks are separated by horizontal lines.
- The sidebar names each usage window by its duration alone ("5 hours", "7 days") instead of "5-hour limit" / "7-day limit".
- Linked Claude accounts now also share their sign-ins to MCP servers (for example Stripe or Notion) with the default account, so an MCP server authorized in one linked account works in the others without authorizing again. Only those entries of `.credentials.json` are synced; each account keeps its own Claude sign-in.
- **Re-link** and the background check now also report what the Claude account in use lacks of the default account, and **Repair** adds it.

### Removed

- The setting `planswap.sidebar.shortFormat`: the window labels are now the bare durations in every language, so the short format no longer had a purpose of its own. Reset countdowns keep their localized form (English `2d 5h`); a value left in your settings is ignored.

### Fixed

- An MCP server or project setting added to the default Claude account while a linked account was in use (for example with `claude mcp add` in a terminal outside PlanSwap) is no longer removed when switching away from the linked account. Switching now syncs each linked account with the default account item by item in both directions: a change made on one side since the last sync is kept, a removal included, and of two changes the account's wins. The first sync of an account by this version has no record of the last one yet: nothing is removed, and a server or setting the two sides differ in takes the version of the account that was in use (the linked account when switching away from it, otherwise the default account).

## [0.4.3] - 2026-10-22

### Fixed

- Linking an account no longer deletes its only copy of a file when the default folder's entry is a symbolic link to that account's own file; the file is kept and reported instead (Claude and Codex).
- On Windows without Developer Mode, converting a Codex account no longer lists its thread databases among the files that need Developer Mode; they always stay with the account there.
- Two editor windows changing the account list, display names, recommendation exclusions, low-limit notice records, Codex usage observations, announced link problems or dismissed warnings at almost the same time no longer lose one window's change (for example a removed account coming back or a notice repeating).
- A Codex usage result recorded after a token refresh no longer replaces a newer observation another window recorded.
- When the state file lock cannot be taken over (a dangling link in its place or an unwritable folder), the editor no longer freezes; the change fails after 5 seconds with an error. A lock left behind by the window's own process (for example after a failed cleanup) is taken over instead of making every later change fail.
- On Windows, saving PlanSwap's state no longer fails now and then while several editor windows write it at the same time.
- The "another PlanSwap window holds the state file lock" and "not a JSON object" errors are shown in the interface language.
- PlanSwap activates and reports the problem when its state folder cannot be created or written, instead of failing to activate.
- Upgrading from ai-switcher 0.1.x in a VS Code or VSCodium WSL window keeps the selected Codex account in the shared selection, so terminals and other editors no longer fall back to the default account.
- The Codex external directory row no longer offers **Switch to this account**, and switching to it no longer writes that unregistered folder into the selection (on Windows, the user variable `CODEX_HOME`).
- When the selection file cannot be read while enabling Codex switching, PlanSwap reports it and removes the shell configuration it had just added.
- The diagnostics report recognizes an account folder written another way (for example through a symbolic link) and, in a VS Code or VSCodium WSL window, reports a pending Codex selection from that editor's own selection file.
- A Claude account confirmed without subscription access keeps that state when Claude Code rewrites its `.claude.json` or when the setting spells its folder differently, instead of being probed again.
- Refreshing the usage limits of a current Claude account confirmed without subscription access now queries it instead of silently doing nothing; automatic checks still skip it.
- "Usage check failed" now clears when another window or terminal refreshed the usage cache while a scheduled check was waiting.
- The subscription probe no longer leaves temporary folders behind on Windows after a timeout or cancellation.
- After **Re-link**, the background link check no longer shows the same notification again when the default account has newly trusted a folder.
- On Windows, a linked account's missing `settings.json` copy is announced by the background check even before file-link support is known.
- Messages made of several sentences (unlinking a Codex account, **Repair**, refreshing all accounts' usage) no longer put a stray space between sentences in Chinese and Japanese.
- Avatars of accounts whose display name starts with an emoji or a rare CJK character show that character instead of a broken glyph.
- Spanish, Japanese, Simplified Chinese and Traditional Chinese messages, tooltips, command titles and setting descriptions use one term for each concept.

## [0.4.2] - 2026-10-18

### Added

- Korean: the sidebar, status bar, messages, Command Palette titles, settings and the user guide are available in Korean (`planswap.language`: `ko`, or `auto` with a Korean editor).
- On native Windows, when the Codex extension is set to run Codex inside WSL, the sidebar banner and the warning now offer **Open Setting**, which opens the Settings editor at `chatgpt.runCodexInWindowsSubsystemForLinux`; PlanSwap still never changes that setting itself.

### Changed

- Clearer translations: the Traditional Chinese tooltip of the recommended card's **Switch**, the Simplified and Traditional Chinese short-format and hidden-email setting descriptions, the Japanese and Spanish hidden-email setting descriptions, the Spanish color-threshold descriptions, and the Spanish and Japanese link and unlink confirmations, which now use the sidebar's terms for Codex thread databases and Skills.
- The confirmation of **Disable Codex Account Switching** now also names the blocks in each editor's `server-env-setup`, which it has removed since 0.4.0.

### Fixed

- A Claude usage limit scoped to something other than a model (for example a single surface) is no longer shown, counted in the status bar or used for recommendations and notices as if it were the general 5-hour or 7-day limit.

## [0.4.1] - 2026-10-18

### Added

- Sidebar cards can be dragged into a new order, or moved with Alt+Up / Alt+Down while a card has the focus; the current account stays first. The order is kept per product in `~/.config/planswap/state.json` (`claude.order` / `codex.order`), shared by every editor on the distribution, and also orders the Command Palette picks and the automatic usage checks.

## [0.4.0] - 2026-10-18

### Changed

- In a VS Code or VSCodium WSL window the Codex account selection is now per editor: it is kept in `~/.config/planswap/codex-home.vscode` / `codex-home.vscodium` and applied by a PlanSwap block in that editor's `server-env-setup`, which its WSL server reads before it starts (Microsoft's Remote - WSL for VS Code, wsl-remote for VSCodium). Switching in one editor no longer changes the account of the other in the same distribution; each editor's integrated terminals follow their editor. Antigravity, unrecognized editors and terminals outside an editor keep using the shared `codex-home`.
- The rc marker block no longer unsets or overrides a `CODEX_HOME` the shell inherited (from the editor's server hook, a Windows user variable through WSLENV or your own profile); it only fills in the shared selection when the variable is unset. Existing blocks are updated in place on activation. **Disable Codex Account Switching** also removes the `server-env-setup` blocks and the per-editor files.

### Fixed

- Writes to `~/.config/planswap/state.json` from several windows (for example VS Code and VSCodium on the same distribution) are serialized through a `state.json.lock` directory, so a usage record or alias saved by one window can no longer be lost to a write from another. A lock left behind by a crashed process is taken over.
- A short account name in the sidebar is no longer split across two lines to keep its warning, link or rename icon beside it; the icons move to the next line together instead.

## [0.3.14] - 2026-10-18

### Fixed

- On Linux and WSL, **Log in** and the terminal button of the Claude `default` account now always use the default folder shown in the sidebar, even when `~/.bashrc` exports a different `CLAUDE_CONFIG_DIR`, instead of silently signing in to that folder.
- The recommended account is never one signed in to the same account as the current one, which would give no separate limits; with two cards of one account, the card of the other no longer shows as **Recommended** because of an older usage reading.
- The background check of linked Claude accounts no longer asks to repair a project that is trusted only in the default account (for example after signing out there). Switching to the account copies the trust as before, and **Re-link** still lists it.

## [0.3.13] - 2026-10-17

### Fixed

- Preserve the current Claude account's latest configuration when accepting a **Repair** notification opened before switching to it.
- Clear an old Claude usage-query failure when a newer valid cache arrives, even within the automatic refresh interval.
- Hide the recommendation lightbulb button for Claude accounts with unavailable subscription access. Restore it after recovery when the usual display conditions are met, preserving the user's recommendation preference.

## [0.3.12] - 2026-10-15

### Fixed

- **Log in** and the terminal button now work without the `claude` or `codex` command installed: when it is not on PATH, the terminal uses the CLI bundled with the official Claude Code or Codex extension, on Windows and Linux, instead of failing with "command not found". An installed CLI is still used first.
- On native Windows with the Codex extension set to run Codex inside WSL, Codex **Log in** and terminal buttons are replaced by a banner pointing to a WSL window, like switching, instead of signing in to a Windows folder that the WSL-side Codex never reads.
- The account list no longer shows below the Codex enable card while Codex switching is off, or under the loading message.

## [0.3.11] - 2026-10-15

### Added

- Detect unavailable Claude subscription access after unavailable usage data through a minimal official CLI probe. Show an inline warning icon with click-to-recheck, mute the last identified plan, hide stale quota and exclude the account from recommendations. Probes can consume a small amount of quota; unknown failures are not treated as subscription expiry.

## [0.3.10] - 2026-10-13

### Changed

- Switching away from a linked Claude account now writes the MCP servers and project settings changed in it back to the default account, so an MCP server added, changed or removed in any linked account reaches every linked account. A failed write-back, or a failed copy of the default account's MCP servers and project settings into the account being switched to, cancels the switch (before, a failed copy only warned). **Re-link** no longer reports these differences for the account in use.

## [0.3.9] - 2026-10-10

### Fixed

- Allow single-line `sqlite_home = "."` and equivalent dot-only paths when linking or copying Codex configuration, using each account directory as the path base under the existing database sharing rules. Explain unsupported SQLite paths without incorrectly claiming that every value shares one memories database.
- Detect broken shared skill and plugin links even when their entire default directory has disappeared, while keeping unused optional directories and expired plugin backups quiet.
- Reconcile project MCP server enable/disable settings together during **Repair**, following the default account's explicit choices and preserving unrelated account settings. A server left in both lists no longer passes the check as synchronized.

## [0.3.8] - 2026-10-10

### Fixed

- Stop treating absent optional Claude shared directories such as `tasks` and `uploads` as broken accounts, while preparing their targets when adding or switching accounts. Retire legacy `todos` from creation and checks without deleting existing data. Missing history targets explicitly warn that creating an empty folder or file does not recover history.
- Limit Claude link-check repairs to the accounts and entries shown in the notification; keep unrelated account MCP settings and optional directories unchanged. Report invalid shared source types as check errors.
- Keep Claude account-owned history directories and links elsewhere as notes when the unused default target is absent. Do not report normally expired plugin install backups as shared-data faults.
- Stop reporting an absent optional Codex `themes` directory as a broken account; adding or switching accounts still prepares it for use, and missing links to existing themes remain actionable.

## [0.3.7] - 2026-10-10

### Fixed

- Refuse Claude account info targets that alias credentials or default-account data before reading or syncing them, while keeping safe external info-file links supported.
- Recheck account selection and busy state after the Windows file-link fallback dialog, before converting an account to linked mode.
- Avoid duplicate Claude usage queries when switching to an account whose automatic check is already queued; manual refreshes keep their usual behavior.
- Wait for the Codex usage process to exit before starting the next queued query, and report failed cleanup without starting another process alongside it. Do not signal a child that has already exited while its exit event is still pending.
- Compare unrounded usage observations for colors, window selection and account recommendations; only displayed percentages are rounded.
- Hide Claude and Codex account emails in the status bar tooltip as well as the sidebar when `planswap.sidebar.showEmail` is off; changing it updates the tooltip immediately, while account names and aliases stay unchanged.
- Hide the recommendation exclusion toggle when the Claude or Codex page has only one account.
- Keep the account-switch notice and recommendation card mutually exclusive, including while Claude waits for a reload.

### Added

- Use `planswap.sidebar.shortFormat` (default off) for short localized limit labels, bare recommendation percentages and uniform `d` / `h` / `m` reset countdowns. Full localized tooltips and accessibility text respect remaining/used display, and account and model names stay unchanged.
- **Re-link** now checks linked accounts without changing anything and lists each account's missing or outdated links, replaced history files, missing MCP servers or project trust, and busy state. **Repair** fixes what can be fixed; links pointing elsewhere and the account's own files are left alone. The same check runs in the background at editor startup and when returning to its window, notifying only about repairable problems once per set of problems across windows (again after a day); it never repairs automatically.
- Notify once per limit until it resets when the current Claude or Codex account's 5-hour or 7-day limit has 20% or less left, with **Open PlanSwap**. Use `planswap.notifications.enabled` to disable notifications or `planswap.notifications.threshold` to change the percentage. Used-up limits do not notify, since Claude Code and Codex already report them.

### Changed

- Organize all 25 settings into General, Sidebar, Status Bar, Accounts and Advanced, with shorter descriptions in all five languages. Advanced contains the usage check period and Claude/Codex query timeouts, keeping their existing keys and behavior.
- Use `planswap.usageWarningThreshold` (30%) and `planswap.usageErrorThreshold` (10%) for both sidebar and status bar colors. Former per-surface color keys are no longer used; settings are not migrated or rewritten.
- Set when another account is recommended independently of usage colors with `planswap.sidebar.recommendationThreshold` (default 10% remaining, inclusive), reading only its own setting.
- Clarify automatic usage checks and the display effects of email and status bar product settings.

## [0.3.6] - 2026-10-06

### Fixed

- A linked Claude account whose default `settings.json` cannot be linked now gets its own copy of the settings without the sign-in setting, instead of no settings at all, and the notification names that setting, what it does and that the copy no longer follows the default. `forceLoginOrgUUID`, which outside managed settings only pre-selects an organization at login, no longer prevents linking or copying; `ANTHROPIC_PROFILE`, the Workload Identity Federation variables and `CLAUDE_SECURESTORAGE_CONFIG_DIR` in `env` now do, since they replace an account's sign-in or move its credentials.
- A Codex account whose 5-hour (or other) limit was used up no longer stays marked as limit reached after that limit resets: it can be recommended again, and the status bar drops the note. A workspace limit such as depleted credits, which is not tied to a window, is still shown until the next check.
- A Codex token refresh no longer starts a usage check in every open editor window while none of them is focused; the window you return to checks instead.
- A linked Codex account now gets the default `config.toml` unless it sets `forced_login_method`, `forced_chatgpt_workspace_id` or `sqlite_home`. Settings such as `mcp_oauth_credentials_store`, `cli_auth_credentials_store`, `model_provider`, `profile`, `[model_providers]`, `[profiles]` or the base URLs were mistaken for identity settings, so the account was left without any configuration; credentials stay separate per account either way. A new independent account likewise gets its copy of `config.toml` unless one of those three settings is set; `model_provider`, `log_dir` and `[model_providers]` no longer prevent the copy.
- When a linked account is added, the notification now says whether it was linked to the default account, and a `config.toml` that is not linked is explained: which setting caused it, what that setting would do, and that the account runs with Codex's built-in settings until the setting is removed and **Re-link** is used.
- The Codex tab no longer recommends another account while a selected account waits for the server restart; the card used to suggest the next-best account, and its **Switch** button could replace a better selection.

### Changed

- The add form now offers two options instead of a checkbox, each saying what it is for: **Linked to the default account (recommended)** to continue the same work with another account, and **Independent** to keep work and personal apart.

## [0.3.5] - 2026-10-06

### Fixed

- Deleting the default account's `projects` folder (Claude) or `sessions` folder (Codex) no longer makes every linked account appear independent: the dangling link still counts as linked, and the next link refresh recreates the folder.
- A state file that exists but cannot be read (permissions, a lock, an I/O error) no longer gets rewritten with a single key by the next change, which used to drop every registered account, alias and usage observation; the change now fails with the read error instead, and the editor reports the file and the error when it starts. A state file left with a syntax error by a hand edit is treated the same way instead of being replaced; a missing or empty file still reads as empty.

### Changed

- The recommendation card on the Codex tab now has a **Switch** button like the Claude one; it selects the recommended account the same way the account card's button does, with the usual restart afterwards.
- The recommendation card's **Switch** and **Terminal** buttons now have tooltips saying what each does with the recommended account.

## [0.3.4] - 2026-10-05

### Fixed

- Claude usage checks now fall back to the official Claude Code extension's bundled CLI when `claude` is not on PATH, so a separate CLI install is no longer required for usage refreshes.
- Claude usage refreshes now validate the CLI's structured report, so an unavailable query no longer appears successful just because recent historical values remain cached. Official recent-cache hits still succeed without changing their fetch time.
- Empty Claude usage results no longer revive quota bars from leftover legacy cache fields, and sign-in changes during a query prevent it from reporting success for the new identity.

## [0.3.3] - 2026-10-05

### Changed

- When a longer limit such as the 7-day one is the one running low, the status bar now shows that limit with its length, `Claude 2% (7d)`, instead of the healthy 5-hour figure next to a warning or error background.

### Fixed

- The icon of the recommendation card and the reload / pending-restart banners now sits on the title line instead of in a column of its own, so the text and buttons get the card's full width and the **Switch** / **Terminal** buttons no longer wrap in narrow sidebars.

## [0.3.2] - 2026-10-04

### Added

- When the current account's usage runs low (its bar turns yellow), a card above the account list recommends the signed-in account with the most left, showing its limits and how long ago they were checked, with **Switch** (Claude) and **Terminal** buttons. Click the lightbulb on an account card to keep that account out of recommendations; `planswap.sidebar.showRecommendation` turns the card off.

### Fixed

- The time until reset shown next to each usage limit now keeps counting down between checks instead of staying at the value from the last refresh.
- When automatic Codex usage checks are off, the status bar now shows the Codex account's last known usage, as the sidebar does, instead of only the product name.

### Changed

- With several windows open, Codex usage is checked once per interval instead of once per window: a window shows the result another window just got instead of running its own check.
- Codex usage is no longer re-checked in every open window each time Codex renews its sign-in in the background; the shown values stay until the next scheduled check. Signing in again after an expired sign-in is still checked right away.

## [0.3.1] - 2026-10-03

### Added

- `planswap.usageCheckIntervalSeconds` (default 120, 30–600): how often automatic usage checks look for accounts whose refresh interval has passed; previously fixed at 60 seconds.
- Automatic usage checks now cover every signed-in account of each product, not only the current one: after the current account, the others are checked one at a time at the same interval, each only when no window has checked it within the interval. Turn on `planswap.usageAutoRefreshCurrentOnly` to check only the current Claude and Codex accounts. Refresh buttons take precedence: the background checks pause while one waits or runs, and leave an account alone for the interval after any check of it, a failed manual one included. A window now runs one `codex` usage process at a time, as it already did for `claude`.
- `planswap.sidebar.warningThreshold` (default 30) and `planswap.sidebar.errorThreshold` (default 10), both 0–100: the remaining percentages at or below which the sidebar's usage bars turn to the warning or error color, separate from the status bar thresholds.
- `planswap.usageDisplay` (`remaining` by default, or `used`): usage bars and percentages in the sidebar and the status bar show what is left or what is used. Colors and the status bar thresholds still follow what is left.

### Changed

- The first automatic usage check runs about 20 seconds after the window opens instead of 5, once start-up has finished.
- The Tools section below the account list is always shown instead of collapsed.
- The Tools settings button is labeled **Claude Settings** / **Codex Settings**, since it opens the official extension's settings, not PlanSwap's; **Re-link**, shown only with a linked account, moved to the end so the other buttons keep their places.
- The Tools buttons of one line are equally wide whatever their labels; a label that would not fit keeps its full width instead of being cut off.
- PlanSwap settings are grouped in the Settings editor (General, Sidebar, Status Bar, Claude, Codex), each group in a fixed order.
- Hovering a usage bar shows what is left and what is used (for example "97% left (3% used)"). The other hover texts of the usage area (collection time, remaining percentage, exact reset date) are gone.
- An account's directory is shown when hovering its avatar instead of the whole card.

### Fixed

- Refreshing the current account from its button while **Refresh all** runs no longer queries that account a second time within a minute: Refresh all joins the running refresh or takes its result (Claude and Codex).

## [0.3.0] - 2026-10-02

### Added

- Status bar settings: hide the PlanSwap item (`planswap.statusBar.enabled`), show only Claude or only Codex (`planswap.statusBar.products`), set the remaining percentages at which it turns to the warning and error colors (`planswap.statusBar.warningThreshold`, default 30, and `planswap.statusBar.errorThreshold`, default 10, both 0–100), and move it to the left side (`planswap.statusBar.alignment`).
- `planswap.claude.confirmSwitch` (default on): turn it off to switch Claude accounts from the sidebar without the confirmation dialog. Codex switching still asks, because it needs an editor restart.
- `planswap.claude.usageTimeoutSeconds` (default 30, 10–120) and `planswap.codex.usageTimeoutSeconds` (default 15, 5–120): how many seconds one usage limit check may run before it is reported as timed out, for automatic checks, manual refreshes and refresh-all alike.
- The sidebar tabs show the Claude and OpenAI logos next to their names.

### Changed

- The sidebar tabs look like folder tabs: the selected tab opens into its page, which fills the panel down to the footer, and the tabs stay at the top while the account list scrolls.

## [0.2.3] - 2026-10-02

### Added

- Traditional Chinese (繁體中文) for the panel, status bar, messages, Command Palette titles, settings and the user guide. Choose it with `planswap.language` set to `zh-tw`; with `auto`, a `zh-TW`, `zh-HK` or `zh-MO` editor display language selects it, and other Chinese variants keep Simplified Chinese.
- **Refresh Usage Limits of All Codex Accounts**, in the Command Palette and as the icon button next to the refresh button on the Codex page, checks every signed-in ChatGPT Codex account (not API key) one at a time with a cancellable progress notification and reports failures, so you can compare accounts before switching.
- Settings to turn automatic usage checks on or off for each product (`planswap.claude.usageAutoRefresh`, `planswap.codex.usageAutoRefresh`, default on) and to set their interval in minutes (`planswap.claude.usageRefreshMinutes`, 10–1440, and `planswap.codex.usageRefreshMinutes`, 5–1440, default 15). Manual refreshes always work.
- A step-by-step user guide in English, Simplified Chinese, Traditional Chinese, Spanish and Japanese. The **User guide** button in the panel footer opens it in the UI language.

### Changed

- Manual usage refreshes do not query an account again within a minute of its last check (the usage services are rate limited); a single refresh says when to try again, and refresh-all skips such accounts and says how many it skipped. Scheduled checks are not affected.
- **Switch** on non-current account cards is now an icon button like the other card actions, dimmed until you hover over or focus the card. Double-click and Enter on a card still switch.
- Signed-in shared Claude accounts take the default account's onboarding state, so Claude Code no longer runs its first-start setup again in them. Signed-out accounts keep it, because that is where they sign in.
- In the status bar tooltip, each product's email is a bold header row, window names sit right next to their bars, and status lines span the whole table.
- Translations use consistent terms for usage limits, the default account and linking in every language, and English and Spanish count messages use correct singular and plural forms ("1 account", "2 accounts").
- The README was rewritten around the new user guide.

### Fixed

- Reset times now read the same in editors whose runtime lacks `Intl.DurationFormat` (Node 22): Simplified Chinese without spaces ("2天5小时") and Japanese with full units ("2 日 5 時間").
- Converting an account to a shared one is refused if a PlanSwap terminal for that account was opened while the copy-fallback prompt was showing, instead of going ahead while the account is in use.

## [0.2.2] - 2026-10-01

### Added

- Claude usage limits for subscription sign-ins, in the status bar tooltip and on every signed-in Claude row: session, weekly and model-specific windows with remaining percentage and reset time. Model-specific windows appear in the sidebar, after the general ones and not folded, only when `planswap.sidebar.showModelLimits` is on (default off). The status bar tooltip shows general limits only.
- Values come from the official `claude` CLI (`claude -p /usage`, which sends no prompt) and the usage cache in each account's own folder. Values older than 24 hours or past their reset are hidden, and missing data never shows as 0%.
- The status bar text now shows the product names with what is left of their short (normally 5-hour) usage window, for example "Claude 97% · Codex 82%", instead of account names. The background turns to the warning color at 30% or less and the error color at 10% or less of any general window, the weekly one included.
- Icon buttons left of "+ Add" in the account list header refresh the usage limits of the current account (both pages) and of all Claude accounts (Claude page); they appear only when the account can be queried. The Command Palette entries remain.
- **Refresh Claude Usage Limits** checks the current account on demand, and a new **Refresh Usage Limits of All Claude Accounts** command (also reachable from the Claude page's sidebar buttons) checks every signed-in Claude account one at a time with a cancellable progress notification and reports failures.
- Scheduled Claude usage checks are skipped while the account's cached values are younger than 15 minutes, so several editor windows no longer each start `claude`. Manual refresh always checks.
- New settings `planswap.sidebar.showEmail`, `planswap.sidebar.showFiveHourLimit` and `planswap.sidebar.showWeeklyLimit` (all on by default) choose whether the sidebar account cards show the email, the 5-hour limit and the 7-day limit.

### Changed

- The status bar tooltip is now compact: one table for both products so their columns line up, each product a header row with the email, plan and a refresh button followed by one row per usage window (shortest first) with a remaining bar, remaining percentage, an explicit "Used up" mark at 0% and the relative reset time, plus a short italic line only when something needs saying (checking, failed, Codex restart pending or running in WSL, limit reached). The account name, directory, collection time, lowest-remaining line, detailed failure reasons and text refresh links are gone from it. Codex limits use the same layout.
- Refreshed sidebar account cards: the current account is marked by its plan-colored outline and left bar only (no check badge), every card shows a neutral plan tag, non-current cards show a visible **Switch** button, and the directory moved into the card's tooltip. **Switch** and **Log in** sit at the left and the icon buttons at the right; a card with icon buttons only shows them on the name line, left of the plan tag. The plan tag stays at the right end of the name line and moves under the name only when it does not fit. Only the name line keeps the avatar; the lines below span the whole card. Cards have a stronger outline and smaller corners.
- Usage windows take two lines: the limit with the time until its reset at the right, then the bar with the remaining percentage at its right, so all bars have the same length. Reset times are short durations with days and hours, hours and minutes, or minutes (for example "2d 5h"), with the exact date in the tooltip, in the sidebar and the status bar tooltip. A used-up window shows a hatched bar, a red 0% and its reset time in red bold, without an extra tag.
- Better contrast in dark and light themes: avatar letters stay readable on every chart color, the Max 5x current-card outline is visible on light themes, small red and amber texts are darker on light themes, and keyboard focus is an outline outside the card instead of a border that looked like the blue Pro outline.
- **Add account** is collapsed behind a "+ Add" button, the page tools are collapsed by default with smaller button text, and the footer toolbar is grouped with the destructive reload and restart actions side by side.

## [0.2.1] - 2026-10-01

### Added

- Claude and Codex each have a **Share with Default Account** command that selects an eligible independent account and opens the existing conversion confirmation.
- A localized diagnostics report previews anonymous account-selection and environment information before you choose whether to copy it for troubleshooting.
- Codex account rows show their last observed usage with a collection time and a "not live" label. Observations survive editor restarts, hide after a sign-in file change, and expire after a reset or 24 hours; accounts without an observation show no usage estimate.

### Fixed

- Account creation, linking and unlinking now refuse directories that contain the default account, including through a symbolic link, before moving or writing files.
- Account migrations preserve symbolic-link targets when files move, including relative links, targets renamed to retain conflicting data, Windows short paths and directory aliases. Independent copies also keep relative links to the copied root inside the new account.
- Codex configuration checks correctly handle escaped quotes in TOML multiline strings, so account-specific login restrictions are not overlooked or mistaken for string content.
- Codex usage results are checked against the account identity before display and history storage; signing in to another account while a query is running no longer attributes the old result to the new account.
- Codex protocol output preserves UTF-8 characters split across stream chunks, including non-ASCII account paths.
- Sidebar updates no longer move focus away from the add-account input when an invalid rename field remains open.
- Diagnostics no longer report a pending Codex restart for an unmanaged external `CODEX_HOME` without a saved PlanSwap selection.
- Codex switching re-checks that the target account still exists and is registered after the confirmation dialog closes.
- Clarified account actions, sharing confirmations, platform-specific instructions and usage errors across all four languages.
- Replaced the retired Marketplace badge in the README and updated its environment badge to include Windows.

## [0.2.0] - 2026-09-30

### Added

- Native Windows support for local VS Code-compatible editors. Claude accounts use `CLAUDE_CONFIG_DIR`; PlanSwap selects Codex accounts through the per-user `CODEX_HOME` variable, with a full editor restart required to apply a selection. Real-editor Windows acceptance remains pending.
- Codex usage limits in the status bar tooltip, with reset times, automatic refresh and a manual **Refresh Codex Usage Limits** command.
- Warnings when two registered accounts use the same Claude or Codex identity, when detected Claude environment or editor-setting credentials override per-account sign-in, and when a Windows home folder is under OneDrive.

### Changed

- On Windows, linked accounts use directory junctions. When file links are unavailable, PlanSwap can copy small configuration files once, reports the entries it could not link, and offers to open Developer Settings. Codex databases remain independent on Windows to avoid SQLite write loss through file links.
- PlanSwap account terminals on Windows use Windows PowerShell when the editor's default terminal profile is WSL, so the selected Windows account environment is preserved.
- **Re-link** is shown in the sidebar only when that provider has at least one linked account; the Command Palette action remains available.
- Opening a signed-out account terminal now explains that signing in does not sign out other accounts.

### Fixed

- Improved Windows handling for non-ASCII paths, case-insensitive names, alternate path spellings, UTF-8 BOM files, temporary file replacement failures and pre-existing `CODEX_HOME` values.
- Account deletion and conversion flows now repeat current-account and busy checks after their primary confirmations, protect default-account directories reached through links or alternate paths, and preserve files when links cannot be recreated safely.
- Account discovery now applies its changes over freshly re-read state, while atomic writers use exclusive temporary files and re-check targets before replacement retries.
- Repeated sidebar state updates no longer drop keyboard focus or interrupt input-method composition; inline delete confirmations and rename controls now restore focus reliably.
- Fixed several linked-account repairs, including Claude settings that later gain identity keys, skipping Codex history merge-back while an account is busy, deep nested links during account-directory deletion and Windows database-link migration.

## [0.1.6] - 2026-09-28

### Added

- Spanish and Japanese translations for the panel, account messages, commands and settings. Choose a language in `planswap.language`, or use `auto` to follow the editor language.
- The status bar now shows both Claude and Codex account labels when their local account configuration exists. Hover to see account details and any Codex selection waiting for a restart.

### Changed

- The account status item is now on the right side of the status bar. Services without local account configuration are omitted; the item is hidden when neither is present.

### Fixed

- The panel now shows a loading message while waiting for account data.
- Opening the add-account form now waits until the panel is ready, including after it has been hidden and reopened.

## [0.1.5] - 2026-09-27

### Changed

- The Codex row now distinguishes the account in effect from the account selected for the next restart, and the Command Palette entry is now **Apply Codex Account: Restart or Show Instructions**.
- Codex switching in a local Linux desktop editor or a non-WSL remote window now saves the selection and shows manual restart instructions instead of failing. Automatic restart remains available only in WSL windows of Antigravity IDE and VSCodium.
- Switching back to the Codex account that is already in effect no longer restarts the WSL server.
- The Claude switch failure message no longer assumes a WSL window.
- Deleting a linked account's directory now explains exactly what is kept in the default account and what is removed.
- Tabs can be changed with the arrow keys.
- Plan badges and other panel colors now follow the editor theme, including light and high-contrast themes.

### Fixed

- Busy checks now treat an unreadable `/proc` as "in use" instead of allowing a delete, share or re-link to proceed.
- Re-linking a Claude account that still has a running session no longer moves its prompt history; the switch proceeds and the skipped step is reported.
- Deleting a Claude account directory is now refused while that account has a running session.
- Collapsing the versions card no longer runs the CLI version commands.
- A linked Codex account's `config.toml` link is now removed when the default `config.toml` later gains identity keys, matching the rule applied when the link is first created.
- Broken Codex marker blocks (a start marker without its end marker) now show the Enable button with repair guidance instead of appearing enabled.
- Adding a Claude account whose directory already exists as a symbolic link is now refused.

## [0.1.4] - 2026-09-27

### Added

- **Unlink accounts** in both tabs. Switch away from a linked account and close its sessions, then choose **Unlink** to give it a separate copy of the default settings, rules and skills (including MCP settings for Claude). Its sign-in is preserved. Shared history and sessions stay with the default account, so the unlinked account starts with an empty history.

### Changed

- Account lists, removed-account exclusions and display names are now separate for each WSL distribution, preventing accounts and names from getting mixed up across distributions. Editors in the same distribution share this data. Existing data is migrated automatically.
- **Shared accounts** are now called **linked accounts**. The related buttons and messages use the new wording, and **Sync shared** is now **Re-link**. Independent accounts are unchanged.
- The rename pencil now appears beside the account name when you hover over or focus the row, including when the name wraps onto multiple lines.
- Renaming now has a save button and also saves when the input loses focus. Esc cancels; invalid names stay open for correction. The account card keeps its height while editing.
- Switching Claude accounts from the sidebar now asks for confirmation, whether you use the switch button, double-click a row or press Enter. Switching from the Command Palette is unchanged.

### Fixed

- Fixed upgrades from ai-switcher 0.1.0–0.1.3 showing Codex switching as disabled and preventing it from being enabled again. Your selected account is migrated automatically, without requiring a WSL server restart for the migration.
- Preserved your language preference when upgrading from ai-switcher.
- Creating an independent account, unlinking an account or moving its files between file systems now reports an error instead of crashing the extension host when a configuration folder cannot be read.

## [0.1.3] - 2026-09-27

### Added

- **Shared and independent accounts** for Claude and Codex. New accounts share the default account's settings, rules, skills, history and sessions by default, while keeping their sign-in separate. Uncheck **Share settings and history with the default account** to start with a separate copy of the default configuration. Shared rows show a link badge. Claude also shares MCP and project trust settings; Codex memories remain separate. Access to shared session files does not guarantee that another account can resume them.
- **Share with the default account** for existing independent accounts. Close the account's running Claude or Codex sessions before confirming. Its settings and history are moved into the shared setup; existing default files are not overwritten, and conflicting files are kept for manual merging.
- Shared accounts refresh their links before a switch; Claude also refreshes MCP and project trust settings. If a refresh fails, a warning explains the issue without blocking the switch.
- **Update CLI** in each tab's Tools row opens a terminal to update Claude Code or Codex. Codex updates also work after switching accounts when the standalone CLI is installed in the default account directory.
- **User guide** and **Star** footer buttons open the GitHub README and repository.
- The extension version is now shown below the footer buttons.

### Changed

- **Sync rules** is now **Sync shared**, and the Command Palette action is **Sync Shared Accounts with the Default Account**. It refreshes shared accounts for the chosen provider and leaves independent accounts untouched.
- Account setup now covers settings, skills and history as well as global rules. Missing shared files and folders are created as needed; existing default files are never overwritten.
- The default account is always displayed as `default` and can no longer be renamed. Previously assigned display names are ignored.

### Fixed

- Accounts whose directories were deleted or renamed outside PlanSwap are removed from the list on startup or refresh, along with their display names.
- Account names and display names can no longer differ only by letter case, such as `Work` and `work`. Automatic discovery follows the same rule.
- Claude now shows an error if you try to switch to an account whose directory no longer exists.
- Sharing a Claude account no longer stops partway through when the default configuration contains a link to a missing file. The account's own file is preserved as `<file>.independent-backup`.
- Sharing an account leaves special files used for process communication in place instead of trying to move them into the shared setup.
- The sharing confirmation now explains where conflicting files are preserved: files inside shared folders get a `.from-<name>` suffix beside the default file; top-level files and Codex thread databases are backed up as `<file>.independent-backup` in the account directory.

## [0.1.2] - 2026-09-26

### Fixed

- Double-clicking an account row's action buttons no longer accidentally switches accounts. Double-clicking the switch button performs only one switch.
- Codex ignores additional switch requests while a confirmation is already open.
- Disabling Codex switching leaves both `~/.bashrc` and `~/.profile` unchanged if either file has an incomplete PlanSwap configuration block.
- Enabling and then disabling Codex switching restores shell-file formatting, including Windows line endings and files without a final newline. Rolling back a failed enable also preserves existing shell-file links.
- Improved Codex configuration checks when setting up an independent account, reducing missed restrictions and false warnings across different configuration formats.
- Fixed garbled display names and failed renaming for accounts named `constructor` or `__proto__`.
- Automatic discovery no longer adds an account whose name matches another account's display name.
- A deleted account directory can be discovered again if you recreate it later.
- The directory-deletion confirmation now shows your chosen display name.
- Opening a linked `CLAUDE.md` or `AGENTS.md` works even when its target file needs to be created.
- Claude email and plan details now display correctly when you explicitly select the default `~/.claude` directory through `CLAUDE_CONFIG_DIR`.
- Closing a sign-in terminal no longer shows a failed-sign-in warning after a successful login.
- Errors shown while adding an account remain visible after the panel refreshes.
- An open version card updates when you change the display language.
- Pressing Enter to select an input-method candidate no longer submits an account name or rename prematurely.
- Reduced the extension's download size.

## [0.1.1] - 2026-09-26

### Fixed

- **Codex switching across editors:** Antigravity and VSCodium keep automatic WSL server restart. VS Code and unrecognized editors now show manual instructions instead: close all windows connected to the distribution, then reopen them. **Restart WSL Server** follows the same behavior.
- Confirmation and restart messages now name your editor instead of always saying "Antigravity".
- Improved editor recognition for older Antigravity releases and home directories accessed through symbolic links.

## [0.1.0] - 2026-09-26

Initial release for WSL/Linux.

### Added

- **Claude Code account switching:** manage separate signed-in accounts from the sidebar. New sessions use the selected account; use **Reload Window** to apply the switch to open panels.
- **Codex account switching:** keep a separate sign-in for each account and switch without signing in again. Enabling asks for confirmation before updating your shell configuration. Switching asks to restart the editor's WSL server, which disconnects WSL windows and closes integrated terminals.
- **Account sidebar:** Claude and Codex tabs with the current account pinned and highlighted, email and plan details, and controls to add, rename, remove or open an account in a terminal. Deleting an account's directory requires a separate confirmation.
- **Display names:** label accounts without changing their directories.
- **Shared global rules:** new accounts use the default account's `CLAUDE.md` or `AGENTS.md`. **Sync rules** applies this to existing accounts.
- **Tools:** open global rules or extension settings, check CLI and extension versions, reload the window, or restart the extension host or WSL server.
- **Automatic discovery** of existing account directories and an **External directory** row for an unregistered Claude configuration directory.
- A **status bar indicator** shows the current Claude account.
- **English and Simplified Chinese**, switchable through `planswap.language` without reloading.
